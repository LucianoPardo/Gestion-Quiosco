import { Prisma } from '../../generated/prisma/client.js';
import { importeDe } from '../../comun/medida.js';
import type {
  DatosDelStock,
  DatosDeSalida,
  MetodoDeCosto,
} from './metodo-de-costo.js';

/**
 * PEPS (primero entrado, primero salido): cada unidad cuesta lo que costó
 * su tanda. Si una venta de 5 saca 3 de una tanda de $500 y 2 de una de
 * $700, cada una cuesta (3 × 500 + 2 × 700) / 5 = $580.
 *
 * Lo que no salió de ninguna tanda (un producto sin contar, o vendido de
 * más) y las tandas que no saben su costo usan el costo del producto.
 *
 * Lo que hay vale lo que costó cada tanda que queda: 4 de la tanda de
 * $500 y 10 de la de $700 valen 4 × 500 + 10 × 700 = $9.000.
 */
export const COSTO_PEPS: MetodoDeCosto = {
  costoDeSalida({ cantidad, consumos, costo }: DatosDeSalida) {
    if (cantidad <= 0) return null;
    let total = new Prisma.Decimal(0);
    let deTandas = 0;
    for (const consumo of consumos) {
      const unitario = consumo.costoUnitario ?? costo;
      if (unitario === null) return null;
      total = total.plus(unitario.times(consumo.cantidad));
      deTandas += consumo.cantidad;
    }
    const sinTanda = cantidad - deTandas;
    if (sinTanda > 0) {
      if (costo === null) return null;
      total = total.plus(costo.times(sinTanda));
    }
    return total.dividedBy(cantidad).toDecimalPlaces(2);
  },

  valorDelStock({ medida, tandas, costo }: DatosDelStock) {
    let valor = new Prisma.Decimal(0);
    let unidadesSinCosto = 0;
    for (const tanda of tandas) {
      const unitario = tanda.costoUnitario ?? costo;
      if (unitario === null) unidadesSinCosto += tanda.restante;
      else valor = valor.plus(importeDe(unitario, tanda.restante, medida));
    }
    return { valor, unidadesSinCosto };
  },
};
