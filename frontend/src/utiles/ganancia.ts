import { aCentavos, pesos } from './formato';

/**
 * Cuánto se gana por unidad: precio de venta − costo, en pesos y como
 * porcentaje del precio. null si no hay costo cargado.
 */
export function gananciaPorUnidad(
  precio: string,
  costo: string | null,
): { importe: number; porcentaje: number } | null {
  if (costo === null) return null;
  const precioCentavos = aCentavos(precio);
  if (precioCentavos <= 0) return null;
  const gananciaCentavos = precioCentavos - aCentavos(costo);
  return {
    importe: gananciaCentavos / 100,
    porcentaje: Math.round((gananciaCentavos / precioCentavos) * 100),
  };
}

/** "Costo $600 · ganás $400 (40%)", o null si no hay costo cargado. */
export function textoGanancia(
  precio: string,
  costo: string | null,
): string | null {
  const ganancia = gananciaPorUnidad(precio, costo);
  if (!ganancia || costo === null) return null;
  const resultado =
    ganancia.importe >= 0
      ? `ganás ${pesos(ganancia.importe)} (${ganancia.porcentaje}%)`
      : `perdés ${pesos(-ganancia.importe)}`;
  return `Costo ${pesos(costo)} · ${resultado}`;
}
