import { Prisma } from '../generated/prisma/client.js';

/** Un renglón de venta, con lo necesario para la ganancia. */
export interface RenglonParaGanancia {
  precioUnitario: Prisma.Decimal;
  /** null: renglón libre o producto sin costo cargado. */
  costoUnitario: Prisma.Decimal | null;
  cantidad: number;
}

/**
 * Ganancia de unos renglones: (precio de venta − costo) × cantidad, como
 * la calcula un contador. Los renglones sin costo no se pueden calcular:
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
    total = total.plus(
      renglon.precioUnitario
        .minus(renglon.costoUnitario)
        .times(renglon.cantidad),
    );
  }
  return { total, renglonesSinCosto };
}
