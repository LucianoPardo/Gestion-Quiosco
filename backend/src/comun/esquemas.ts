import { z } from 'zod';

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
