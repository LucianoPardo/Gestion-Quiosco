import type { Medida } from '../api/tipos';
import type { VarianteInsignia } from '../componentes/Insignia';
import { cantidadCorta, esPorPeso, leerKilos } from './medida';

/** Lo que hace falta de un producto para hablar de su stock. */
interface ConStock {
  /** Dice si el stock y el mínimo son unidades o gramos. */
  medida: Medida;
  stock: number | null;
  stockMinimo: number | null;
}

/**
 * - sin-contar: nunca se cargó cuántos hay (stock null).
 * - sin-stock: 0 o menos (se deja vender igual, y queda en negativo).
 * - poco: llegó al mínimo que eligió el comercio.
 * - bien: hay más que el mínimo (o no hay mínimo).
 */
export type EstadoStock = 'sin-contar' | 'sin-stock' | 'poco' | 'bien';

export function estadoStock({
  stock,
  stockMinimo,
}: Omit<ConStock, 'medida'>): EstadoStock {
  if (stock === null) return 'sin-contar';
  if (stock <= 0) return 'sin-stock';
  if (stockMinimo !== null && stock <= stockMinimo) return 'poco';
  return 'bien';
}

/** Qué color lleva la etiqueta del stock. */
export const VARIANTE_STOCK: Record<EstadoStock, VarianteInsignia> = {
  'sin-contar': 'neutra',
  'sin-stock': 'error',
  poco: 'atencion',
  bien: 'bien',
};

/**
 * La etiqueta corta: "Sin contar", "Sin stock", "Sin stock (−2)",
 * "Quedan 3" (en el mínimo o debajo), "Queda 1" o "12 en stock". Por peso:
 * "Quedan 800 g", "3,4 kg en stock".
 */
export function textoStock(producto: ConStock): string {
  const { stock, medida } = producto;
  switch (estadoStock(producto)) {
    case 'sin-contar':
      return 'Sin contar';
    case 'sin-stock':
      return stock !== null && stock < 0
        ? `Sin stock (${cantidadCorta(stock, medida)})`
        : 'Sin stock';
    case 'poco':
      return `${quedaOQuedan(stock ?? 0, medida)} ${cantidadCorta(stock ?? 0, medida)}`;
    case 'bien':
      return `${cantidadCorta(stock ?? 0, medida)} en stock`;
  }
}

/** "Queda 1" y "Queda 1 kg", pero "Quedan 3" y "Quedan 800 g". */
function quedaOQuedan(cantidad: number, medida: Medida): string {
  const uno = esPorPeso(medida) ? 1000 : 1;
  return cantidad === uno ? 'Queda' : 'Quedan';
}

/**
 * Lo más urgente para reponer primero (igual que el backend en Inicio): lo
 * que se terminó, y después lo que está más lejos de su mínimo. No se
 * compara el stock a secas, porque unos son unidades y otros, gramos.
 */
export function ordenarParaReponer<T extends ConStock & { nombre: string }>(
  productos: T[],
): T[] {
  const queda = ({ stock, stockMinimo }: ConStock) =>
    stock === null || stock <= 0 ? 0 : stockMinimo ? stock / stockMinimo : 1;
  return productos.toSorted(
    (a, b) => queda(a) - queda(b) || a.nombre.localeCompare(b.nombre, 'es'),
  );
}

/** Como máximo, igual que el backend. */
export const UNIDADES_MAXIMAS = 99_999;

/**
 * Lee unidades enteras escritas a mano: "12", "1.500" o "1500". Devuelve
 * null si no es un número entero entre 0 y 99.999 (el campo vacío también
 * es null: quien llama decide si estaba permitido dejarlo vacío).
 */
export function leerUnidades(texto: string): number | null {
  const limpio = texto.trim();
  if (!/^(\d+|\d{1,2}\.\d{3})$/.test(limpio)) return null;
  const valor = Number(limpio.replace('.', ''));
  return valor <= UNIDADES_MAXIMAS ? valor : null;
}

/**
 * Lee cuánto hay (o entró, o se perdió) de un producto, como se mide:
 * unidades enteras, o kilos si va por peso ("3,4" son 3.400 gramos). null
 * si no se entiende.
 */
export function leerCantidad(texto: string, medida: Medida): number | null {
  return esPorPeso(medida) ? leerKilos(texto) : leerUnidades(texto);
}

/** Qué decir si la cantidad no se entiende. */
export function errorDeCantidad(medida: Medida): string {
  return esPorPeso(medida)
    ? 'Escribí los kilos, por ejemplo 3,5 (o en gramos: 350 g).'
    : 'Escribí unidades enteras, por ejemplo 12.';
}

/** Una cantidad ya cargada, como se escribe en su campo: "12" o "3,4". */
export function cantidadParaCampo(cantidad: number, medida: Medida): string {
  return esPorPeso(medida)
    ? String(cantidad / 1000).replace('.', ',')
    : String(cantidad);
}
