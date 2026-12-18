import type { Prisma } from '../generated/prisma/client.js';
import { formatearImporte } from '../comun/dinero.js';
import type { ProductoRespuesta } from './productos.schemas.js';

/**
 * Lo que se lee de un producto para armar la respuesta. Lo comparten
 * productos y stock (un ajuste de stock devuelve el producto como queda).
 */
export const CAMPOS_PRODUCTO = {
  id: true,
  idPublico: true,
  nombre: true,
  medida: true,
  precio: true,
  costo: true,
  stock: true,
  stockMinimo: true,
  unidadesPorCaja: true,
  activo: true,
} as const;

export type FilaProducto = Prisma.ProductoGetPayload<{
  select: typeof CAMPOS_PRODUCTO;
}>;

export function aRespuestaProducto(fila: FilaProducto): ProductoRespuesta {
  return {
    id: fila.idPublico,
    nombre: fila.nombre,
    medida: fila.medida,
    precio: formatearImporte(fila.precio),
    costo: fila.costo === null ? null : formatearImporte(fila.costo),
    stock: fila.stock,
    stockMinimo: fila.stockMinimo,
    unidadesPorCaja: fila.unidadesPorCaja,
    activo: fila.activo,
  };
}
