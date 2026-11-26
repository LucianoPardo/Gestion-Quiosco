import { Prisma } from '../generated/prisma/client.js';

/**
 * Saldo de la cuenta corriente de cada cliente en un comercio:
 *
 *   saldo = ventas A CRÉDITO activas (incluye el saldo inicial)
 *         - pagos activos
 *
 * Las ventas al contado no cuentan (se pagan en el momento) y las
 * anuladas tampoco. Como no se admite saldo a favor, nunca es negativo.
 *
 * El saldo NO se guarda en ninguna columna: se calcula siempre a partir
 * de las ventas y los pagos, así nunca puede quedar desactualizado.
 *
 * Recibe la conexión o la transacción en curso, para poder usarlo dentro
 * de una transacción (por ejemplo, al validar el límite de crédito).
 */
export async function saldosDeClientes(
  db: Prisma.TransactionClient,
  comercioId: number,
  clienteIds: number[],
): Promise<Map<number, Prisma.Decimal>> {
  const saldos = new Map<number, Prisma.Decimal>(
    clienteIds.map((id) => [id, new Prisma.Decimal(0)]),
  );
  if (clienteIds.length === 0) return saldos;

  const ventas = await db.venta.groupBy({
    by: ['clienteId'],
    where: {
      comercioId,
      clienteId: { in: clienteIds },
      tipo: 'CREDITO',
      estado: 'ACTIVA',
    },
    _sum: { total: true },
  });
  const pagos = await db.pago.groupBy({
    by: ['clienteId'],
    where: { comercioId, clienteId: { in: clienteIds }, estado: 'ACTIVA' },
    _sum: { monto: true },
  });

  const cero = new Prisma.Decimal(0);
  for (const { clienteId, _sum } of ventas) {
    if (clienteId === null || !_sum.total) continue;
    saldos.set(clienteId, (saldos.get(clienteId) ?? cero).plus(_sum.total));
  }
  for (const { clienteId, _sum } of pagos) {
    if (!_sum.monto) continue;
    saldos.set(clienteId, (saldos.get(clienteId) ?? cero).minus(_sum.monto));
  }
  return saldos;
}

/** Saldo de un solo cliente. */
export async function saldoDeCliente(
  db: Prisma.TransactionClient,
  comercioId: number,
  clienteId: number,
): Promise<Prisma.Decimal> {
  const saldos = await saldosDeClientes(db, comercioId, [clienteId]);
  return saldos.get(clienteId)!;
}
