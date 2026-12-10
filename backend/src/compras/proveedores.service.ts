import { Injectable, NotFoundException } from '@nestjs/common';
import type { Prisma } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { diferencias, registrarAuditoria } from '../comun/auditoria.js';
import type { FiltroListado } from '../comun/esquemas.js';
import { nuevoIdPublico } from '../comun/id-publico.js';
import type {
  CrearProveedor,
  ModificarProveedor,
  ProveedorRespuesta,
} from './proveedores.schemas.js';

const CAMPOS_PROVEEDOR = {
  id: true,
  idPublico: true,
  nombre: true,
  telefono: true,
  nota: true,
  activo: true,
} as const;

type FilaProveedor = Prisma.ProveedorGetPayload<{
  select: typeof CAMPOS_PROVEEDOR;
}>;

/** Hacia afuera, el id del proveedor es su código. */
function aRespuesta({
  idPublico,
  id: _id,
  ...resto
}: FilaProveedor): ProveedorRespuesta {
  return { id: idPublico, ...resto };
}

/**
 * A quién le compra el comercio. No se borran: se dan de baja, porque
 * sus compras los nombran.
 */
@Injectable()
export class ProveedoresService {
  constructor(private readonly prisma: PrismaService) {}

  async listar(
    comercioId: number,
    filtro: FiltroListado,
  ): Promise<ProveedorRespuesta[]> {
    const filas = await this.prisma.proveedor.findMany({
      where: {
        comercioId,
        ...(filtro.incluirInactivos ? {} : { activo: true }),
        ...(filtro.buscar ? { nombre: { contains: filtro.buscar } } : {}),
      },
      orderBy: [{ nombre: 'asc' }, { id: 'asc' }],
      select: CAMPOS_PROVEEDOR,
    });
    return filas.map(aRespuesta);
  }

  crear(
    comercioId: number,
    usuarioId: number,
    datos: CrearProveedor,
  ): Promise<ProveedorRespuesta> {
    return this.prisma.$transaction(async (tx) => {
      const fila = await tx.proveedor.create({
        data: {
          idPublico: nuevoIdPublico(),
          comercioId,
          nombre: datos.nombre,
          telefono: datos.telefono ?? null,
          nota: datos.nota ?? null,
          creadoPorId: usuarioId,
        },
        select: CAMPOS_PROVEEDOR,
      });
      await registrarAuditoria(tx, {
        comercioId,
        usuarioId,
        accion: 'PROVEEDOR_CREADO',
        entidad: 'proveedor',
        entidadId: fila.id,
        despues: {
          nombre: fila.nombre,
          telefono: fila.telefono,
          nota: fila.nota,
        },
      });
      return aRespuesta(fila);
    });
  }

  /** Cambia sus datos, o lo da de baja / lo reactiva. */
  modificar(
    comercioId: number,
    proveedorId: number,
    usuarioId: number,
    datos: ModificarProveedor,
  ): Promise<ProveedorRespuesta> {
    return this.prisma.$transaction(async (tx) => {
      const fila = await tx.proveedor.findFirst({
        where: { id: proveedorId, comercioId },
        select: CAMPOS_PROVEEDOR,
      });
      if (!fila) {
        throw new NotFoundException('No existe ese proveedor en este comercio');
      }
      const cambios = diferencias(
        {
          nombre: fila.nombre,
          telefono: fila.telefono,
          nota: fila.nota,
          activo: fila.activo,
        },
        datos,
      );
      if (!cambios) return aRespuesta(fila);

      const actualizado = await tx.proveedor.update({
        where: { id: proveedorId },
        data: cambios.despues,
        select: CAMPOS_PROVEEDOR,
      });
      await registrarAuditoria(tx, {
        comercioId,
        usuarioId,
        accion: 'PROVEEDOR_MODIFICADO',
        entidad: 'proveedor',
        entidadId: proveedorId,
        ...cambios,
      });
      return aRespuesta(actualizado);
    });
  }
}
