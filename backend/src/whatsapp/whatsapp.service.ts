import { Inject, Injectable, NotFoundException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PrismaService } from '../prisma/prisma.service.js';
import type { TipoMensaje } from '../generated/prisma/enums.js';
import {
  CANAL_WHATSAPP,
  PLANTILLAS,
  type CanalWhatsapp,
} from './canal-whatsapp.js';
import { aNumeroWhatsapp } from './telefono-whatsapp.js';

/** Idioma de las plantillas si el .env no dice otro. */
const IDIOMA_POR_DEFECTO = 'es_AR';

export interface PedidoDeMensaje {
  comercioId: number;
  clienteId: number;
  tipo: TipoMensaje;
  /** Los valores de {{1}}, {{2}}, ... de la plantilla, en orden. */
  parametros: string[];
  /** Quién lo manda; null si lo manda la app sola. */
  enviadoPorId: number | null;
  /** A qué se refiere ("venta:85"), para no repetirlo. */
  referencia?: string;
}

/**
 * Cómo terminó un pedido de mensaje:
 * - ENVIADO: WhatsApp lo aceptó;
 * - FALLIDO: WhatsApp lo rechazó (queda registrado con el motivo);
 * - OMITIDO: ni se intentó, porque el cliente no aceptó avisos o le
 *   falta el teléfono (no se registra).
 */
export type ResultadoMensaje =
  | { estado: 'ENVIADO'; mensajeId: number }
  | { estado: 'FALLIDO'; mensajeId: number; motivo: string }
  | { estado: 'OMITIDO'; motivo: string };

/**
 * Manda mensajes de WhatsApp a los clientes de un comercio, solo si el
 * cliente aceptó recibirlos, y deja registrado cada intento.
 *
 * No sabe cómo se habla con WhatsApp: usa el canal que le da Nest (la API
 * de Meta o el simulado, ver crear-canal.ts).
 */
@Injectable()
export class WhatsappService {
  private readonly idioma: string;

  constructor(
    private readonly prisma: PrismaService,
    @Inject(CANAL_WHATSAPP) private readonly canal: CanalWhatsapp,
    config: ConfigService,
  ) {
    this.idioma =
      config.get<string>('WHATSAPP_IDIOMA')?.trim() || IDIOMA_POR_DEFECTO;
  }

  async enviarACliente(pedido: PedidoDeMensaje): Promise<ResultadoMensaje> {
    const cliente = await this.prisma.cliente.findFirst({
      where: { id: pedido.clienteId, comercioId: pedido.comercioId },
      select: { nombre: true, telefono: true, aceptaWhatsapp: true },
    });
    if (!cliente) throw new NotFoundException('Cliente no encontrado');

    if (!cliente.aceptaWhatsapp) {
      return {
        estado: 'OMITIDO',
        motivo: `${cliente.nombre} no aceptó recibir avisos por WhatsApp.`,
      };
    }
    const telefono = aNumeroWhatsapp(cliente.telefono);
    if (!telefono) {
      return {
        estado: 'OMITIDO',
        motivo: `Falta el teléfono de ${cliente.nombre} con el código de área.`,
      };
    }

    // Afuera de cualquier transacción: esperar a WhatsApp no debe dejar
    // bloqueada la base.
    const resultado = await this.canal.enviarPlantilla({
      para: telefono,
      plantilla: PLANTILLAS[pedido.tipo],
      idioma: this.idioma,
      parametros: pedido.parametros,
    });

    const { id } = await this.prisma.mensajeWhatsapp.create({
      data: {
        comercioId: pedido.comercioId,
        clienteId: pedido.clienteId,
        tipo: pedido.tipo,
        telefono,
        referencia: pedido.referencia ?? null,
        enviadoPorId: pedido.enviadoPorId,
        ...(resultado.ok
          ? { estado: 'ENVIADO', idExterno: resultado.idExterno }
          : { estado: 'FALLIDO', error: resultado.error.slice(0, 300) }),
      },
      select: { id: true },
    });
    return resultado.ok
      ? { estado: 'ENVIADO', mensajeId: id }
      : { estado: 'FALLIDO', mensajeId: id, motivo: resultado.error };
  }
}
