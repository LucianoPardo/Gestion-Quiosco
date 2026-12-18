import type { Prisma } from '../../generated/prisma/client.js';
import type { Medida } from '../../generated/prisma/enums.js';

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
 *
 * Lo que va por peso usa las mismas cuentas: las cantidades son gramos, y
 * los costos, del kilo.
 */
export interface MetodoDeCosto {
  /**
   * Lo que costó cada unidad que sale (o el kilo), redondeado a centavos (es lo que
   * se guarda en el renglón de la venta). null si no se sabe: el producto
   * nunca tuvo costo.
   */
  costoDeSalida(salida: DatosDeSalida): Prisma.Decimal | null;

  /**
   * Cuánto vale la mercadería que hay de un producto (para los números
   * del inventario). Las unidades que no tienen ningún costo conocido no
   * suman: se devuelven aparte, para avisar que el valor es parcial.
   */
  valorDelStock(stock: DatosDelStock): ValorDelStock;
}

/** Lo que hay de un producto, para saber cuánto vale. */
export interface DatosDelStock {
  /** Dice si el stock y las tandas están en unidades o en gramos. */
  medida: Medida;
  /** null: sin contar. Negativo: se vendió de más (vale 0). */
  stock: number | null;
  /** Lo que queda en cada tanda. */
  tandas: Array<{ restante: number; costoUnitario: Prisma.Decimal | null }>;
  costo: Prisma.Decimal | null;
  costoPromedio: Prisma.Decimal | null;
}

export interface ValorDelStock {
  /** Con todos los decimales: se redondea al mostrarlo. */
  valor: Prisma.Decimal;
  /** Unidades (o gramos) que no suman porque no se sabe lo que costaron. */
  unidadesSinCosto: number;
}

/** Lo que se sabe de una salida de mercadería (una venta). */
export interface DatosDeSalida {
  /** Unidades (o gramos) que salen. */
  cantidad: number;
  /** De qué tandas salieron, de la más vieja a la más nueva. */
  consumos: Array<{ cantidad: number; costoUnitario: Prisma.Decimal | null }>;
  /** El costo del producto: el de la última compra (o el cargado a mano). */
  costo: Prisma.Decimal | null;
  /** Su costo promedio ponderado. */
  costoPromedio: Prisma.Decimal | null;
}
