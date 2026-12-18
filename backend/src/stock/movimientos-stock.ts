import { ConflictException } from '@nestjs/common';
import type { Prisma } from '../generated/prisma/client.js';
import type { TipoMovimientoStock } from '../generated/prisma/enums.js';
import { esPorPeso, seMidenIgual } from '../comun/medida.js';
import { METODOS_DE_COSTO } from './costeo/metodos.js';
import {
  promedioConEntrada,
  promedioSinEntrada,
} from './costeo/costo-promedio.js';
import { acomodarTandas, sacarDeTandas, tomarProducto } from './tandas.js';

/**
 * El libro de movimientos del stock. Cada cambio de stock de un producto
 * se anota acá, con quién y cuándo (reglas 8 y 9), DENTRO de la misma
 * transacción que lo causa: si la venta se guarda, el stock baja; si
 * algo falla, no pasa ninguna de las dos cosas.
 *
 * (Por eso no se usa el patrón Observer, como con el WhatsApp: el
 * Observer reacciona después, y si fallara, la venta quedaría hecha y el
 * stock sin descontar.)
 *
 * Cada operación toma primero el producto (ver tomarProducto en
 * tandas.ts): dos operaciones sobre el mismo producto van de a una.
 */

/** Lo que una venta saca del stock: sus renglones con producto. */
export interface SalidaDeVenta {
  productoId: number | null;
  /** Unidades, o gramos si va por peso. */
  cantidad: number;
}

/**
 * Suma las cantidades de cada producto (una venta puede tenerlo en dos
 * renglones) y los ordena por id. El orden importa: si dos operaciones
 * tocan los mismos productos, los toman en el mismo orden y no se quedan
 * esperándose una a la otra.
 */
export function agruparPorProducto(
  renglones: SalidaDeVenta[],
): Array<{ productoId: number; cantidad: number }> {
  const porProducto = new Map<number, number>();
  for (const { productoId, cantidad } of renglones) {
    if (productoId === null) continue;
    porProducto.set(productoId, (porProducto.get(productoId) ?? 0) + cantidad);
  }
  return [...porProducto]
    .sort(([a], [b]) => a - b)
    .map(([productoId, cantidad]) => ({ productoId, cantidad }));
}

/**
 * Descuenta del stock lo que se llevó una venta, sacándolo de las tandas
 * más viejas, y calcula el costo de cada producto con el método que eligió
 * el comercio (patrón Strategy, ver costeo/). Devuelve ese costo por
 * producto, para guardarlo en los renglones de la venta (regla 6).
 *
 * Se deja vender aunque figure sin stock: el número puede quedar en
 * negativo, y la app lo marca para que lo revisen. Si el producto está
 * "sin contar" (stock null), sigue sin contar, pero la salida queda
 * anotada igual.
 */
export async function descontarPorVenta(
  tx: Prisma.TransactionClient,
  datos: {
    comercioId: number;
    ventaId: number;
    usuarioId: number;
    renglones: SalidaDeVenta[];
  },
): Promise<Map<number, Prisma.Decimal | null>> {
  const costos = new Map<number, Prisma.Decimal | null>();
  const productos = agruparPorProducto(datos.renglones);
  if (productos.length === 0) return costos;

  const { metodoCosto } = await tx.comercio.findUniqueOrThrow({
    where: { id: datos.comercioId },
    select: { metodoCosto: true },
  });
  // Se elige la estrategia del comercio, y se la usa sin saber cuál es.
  const metodo = METODOS_DE_COSTO[metodoCosto];

  for (const { productoId, cantidad } of productos) {
    const producto = await tomarProducto(tx, datos.comercioId, productoId);
    const stock = producto.stock === null ? null : producto.stock - cantidad;
    if (stock !== null) {
      await tx.producto.update({ where: { id: productoId }, data: { stock } });
    }
    const movimiento = await tx.movimientoStock.create({
      data: {
        comercioId: datos.comercioId,
        productoId,
        tipo: 'VENTA',
        medida: producto.medida,
        cantidad: -cantidad,
        stockResultante: stock,
        ventaId: datos.ventaId,
        creadoPorId: datos.usuarioId,
      },
      select: { id: true },
    });
    const consumos =
      producto.stock === null
        ? []
        : await sacarDeTandas(tx, productoId, cantidad, movimiento.id);
    costos.set(
      productoId,
      metodo.costoDeSalida({
        cantidad,
        consumos,
        costo: producto.costo,
        costoPromedio: producto.costoPromedio,
      }),
    );
    await acomodarTandas(tx, { ...producto, stock });
  }
  return costos;
}

/**
 * Devuelve al stock lo que una venta había sacado, cuando se anula (o se
 * corrige, que anula la original): a las mismas tandas de donde salió.
 * Devuelve exactamente lo anotado en el libro: una venta de antes de que
 * existiera el stock no anotó nada, y entonces no devuelve nada (el
 * conteo ya la tuvo en cuenta). Tampoco vuelve lo que se vendió por unidad
 * si hoy el producto va por peso (o al revés): 3 panes no son 3 gramos.
 */
export async function devolverPorAnulacion(
  tx: Prisma.TransactionClient,
  ventaId: number,
  usuarioId: number,
): Promise<void> {
  const salidas = await tx.movimientoStock.findMany({
    where: { ventaId, tipo: 'VENTA' },
    orderBy: { productoId: 'asc' },
    select: {
      comercioId: true,
      productoId: true,
      medida: true,
      cantidad: true,
      consumos: {
        select: {
          tandaId: true,
          cantidad: true,
          tanda: { select: { anulada: true } },
        },
      },
    },
  });
  for (const salida of salidas) {
    const producto = await tomarProducto(
      tx,
      salida.comercioId,
      salida.productoId,
    );
    if (!seMidenIgual(salida.medida, producto.medida)) continue;
    const vuelve = -salida.cantidad;
    const stock = producto.stock === null ? null : producto.stock + vuelve;
    if (stock !== null) {
      await tx.producto.update({
        where: { id: salida.productoId },
        data: { stock },
      });
    }
    await tx.movimientoStock.create({
      data: {
        comercioId: salida.comercioId,
        productoId: salida.productoId,
        tipo: 'ANULACION_VENTA',
        medida: producto.medida,
        cantidad: vuelve,
        stockResultante: stock,
        ventaId,
        creadoPorId: usuarioId,
      },
    });
    // A su tanda, salvo que esa compra se haya anulado: entonces lo
    // acomoda acomodarTandas().
    for (const consumo of salida.consumos) {
      if (consumo.tanda.anulada) continue;
      await tx.tanda.update({
        where: { id: consumo.tandaId },
        data: { restante: { increment: consumo.cantidad } },
      });
    }
    await acomodarTandas(tx, { ...producto, stock });
  }
}

/** Motivos de un ajuste hecho a mano. */
export type MotivoAjuste = 'CONTEO' | 'ROTURA' | 'VENCIDO' | 'FALTANTE';

/**
 * Un ajuste a mano:
 *  - CONTEO: se contó la mercadería; `cantidad` es cuántas hay. Si el
 *    producto estaba sin contar, queda como PRIMER_CONTEO.
 *  - ROTURA, VENCIDO, FALTANTE: `cantidad` es cuántas salieron. Hace
 *    falta que el producto ya esté contado.
 *
 * `porPeso` dice si la cantidad son gramos. Tiene que ser como se vende el
 * producto ahora: si lo cambiaron recién, no se anota nada.
 *
 * Lo que sale, sale de las tandas más viejas (y queda anotado de cuáles:
 * así se sabe cuánta plata se perdió). Lo que entra (un conteo que
 * encontró más) es una tanda nueva, al costo del producto. Ese costo queda
 * también en el movimiento: si después el producto sube, lo que se contó
 * ese día sigue valiendo lo mismo.
 *
 * Usar dentro de una transacción con TX_CON_BLOQUEO.
 */
export async function registrarAjuste(
  tx: Prisma.TransactionClient,
  datos: {
    comercioId: number;
    productoId: number;
    usuarioId: number;
    motivo: MotivoAjuste;
    porPeso: boolean;
    cantidad: number;
    nota: string | null;
  },
): Promise<{
  antes: number | null;
  despues: number;
  tipo: TipoMovimientoStock;
}> {
  const producto = await tomarProducto(tx, datos.comercioId, datos.productoId);
  if (esPorPeso(producto.medida) !== datos.porPeso) {
    throw new ConflictException(
      `Cambió cómo se vende "${producto.nombre}" (por unidad o por peso): volvé a abrirlo y cargalo de nuevo.`,
    );
  }

  const antes = producto.stock;
  let despues: number;
  let tipo: TipoMovimientoStock;
  if (datos.motivo === 'CONTEO') {
    despues = datos.cantidad;
    tipo = antes === null ? 'PRIMER_CONTEO' : 'CONTEO';
  } else {
    if (antes === null) {
      throw new ConflictException(
        `"${producto.nombre}" todavía no está contado: primero cargá ${datos.porPeso ? 'cuánto' : 'cuántos'} hay.`,
      );
    }
    despues = antes - datos.cantidad;
    tipo = datos.motivo;
  }
  // En el primer conteo, todo lo contado "entra".
  const cambio = despues - (antes ?? 0);

  await tx.producto.update({
    where: { id: datos.productoId },
    data: {
      stock: despues,
      // Sin promedio todavía (nunca entró una compra): arranca en el costo.
      ...(producto.costoPromedio === null && producto.costo !== null
        ? { costoPromedio: producto.costo }
        : {}),
    },
  });
  const movimiento = await tx.movimientoStock.create({
    data: {
      comercioId: datos.comercioId,
      productoId: datos.productoId,
      tipo,
      medida: producto.medida,
      cantidad: cambio,
      stockResultante: despues,
      costoUnitario: producto.costo,
      nota: datos.nota,
      creadoPorId: datos.usuarioId,
    },
    select: { id: true },
  });
  if (cambio < 0) {
    await sacarDeTandas(tx, datos.productoId, -cambio, movimiento.id);
  } else if (cambio > 0) {
    await tx.tanda.create({
      data: {
        comercioId: datos.comercioId,
        productoId: datos.productoId,
        origen: antes === null ? 'INICIAL' : 'CONTEO',
        cantidad: cambio,
        restante: cambio,
        costoUnitario: producto.costo,
      },
    });
  }
  await acomodarTandas(tx, { ...producto, stock: despues });
  return { antes, despues, tipo };
}

/**
 * El producto pasa a venderse por peso (o vuelve a ser por unidad). Lo que
 * había ya no se puede comparar (20 unidades no son 20 kilos): queda "sin
 * contar", y sus tandas se cierran. Las ventas ya hechas no cambian.
 *
 * Usar dentro de una transacción con TX_CON_BLOQUEO.
 */
export async function olvidarStockPorCambioDeMedida(
  tx: Prisma.TransactionClient,
  datos: { comercioId: number; productoId: number; usuarioId: number },
): Promise<void> {
  const producto = await tomarProducto(tx, datos.comercioId, datos.productoId);
  if (producto.stock !== null) {
    await tx.movimientoStock.create({
      data: {
        comercioId: datos.comercioId,
        productoId: datos.productoId,
        tipo: 'CAMBIO_DE_MEDIDA',
        medida: producto.medida,
        cantidad: -producto.stock,
        stockResultante: null,
        creadoPorId: datos.usuarioId,
      },
    });
  }
  await tx.tanda.updateMany({
    where: { productoId: datos.productoId, anulada: false },
    data: { restante: 0, anulada: true },
  });
  await tx.producto.update({
    where: { id: datos.productoId },
    data: { stock: null, stockMinimo: null, unidadesPorCaja: null },
  });
}

/** Un renglón de una compra, ya guardado, que entra al stock. */
export interface EntradaDeCompra {
  compraItemId: number;
  productoId: number;
  /** Unidades, o gramos si va por peso. */
  unidades: number;
  /** Lo que costó cada unidad, o el kilo (con 4 decimales). */
  costoUnitario: Prisma.Decimal;
}

/**
 * Suma al stock lo que trajo una compra: cada renglón es una tanda nueva.
 * El costo del producto pasa a ser el de esta compra (lo que sale
 * reponerlo) y el promedio se recalcula. Si el producto estaba sin
 * contar, desde ahora figura con lo que trajo la compra.
 */
export async function entrarPorCompra(
  tx: Prisma.TransactionClient,
  datos: {
    comercioId: number;
    compraId: number;
    usuarioId: number;
    renglones: EntradaDeCompra[];
  },
): Promise<void> {
  const ordenados = [...datos.renglones].sort(
    (a, b) => a.productoId - b.productoId,
  );
  for (const renglon of ordenados) {
    const producto = await tomarProducto(
      tx,
      datos.comercioId,
      renglon.productoId,
    );
    const stock = (producto.stock ?? 0) + renglon.unidades;
    const costo = renglon.costoUnitario.toDecimalPlaces(2);
    await tx.producto.update({
      where: { id: renglon.productoId },
      data: {
        stock,
        costo,
        costoPromedio: promedioConEntrada(
          producto.stock,
          producto.costoPromedio ?? producto.costo,
          renglon.unidades,
          renglon.costoUnitario,
        ),
      },
    });
    await tx.movimientoStock.create({
      data: {
        comercioId: datos.comercioId,
        productoId: renglon.productoId,
        tipo: 'COMPRA',
        medida: producto.medida,
        cantidad: renglon.unidades,
        stockResultante: stock,
        compraId: datos.compraId,
        creadoPorId: datos.usuarioId,
      },
    });
    await tx.tanda.create({
      data: {
        comercioId: datos.comercioId,
        productoId: renglon.productoId,
        origen: 'COMPRA',
        compraItemId: renglon.compraItemId,
        cantidad: renglon.unidades,
        restante: renglon.unidades,
        costoUnitario: renglon.costoUnitario,
      },
    });
    await acomodarTandas(tx, { ...producto, stock, costo });
  }
}

/**
 * Saca del stock lo que había traído una compra que se anula, como si no
 * hubiera entrado: el stock baja todo (aunque ya se haya vendido parte, y
 * puede quedar en negativo), su tanda queda en cero y el promedio se
 * recalcula al revés. Las ventas ya hechas conservan su costo (regla 6).
 * Si el costo del producto seguía siendo el de esta compra, vuelve al que
 * tenía antes de ella.
 *
 * Si el producto cambió de medida después de la compra, no hay nada que
 * sacar: lo que había traído ya salió del stock con ese cambio.
 */
export async function sacarPorAnulacionDeCompra(
  tx: Prisma.TransactionClient,
  datos: { comercioId: number; compraId: number; usuarioId: number },
): Promise<void> {
  const renglones = await tx.compraItem.findMany({
    where: { compraId: datos.compraId },
    orderBy: [{ productoId: 'asc' }, { id: 'asc' }],
    select: {
      id: true,
      productoId: true,
      medida: true,
      unidades: true,
      costoUnitario: true,
      costoAnterior: true,
      tanda: { select: { id: true } },
    },
  });
  for (const renglon of renglones) {
    const producto = await tomarProducto(
      tx,
      datos.comercioId,
      renglon.productoId,
    );
    if (!seMidenIgual(renglon.medida, producto.medida)) continue;
    // Sin contar (cambió de medida y volvió): sigue sin contar.
    const stock =
      producto.stock === null ? null : producto.stock - renglon.unidades;

    // Si el costo sigue siendo el que puso esta compra, vuelve al de antes.
    const costo =
      renglon.costoAnterior !== null &&
      producto.costo?.equals(renglon.costoUnitario.toDecimalPlaces(2))
        ? renglon.costoAnterior
        : producto.costo;

    await tx.producto.update({
      where: { id: renglon.productoId },
      data: {
        stock,
        costo,
        costoPromedio: promedioSinEntrada(
          producto.stock,
          producto.costoPromedio,
          renglon.unidades,
          renglon.costoUnitario,
        ),
      },
    });
    await tx.movimientoStock.create({
      data: {
        comercioId: datos.comercioId,
        productoId: renglon.productoId,
        tipo: 'ANULACION_COMPRA',
        medida: producto.medida,
        cantidad: -renglon.unidades,
        stockResultante: stock,
        compraId: datos.compraId,
        creadoPorId: datos.usuarioId,
      },
    });
    if (renglon.tanda) {
      await tx.tanda.update({
        where: { id: renglon.tanda.id },
        data: { restante: 0, anulada: true },
      });
    }
    await acomodarTandas(tx, { ...producto, stock, costo });
  }
}
