import { z } from 'zod';
import { codigoVinculacionSchema } from '../clientes/codigo-vinculacion.js';
import type { EstadoOperacion, TipoVenta } from '../generated/prisma/enums.js';
import type { RenglonRespuesta } from '../ventas/ventas.schemas.js';

export const vincularSchema = z.strictObject({
  codigo: codigoVinculacionSchema,
});
export type Vincular = z.infer<typeof vincularSchema>;

/**
 * El código personal del cliente, para que un comercio lo agregue. Los dos
 * campos son null si no tiene uno vigente.
 */
export interface CodigoPersonalRespuesta {
  /** Ej.: "K7M2-QX9P". Sirve una sola vez. */
  codigo: string | null;
  /** Cuándo vence (24 horas después de generarlo). */
  venceEn: Date | null;
}

/** Un comercio donde el usuario es cliente, con cómo está su cuenta. */
export interface ComercioDelCliente {
  /** idPublico: lo que va en la dirección (/mi-cuenta/comercios/...). */
  comercio: { id: number; idPublico: string; nombre: string };
  /** Lo que debe hoy en ese comercio. */
  saldo: string;
  puedeFiar: boolean;
  /** Por qué no puede fiar; null si puede. */
  motivo: string | null;
}

/**
 * Una compra vista por el cliente: sus renglones, sin datos internos del
 * comercio (qué empleado atendió o quién la anuló).
 */
export interface CompraDetalle {
  id: number;
  creadoEn: Date;
  tipo: TipoVenta;
  estado: EstadoOperacion;
  total: string;
  esSaldoInicial: boolean;
  items: RenglonRespuesta[];
  /** Si el comercio la anuló, cuándo (sin el motivo: es interno). */
  anulacion: { anuladaEn: Date } | null;
}
