import {
  BadRequestException,
  ConflictException,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '../generated/prisma/client.js';
import type { Medida } from '../generated/prisma/enums.js';
import { IMPORTE_MAXIMO, importeEnPesos } from '../comun/dinero.js';
import {
  esPorPeso,
  GRAMOS_MAXIMOS,
  gramosPorImporte,
  importeDe,
  textoPeso,
} from '../comun/medida.js';
import type { ItemVenta } from './ventas.schemas.js';

/** Renglón listo para guardar, con el precio del momento (regla 6). */
export interface RenglonNuevo {
  productoId: number | null;
  descripcion: string;
  medida: Medida;
  /** De cada unidad, o del kilo si va por peso. */
  precioUnitario: Prisma.Decimal;
  /**
   * El costo del producto en este momento, para la ganancia (como el
   * precio, queda fijo). null o ausente: renglón libre o sin costo cargado.
   * Al guardar la venta se reemplaza por el del método del comercio (PEPS
   * o promedio): ver descontarPorVenta en src/stock/movimientos-stock.ts.
   */
  costoUnitario?: Prisma.Decimal | null;
  /** Unidades, o gramos si va por peso. */
  cantidad: number;
  subtotal: Prisma.Decimal;
}

/**
 * Renglón con el precio ya resuelto, antes de calcular el subtotal. Si ya
 * lo trae (el importe que marcó la balanza), vale ese.
 */
export type RenglonConPrecio = Omit<RenglonNuevo, 'subtotal'> & {
  subtotal?: Prisma.Decimal;
};

/** Calcula el subtotal de cada renglón y el total, con decimales exactos. */
export function calcularTotales(renglones: RenglonConPrecio[]): {
  renglones: RenglonNuevo[];
  total: Prisma.Decimal;
} {
  let total = new Prisma.Decimal(0);
  const conSubtotal = renglones.map((renglon) => {
    const subtotal =
      renglon.subtotal ??
      importeDe(
        renglon.precioUnitario,
        renglon.cantidad,
        renglon.medida,
      ).toDecimalPlaces(2);
    total = total.plus(subtotal);
    return { ...renglon, subtotal };
  });
  return { renglones: conSubtotal, total };
}

/** Lo que se escribe después de pesar algo: al menos uno de los dos. */
export interface Pesada {
  importe?: string;
  gramos?: number;
}

/**
 * Cuánto se lleva (en gramos) y cuánto se cobra de algo que va por peso. Lo
 * normal es que llegue el importe de la balanza, y de ahí salen los gramos;
 * si llegan los gramos, sale el importe. Con los dos (al corregir una venta,
 * para no cambiarle el peso) valen tal cual. El precio es el del kilo.
 */
export function pesar(
  producto: { nombre: string; precio: Prisma.Decimal },
  { importe, gramos }: Pesada,
): { cantidad: number; subtotal: Prisma.Decimal } {
  if (importe === undefined) {
    const cantidad = gramos!;
    return {
      cantidad,
      subtotal: importeDe(producto.precio, cantidad, 'KILO').toDecimalPlaces(2),
    };
  }
  const subtotal = new Prisma.Decimal(importe);
  const cantidad = gramos ?? gramosPorImporte(subtotal, producto.precio);
  if (cantidad > GRAMOS_MAXIMOS) {
    throw new BadRequestException(
      `${importeEnPesos(subtotal)} de "${producto.nombre}" serían ${textoPeso(cantidad)}: revisá el importe.`,
    );
  }
  return { cantidad, subtotal };
}

/**
 * Convierte los renglones del pedido en renglones para guardar: de cada
 * producto (que llega por su código) toma el nombre y el precio actuales
 * de la base. El producto tiene que ser de este comercio y estar activo.
 *
 * `acordados` son los precios de un pedido que se está entregando (por id
 * de producto): valen esos, aunque la lista haya cambiado o el producto se
 * haya dado de baja después de que el cliente lo encargó.
 */
export async function armarRenglones(
  db: Prisma.TransactionClient,
  comercioId: number,
  items: ItemVenta[],
  acordados: ReadonlyMap<number, Prisma.Decimal> = new Map(),
): Promise<{ renglones: RenglonNuevo[]; total: Prisma.Decimal }> {
  const codigos = [
    ...new Set(
      items.flatMap((item) => ('productoId' in item ? [item.productoId] : [])),
    ),
  ];
  const productos =
    codigos.length === 0
      ? []
      : await db.producto.findMany({
          where: { comercioId, idPublico: { in: codigos } },
          select: {
            id: true,
            idPublico: true,
            nombre: true,
            medida: true,
            precio: true,
            costo: true,
            activo: true,
          },
        });
  const porCodigo = new Map(
    productos.map((producto) => [producto.idPublico, producto]),
  );

  const conPrecio = items.map((item): RenglonConPrecio => {
    if (!('productoId' in item)) {
      return {
        productoId: null,
        descripcion: item.descripcion,
        medida: 'UNIDAD',
        precioUnitario: new Prisma.Decimal(item.precioUnitario),
        cantidad: item.cantidad,
      };
    }
    const producto = porCodigo.get(item.productoId);
    if (!producto) {
      throw new NotFoundException(
        `No existe el producto ${item.productoId} en este comercio`,
      );
    }
    const acordado = acordados.get(producto.id);
    if (!producto.activo && acordado === undefined) {
      throw new ConflictException(
        `El producto "${producto.nombre}" está dado de baja`,
      );
    }
    const renglon = {
      productoId: producto.id,
      descripcion: producto.nombre,
      medida: producto.medida,
      precioUnitario: acordado ?? producto.precio,
      costoUnitario: producto.costo,
    };
    if (!('cantidad' in item)) {
      if (!esPorPeso(producto.medida)) throw cambioDeMedida(producto.nombre);
      const precio = renglon.precioUnitario;
      return {
        ...renglon,
        ...pesar({ nombre: producto.nombre, precio }, item),
      };
    }
    if (esPorPeso(producto.medida)) throw cambioDeMedida(producto.nombre);
    return { ...renglon, cantidad: item.cantidad };
  });

  const resultado = calcularTotales(conPrecio);
  exigirTotalPosible(resultado.total);
  return resultado;
}

/** 400 si el total no entra en la base: es un error de tipeo. */
export function exigirTotalPosible(total: Prisma.Decimal): void {
  if (total.gt(IMPORTE_MAXIMO)) {
    throw new BadRequestException('El total supera el máximo permitido');
  }
}

/**
 * Llegó una cantidad de algo que va por peso, o un importe de algo que va
 * por unidad: lo cambiaron en la lista mientras se armaba la venta.
 */
export function cambioDeMedida(nombre: string): ConflictException {
  return new ConflictException(
    `Cambió cómo se vende "${nombre}" (por unidad o por peso): sacalo y volvé a agregarlo.`,
  );
}

/**
 * "Alfajor triple x2, Pan 740 g, Varios": los renglones de una venta en
 * una línea.
 */
export function describirRenglones(
  items: Array<{ descripcion: string; cantidad: number; medida: Medida }>,
): string {
  return items
    .map((item) => {
      if (esPorPeso(item.medida)) {
        return `${item.descripcion} ${textoPeso(item.cantidad)}`;
      }
      return item.cantidad > 1
        ? `${item.descripcion} x${item.cantidad}`
        : item.descripcion;
    })
    .join(', ');
}
