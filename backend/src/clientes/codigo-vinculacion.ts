import { randomInt } from 'node:crypto';
import { z } from 'zod';

/**
 * Código de vinculación: el comercio se lo da al cliente para que vincule
 * su cuenta con su ficha y pueda ver su panel.
 *
 * - 8 caracteres al azar (se muestran como "K7M2-QX9P"), sin los que se
 *   confunden al dictarlos o copiarlos: 0/O, 1/I/L.
 * - Sirve una sola vez y generar uno nuevo invalida el anterior.
 * - Hay 31^8 combinaciones (más de 850 mil millones) y las rutas que lo
 *   reciben tienen límite de intentos: es imposible adivinarlo.
 */

const ALFABETO = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
const LARGO = 8;

/** Genera un código nuevo, tal como se guarda en la base: "K7M2QX9P". */
export function generarCodigo(): string {
  let codigo = '';
  for (let i = 0; i < LARGO; i++) {
    codigo += ALFABETO[randomInt(ALFABETO.length)];
  }
  return codigo;
}

/** "K7M2QX9P" → "K7M2-QX9P", más fácil de leer y dictar. */
export function mostrarCodigo(codigo: string): string {
  return `${codigo.slice(0, 4)}-${codigo.slice(4)}`;
}

/**
 * Código que escribe el cliente. Acepta minúsculas, espacios y guiones
 * ("k7m2-qx9p") y lo normaliza a como está guardado ("K7M2QX9P").
 */
export const codigoVinculacionSchema = z
  .string()
  .transform((texto) => texto.toUpperCase().replace(/[\s-]/g, ''))
  .pipe(
    z
      .string()
      .length(LARGO, 'El código tiene 8 caracteres (ej.: K7M2-QX9P)')
      .regex(/^[A-Z0-9]+$/, 'El código solo tiene letras y números'),
  )
  .meta({ example: 'K7M2-QX9P' });
