import {
  Global,
  Injectable,
  Logger,
  Module,
  type OnApplicationShutdown,
} from '@nestjs/common';
import type { TipoVenta } from '../generated/prisma/enums.js';

/**
 * PATRÓN OBSERVER (de comportamiento)
 *
 * Cuando pasa algo importante (se registró una venta, un pago), el que lo
 * hizo lo anuncia acá, sin saber quién está escuchando. Los interesados se
 * suscriben y reaccionan cada uno a su manera: hoy, WhatsApp le manda el
 * comprobante al cliente; mañana se podría sumar otro suscriptor (un
 * correo, una estadística) sin tocar ni una línea de ventas o pagos.
 *
 * Como la campanita de suscripción de un canal: el canal sube el video y
 * no sabe a quiénes les llega el aviso; cada suscriptor lo recibe y hace
 * lo que quiera con él.
 *
 * - Sujeto (el que anuncia): esta clase, Eventos. VentasService y
 *   PagosService llaman a emitir().
 * - Observadores (los suscriptos): por ejemplo, ComprobantesWhatsapp
 *   (src/whatsapp/comprobantes-whatsapp.ts), que llama a suscribir().
 *
 * Se anuncia DESPUÉS de guardar (la venta ya existe), y cada suscriptor
 * trabaja aparte: si uno tarda o falla, la venta no se entera y no se
 * deshace. El error queda en el registro del servidor.
 */
@Injectable()
export class Eventos implements OnApplicationShutdown {
  private readonly suscriptores = new Map<NombreEvento, Suscriptor[]>();
  /** Lo que los suscriptores todavía están haciendo. */
  private readonly enCurso = new Set<Promise<void>>();
  private readonly logger = new Logger('Eventos');

  /** Anotarse para enterarse cada vez que pasa `nombre`. */
  suscribir<K extends NombreEvento>(
    nombre: K,
    suscriptor: (evento: EventosDelNegocio[K]) => unknown,
  ): void {
    const lista = this.suscriptores.get(nombre) ?? [];
    lista.push(suscriptor as Suscriptor);
    this.suscriptores.set(nombre, lista);
  }

  /** Avisarles a todos los suscriptos que pasó `nombre`. No espera. */
  emitir<K extends NombreEvento>(
    nombre: K,
    evento: EventosDelNegocio[K],
  ): void {
    for (const suscriptor of this.suscriptores.get(nombre) ?? []) {
      const tarea: Promise<void> = Promise.resolve()
        .then(() => suscriptor(evento))
        .then(
          () => undefined,
          (error: unknown) => {
            this.logger.error(
              `Falló un suscriptor de "${nombre}"`,
              error instanceof Error ? error.stack : String(error),
            );
          },
        )
        .finally(() => this.enCurso.delete(tarea));
      this.enCurso.add(tarea);
    }
  }

  /** Espera a que los suscriptores terminen lo que están haciendo. */
  async terminarPendientes(): Promise<void> {
    while (this.enCurso.size > 0) {
      await Promise.all(this.enCurso);
    }
  }

  /** Al apagar el servidor, se espera a que terminen (por ejemplo, un envío). */
  onApplicationShutdown(): Promise<void> {
    return this.terminarPendientes();
  }
}

/** Lo que se puede anunciar, y qué datos lleva cada anuncio. */
export interface EventosDelNegocio {
  /** Se registró una venta (ya guardada). */
  'venta.registrada': {
    comercioId: number;
    ventaId: number;
    numero: number | null;
    tipo: TipoVenta;
    /** null = consumidor final. */
    clienteId: number | null;
    /** Con dos decimales: "2400.00". */
    total: string;
  };
  /** Se registró un pago (ya guardado). */
  'pago.registrado': {
    comercioId: number;
    pagoId: number;
    numero: number;
    clienteId: number;
    monto: string;
    /** Lo que sigue debiendo después del pago. */
    saldoRestante: string;
  };
}

export type NombreEvento = keyof EventosDelNegocio;
type Suscriptor = (evento: unknown) => unknown;

/** Global: cualquier módulo puede anunciar o suscribirse sin importarlo. */
@Global()
@Module({ providers: [Eventos], exports: [Eventos] })
export class EventosModule {}
