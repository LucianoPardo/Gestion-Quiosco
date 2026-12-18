import { z } from 'zod';
import {
  GRAMOS_DE_STOCK_MAXIMOS,
  GRAMOS_MAXIMOS,
  UNIDADES_DE_STOCK_MAXIMAS,
} from './medida.js';

/**
 * Piezas de validación que se repiten en varios módulos.
 */

/** Mayor id que admite una columna INT de MySQL. */
const ID_MAXIMO = 2_147_483_647;

/** Id numérico de la URL (llega como texto: "/clientes/12"). */
export const idSchema = z.coerce
  .number({ error: 'El id debe ser un número' })
  .int('El id debe ser un número entero')
  .positive('El id debe ser mayor a cero')
  .max(ID_MAXIMO, 'El id no es válido');

/** Texto obligatorio, sin espacios sobrantes a los costados. */
export function textoSchema(minimo: number, maximo: number) {
  return z.string().trim().min(minimo).max(maximo);
}

/**
 * Texto opcional que se puede borrar: "" o null lo dejan vacío (null en
 * la base). Se combina con .optional() para que omitirlo no cambie nada.
 */
export function textoOpcionalSchema(maximo: number) {
  return z
    .string()
    .trim()
    .max(maximo)
    .transform((texto) => (texto === '' ? null : texto))
    .nullable();
}

/**
 * Motivo de una anulación o corrección (regla 8). Es obligatorio: queda
 * en el historial y en la auditoría.
 */
export const motivoSchema = z
  .string()
  .trim()
  .min(3, 'Escribí el motivo (al menos 3 caracteres)')
  .max(255, 'El motivo puede tener hasta 255 caracteres')
  .meta({ example: 'Se cargó dos veces' });

/** Cuerpo de las rutas de anulación. */
export const anularSchema = z.strictObject({ motivo: motivoSchema });
export type Anular = z.infer<typeof anularSchema>;

/** Filtros comunes de los listados: búsqueda por nombre e inactivos. */
export const filtroListadoSchema = z.object({
  buscar: z.string().trim().max(120).optional().meta({
    description:
      'Parte del nombre a buscar (sin distinguir mayúsculas ni tildes)',
  }),
  // Los parámetros de la URL son texto: stringbool convierte "true"/"false".
  incluirInactivos: z
    .stringbool()
    .default(false)
    .meta({ description: 'true para incluir también los dados de baja' }),
});
export type FiltroListado = z.infer<typeof filtroListadoSchema>;

/**
 * Para los PATCH: exige que el cuerpo traiga al menos un campo.
 * Se usa con .refine(tieneAlgunCampo, MENSAJE_SIN_CAMBIOS).
 */
export function tieneAlgunCampo(datos: Record<string, unknown>): boolean {
  return Object.values(datos).some((valor) => valor !== undefined);
}
export const MENSAJE_SIN_CAMBIOS = {
  message: 'Enviá al menos un campo para modificar',
};

/**
 * Unidades de mercadería (stock, mínimo para avisar, conteos): un número
 * entero, sin negativos. Las ventas se cargan en unidades enteras también.
 */
export const unidadesSchema = z
  .number()
  .int('Tiene que ser un número entero de unidades')
  .min(0, 'No puede ser negativo')
  .max(UNIDADES_DE_STOCK_MAXIMAS, 'Como máximo 99.999 unidades');

/** Lo que pesó algo en la balanza, para cobrarlo. */
export const gramosPesadosSchema = z
  .number()
  .int('El peso va en gramos enteros')
  .min(1, 'El peso mínimo es 1 gramo')
  .max(GRAMOS_MAXIMOS, 'El peso máximo es 100 kilos');

/** Lo mismo que unidadesSchema, de lo que se vende por peso: gramos enteros. */
export const gramosDeStockSchema = z
  .number()
  .int('El peso va en gramos enteros')
  .min(0, 'No puede ser negativo')
  .max(GRAMOS_DE_STOCK_MAXIMOS, 'Como máximo 10.000 kilos');
