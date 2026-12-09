import { z } from 'zod';
import { idPublicoSchema } from '../comun/id-publico.js';
import { importePositivoSchema } from '../comun/dinero.js';
import { textoOpcionalSchema } from '../comun/esquemas.js';
import {
  filtroFechasSchema,
  MENSAJE_RANGO_INVALIDO,
  rangoValido,
} from '../comun/fechas.js';
import { paginacionSchema } from '../comun/paginacion.js';
import type {
  AnulacionRespuesta,
  ClienteResumen,
  PersonaResumen,
} from '../comun/respuestas.js';
import type { EstadoOperacion, MedioPago } from '../generated/prisma/enums.js';

export const medioPagoSchema = z.enum([
  'EFECTIVO',
  'TRANSFERENCIA',
  'TARJETA',
  'OTRO',
]);

/**
 * Pago parcial o total (regla 7). Se aplica a la deuda general del
 * cliente y no puede superarla (no se admite saldo a favor).
 */
export const registrarPagoSchema = z.strictObject({
  monto: importePositivoSchema.meta({ example: '5000.00' }),
  medio: medioPagoSchema
    .default('EFECTIVO')
    .meta({ description: 'Sin indicar: EFECTIVO', example: 'EFECTIVO' }),
  nota: textoOpcionalSchema(255)
    .optional()
    .meta({ example: 'El resto lo paga el viernes' }),
});
export type RegistrarPago = z.infer<typeof registrarPagoSchema>;

/** Búsqueda de pagos: igual que la de ventas. */
export const filtroPagosSchema = z
  .object({
    ...filtroFechasSchema,
    clienteId: idPublicoSchema
      .optional()
      .meta({ description: 'Código del cliente: solo sus pagos' }),
    medio: medioPagoSchema.optional(),
    estado: z
      .enum(['ACTIVA', 'ANULADA'])
      .optional()
      .meta({ description: 'Sin indicar, trae activos y anulados' }),
    ...paginacionSchema,
  })
  .refine(rangoValido, MENSAJE_RANGO_INVALIDO);
export type FiltroPagos = z.infer<typeof filtroPagosSchema>;

export interface PagoRespuesta {
  /** Código del pago (12 letras y números): el que usa la API. */
  id: string;
  /** Número del pago dentro del comercio (#1, #2...): el que se muestra. */
  numero: number;
  creadoEn: Date;
  cliente: ClienteResumen;
  monto: string;
  medio: MedioPago;
  nota: string | null;
  estado: EstadoOperacion;
  cobradoPor: PersonaResumen;
  anulacion: AnulacionRespuesta | null;
}

/** Respuesta al registrar un pago: incluye cuánto sigue debiendo. */
export interface PagoRegistrado extends PagoRespuesta {
  saldoRestante: string;
}

/** Respuesta al anular un pago: incluye cuánto debe ahora. */
export interface PagoAnulado extends PagoRespuesta {
  saldoCliente: string;
}
