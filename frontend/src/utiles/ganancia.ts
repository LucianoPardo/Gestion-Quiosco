import { aCentavos, deCentavos, pesos } from './formato';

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

/** "Costo $800 · ganás $400 (50% sobre el costo)", o null sin costo. */
export function textoGanancia(
  precio: string,
  costo: string | null,
): string | null {
  const ganancia = gananciaPorUnidad(precio, costo);
  if (!ganancia || costo === null) return null;
  const resultado =
    ganancia.importe >= 0
      ? `ganás ${pesos(ganancia.importe)} (${ganancia.porcentaje}% sobre el costo)`
      : `perdés ${pesos(-ganancia.importe)}`;
  return `Costo ${pesos(costo)} · ${resultado}`;
}

/**
 * El precio de venta que sale de sumarle un porcentaje al costo,
 * redondeado para arriba a los $10 (para no cobrar $1.036,35).
 * Costo "735.00" + 40% = $1.029 → "1030.00".
 */
export function precioConRecargo(costo: string, porcentaje: number): string {
  const centavos = (aCentavos(costo) * (100 + porcentaje)) / 100;
  // $10 = 1000 centavos.
  return deCentavos(Math.ceil(centavos / 1000) * 1000);
}
