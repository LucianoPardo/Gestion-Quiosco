import { z } from 'zod';
import { Prisma } from '../generated/prisma/client.js';
import type { Medida } from '../generated/prisma/enums.js';

/**
 * Cómo se vende cada producto: por unidad (un alfajor) o por peso (el pan).
 *
 * Por peso:
 *  - Las cantidades se guardan en GRAMOS, siempre enteros: 740, y no 0,74
 *    kilos. Con enteros no hay redondeos raros al sumar.
 *  - El precio y el costo son SIEMPRE por kilo. CIEN_GRAMOS es lo mismo
 *    que KILO para las cuentas: solo cambia cómo se muestra el precio
 *    ("$1.200 los 100 g", como en la fiambrería).
 */
export const medidaSchema = z.enum(['UNIDAD', 'KILO', 'CIEN_GRAMOS']).meta({
  description:
    'Cómo se vende. UNIDAD: precio y costo de cada uno. KILO o CIEN_GRAMOS: se pesa; precio y costo van SIEMPRE por kilo (CIEN_GRAMOS solo cambia cómo se muestra el precio).',
  example: 'UNIDAD',
});

export const GRAMOS_POR_KILO = 1000;

/** Lo más que puede pesar un renglón: 100 kilos. Más es un error de tipeo. */
export const GRAMOS_MAXIMOS = 100_000;

/** Lo más que puede haber de un producto, o entrar en una compra. */
export const UNIDADES_DE_STOCK_MAXIMAS = 99_999;
/** Lo mismo, si va por peso: 10.000 kilos. */
export const GRAMOS_DE_STOCK_MAXIMOS = 10_000_000;

export function esPorPeso(medida: Medida): boolean {
  return medida !== 'UNIDAD';
}

/** Si las cantidades de las dos se pueden comparar: las dos, o ninguna, en gramos. */
export function seMidenIgual(a: Medida, b: Medida): boolean {
  return esPorPeso(a) === esPorPeso(b);
}

/**
 * Qué decir si una cantidad es más de lo que puede haber de un producto, o
 * null si está bien. El máximo depende de cómo se mide: 100.000 unidades es
 * un error de tipeo; 100.000 gramos son 100 kilos.
 */
export function excesoDeStock(cantidad: number, medida: Medida): string | null {
  if (esPorPeso(medida)) {
    return cantidad > GRAMOS_DE_STOCK_MAXIMOS
      ? 'Como máximo 10.000 kilos'
      : null;
  }
  return cantidad > UNIDADES_DE_STOCK_MAXIMAS
    ? 'Como máximo 99.999 unidades'
    : null;
}

/**
 * Cuánto vale una cantidad, con todos los decimales: 3 unidades a $500 son
 * $1.500; 740 gramos a $2.500 el kilo son $1.850. Sirve igual para el
 * precio y para el costo.
 */
export function importeDe(
  precio: Prisma.Decimal,
  cantidad: number,
  medida: Medida,
): Prisma.Decimal {
  const importe = precio.times(cantidad);
  return esPorPeso(medida) ? importe.dividedBy(GRAMOS_POR_KILO) : importe;
}

/**
 * La cuenta al revés de la balanza: cuántos gramos son si se cobró eso.
 * $1.850 a $2.500 el kilo son 740 g. Por lo menos 1: algo se llevó.
 */
export function gramosPorImporte(
  importe: Prisma.Decimal,
  precioPorKilo: Prisma.Decimal,
): number {
  const gramos = importe
    .times(GRAMOS_POR_KILO)
    .dividedBy(precioPorKilo)
    .toDecimalPlaces(0)
    .toNumber();
  return Math.max(gramos, 1);
}

const formatoKilos = new Intl.NumberFormat('es-AR', {
  maximumFractionDigits: 3,
});

/** "1 unidad", "6 unidades" o "1,25 kg". */
export function textoCantidad(cantidad: number, medida: Medida): string {
  if (esPorPeso(medida)) return textoPeso(cantidad);
  return `${cantidad} ${cantidad === 1 ? 'unidad' : 'unidades'}`;
}

/** "740 g", "1 kg", "1,25 kg". */
export function textoPeso(gramos: number): string {
  return Math.abs(gramos) < GRAMOS_POR_KILO
    ? `${gramos} g`
    : `${formatoKilos.format(gramos / GRAMOS_POR_KILO)} kg`;
}
