import type { VarianteInsignia } from '../componentes/Insignia';

/** Lo que hace falta de un producto para hablar de su stock. */
interface ConStock {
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

export function estadoStock({ stock, stockMinimo }: ConStock): EstadoStock {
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

/** Las unidades con el signo de verdad: "−2" (no "-2"). */
export function unidades(cantidad: number): string {
  const texto = Math.abs(cantidad).toLocaleString('es-AR');
  return cantidad < 0 ? `−${texto}` : texto;
}

/**
 * La etiqueta corta: "Sin contar", "Sin stock", "Sin stock (−2)",
 * "Quedan 3" (en el mínimo o debajo), "Queda 1" o "12 en stock".
 */
export function textoStock(producto: ConStock): string {
  const { stock } = producto;
  switch (estadoStock(producto)) {
    case 'sin-contar':
      return 'Sin contar';
    case 'sin-stock':
      return stock !== null && stock < 0
        ? `Sin stock (${unidades(stock)})`
        : 'Sin stock';
    case 'poco':
      return stock === 1 ? 'Queda 1' : `Quedan ${unidades(stock ?? 0)}`;
    case 'bien':
      return `${unidades(stock ?? 0)} en stock`;
  }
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
