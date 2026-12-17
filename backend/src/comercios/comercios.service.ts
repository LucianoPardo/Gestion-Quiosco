import { Injectable } from '@nestjs/common';
import type { Prisma } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { diferencias, registrarAuditoria } from '../comun/auditoria.js';
import type {
  ComercioRespuesta,
  ModificarComercio,
} from './comercios.schemas.js';

const CAMPOS_COMERCIO = {
  idPublico: true,
  nombre: true,
  direccion: true,
  metodoCosto: true,
  recibePedidos: true,
  creadoEn: true,
} as const;

type FilaComercio = Prisma.ComercioGetPayload<{
  select: typeof CAMPOS_COMERCIO;
}>;

/** Hacia afuera, el id del comercio es su código (no el de la base). */
function aRespuesta({ idPublico, ...resto }: FilaComercio): ComercioRespuesta {
  return { id: idPublico, ...resto };
}

@Injectable()
export class ComerciosService {
  constructor(private readonly prisma: PrismaService) {}

  /** El permiso ya verificó que el comercio existe y está activo. */
  async obtener(comercioId: number): Promise<ComercioRespuesta> {
    return aRespuesta(
      await this.prisma.comercio.findUniqueOrThrow({
        where: { id: comercioId },
        select: CAMPOS_COMERCIO,
      }),
    );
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
        {
          nombre: actual.nombre,
          direccion: actual.direccion,
          metodoCosto: actual.metodoCosto,
          recibePedidos: actual.recibePedidos,
        },
        datos,
      );
      if (!cambios) return aRespuesta(actual);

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
      return aRespuesta(actualizado);
    });
  }
}
