import { randomBytes } from 'node:crypto';
import { z } from 'zod';

/** Un código de dirección bien escrito (si no, 400 sin buscar nada). */
export const idPublicoSchema = z
  .string()
  .regex(/^[0-9a-f]{12}$/, 'El código de la dirección no es válido');

/**
 * Lo que se muestra en las direcciones de clientes y comercios en lugar
 * del id: 12 letras y números al azar (ej.: "7f3a9c2e41b8"). El id es un
 * contador (1, 2, 3...) y dejaría ver cuántos clientes o comercios hay;
 * esto no sigue ningún orden. Que se repita es prácticamente imposible
 * (hay 281 billones de combinaciones), y la base además lo rechazaría.
 */
export function nuevoIdPublico(): string {
  return randomBytes(6).toString('hex');
}
