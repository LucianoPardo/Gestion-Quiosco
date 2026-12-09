import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';
import type { Prisma } from '../generated/prisma/client.js';
import { diferencias, registrarAuditoria } from '../comun/auditoria.js';
import { formatearImporte } from '../comun/dinero.js';
import type { FiltroListado } from '../comun/esquemas.js';
import type {
  CrearProducto,
  ModificarProducto,
  ProductoRespuesta,
} from './productos.schemas.js';
import { nuevoIdPublico } from '../comun/id-publico.js';

const CAMPOS_PRODUCTO = {
  id: true,
  idPublico: true,
  nombre: true,
  precio: true,
  costo: true,
  activo: true,
} as const;

type FilaProducto = Prisma.ProductoGetPayload<{
  select: typeof CAMPOS_PRODUCTO;
}>;

function aRespuesta(fila: FilaProducto): ProductoRespuesta {
  return {
    id: fila.idPublico,
    nombre: fila.nombre,
    precio: formatearImporte(fila.precio),
    costo: fila.costo === null ? null : formatearImporte(fila.costo),
    activo: fila.activo,
  };
}

/**
 * Lista de precios del comercio (sin stock en esta versión). Los productos
 * no se borran: se dan de baja, porque las ventas viejas los referencian.
 */
@Injectable()
export class ProductosService {
  constructor(private readonly prisma: PrismaService) {}

  async listar(
    comercioId: number,
    filtro: FiltroListado,
  ): Promise<ProductoRespuesta[]> {
    const filas = await this.prisma.producto.findMany({
      where: {
        comercioId,
        ...(filtro.incluirInactivos ? {} : { activo: true }),
        ...(filtro.buscar ? { nombre: { contains: filtro.buscar } } : {}),
      },
      orderBy: [{ nombre: 'asc' }, { id: 'asc' }],
      select: CAMPOS_PRODUCTO,
    });
    return filas.map(aRespuesta);
  }

  crear(
    comercioId: number,
    usuarioId: number,
    datos: CrearProducto,
  ): Promise<ProductoRespuesta> {
    return this.prisma.$transaction(async (tx) => {
      const fila = await tx.producto.create({
        data: {
          idPublico: nuevoIdPublico(),
          comercioId,
          nombre: datos.nombre,
          precio: datos.precio,
          costo: datos.costo,
          creadoPorId: usuarioId,
        },
        select: CAMPOS_PRODUCTO,
      });
      const producto = aRespuesta(fila);
      await registrarAuditoria(tx, {
        comercioId,
        usuarioId,
        accion: 'PRODUCTO_CREADO',
        entidad: 'producto',
        entidadId: fila.id,
        despues: {
          nombre: producto.nombre,
          precio: producto.precio,
          costo: producto.costo,
        },
      });
      return producto;
    });
  }

  /**
   * Modifica nombre o precio, o da de baja / reactiva. Si cambia el
   * precio, la auditoría lo registra como PRODUCTO_PRECIO_MODIFICADO con
   * el precio viejo y el nuevo.
   */
  modificar(
    comercioId: number,
    productoId: number,
    usuarioId: number,
    datos: ModificarProducto,
  ): Promise<ProductoRespuesta> {
    return this.prisma.$transaction(async (tx) => {
      const fila = await tx.producto.findFirst({
        where: { id: productoId, comercioId },
        select: CAMPOS_PRODUCTO,
      });
      if (!fila) {
        throw new NotFoundException('No existe ese producto en este comercio');
      }

      const actual = aRespuesta(fila);
      const cambios = diferencias(
        {
          nombre: actual.nombre,
          precio: actual.precio,
          costo: actual.costo,
          activo: actual.activo,
        },
        datos,
      );
      if (!cambios) return actual;

      const actualizada = await tx.producto.update({
        where: { id: productoId },
        data: cambios.despues,
        select: CAMPOS_PRODUCTO,
      });
      await registrarAuditoria(tx, {
        comercioId,
        usuarioId,
        accion:
          cambios.despues.precio === undefined
            ? 'PRODUCTO_MODIFICADO'
            : 'PRODUCTO_PRECIO_MODIFICADO',
        entidad: 'producto',
        entidadId: productoId,
        ...cambios,
      });
      return aRespuesta(actualizada);
    });
  }
}
