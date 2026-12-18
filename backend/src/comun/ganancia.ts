import { Prisma } from '../generated/prisma/client.js';
import type { Medida } from '../generated/prisma/enums.js';
import { importeDe } from './medida.js';

/** Un renglón de venta, con lo necesario para la ganancia. */
export interface RenglonParaGanancia {
  /** Lo que se cobró por el renglón. */
  subtotal: Prisma.Decimal;
  /** De cada unidad o del kilo. null: renglón libre o sin costo cargado. */
  costoUnitario: Prisma.Decimal | null;
  medida: Medida;
  cantidad: number;
}

/**
 * Ganancia de unos renglones: lo que se cobró − lo que costó, como la
 * calcula un contador. Parte de lo cobrado (y no de precio × cantidad)
 * porque por peso vale lo que marcó la balanza. Los renglones sin costo no se pueden calcular:
 * no suman, y se cuentan aparte para avisar que la ganancia es parcial.
 */
export function gananciaDeRenglones(renglones: RenglonParaGanancia[]): {
  total: Prisma.Decimal;
  renglonesSinCosto: number;
} {
  let total = new Prisma.Decimal(0);
  let renglonesSinCosto = 0;
  for (const renglon of renglones) {
    if (renglon.costoUnitario === null) {
      renglonesSinCosto += 1;
      continue;
    }
    total = total
      .plus(renglon.subtotal)
      .minus(
        importeDe(renglon.costoUnitario, renglon.cantidad, renglon.medida),
      );
  }
  return { total, renglonesSinCosto };
}
