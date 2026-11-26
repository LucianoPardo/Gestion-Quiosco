import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';
import { diferencias, registrarAuditoria } from '../comun/auditoria.js';
import type {
  ComercioRespuesta,
  ModificarComercio,
} from './comercios.schemas.js';

const CAMPOS_COMERCIO = {
  id: true,
  nombre: true,
  direccion: true,
  creadoEn: true,
} as const;

@Injectable()
export class ComerciosService {
  constructor(private readonly prisma: PrismaService) {}

  /** El permiso ya verificó que el comercio existe y está activo. */
  obtener(comercioId: number): Promise<ComercioRespuesta> {
    return this.prisma.comercio.findUniqueOrThrow({
      where: { id: comercioId },
      select: CAMPOS_COMERCIO,
    });
  }

  modificar(
    comercioId: number,
    usuarioId: number,
    datos: ModificarComercio,
  ): Promise<ComercioRespuesta> {
    return this.prisma.$transaction(async (tx) => {
      const actual = await tx.comercio.findUniqueOrThrow({
        where: { id: comercioId },
        select: CAMPOS_COMERCIO,
      });
      const cambios = diferencias(
        { nombre: actual.nombre, direccion: actual.direccion },
        datos,
      );
      if (!cambios) return actual;

      const actualizado = await tx.comercio.update({
        where: { id: comercioId },
        data: cambios.despues,
        select: CAMPOS_COMERCIO,
      });
      await registrarAuditoria(tx, {
        comercioId,
        usuarioId,
        accion: 'COMERCIO_MODIFICADO',
        entidad: 'comercio',
        entidadId: comercioId,
        ...cambios,
      });
      return actualizado;
    });
  }
}
