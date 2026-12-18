import type { Prisma } from '../generated/prisma/client.js';

/**
 * Candado sobre la fila del comercio hasta que termina la transacción (un
 * SELECT ... FOR UPDATE, como el de bloqueo-cliente.ts).
 *
 * Las ventas, los pagos y los pedidos ya toman esa fila al pedir su número
 * (numeracion.ts). Con este candado, apagar una función y registrar algo
 * que la usa no se cruzan: uno espera a que termine el otro.
 */
export async function bloquearComercio(
  tx: Prisma.TransactionClient,
  comercioId: number,
): Promise<void> {
  await tx.$queryRaw`SELECT id FROM comercios WHERE id = ${comercioId} FOR UPDATE`;
}
