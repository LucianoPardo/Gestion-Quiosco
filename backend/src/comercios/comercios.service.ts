import { ConflictException, Injectable } from '@nestjs/common';
import type { Prisma } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { diferencias, registrarAuditoria } from '../comun/auditoria.js';
import { bloquearComercio } from '../comun/bloqueo-comercio.js';
import { TX_CON_BLOQUEO } from '../clientes/bloqueo-cliente.js';
import type {
  ComercioRespuesta,
  ImpedimentosRespuesta,
  ModificarComercio,
} from './comercios.schemas.js';
import { buscarImpedimentos, funcionesDespues } from './funciones.js';

const CAMPOS_COMERCIO = {
  idPublico: true,
  nombre: true,
  direccion: true,
  metodoCosto: true,
  recibePedidos: true,
  usaFiado: true,
  usaStock: true,
  usaCosto: true,
  usaWhatsapp: true,
  vendePorPeso: true,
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

  /** Lo que hoy impide apagar el fiado o la venta por peso. */
  impedimentos(comercioId: number): Promise<ImpedimentosRespuesta> {
    return this.prisma.$transaction((tx) => buscarImpedimentos(tx, comercioId));
  }

  /**
   * Cambia los datos del comercio o las funciones que usa. El fiado no se
   * apaga si alguien debe plata, ni la venta por peso si quedan productos
   * por kilo (409). El comercio queda bloqueado mientras tanto: una venta
   * fiada que llega justo en ese momento espera, y después ve el fiado
   * apagado.
   */
  modificar(
    comercioId: number,
    usuarioId: number,
    datos: ModificarComercio,
  ): Promise<ComercioRespuesta> {
    return this.prisma.$transaction(async (tx) => {
      await bloquearComercio(tx, comercioId);
      const actual = await tx.comercio.findUniqueOrThrow({
        where: { id: comercioId },
        select: CAMPOS_COMERCIO,
      });
      const { nombre, direccion, metodoCosto, ...funcionesPedidas } = datos;
      const funciones = funcionesDespues(actual, funcionesPedidas);
      const apaga = (clave: 'usaFiado' | 'vendePorPeso') =>
        actual[clave] && !funciones[clave];
      if (apaga('usaFiado') || apaga('vendePorPeso')) {
        const impedimentos = await buscarImpedimentos(tx, comercioId);
        const motivo =
          (apaga('usaFiado') && impedimentos.usaFiado) ||
          (apaga('vendePorPeso') && impedimentos.vendePorPeso);
        if (motivo) throw new ConflictException(motivo);
      }

      const cambios = diferencias(
        {
          nombre: actual.nombre,
          direccion: actual.direccion,
          metodoCosto: actual.metodoCosto,
          recibePedidos: actual.recibePedidos,
          usaFiado: actual.usaFiado,
          usaStock: actual.usaStock,
          usaCosto: actual.usaCosto,
          usaWhatsapp: actual.usaWhatsapp,
          vendePorPeso: actual.vendePorPeso,
        },
        { nombre, direccion, metodoCosto, ...funciones },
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
    }, TX_CON_BLOQUEO);
  }
}
