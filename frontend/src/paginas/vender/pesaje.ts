import { importeParaCampo, leerImporte } from '../../utiles/formato';
import { GRAMOS_MAXIMOS, leerGramos, textoPeso } from '../../utiles/medida';
import { pesadaPorGramos, pesadaPorImporte, type Pesada } from './carrito';

/**
 * Copiar lo que muestra la balanza: el importe que ya calculó o, si no
 * tiene precio, el peso. Lo usan la venta y "Ya está listo" de los pedidos.
 */
export type ModoBalanza = 'importe' | 'gramos';

export const MODOS_BALANZA: Array<[ModoBalanza, string]> = [
  ['importe', 'El importe'],
  ['gramos', 'El peso'],
];

const CLAVE_MODO = 'gq.balanza';

/** Cómo lo cargó la última vez: en cada negocio se hace siempre igual. */
export function leerModo(): ModoBalanza {
  try {
    return localStorage.getItem(CLAVE_MODO) === 'gramos' ? 'gramos' : 'importe';
  } catch {
    return 'importe';
  }
}

export function guardarModo(modo: ModoBalanza): void {
  try {
    localStorage.setItem(CLAVE_MODO, modo);
  } catch {
    // Sin almacenamiento (modo privado): vuelve a empezar por el importe.
  }
}

/**
 * En un pedido vale el precio que vio el cliente. Si la lista cambió, el
 * importe que marca la balanza es a otro precio: hay que copiar el peso.
 */
export function soloElPeso({
  precio,
  precioDeHoy,
}: {
  precio: string;
  precioDeHoy?: string;
}): boolean {
  return precioDeHoy !== undefined && precioDeHoy !== precio;
}

/** Lo que va escrito en el campo para una pesada que ya estaba. */
export function textoInicial(pesada: Pesada, modo: ModoBalanza): string {
  return modo === 'importe'
    ? importeParaCampo(pesada.importe)
    : String(pesada.gramos);
}

/**
 * Lo escrito, con su cuenta hecha; o qué hay que corregir, para mostrarlo.
 * `precio` es el del kilo.
 */
export function leerPesada(
  texto: string,
  modo: ModoBalanza,
  precio: string,
): Pesada | string {
  if (modo === 'gramos') {
    const gramos = leerGramos(texto);
    return gramos === null
      ? 'Escribí el peso en gramos (740) o en kilos con coma (0,740).'
      : pesadaPorGramos(gramos, precio);
  }
  const importe = leerImporte(texto);
  if (importe === null) {
    return 'Escribí el importe, por ejemplo 1850 o 1.850,50.';
  }
  const pesada = pesadaPorImporte(importe, precio);
  return pesada.gramos > GRAMOS_MAXIMOS
    ? `Serían ${textoPeso(pesada.gramos)}: fijate si no sobra un cero.`
    : pesada;
}
