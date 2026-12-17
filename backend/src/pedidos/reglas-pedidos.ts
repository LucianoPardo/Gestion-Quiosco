import { Prisma } from '../generated/prisma/client.js';
import type { EstadoPedido } from '../generated/prisma/enums.js';
import { importeEnPesos } from '../comun/dinero.js';
import type { EvaluacionCredito } from '../credito/evaluar-credito.js';

/**
 * Las decisiones de los pedidos, como funciones puras (no leen la base).
 *
 * Un pedido es un encargo, no una venta: como encargar una torta, recién
 * cuenta cuando se retira. Por eso no mueve el stock ni la deuda; acá solo
 * se revisa que tenga sentido tomarlo.
 */

/** Pedidos que todavía esperan algo: prepararlos o retirarlos. */
export const ESTADOS_ABIERTOS: EstadoPedido[] = ['PENDIENTE', 'LISTO'];

/** Cuántos pedidos sin retirar puede tener un cliente en un comercio. */
export const MAXIMO_ABIERTOS = 3;

/**
 * Cuántas unidades se pueden encargar: las que hay menos las que ya están
 * en otros pedidos abiertos. null = sin contar: no se sabe cuántas hay, así
 * que se pueden pedir.
 */
export function unidadesParaPedir(
  stock: number | null,
  encargadas: number,
): number | null {
  return stock === null ? null : Math.max(0, stock - encargadas);
}

/**
 * Hasta cuánto puede pedir fiado: lo que le queda de crédito menos lo que
 * ya encargó fiado y no retiró (todavía no es deuda, pero va a serlo).
 * null = sin límite.
 */
export function fiadoDisponible(
  evaluacion: EvaluacionCredito,
  encargado: Prisma.Decimal,
): { puede: boolean; disponible: Prisma.Decimal | null } {
  if (!evaluacion.puedeFiar) {
    return { puede: false, disponible: new Prisma.Decimal(0) };
  }
  if (evaluacion.disponible === null) return { puede: true, disponible: null };
  const disponible = Prisma.Decimal.max(
    0,
    evaluacion.disponible.minus(encargado),
  );
  return { puede: disponible.gt(0), disponible };
}

/**
 * Por qué no puede pedir fiado este importe (dicho para el cliente), o null
 * si puede. El comercio lo vuelve a revisar al entregar: la venta fiada
 * usa sus reglas de siempre (patrón Strategy, en ventas/tipos-venta/).
 */
export function motivoParaNoPedirFiado(
  evaluacion: EvaluacionCredito,
  encargado: Prisma.Decimal,
  total: Prisma.Decimal,
): string | null {
  const { puede, disponible } = fiadoDisponible(evaluacion, encargado);
  if (!puede) {
    return 'Por ahora no podés pedir fiado en este comercio. Elegí pagar al retirar.';
  }
  if (disponible !== null && total.gt(disponible)) {
    return `Podés pedir fiado hasta ${importeEnPesos(disponible)}. Sacá algo o elegí pagar al retirar.`;
  }
  return null;
}
