import { z } from 'zod';

/**
 * Listados paginados (ventas y pagos, que crecen todos los días).
 * Siempre van de lo más reciente a lo más viejo: sin filtros, la primera
 * página son las últimas operaciones.
 */

/** Campos "pagina" y "porPagina" de los filtros de búsqueda. */
export const paginacionSchema = {
  pagina: z.coerce
    .number()
    .int()
    .min(1)
    .max(100_000)
    .default(1)
    .meta({ description: 'Número de página, empezando en 1' }),
  porPagina: z.coerce
    .number()
    .int()
    .min(1)
    .max(100)
    .default(20)
    .meta({ description: 'Resultados por página (máximo 100)' }),
};

export interface Paginacion {
  pagina: number;
  porPagina: number;
}

/** Una página de resultados. */
export interface Pagina<T> {
  resultados: T[];
  pagina: number;
  porPagina: number;
  /** Cantidad total de resultados con esos filtros (en todas las páginas). */
  total: number;
  totalPaginas: number;
}

/** skip/take de Prisma para la página pedida. */
export function limitesDePagina({ pagina, porPagina }: Paginacion): {
  skip: number;
  take: number;
} {
  return { skip: (pagina - 1) * porPagina, take: porPagina };
}

export function armarPagina<T>(
  resultados: T[],
  total: number,
  { pagina, porPagina }: Paginacion,
): Pagina<T> {
  return {
    resultados,
    pagina,
    porPagina,
    total,
    totalPaginas: Math.ceil(total / porPagina),
  };
}
