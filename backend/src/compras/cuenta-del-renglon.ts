import { Prisma } from '../generated/prisma/client.js';
import type { Medida } from '../generated/prisma/enums.js';
import { esPorPeso, GRAMOS_POR_KILO, importeDe } from '../comun/medida.js';

/** Lo que dice la factura de un renglón. */
export interface RenglonDeFactura {
  /** Unidades o gramos si va suelto; si no, cuántas cajas (o bolsas). */
  cantidad: number;
  /** Cuántas unidades (o gramos) trae cada caja; null si va suelto. */
  porCaja: number | null;
  /** De cada unidad, del kilo o de cada caja. */
  costo: Prisma.Decimal;
}

/**
 * Lo que entra al stock con un renglón de la factura, y lo que costó cada
 * unidad (o el kilo, si va por peso):
 *  - "2 cajas de 12 a $6.000" son 24 unidades a $500.
 *  - "3,4 kilos a $9.000 el kilo" son 3.400 gramos a $9.000 el kilo.
 *  - "2 bolsas de 10 kilos a $18.000" son 20.000 gramos a $1.800 el kilo.
 */
export function cuentaDelRenglon(
  { cantidad, porCaja, costo }: RenglonDeFactura,
  medida: Medida,
): {
  unidades: number;
  costoUnitario: Prisma.Decimal;
  subtotal: Prisma.Decimal;
} {
  if (porCaja === null) {
    return {
      unidades: cantidad,
      costoUnitario: costo,
      subtotal: importeDe(costo, cantidad, medida).toDecimalPlaces(2),
    };
  }
  return {
    unidades: cantidad * porCaja,
    costoUnitario: costo
      .times(esPorPeso(medida) ? GRAMOS_POR_KILO : 1)
      .dividedBy(porCaja)
      .toDecimalPlaces(4),
    subtotal: costo.times(cantidad),
  };
}
