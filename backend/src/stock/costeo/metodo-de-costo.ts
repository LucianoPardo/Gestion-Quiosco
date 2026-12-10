import type { Prisma } from '../../generated/prisma/client.js';

/**
 * PATRÓN STRATEGY: cada comercio elige qué costo se anota en sus ventas
 * (Configuración → método de costo). Las dos formas de calcularlo
 * cumplen esta misma interfaz, y quien vende la usa sin saber cuál es:
 *
 *  - PEPS (costo-peps.ts): el de la tanda de donde salió la mercadería.
 *  - PROMEDIO (costo-promedio.ts): el costo promedio del producto.
 *
 * Como el GPS que deja elegir "más rápido" o "sin peajes": el viaje es
 * el mismo y solo cambia cómo se calcula el camino. Las tandas y el
 * promedio se llevan SIEMPRE, con cualquiera de los dos métodos: por eso
 * cambiar de método es instantáneo (y las ventas ya hechas no cambian,
 * regla 6).
 */
export interface MetodoDeCosto {
  /**
   * Lo que costó cada unidad que sale, redondeado a centavos (es lo que
   * se guarda en el renglón de la venta). null si no se sabe: el producto
   * nunca tuvo costo.
   */
  costoDeSalida(salida: DatosDeSalida): Prisma.Decimal | null;
}

/** Lo que se sabe de una salida de mercadería (una venta). */
export interface DatosDeSalida {
  /** Unidades que salen. */
  cantidad: number;
  /** De qué tandas salieron, de la más vieja a la más nueva. */
  consumos: Array<{ cantidad: number; costoUnitario: Prisma.Decimal | null }>;
  /** El costo del producto: el de la última compra (o el cargado a mano). */
  costo: Prisma.Decimal | null;
  /** Su costo promedio ponderado. */
  costoPromedio: Prisma.Decimal | null;
}
