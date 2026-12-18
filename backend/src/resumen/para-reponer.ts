/** Lo que hace falta para ordenar la tarjeta "Para reponer". */
export interface PorReponer {
  nombre: string;
  stock: number;
  stockMinimo: number | null;
}

/** Qué parte de su mínimo le queda: 0 si no hay nada; 1 si está justo. */
function loQueQueda({ stock, stockMinimo }: PorReponer): number {
  if (stock <= 0) return 0;
  // Con stock, está en la lista porque tiene un mínimo.
  return stockMinimo ? stock / stockMinimo : 1;
}

/**
 * Lo más urgente primero: lo que se terminó, y después lo que está más
 * lejos de su mínimo. No se compara el stock a secas porque unos son
 * unidades y otros gramos: 800 gramos de queso con un mínimo de 3 kilos
 * urgen más que 5 gaseosas con un mínimo de 6.
 */
export function ordenarParaReponer<T extends PorReponer>(productos: T[]): T[] {
  return [...productos].sort(
    (a, b) =>
      loQueQueda(a) - loQueQueda(b) || a.nombre.localeCompare(b.nombre, 'es'),
  );
}
