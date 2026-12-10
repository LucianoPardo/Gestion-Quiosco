import type { MetodoCosto } from '../../generated/prisma/enums.js';
import { COSTO_PEPS } from './costo-peps.js';
import { COSTO_PROMEDIO } from './costo-promedio.js';
import type { MetodoDeCosto } from './metodo-de-costo.js';

/**
 * Una estrategia por cada método. El Record obliga a que estén todas: si
 * se agrega un método al enum MetodoCosto, TypeScript no compila hasta
 * que se escriba el suyo.
 */
export const METODOS_DE_COSTO: Record<MetodoCosto, MetodoDeCosto> = {
  PEPS: COSTO_PEPS,
  PROMEDIO: COSTO_PROMEDIO,
};
