import {
  BadRequestException,
  ConflictException,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '../generated/prisma/client.js';
import type { Medida } from '../generated/prisma/enums.js';
import { esPorPeso } from '../comun/medida.js';
import {
  armarRenglones,
  cambioDeMedida,
  exigirTotalPosible,
  pesar,
  type Pesada,
} from '../ventas/renglones.js';
import type { ItemPedido, ItemPorPiezas } from './pedidos.schemas.js';

/**
 * Los renglones de un pedido: cómo se arman cuando el cliente pide y qué
 * pasa con ellos cuando el comercio pesa.
 *
 * Son los de una venta (armarRenglones) más una forma nueva: "5 bollitos"
 * de pan. Se sabe cuántos quiere pero no cuánto pesan, así que el renglón
 * queda sin importe hasta que pasa por la balanza. Como en la verdulería:
 * pedís "tres manzanas" y el precio te lo dicen después de pesarlas.
 */

/** Renglón listo para guardar, con el precio que vio el cliente. */
export interface RenglonDePedido {
  productoId: number;
  descripcion: string;
  medida: Medida;
  precioUnitario: Prisma.Decimal;
  /** Unidades o gramos; null si pidió piezas. */
  cantidad: number | null;
  piezas: number | null;
  /** null si pidió piezas. */
  subtotal: Prisma.Decimal | null;
}

/**
 * Arma los renglones con el nombre y el precio de la lista. El total suma
 * lo que tiene importe: lo pedido por piezas se suma al pesarlo.
 */
export async function armarRenglonesDePedido(
  tx: Prisma.TransactionClient,
  comercioId: number,
  items: ItemPedido[],
): Promise<{ renglones: RenglonDePedido[]; total: Prisma.Decimal }> {
  const { renglones: conImporte, total } = await armarRenglones(
    tx,
    comercioId,
    items.filter((item) => !esPorPiezas(item)),
  );
  const porPiezas = await armarPorPiezas(
    tx,
    comercioId,
    items.filter(esPorPiezas),
  );
  // Vuelven al orden en que los eligió el cliente.
  let deImporte = 0;
  let dePiezas = 0;
  const renglones = items.map((item): RenglonDePedido => {
    if (esPorPiezas(item)) return porPiezas[dePiezas++];
    const renglon = conImporte[deImporte++];
    return {
      productoId: renglon.productoId!,
      descripcion: renglon.descripcion,
      medida: renglon.medida,
      precioUnitario: renglon.precioUnitario,
      cantidad: renglon.cantidad,
      piezas: null,
      subtotal: renglon.subtotal,
    };
  });
  return { renglones, total };
}

function esPorPiezas(item: ItemPedido): item is ItemPorPiezas {
  return 'piezas' in item;
}

async function armarPorPiezas(
  tx: Prisma.TransactionClient,
  comercioId: number,
  items: ItemPorPiezas[],
): Promise<RenglonDePedido[]> {
  if (items.length === 0) return [];
  const productos = await tx.producto.findMany({
    where: {
      comercioId,
      idPublico: { in: items.map((item) => item.productoId) },
    },
    select: {
      id: true,
      idPublico: true,
      nombre: true,
      medida: true,
      precio: true,
      activo: true,
    },
  });
  const porCodigo = new Map(productos.map((p) => [p.idPublico, p]));
  return items.map((item) => {
    const producto = porCodigo.get(item.productoId);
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
    if (!esPorPeso(producto.medida)) throw cambioDeMedida(producto.nombre);
    if (!producto.precio.equals(item.precioVisto)) throw cambioElPrecio();
    return {
      productoId: producto.id,
      descripcion: producto.nombre,
      medida: producto.medida,
      precioUnitario: producto.precio,
      cantidad: null,
      piezas: item.piezas,
      subtotal: null,
    };
  });
}

/** Nadie encarga algo a un precio que no vio. */
export function cambioElPrecio(): ConflictException {
  return new ConflictException(
    'Cambió el precio de algún producto mientras armabas el pedido. Revisá el total y mandalo de nuevo.',
  );
}

/** Un renglón ya guardado, para pesarlo. */
export interface RenglonParaPesar {
  id: number;
  /** El código del producto. */
  codigo: string;
  descripcion: string;
  medida: Medida;
  precioUnitario: Prisma.Decimal;
  subtotal: Prisma.Decimal | null;
}

/**
 * Pasa por la balanza todo lo que va por peso de un pedido. Devuelve qué
 * guardar en cada renglón y el total, que desde ahora es el de verdad. El
 * precio es el del pedido, aunque la lista haya cambiado.
 *
 * Tienen que estar todos: "listo" es que ya se sabe cuánto hay que pagar.
 */
export function pesarRenglones(
  renglones: RenglonParaPesar[],
  pesadas: Array<Pesada & { productoId: string }>,
): {
  pesados: Array<{
    id: number;
    gramosPesados: number;
    subtotal: Prisma.Decimal;
  }>;
  total: Prisma.Decimal;
} {
  const porProducto = new Map(pesadas.map((p) => [p.productoId, p]));
  let total = new Prisma.Decimal(0);
  const pesados = [];
  for (const renglon of renglones) {
    const pesada = porProducto.get(renglon.codigo);
    if (!esPorPeso(renglon.medida)) {
      if (pesada) {
        throw new BadRequestException(
          `"${renglon.descripcion}" no se vende por peso`,
        );
      }
      total = total.plus(renglon.subtotal ?? 0);
      continue;
    }
    if (!pesada) {
      throw new BadRequestException(
        `Falta pesar "${renglon.descripcion}" para marcarlo como listo`,
      );
    }
    const { cantidad, subtotal } = pesar(
      { nombre: renglon.descripcion, precio: renglon.precioUnitario },
      pesada,
    );
    total = total.plus(subtotal);
    pesados.push({ id: renglon.id, gramosPesados: cantidad, subtotal });
    porProducto.delete(renglon.codigo);
  }
  if (porProducto.size > 0) {
    throw new BadRequestException('Se pesó algo que no está en el pedido');
  }
  exigirTotalPosible(total);
  return { pesados, total };
}
