import { NotFoundException } from '@nestjs/common';
import type { Prisma } from '../generated/prisma/client.js';
import type { Medida } from '../generated/prisma/enums.js';

/**
 * Las tandas de mercadería de cada producto: lo que entró junto y al
 * mismo costo (un renglón de una compra, lo que se contó al empezar...).
 * Las salidas sacan siempre de la tanda más vieja (PEPS), con cualquier
 * método de costo: así se sabe qué queda de cada compra y cuánto tarda
 * en venderse.
 *
 * Las cantidades van en la medida del producto: unidades, o gramos si se
 * vende por peso (y entonces el costo de la tanda es el del kilo). Todas
 * las tandas abiertas de un producto se miden igual: si cambia de medida,
 * las que tenía se cierran.
 *
 * La regla que se mantiene: lo que queda en las tandas de un producto
 * suma su stock (o 0, si el stock está en negativo o sin contar).
 * acomodarTandas() la vuelve a cumplir al final de cada operación.
 */

/** Una tanda con unidades para sacar. */
export interface TandaDisponible {
  id: number;
  restante: number;
  costoUnitario: Prisma.Decimal | null;
}

/** Cuántas unidades se sacaron de una tanda, y a qué costo. */
export interface Consumo {
  tandaId: number;
  cantidad: number;
  costoUnitario: Prisma.Decimal | null;
}

/**
 * Qué sacar de cada tanda para llevarse `cantidad` unidades, empezando
 * por la primera de la lista (la más vieja). Si no alcanzan, saca todo lo
 * que hay: el resto sale "sin tanda" (el stock queda en negativo).
 */
export function planDeSalida(
  tandas: TandaDisponible[],
  cantidad: number,
): Consumo[] {
  const consumos: Consumo[] = [];
  let falta = cantidad;
  for (const tanda of tandas) {
    if (falta <= 0) break;
    if (tanda.restante <= 0) continue;
    const saca = Math.min(tanda.restante, falta);
    consumos.push({
      tandaId: tanda.id,
      cantidad: saca,
      costoUnitario: tanda.costoUnitario,
    });
    falta -= saca;
  }
  return consumos;
}

/** Lo que hace falta saber de un producto para mover su stock. */
export interface ProductoTomado {
  id: number;
  comercioId: number;
  nombre: string;
  medida: Medida;
  stock: number | null;
  costo: Prisma.Decimal | null;
  costoPromedio: Prisma.Decimal | null;
}

/**
 * Toma el producto (SELECT ... FOR UPDATE) hasta que termine la
 * transacción y lo lee. Si otra operación quiere mover el mismo producto
 * al mismo tiempo, espera: las tandas y el stock se leen y se cambian sin
 * pisarse. Usar dentro de una transacción con TX_CON_BLOQUEO (así, después
 * de esperar, se lee lo que la otra acaba de guardar).
 */
export async function tomarProducto(
  tx: Prisma.TransactionClient,
  comercioId: number,
  productoId: number,
): Promise<ProductoTomado> {
  const bloqueado = await tx.$queryRaw<
    { id: number }[]
  >`SELECT id FROM productos WHERE id = ${productoId} AND comercio_id = ${comercioId} FOR UPDATE`;
  if (bloqueado.length === 0) {
    throw new NotFoundException('No existe ese producto en este comercio');
  }
  return tx.producto.findUniqueOrThrow({
    where: { id: productoId },
    select: {
      id: true,
      comercioId: true,
      nombre: true,
      medida: true,
      stock: true,
      costo: true,
      costoPromedio: true,
    },
  });
}

/** Las tandas con algo para sacar, de la más vieja a la más nueva. */
function tandasDisponibles(
  tx: Prisma.TransactionClient,
  productoId: number,
): Promise<TandaDisponible[]> {
  return tx.tanda.findMany({
    where: { productoId, anulada: false, restante: { gt: 0 } },
    orderBy: [{ creadoEn: 'asc' }, { id: 'asc' }],
    select: { id: true, restante: true, costoUnitario: true },
  });
}

async function descontarDeTandas(
  tx: Prisma.TransactionClient,
  consumos: Consumo[],
): Promise<void> {
  for (const consumo of consumos) {
    await tx.tanda.update({
      where: { id: consumo.tandaId },
      data: { restante: { decrement: consumo.cantidad } },
    });
  }
}

/**
 * Saca `cantidad` unidades de las tandas, de la más vieja a la más nueva,
 * y anota de cuáles salieron (para devolverlas si se anula la venta).
 * Devuelve los consumos, con el costo de cada tanda.
 */
export async function sacarDeTandas(
  tx: Prisma.TransactionClient,
  productoId: number,
  cantidad: number,
  movimientoId: number,
): Promise<Consumo[]> {
  const consumos = planDeSalida(
    await tandasDisponibles(tx, productoId),
    cantidad,
  );
  await descontarDeTandas(tx, consumos);
  if (consumos.length > 0) {
    await tx.consumoTanda.createMany({
      data: consumos.map((consumo) => ({
        tandaId: consumo.tandaId,
        movimientoId,
        cantidad: consumo.cantidad,
      })),
    });
  }
  return consumos;
}

/**
 * Deja las tandas sumando el stock. Hace falta cuando el stock cambia sin
 * pasar por una tanda conocida:
 *  - Entra una compra con el stock en negativo (se vendió de más): la
 *    compra primero "tapa" lo vendido de más, y se descuenta de las tandas.
 *  - Se anula una compra de la que ya se había vendido algo: lo vendido
 *    sale de las otras tandas.
 *  - Se anula una venta de antes de las tandas: lo que vuelve queda en una
 *    tanda de "acomodo", al costo del producto.
 */
export async function acomodarTandas(
  tx: Prisma.TransactionClient,
  producto: Pick<ProductoTomado, 'id' | 'comercioId' | 'costo'> & {
    stock: number | null;
  },
): Promise<void> {
  if (producto.stock === null) return;
  const objetivo = Math.max(producto.stock, 0);
  const { _sum } = await tx.tanda.aggregate({
    where: { productoId: producto.id, anulada: false },
    _sum: { restante: true },
  });
  const suma = _sum.restante ?? 0;
  if (suma > objetivo) {
    await descontarDeTandas(
      tx,
      planDeSalida(await tandasDisponibles(tx, producto.id), suma - objetivo),
    );
  } else if (suma < objetivo) {
    await tx.tanda.create({
      data: {
        comercioId: producto.comercioId,
        productoId: producto.id,
        origen: 'AJUSTE',
        cantidad: objetivo - suma,
        restante: objetivo - suma,
        costoUnitario: producto.costo,
      },
    });
  }
}
