import type { Prisma } from '../generated/prisma/client.js';

/**
 * Toma el comercio hasta que termine la transacción (un SELECT ... FOR
 * UPDATE, como el de bloqueo-cliente.ts). Las ventas, los pagos y los
 * pedidos ya toman esa fila al pedir su número (numeracion.ts); lo que no
 * pide número (cambiar un pedido o cómo se vende un producto, prender o
 * apagar una función) la toma con esto, primero que nada. Así siempre se
 * espera en el mismo orden, dos operaciones nunca se quedan esperando una
 * a la otra, y apagar una función no se cruza con algo que la usa.
 */
export async function bloquearComercio(
  tx: Prisma.TransactionClient,
  comercioId: number,
): Promise<void> {
  await tx.$queryRaw`SELECT id FROM comercios WHERE id = ${comercioId} FOR UPDATE`;
}
