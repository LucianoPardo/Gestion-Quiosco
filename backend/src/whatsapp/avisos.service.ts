import { ConflictException, Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';
import { buscarClienteDelComercio } from '../clientes/bloqueo-cliente.js';
import { saldoDeCliente } from '../clientes/saldos.js';
import { importeParaMensaje } from './importe-para-mensaje.js';
import { WhatsappService } from './whatsapp.service.js';
import type {
  MensajeWhatsappRespuesta,
  ResultadoAvisoRespuesta,
} from './whatsapp.schemas.js';
import { APAGADA, exigirFuncion } from '../comercios/funciones.js';

/** Cuántos mensajes se muestran en la ficha del cliente. */
const MENSAJES_EN_HISTORIAL = 10;

const CAMPOS_MENSAJE = {
  tipo: true,
  estado: true,
  error: true,
  creadoEn: true,
  enviadoPor: { select: { nombre: true } },
} as const;

/**
 * Los avisos que el comercio le manda al cliente por WhatsApp: arma los
 * datos de cada mensaje (nombre, comercio, importes) y se los pasa a
 * WhatsappService, que revisa si el cliente aceptó y lo manda.
 */
@Injectable()
export class AvisosService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly whatsapp: WhatsappService,
  ) {}

  /**
   * Le avisa al cliente cuánto debe. Si no debe nada, o no aceptó avisos,
   * responde 409 con el motivo y no se manda nada.
   */
  async avisarDeuda(
    comercioId: number,
    clienteId: number,
    usuarioId: number,
  ): Promise<ResultadoAvisoRespuesta> {
    await exigirFuncion(
      this.prisma,
      comercioId,
      'usaWhatsapp',
      APAGADA.whatsapp,
    );
    // 404 si el cliente no es de este comercio.
    const cliente = await buscarClienteDelComercio(
      this.prisma,
      comercioId,
      clienteId,
    );
    const saldo = await saldoDeCliente(this.prisma, comercioId, clienteId);
    if (saldo.lessThanOrEqualTo(0)) {
      throw new ConflictException(
        `${cliente.nombre} no debe nada: no hay deuda que avisar.`,
      );
    }
    const comercio = await this.prisma.comercio.findUniqueOrThrow({
      where: { id: comercioId },
      select: { nombre: true },
    });

    const resultado = await this.whatsapp.enviarACliente({
      comercioId,
      clienteId,
      tipo: 'AVISO_DEUDA',
      parametros: [cliente.nombre, comercio.nombre, importeParaMensaje(saldo)],
      enviadoPorId: usuarioId,
    });
    if (resultado.estado === 'OMITIDO') {
      throw new ConflictException(resultado.motivo);
    }

    const mensaje = await this.prisma.mensajeWhatsapp.findUniqueOrThrow({
      where: { id: resultado.mensajeId },
      select: CAMPOS_MENSAJE,
    });
    return {
      estado: resultado.estado,
      motivo: resultado.estado === 'FALLIDO' ? resultado.motivo : null,
      mensaje: aRespuesta(mensaje),
    };
  }

  /** Los últimos mensajes que se le intentaron mandar, el más nuevo primero. */
  async historial(
    comercioId: number,
    clienteId: number,
  ): Promise<MensajeWhatsappRespuesta[]> {
    await buscarClienteDelComercio(this.prisma, comercioId, clienteId);
    const filas = await this.prisma.mensajeWhatsapp.findMany({
      where: { comercioId, clienteId },
      orderBy: [{ creadoEn: 'desc' }, { id: 'desc' }],
      take: MENSAJES_EN_HISTORIAL,
      select: CAMPOS_MENSAJE,
    });
    return filas.map(aRespuesta);
  }
}

function aRespuesta(fila: {
  tipo: MensajeWhatsappRespuesta['tipo'];
  estado: MensajeWhatsappRespuesta['estado'];
  error: string | null;
  creadoEn: Date;
  enviadoPor: { nombre: string } | null;
}): MensajeWhatsappRespuesta {
  return {
    tipo: fila.tipo,
    estado: fila.estado,
    error: fila.error,
    creadoEn: fila.creadoEn,
    enviadoPor: fila.enviadoPor?.nombre ?? null,
  };
}
