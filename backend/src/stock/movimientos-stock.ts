import { ConflictException, NotFoundException } from '@nestjs/common';
import type { Prisma } from '../generated/prisma/client.js';
import type { TipoMovimientoStock } from '../generated/prisma/enums.js';

/**
 * El libro de movimientos del stock. Cada cambio de stock de un producto
 * se anota acá, con quién y cuándo (reglas 8 y 9), DENTRO de la misma
 * transacción que lo causa: si la venta se guarda, el stock baja; si
 * algo falla, no pasa ninguna de las dos cosas.
 *
 * (Por eso no se usa el patrón Observer, como con el WhatsApp: el
 * Observer reacciona después, y si fallara, la venta quedaría hecha y el
 * stock sin descontar.)
 */

/** Lo que una venta saca del stock: sus renglones con producto. */
export interface SalidaDeVenta {
  productoId: number | null;
  cantidad: number;
}

/**
 * Suma las cantidades de cada producto (una venta puede tenerlo en dos
 * renglones) y los ordena por id. El orden importa: si dos ventas tocan
 * los mismos productos, los toman en el mismo orden y no se quedan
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
 * Descuenta del stock lo que se llevó una venta. Se deja vender aunque
 * figure sin stock: el número puede quedar en negativo, y la app lo
 * marca para que lo revisen. Si el producto está "sin contar" (stock
 * null), sigue sin contar, pero la salida queda anotada igual.
 */
export async function descontarPorVenta(
  tx: Prisma.TransactionClient,
  datos: {
    comercioId: number;
    ventaId: number;
    usuarioId: number;
    renglones: SalidaDeVenta[];
  },
): Promise<void> {
  for (const { productoId, cantidad } of agruparPorProducto(datos.renglones)) {
    // stock = stock − cantidad en una sola instrucción de la base: dos
    // ventas del mismo producto al mismo tiempo no se pisan.
    const { stock } = await tx.producto.update({
      where: { id: productoId },
      data: { stock: { decrement: cantidad } },
      select: { stock: true },
    });
    await tx.movimientoStock.create({
      data: {
        comercioId: datos.comercioId,
        productoId,
        tipo: 'VENTA',
        cantidad: -cantidad,
        stockResultante: stock,
        ventaId: datos.ventaId,
        creadoPorId: datos.usuarioId,
      },
    });
  }
}

/**
 * Devuelve al stock lo que una venta había sacado, cuando se anula (o se
 * corrige, que anula la original). Devuelve exactamente lo anotado en el
 * libro: una venta de antes de que existiera el stock no anotó nada, y
 * entonces no devuelve nada (el conteo ya la tuvo en cuenta).
 */
export async function devolverPorAnulacion(
  tx: Prisma.TransactionClient,
  ventaId: number,
  usuarioId: number,
): Promise<void> {
  const salidas = await tx.movimientoStock.findMany({
    where: { ventaId, tipo: 'VENTA' },
    orderBy: { productoId: 'asc' },
    select: { comercioId: true, productoId: true, cantidad: true },
  });
  for (const salida of salidas) {
    const vuelve = -salida.cantidad;
    const { stock } = await tx.producto.update({
      where: { id: salida.productoId },
      data: { stock: { increment: vuelve } },
      select: { stock: true },
    });
    await tx.movimientoStock.create({
      data: {
        comercioId: salida.comercioId,
        productoId: salida.productoId,
        tipo: 'ANULACION_VENTA',
        cantidad: vuelve,
        stockResultante: stock,
        ventaId,
        creadoPorId: usuarioId,
      },
    });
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
 * Toma el producto (SELECT ... FOR UPDATE) hasta que termine la
 * transacción: una venta que llegue al mismo tiempo espera, y la
 * diferencia se calcula sobre el stock real. Usar con TX_CON_BLOQUEO.
 */
export async function registrarAjuste(
  tx: Prisma.TransactionClient,
  datos: {
    comercioId: number;
    productoId: number;
    usuarioId: number;
    motivo: MotivoAjuste;
    cantidad: number;
    nota: string | null;
  },
): Promise<{
  antes: number | null;
  despues: number;
  tipo: TipoMovimientoStock;
}> {
  const [producto] = await tx.$queryRaw<
    { stock: number | null; nombre: string }[]
  >`SELECT stock, nombre FROM productos WHERE id = ${datos.productoId} AND comercio_id = ${datos.comercioId} FOR UPDATE`;
  if (!producto) {
    throw new NotFoundException('No existe ese producto en este comercio');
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
        `"${producto.nombre}" todavía no está contado: primero cargá cuántos hay.`,
      );
    }
    despues = antes - datos.cantidad;
    tipo = datos.motivo;
  }

  await tx.producto.update({
    where: { id: datos.productoId },
    data: { stock: despues },
  });
  await tx.movimientoStock.create({
    data: {
      comercioId: datos.comercioId,
      productoId: datos.productoId,
      tipo,
      // En el primer conteo, todo lo contado "entra".
      cantidad: despues - (antes ?? 0),
      stockResultante: despues,
      nota: datos.nota,
      creadoPorId: datos.usuarioId,
    },
  });
  return { antes, despues, tipo };
}
