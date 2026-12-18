import { z } from 'zod';
import { Prisma } from '../generated/prisma/client.js';

/**
 * Importes de dinero.
 *
 * En la base son DECIMAL(12,2): hasta 10 dígitos enteros y 2 decimales.
 * En la API viajan como TEXTO con dos decimales ("1200.50"): los números
 * de JavaScript no representan exacto todos los decimales (0.1 + 0.2 da
 * 0.30000000000000004), y con texto nunca se pierde un centavo.
 *
 * Al recibir se acepta número (1200.5) o texto ("1200.50"); siempre se
 * normaliza a texto con dos decimales. Las cuentas se hacen con
 * Prisma.Decimal, nunca con números de JavaScript.
 */

const FORMATO_IMPORTE = /^\d{1,10}(\.\d{1,2})?$/;
const MENSAJE_FORMATO =
  'Ingresá un importe válido: solo números, con punto y hasta dos decimales (ej.: 1500.50)';

/** Pasa un número a texto solo si tiene como máximo dos decimales. */
function numeroATexto(valor: number): string {
  if (Number.isFinite(valor) && Number(valor.toFixed(2)) === valor) {
    return valor.toFixed(2);
  }
  // Con más decimales (1.005), NaN o notación científica no pasa el formato.
  return String(valor);
}

/** Importe (puede ser cero), normalizado a texto con dos decimales. */
export const importeSchema = z
  .union([z.number(), z.string().trim()])
  .transform((valor) =>
    typeof valor === 'number' ? numeroATexto(valor) : valor,
  )
  .pipe(z.string().regex(FORMATO_IMPORTE, MENSAJE_FORMATO))
  .transform((texto) => new Prisma.Decimal(texto).toFixed(2));

/** Importe mayor a cero, normalizado a texto con dos decimales. */
export const importePositivoSchema = importeSchema.refine(
  (texto) => new Prisma.Decimal(texto).greaterThan(0),
  { message: 'El importe debe ser mayor a cero' },
);

/** Mayor importe que entra en una columna DECIMAL(12,2). */
export const IMPORTE_MAXIMO = new Prisma.Decimal('9999999999.99');

/** Formatea un importe de la base para la respuesta: "1200.00". */
export function formatearImporte(valor: Prisma.Decimal): string {
  return valor.toFixed(2);
}

const formatoPesos = new Intl.NumberFormat('es-AR', {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

/**
 * Importe para mostrar dentro de un mensaje: "$15.000,00". Solo para
 * mostrar: las cuentas se hacen siempre con Prisma.Decimal.
 */
export function importeEnPesos(valor: Prisma.Decimal): string {
  return `$${formatoPesos.format(valor.toNumber())}`;
}
