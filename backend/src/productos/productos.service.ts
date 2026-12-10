import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';
import { diferencias, registrarAuditoria } from '../comun/auditoria.js';
import type { FiltroListado } from '../comun/esquemas.js';
import type {
  CrearProducto,
  ModificarProducto,
  ProductoRespuesta,
} from './productos.schemas.js';
import { nuevoIdPublico } from '../comun/id-publico.js';
import { TX_CON_BLOQUEO } from '../clientes/bloqueo-cliente.js';
import { registrarAjuste } from '../stock/movimientos-stock.js';
import {
  aRespuestaProducto as aRespuesta,
  CAMPOS_PRODUCTO,
} from './respuesta-producto.js';

/**
 * Lista de precios del comercio, con el stock de cada producto. Los
 * productos no se borran: se dan de baja, porque las ventas viejas los
 * referencian. El stock no se cambia acá (salvo el de un producto
 * nuevo): lo mueven las ventas y los ajustes, que quedan en el libro de
 * movimientos (src/stock/).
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
          costoPromedio: datos.costo,
          // Queda "sin contar" (null) hasta que se cuente.
          stockMinimo: datos.stockMinimo,
          creadoPorId: usuarioId,
        },
        select: CAMPOS_PRODUCTO,
      });
      if (datos.stock !== undefined) {
        // Lo que había al cargarlo es su primer conteo: queda en el libro
        // y es su primera tanda.
        await registrarAjuste(tx, {
          comercioId,
          productoId: fila.id,
          usuarioId,
          motivo: 'CONTEO',
          cantidad: datos.stock,
          nota: null,
        });
      }
      const producto = aRespuesta({ ...fila, stock: datos.stock ?? null });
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
          stock: producto.stock,
          stockMinimo: producto.stockMinimo,
        },
      });
      return producto;
    }, TX_CON_BLOQUEO);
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
          stockMinimo: actual.stockMinimo,
        },
        datos,
      );
      if (!cambios) return actual;

      // Un costo cargado a mano también es el promedio, mientras el
      // producto no tenga compras (con compras, el promedio sale de ellas).
      const conPromedio =
        cambios.despues.costo !== undefined &&
        (await tx.compraItem.count({
          where: { productoId, compra: { estado: 'ACTIVA' } },
        })) === 0;
      const actualizada = await tx.producto.update({
        where: { id: productoId },
        data: {
          ...cambios.despues,
          ...(conPromedio ? { costoPromedio: cambios.despues.costo } : {}),
        },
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
