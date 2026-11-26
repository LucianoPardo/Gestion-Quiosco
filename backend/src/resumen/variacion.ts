import { Prisma } from '../generated/prisma/client.js';

/**
 * Cuánto cambió un valor respecto del anterior, en porcentaje entero
 * (el "+12%" del dashboard). null si antes era cero: no hay con qué
 * comparar (pasar de $0 a $5.000 no es un porcentaje).
 */
export function variacion(
  actual: Prisma.Decimal,
  anterior: Prisma.Decimal,
): number | null {
  if (anterior.isZero()) return null;
  return actual
    .minus(anterior)
    .dividedBy(anterior)
    .times(100)
    .toDecimalPlaces(0, Prisma.Decimal.ROUND_HALF_UP)
    .toNumber();
}
