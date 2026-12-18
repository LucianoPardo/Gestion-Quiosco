import type { Medida } from '../api/tipos';
import { aCentavos, deCentavos, pesos, unidades } from './formato';

/**
 * Cómo se vende cada producto: por unidad o por peso. Las mismas reglas que
 * el backend (src/comun/medida.ts): por peso, las cantidades van en gramos
 * enteros y el precio y el costo son SIEMPRE por kilo. "Cada 100 g" solo
 * cambia cómo se muestra el precio.
 */

const GRAMOS_POR_KILO = 1000;

/** Espacio que no se corta: la "g" nunca queda sola en otro renglón. */
const JUNTO = '\u00a0';

/** Lo más que puede pesar un renglón (100 kilos), igual que el backend. */
export const GRAMOS_MAXIMOS = 100_000;

/** Lo más que puede haber en stock o entrar en una compra: 10.000 kilos. */
export const GRAMOS_DE_STOCK_MAXIMOS = 10_000_000;

/** Las opciones de "¿Cómo se vende?". */
export const MEDIDAS: Array<[Medida, string]> = [
  ['UNIDAD', 'Por unidad'],
  ['KILO', 'Por kilo'],
  ['CIEN_GRAMOS', 'Cada 100 g'],
];

export function esPorPeso(medida: Medida): boolean {
  return medida !== 'UNIDAD';
}

/** "740 g", "1 kg", "1,25 kg". */
export function textoPeso(gramos: number): string {
  if (Math.abs(gramos) < GRAMOS_POR_KILO) {
    return `${unidades(gramos)}${JUNTO}g`;
  }
  const kilos = Math.abs(gramos / GRAMOS_POR_KILO).toLocaleString('es-AR', {
    maximumFractionDigits: 3,
  });
  return `${gramos < 0 ? '−' : ''}${kilos}${JUNTO}kg`;
}

/** Una cantidad en palabras: "1 unidad", "6 unidades" o "1,25 kg". */
export function textoCantidad(cantidad: number, medida: Medida): string {
  if (esPorPeso(medida)) return textoPeso(cantidad);
  return `${unidades(cantidad)} ${cantidad === 1 ? 'unidad' : 'unidades'}`;
}

/** La misma cantidad para una columna angosta: "6" o "740 g". */
export function cantidadCorta(cantidad: number, medida: Medida): string {
  return esPorPeso(medida) ? textoPeso(cantidad) : unidades(cantidad);
}

/**
 * Una suma de varios productos: "12 unidades", "3,4 kg" o "12 unidades y
 * 3,4 kg". Las unidades y los kilos nunca se suman entre sí.
 */
export function textoCantidades(total: {
  unidades: number;
  gramos: number;
}): string {
  const textos: string[] = [];
  if (total.unidades !== 0 || total.gramos === 0) {
    textos.push(textoCantidad(total.unidades, 'UNIDAD'));
  }
  if (total.gramos !== 0) textos.push(textoPeso(total.gramos));
  return textos.join(' y ');
}

/**
 * El número que ve la gente: igual al de la base, salvo "cada 100 g", que
 * se guarda por kilo ("12000.00" → "1200.00").
 */
export function precioQueSeVe(precio: string, medida: Medida): string {
  return medida === 'CIEN_GRAMOS'
    ? deCentavos(Math.round(aCentavos(precio) / 10))
    : precio;
}

/** Lo contrario: de lo que escribió la gente a lo que espera la API. */
export function precioParaLaApi(precio: string, medida: Medida): string {
  return medida === 'CIEN_GRAMOS' ? deCentavos(aCentavos(precio) * 10) : precio;
}

/** "$1.500", "$2.500 el kilo" o "$1.200 los 100 g". */
export function textoPrecio(precio: string, medida: Medida): string {
  const importe = pesos(precioQueSeVe(precio, medida));
  switch (medida) {
    case 'UNIDAD':
      return importe;
    case 'KILO':
      return `${importe} el kilo`;
    case 'CIEN_GRAMOS':
      return `${importe} los 100${JUNTO}g`;
  }
}

/** Un costo: "$500", o "$9.000 el kilo" (por peso va siempre por kilo). */
export function textoCosto(costo: string, medida: Medida): string {
  return `${pesos(costo)}${esPorPeso(medida) ? ' el kilo' : ''}`;
}

/** Cuántos gramos son si la balanza marcó ese importe (por lo menos 1). */
export function gramosPorImporte(
  importe: string,
  precioPorKilo: string,
): number {
  const gramos = Math.round(
    (aCentavos(importe) * GRAMOS_POR_KILO) / aCentavos(precioPorKilo),
  );
  return Math.max(gramos, 1);
}

/** Cuánto se cobra por esos gramos. */
export function importePorGramos(
  gramos: number,
  precioPorKilo: string,
): string {
  return deCentavos(
    Math.round((aCentavos(precioPorKilo) * gramos) / GRAMOS_POR_KILO),
  );
}

/**
 * Lee un peso como lo muestra la balanza o como lo dice la gente, y lo
 * devuelve en gramos:
 *  - sin coma son gramos: "740", "1.250";
 *  - con coma (o "0.740", o "1.5") son kilos: "0,740", "1,25";
 *  - también vale aclararlo: "740 g", "2 kg".
 * null si no se entiende o es más de 100 kilos.
 */
export function leerGramos(texto: string): number | null {
  // "1.250" no es ambiguo: 1.250 gramos y 1,250 kilos son lo mismo.
  const gramos = leerPeso(texto, (numero) => /[.,]/.test(numero));
  return gramos !== null && gramos >= 1 && gramos <= GRAMOS_MAXIMOS
    ? gramos
    : null;
}

/**
 * Lee un peso grande (el stock, una compra), que se dice en kilos: "20" son
 * 20 kilos y "3,4" son 3.400 gramos. Si se aclara, vale en gramos: "350 g".
 * Puede ser 0 (no queda nada). null si no se entiende o es más de 10.000
 * kilos. El resultado va en gramos.
 */
export function leerKilos(texto: string): number | null {
  const gramos = leerPeso(texto, () => true);
  return gramos !== null && gramos <= GRAMOS_DE_STOCK_MAXIMOS ? gramos : null;
}

/** Lo escrito, en gramos; `enKilos` decide cuando no dice "g" ni "kg". */
function leerPeso(
  texto: string,
  enKilos: (numero: string) => boolean,
): number | null {
  const partes = /^(\d+(?:[.,]\d+)?)(kg|kilos?|g|gr|gramos?)?$/.exec(
    texto.toLowerCase().replace(/\s/g, ''),
  );
  if (!partes) return null;
  const [, numero, aclaracion] = partes;
  const kilos = aclaracion ? aclaracion.startsWith('k') : enKilos(numero);
  // "1.250 g": con la "g", el punto es de miles.
  const valor = Number(
    !kilos && /^\d{1,3}\.\d{3}$/.test(numero)
      ? numero.replace('.', '')
      : numero.replace(',', '.'),
  );
  const gramos = kilos ? valor * GRAMOS_POR_KILO : valor;
  const enteros = Math.round(gramos);
  // La balanza no marca menos de un gramo: "0,7405" es un error de tipeo.
  return Math.abs(gramos - enteros) > 1e-6 ? null : enteros;
}
