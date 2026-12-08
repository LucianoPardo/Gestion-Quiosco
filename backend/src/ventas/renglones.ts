import {
  BadRequestException,
  ConflictException,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '../generated/prisma/client.js';
import { IMPORTE_MAXIMO } from '../comun/dinero.js';
import type { ItemVenta } from './ventas.schemas.js';

/** Renglón listo para guardar, con el precio del momento (regla 6). */
export interface RenglonNuevo {
  productoId: number | null;
  descripcion: string;
  precioUnitario: Prisma.Decimal;
  /**
   * El costo del producto en este momento, para la ganancia (como el
   * precio, queda fijo). null o ausente: renglón libre o sin costo cargado.
   */
  costoUnitario?: Prisma.Decimal | null;
  cantidad: number;
  subtotal: Prisma.Decimal;
}

/** Renglón con el precio ya resuelto, antes de calcular el subtotal. */
export type RenglonConPrecio = Omit<RenglonNuevo, 'subtotal'>;

/** Calcula el subtotal de cada renglón y el total, con decimales exactos. */
export function calcularTotales(renglones: RenglonConPrecio[]): {
  renglones: RenglonNuevo[];
  total: Prisma.Decimal;
} {
  let total = new Prisma.Decimal(0);
  const conSubtotal = renglones.map((renglon) => {
    const subtotal = renglon.precioUnitario.times(renglon.cantidad);
    total = total.plus(subtotal);
    return { ...renglon, subtotal };
  });
  return { renglones: conSubtotal, total };
}

/**
 * Convierte los renglones del pedido en renglones para guardar: de cada
 * producto toma el nombre y el precio actuales de la base. El producto
 * tiene que ser de este comercio y estar activo.
 */
export async function armarRenglones(
  db: Prisma.TransactionClient,
  comercioId: number,
  items: ItemVenta[],
): Promise<{ renglones: RenglonNuevo[]; total: Prisma.Decimal }> {
  const ids = [
    ...new Set(
      items.flatMap((item) => ('productoId' in item ? [item.productoId] : [])),
    ),
  ];
  const productos =
    ids.length === 0
      ? []
      : await db.producto.findMany({
          where: { comercioId, id: { in: ids } },
          select: {
            id: true,
            nombre: true,
            precio: true,
            costo: true,
            activo: true,
          },
        });
  const porId = new Map(productos.map((producto) => [producto.id, producto]));

  const conPrecio = items.map((item): RenglonConPrecio => {
    if (!('productoId' in item)) {
      return {
        productoId: null,
        descripcion: item.descripcion,
        precioUnitario: new Prisma.Decimal(item.precioUnitario),
        cantidad: item.cantidad,
      };
    }
    const producto = porId.get(item.productoId);
    if (!producto) {
      throw new NotFoundException(
        `No existe el producto ${item.productoId} en este comercio`,
      );
    }
    if (!producto.activo) {
      throw new ConflictException(
        `El producto "${producto.nombre}" está dado de baja`,
      );
    }
    return {
      productoId: producto.id,
      descripcion: producto.nombre,
      precioUnitario: producto.precio,
      costoUnitario: producto.costo,
      cantidad: item.cantidad,
    };
  });

  const resultado = calcularTotales(conPrecio);
  if (resultado.total.gt(IMPORTE_MAXIMO)) {
    throw new BadRequestException(
      'El total de la venta supera el máximo permitido',
    );
  }
  return resultado;
}

/** "Alfajor triple x2, Varios": los renglones de una venta en una línea. */
export function describirRenglones(
  items: Array<{ descripcion: string; cantidad: number }>,
): string {
  return items
    .map((item) =>
      item.cantidad > 1
        ? `${item.descripcion} x${item.cantidad}`
        : item.descripcion,
    )
    .join(', ');
}
