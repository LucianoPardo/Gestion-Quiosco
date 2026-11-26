import { Prisma } from '../generated/prisma/client.js';
import { importeEnPesos } from '../comun/dinero.js';
import { diaParaMensaje } from '../comun/fechas.js';

/**
 * La decisión "¿este cliente puede comprar fiado?" (reglas 4 y 5).
 *
 * Son funciones puras: no leen la base ni la hora, reciben todo como
 * datos. Así se pueden probar con cualquier caso sin preparar una base.
 *
 * Puede fiar solo si:
 *   1. el dueño le habilitó el crédito;
 *   2. no tiene un plazo vencido sin cumplir (el día del vencimiento
 *      todavía está a tiempo: vence el 26 → bloqueado desde el 27);
 *   3. no llegó al límite de deuda (si hay límite).
 */

type Decimal = Prisma.Decimal;
const CERO = new Prisma.Decimal(0);

/** Condición de crédito vigente, tal como la fijó el dueño. */
export interface CondicionVigente {
  habilitado: boolean;
  /** Deuda máxima permitida; null = sin límite. */
  limiteMonto: Decimal | null;
  /** Monto a pagar antes de una fecha; null = sin plazo. */
  plazo: { fecha: string; monto: Decimal } | null;
}

/** Cómo está hoy la cuenta del cliente. */
export interface SituacionCliente {
  saldo: Decimal;
  /** Pagos activos hechos desde que el dueño fijó el plazo. */
  pagadoEnPlazo: Decimal;
  /** Hoy en Argentina: "AAAA-MM-DD". */
  hoy: string;
}

/**
 * EN_CURSO: todavía no venció y falta pagar.
 * CUMPLIDO: pagó el monto del plazo (o toda su deuda).
 * VENCIDO: pasó la fecha y no pagó: no puede fiar hasta completar el pago.
 */
export type EstadoPlazo = 'EN_CURSO' | 'CUMPLIDO' | 'VENCIDO';

export interface EvaluacionPlazo {
  fecha: string;
  monto: Decimal;
  pagado: Decimal;
  falta: Decimal;
  estado: EstadoPlazo;
}

export interface EvaluacionCredito {
  puedeFiar: boolean;
  /** Por qué no puede fiar; null si puede. */
  motivo: string | null;
  /** Cuánto más puede fiar hoy; null = sin límite. */
  disponible: Decimal | null;
  plazo: EvaluacionPlazo | null;
}

export function evaluarCredito(
  condicion: CondicionVigente | null,
  situacion: SituacionCliente,
): EvaluacionCredito {
  const plazo = condicion?.plazo
    ? evaluarPlazo(condicion.plazo, situacion)
    : null;

  if (!condicion?.habilitado) {
    return noPuedeFiar('No tiene crédito autorizado.', plazo);
  }
  if (plazo?.estado === 'VENCIDO') {
    return noPuedeFiar(
      `Venció el plazo del ${diaParaMensaje(plazo.fecha)} y le faltan pagar ${importeEnPesos(plazo.falta)}.`,
      plazo,
    );
  }
  if (condicion.limiteMonto === null) {
    return { puedeFiar: true, motivo: null, disponible: null, plazo };
  }
  const disponible = condicion.limiteMonto.minus(situacion.saldo);
  if (disponible.lte(0)) {
    return noPuedeFiar(
      `Llegó al límite de crédito de ${importeEnPesos(condicion.limiteMonto)}.`,
      plazo,
    );
  }
  return { puedeFiar: true, motivo: null, disponible, plazo };
}

/**
 * Motivo por el que NO se le puede fiar este importe, o null si se puede.
 * Además de lo que dice evaluarCredito, controla que la venta no lo pase
 * del límite.
 */
export function motivoParaNoFiar(
  evaluacion: EvaluacionCredito,
  importe: Decimal,
): string | null {
  if (!evaluacion.puedeFiar) return evaluacion.motivo;
  if (evaluacion.disponible !== null && importe.gt(evaluacion.disponible)) {
    return `La venta supera su límite de crédito: puede fiar hasta ${importeEnPesos(evaluacion.disponible)}.`;
  }
  return null;
}

function evaluarPlazo(
  plazo: { fecha: string; monto: Decimal },
  { saldo, pagadoEnPlazo, hoy }: SituacionCliente,
): EvaluacionPlazo {
  // Lo que falta pagar del plazo, pero nunca más que lo que debe: si paga
  // toda su deuda, cumplió aunque haya pagado menos que el monto del plazo
  // (no se admite saldo a favor, así que no podría pagar más).
  const falta = Prisma.Decimal.max(
    CERO,
    Prisma.Decimal.min(plazo.monto.minus(pagadoEnPlazo), saldo),
  );
  let estado: EstadoPlazo;
  if (falta.isZero()) estado = 'CUMPLIDO';
  else if (hoy > plazo.fecha) estado = 'VENCIDO';
  else estado = 'EN_CURSO';

  return {
    fecha: plazo.fecha,
    monto: plazo.monto,
    pagado: pagadoEnPlazo,
    falta,
    estado,
  };
}

function noPuedeFiar(
  motivo: string,
  plazo: EvaluacionPlazo | null,
): EvaluacionCredito {
  return { puedeFiar: false, motivo, disponible: CERO, plazo };
}
