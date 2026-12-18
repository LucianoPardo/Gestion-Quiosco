import { Prisma } from '../../generated/prisma/client.js';
import { importeDe } from '../../comun/medida.js';
import type {
  DatosDelStock,
  DatosDeSalida,
  MetodoDeCosto,
} from './metodo-de-costo.js';

/**
 * Promedio ponderado: todas las unidades cuestan lo mismo, el promedio de
 * lo que se pagó por las que hay. Con 10 a $500 y 10 a $700, cada una
 * cuesta $600, salga de la tanda que salga. Lo que hay vale las unidades
 * por el promedio: 14 a $600 valen $8.400.
 */
export const COSTO_PROMEDIO: MetodoDeCosto = {
  costoDeSalida({ costo, costoPromedio }: DatosDeSalida) {
    const unitario = costoPromedio ?? costo;
    return unitario === null ? null : unitario.toDecimalPlaces(2);
  },

  valorDelStock({ medida, stock, costo, costoPromedio }: DatosDelStock) {
    const unidades = Math.max(stock ?? 0, 0);
    const unitario = costoPromedio ?? costo;
    if (unitario === null) {
      return { valor: new Prisma.Decimal(0), unidadesSinCosto: unidades };
    }
    return {
      valor: importeDe(unitario, unidades, medida),
      unidadesSinCosto: 0,
    };
  },
};

/** El promedio se guarda con 4 decimales (ver Producto.costoPromedio). */
const DECIMALES_PROMEDIO = 4;

/**
 * El promedio después de que entra mercadería:
 *
 *   (lo que había × su promedio + lo que entra × su costo) / el total
 *
 * Tenías 5 a $500 y entran 10 a $700: (5 × 500 + 10 × 700) / 15 = $633,33.
 * Por peso es igual, con gramos y el costo del kilo: lo que importa es
 * cuánto pesa cada parte en el total.
 * El stock negativo o sin contar cuenta como 0 (no había nada que pesar).
 */
export function promedioConEntrada(
  stockAntes: number | null,
  promedioAntes: Prisma.Decimal | null,
  unidades: number,
  costoUnitario: Prisma.Decimal,
): Prisma.Decimal {
  const habia = Math.max(stockAntes ?? 0, 0);
  if (habia === 0 || promedioAntes === null) return costoUnitario;
  return promedioAntes
    .times(habia)
    .plus(costoUnitario.times(unidades))
    .dividedBy(habia + unidades)
    .toDecimalPlaces(DECIMALES_PROMEDIO);
}

/**
 * El promedio cuando se anula una compra: la cuenta al revés, como si esa
 * mercadería no hubiera entrado. Si ya no queda nada, o la cuenta no da
 * (se vendió parte de lo que traía), el promedio queda como estaba.
 */
export function promedioSinEntrada(
  stockAntes: number | null,
  promedioAntes: Prisma.Decimal | null,
  unidades: number,
  costoUnitario: Prisma.Decimal,
): Prisma.Decimal | null {
  const habia = Math.max(stockAntes ?? 0, 0);
  const quedan = habia - unidades;
  if (promedioAntes === null || quedan <= 0) return promedioAntes;
  const valor = promedioAntes.times(habia).minus(costoUnitario.times(unidades));
  if (valor.lessThanOrEqualTo(0)) return promedioAntes;
  return valor.dividedBy(quedan).toDecimalPlaces(DECIMALES_PROMEDIO);
}
