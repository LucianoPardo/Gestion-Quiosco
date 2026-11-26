import { z } from 'zod';
import { importePositivoSchema } from '../comun/dinero.js';
import { fechaSchema } from '../comun/fechas.js';
import type { EstadoPlazo } from './evaluar-credito.js';

/**
 * Condición de crédito completa. Reemplaza a la vigente: lo que no se
 * mande queda "sin límite" o "sin plazo". La anterior queda en el
 * historial.
 */
export const fijarCreditoSchema = z.strictObject({
  habilitado: z
    .boolean()
    .meta({ description: 'true = puede comprar fiado', example: true }),
  limiteMonto: importePositivoSchema.nullable().optional().meta({
    description: 'Deuda máxima permitida. null u omitido = sin límite.',
    example: '50000.00',
  }),
  plazo: z
    .strictObject({
      fecha: fechaSchema.meta({
        description: 'Último día para pagar (ese día todavía está a tiempo)',
        example: '2026-12-15',
      }),
      monto: importePositivoSchema.meta({
        description: 'Cuánto tiene que pagar hasta esa fecha',
        example: '20000.00',
      }),
    })
    .nullable()
    .optional()
    .meta({
      description:
        'Si vence sin completar el pago, no puede fiar hasta completarlo. null u omitido = sin plazo.',
    }),
});
export type FijarCredito = z.infer<typeof fijarCreditoSchema>;

/** Crédito de un cliente y si hoy puede comprar fiado. */
export interface CreditoRespuesta {
  habilitado: boolean;
  /** Deuda máxima; null = sin límite. */
  limiteMonto: string | null;
  plazo: {
    fecha: string;
    monto: string;
    /** Pagado desde que se fijó el plazo. */
    pagado: string;
    falta: string;
    estado: EstadoPlazo;
  } | null;
  /** Lo que debe hoy. */
  saldo: string;
  /** Cuánto más puede fiar hoy; null = sin límite. */
  disponible: string | null;
  puedeFiar: boolean;
  /** Por qué no puede fiar; null si puede. */
  motivo: string | null;
  /** Cuándo fijó el dueño esta condición; null si nunca la fijó. */
  fijadoEn: Date | null;
}
