import {
  Injectable,
  Logger,
  type OnApplicationBootstrap,
  type OnApplicationShutdown,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PrismaService } from '../prisma/prisma.service.js';
import { leerCredito } from '../credito/estado-credito.js';
import { APAGADA, exigirFuncion } from '../comercios/funciones.js';
import {
  diaParaMensaje,
  hoyEnArgentina,
  inicioDelDia,
} from '../comun/fechas.js';
import { importeParaMensaje } from './importe-para-mensaje.js';
import { WhatsappService } from './whatsapp.service.js';

/** Desde qué hora (de Argentina) salen los recordatorios. */
const HORA_DE_LOS_RECORDATORIOS = 10;
/** Cada cuánto se revisa si hay que mandar alguno. */
const CADA_CUANTO_MS = 60 * 60 * 1000;
/** La primera revisión, un rato después de arrancar el servidor. */
const PRIMERA_REVISION_MS = 60 * 1000;
const UN_DIA_MS = 24 * 60 * 60 * 1000;

const formatoHora = new Intl.DateTimeFormat('es-AR', {
  timeZone: 'America/Argentina/Buenos_Aires',
  hour: 'numeric',
  hourCycle: 'h23',
});

/** Cómo terminó una revisión de los plazos. */
export interface ResumenRecordatorios {
  /** Clientes con un plazo por vencer (hoy o mañana) sin recordar todavía. */
  porRecordar: number;
  enviados: number;
  /** WhatsApp los rechazó (quedan registrados, con el motivo). */
  fallidos: number;
}

/**
 * Recordatorio del plazo de pago: el día antes de que venza (o el mismo
 * día, si ese día la compu estaba apagada), le avisa al cliente cuánto le
 * falta pagar y hasta cuándo. Solo a quien aceptó avisos por WhatsApp.
 *
 * Se revisa cada hora mientras el servidor está prendido, y salen desde
 * las 10 de la mañana. Cada plazo se intenta una sola vez por día, así no
 * se repite aunque se revise de nuevo.
 */
@Injectable()
export class RecordatoriosPlazo
  implements OnApplicationBootstrap, OnApplicationShutdown
{
  private readonly logger = new Logger('Recordatorios');
  private temporizadores: NodeJS.Timeout[] = [];

  constructor(
    private readonly prisma: PrismaService,
    private readonly whatsapp: WhatsappService,
    private readonly config: ConfigService,
  ) {}

  onApplicationBootstrap(): void {
    // En las pruebas automáticas no corre solo: se llama a mano.
    if (this.config.get<string>('NODE_ENV') === 'test') return;

    const revisarSinFallar = () => {
      this.revisar().catch((error: unknown) => {
        this.logger.error(
          'Falló la revisión de los plazos',
          error instanceof Error ? error.stack : String(error),
        );
      });
    };
    const primera = setTimeout(revisarSinFallar, PRIMERA_REVISION_MS);
    const siguientes = setInterval(revisarSinFallar, CADA_CUANTO_MS);
    // No hacen falta para que el servidor siga andando.
    primera.unref();
    siguientes.unref();
    this.temporizadores = [primera, siguientes];
    this.logger.log(
      `Plazos por vencer: se revisan cada hora (los avisos salen desde las ${HORA_DE_LOS_RECORDATORIOS}).`,
    );
  }

  onApplicationShutdown(): void {
    for (const temporizador of this.temporizadores) clearTimeout(temporizador);
  }

  /**
   * Manda los recordatorios que correspondan. `aunqueNoSeaLaHora` sirve
   * para mandarlos a mano (el dueño, desde Configuración).
   */
  async revisar(
    opciones: {
      comercioId?: number;
      ahora?: Date;
      aunqueNoSeaLaHora?: boolean;
      enviadoPorId?: number | null;
    } = {},
  ): Promise<ResumenRecordatorios> {
    // A mano, desde un comercio que apagó los avisos: 409.
    if (opciones.comercioId !== undefined) {
      await exigirFuncion(
        this.prisma,
        opciones.comercioId,
        'usaWhatsapp',
        APAGADA.whatsapp,
      );
    }
    const ahora = opciones.ahora ?? new Date();
    const resumen: ResumenRecordatorios = {
      porRecordar: 0,
      enviados: 0,
      fallidos: 0,
    };
    if (
      !opciones.aunqueNoSeaLaHora &&
      Number(formatoHora.format(ahora)) < HORA_DE_LOS_RECORDATORIOS
    ) {
      return resumen;
    }

    const hoy = hoyEnArgentina(ahora);
    const manana = hoyEnArgentina(new Date(ahora.getTime() + UN_DIA_MS));
    const clientes = await this.prisma.cliente.findMany({
      where: {
        aceptaWhatsapp: true,
        // Solo en los comercios que usan los avisos (y con eso, el fiado).
        comercio: { usaWhatsapp: true },
        ...(opciones.comercioId !== undefined && {
          comercioId: opciones.comercioId,
        }),
      },
      select: {
        id: true,
        comercioId: true,
        nombre: true,
        comercio: { select: { nombre: true } },
      },
    });

    for (const cliente of clientes) {
      const { evaluacion } = await leerCredito(
        this.prisma,
        cliente.comercioId,
        cliente.id,
      );
      const plazo = evaluacion.plazo;
      // Solo los plazos que vencen hoy o mañana y que todavía falta pagar.
      if (
        !plazo ||
        plazo.estado !== 'EN_CURSO' ||
        plazo.falta.lessThanOrEqualTo(0) ||
        (plazo.fecha !== hoy && plazo.fecha !== manana)
      ) {
        continue;
      }
      const referencia = `plazo:${plazo.fecha}`;
      const yaSeIntentoHoy = await this.prisma.mensajeWhatsapp.findFirst({
        where: {
          clienteId: cliente.id,
          tipo: 'RECORDATORIO_PLAZO',
          referencia,
          creadoEn: { gte: inicioDelDia(hoy) },
        },
        select: { id: true },
      });
      if (yaSeIntentoHoy) continue;

      resumen.porRecordar += 1;
      const resultado = await this.whatsapp.enviarACliente({
        comercioId: cliente.comercioId,
        clienteId: cliente.id,
        tipo: 'RECORDATORIO_PLAZO',
        parametros: [
          cliente.nombre,
          cliente.comercio.nombre,
          diaParaMensaje(plazo.fecha),
          importeParaMensaje(plazo.falta),
        ],
        enviadoPorId: opciones.enviadoPorId ?? null,
        referencia,
      });
      if (resultado.estado === 'ENVIADO') resumen.enviados += 1;
      if (resultado.estado === 'FALLIDO') resumen.fallidos += 1;
    }
    if (resumen.porRecordar > 0) {
      this.logger.log(
        `Recordatorios de plazo: ${resumen.enviados} enviados, ${resumen.fallidos} no salieron.`,
      );
    }
    return resumen;
  }
}
