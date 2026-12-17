import type { Medida } from '../api/tipos';
import { aCentavos, deCentavos, pesos } from './formato';
import { precioParaLaApi, precioQueSeVe, textoCosto } from './medida';

/**
 * Cuánto se gana por unidad: precio de venta − costo, en pesos y como
 * porcentaje sobre el costo (lo que se le suma al costo: con costo $800 y
 * precio $1.200, se gana $400, el 50%). null si no hay costo cargado.
 */
export function gananciaPorUnidad(
  precio: string,
  costo: string | null,
): { importe: number; porcentaje: number } | null {
  if (costo === null) return null;
  const costoCentavos = aCentavos(costo);
  if (costoCentavos <= 0) return null;
  const gananciaCentavos = aCentavos(precio) - costoCentavos;
  return {
    importe: gananciaCentavos / 100,
    porcentaje: Math.round((gananciaCentavos / costoCentavos) * 100),
  };
}

/**
 * "Costo $800 · ganás $400 (50% sobre el costo)", o null sin costo. Por
 * peso, los dos son por kilo: "Costo $1.500 el kilo · ganás $1.000 (…)".
 */
export function textoGanancia(
  precio: string,
  costo: string | null,
  medida: Medida = 'UNIDAD',
): string | null {
  const ganancia = gananciaPorUnidad(precio, costo);
  if (!ganancia || costo === null) return null;
  const resultado =
    ganancia.importe >= 0
      ? `ganás ${pesos(ganancia.importe)} (${ganancia.porcentaje}% sobre el costo)`
      : `perdés ${pesos(-ganancia.importe)}`;
  return `Costo ${textoCosto(costo, medida)} · ${resultado}`;
}

/**
 * El precio de venta que sale de sumarle un porcentaje al costo,
 * redondeado para arriba a los $10 (para no cobrar $1.036,35).
 * Costo "735.00" + 40% = $1.029 → "1030.00".
 *
 * Si se vende cada 100 g, lo que queda redondo es ese precio, que es el que
 * se ve (el que se devuelve es siempre por kilo).
 */
export function precioConRecargo(
  costo: string,
  porcentaje: number,
  medida: Medida = 'UNIDAD',
): string {
  const centavos =
    (aCentavos(precioQueSeVe(costo, medida)) * (100 + porcentaje)) / 100;
  // $10 = 1000 centavos.
  return precioParaLaApi(deCentavos(Math.ceil(centavos / 1000) * 1000), medida);
}
