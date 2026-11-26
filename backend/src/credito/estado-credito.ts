import { Prisma } from '../generated/prisma/client.js';
import { formatearImporte } from '../comun/dinero.js';
import { diaDeColumna, hoyEnArgentina } from '../comun/fechas.js';
import { saldoDeCliente } from '../clientes/saldos.js';
import {
  evaluarCredito,
  type CondicionVigente,
  type EvaluacionCredito,
} from './evaluar-credito.js';
import type { CreditoRespuesta } from './credito.schemas.js';

/**
 * Lee de la base lo que hace falta para decidir si un cliente puede fiar,
 * y se lo pasa a evaluarCredito(). Lo usan la venta fiada, la pantalla de
 * crédito y la cuenta corriente.
 */

const CERO = new Prisma.Decimal(0);

const CAMPOS_CONDICION = {
  habilitado: true,
  limiteMonto: true,
  plazoFecha: true,
  plazoMonto: true,
  plazoDesde: true,
  creadoEn: true,
} as const;

export type FilaCondicion = Prisma.CondicionCreditoGetPayload<{
  select: typeof CAMPOS_CONDICION;
}>;

export interface CreditoDelCliente {
  condicion: FilaCondicion | null;
  saldo: Prisma.Decimal;
  evaluacion: EvaluacionCredito;
}

/**
 * Condición vigente: la última que fijó el dueño. Cada cambio crea una
 * fila nueva, así que las anteriores quedan como historial.
 */
export function condicionVigente(
  db: Prisma.TransactionClient,
  clienteId: number,
): Promise<FilaCondicion | null> {
  return db.condicionCredito.findFirst({
    where: { clienteId },
    orderBy: { id: 'desc' },
    select: CAMPOS_CONDICION,
  });
}

/**
 * Evalúa el crédito del cliente al día de hoy. No verifica que el cliente
 * sea del comercio: eso lo hace quien llama.
 */
export async function leerCredito(
  db: Prisma.TransactionClient,
  comercioId: number,
  clienteId: number,
): Promise<CreditoDelCliente> {
  const condicion = await condicionVigente(db, clienteId);
  const saldo = await saldoDeCliente(db, comercioId, clienteId);
  const pagadoEnPlazo = condicion?.plazoDesde
    ? await pagadoDesde(db, comercioId, clienteId, condicion.plazoDesde)
    : CERO;

  const evaluacion = evaluarCredito(aCondicionVigente(condicion), {
    saldo,
    pagadoEnPlazo,
    hoy: hoyEnArgentina(),
  });
  return { condicion, saldo, evaluacion };
}

export function aRespuestaCredito({
  condicion,
  saldo,
  evaluacion,
}: CreditoDelCliente): CreditoRespuesta {
  const plazo = evaluacion.plazo;
  return {
    habilitado: condicion?.habilitado ?? false,
    limiteMonto: condicion?.limiteMonto
      ? formatearImporte(condicion.limiteMonto)
      : null,
    plazo: plazo
      ? {
          fecha: plazo.fecha,
          monto: formatearImporte(plazo.monto),
          pagado: formatearImporte(plazo.pagado),
          falta: formatearImporte(plazo.falta),
          estado: plazo.estado,
        }
      : null,
    saldo: formatearImporte(saldo),
    disponible: evaluacion.disponible
      ? formatearImporte(evaluacion.disponible)
      : null,
    puedeFiar: evaluacion.puedeFiar,
    motivo: evaluacion.motivo,
    fijadoEn: condicion?.creadoEn ?? null,
  };
}

function aCondicionVigente(
  fila: FilaCondicion | null,
): CondicionVigente | null {
  if (!fila) return null;
  return {
    habilitado: fila.habilitado,
    limiteMonto: fila.limiteMonto,
    plazo:
      fila.plazoFecha && fila.plazoMonto
        ? { fecha: diaDeColumna(fila.plazoFecha), monto: fila.plazoMonto }
        : null,
  };
}

/** Suma de los pagos activos del cliente desde un momento. */
async function pagadoDesde(
  db: Prisma.TransactionClient,
  comercioId: number,
  clienteId: number,
  desde: Date,
): Promise<Prisma.Decimal> {
  const { _sum } = await db.pago.aggregate({
    where: {
      comercioId,
      clienteId,
      estado: 'ACTIVA',
      creadoEn: { gte: desde },
    },
    _sum: { monto: true },
  });
  return _sum.monto ?? CERO;
}
