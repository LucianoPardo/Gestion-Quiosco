import type { Prisma } from '../generated/prisma/client.js';

/**
 * Candado sobre la cuenta de una persona hasta que termina la transacción
 * (un SELECT ... FOR UPDATE, como el de bloqueo-cliente.ts).
 *
 * Lo usan las dos operaciones que no pueden cruzarse: que el dueño le
 * restablezca la contraseña a un empleado (solo si esa cuenta no se usa en
 * otro comercio) y que esa misma cuenta se una a otro comercio. Con el
 * candado, una espera a que termine la otra: el dueño nunca termina
 * eligiendo la contraseña de una cuenta que en ese mismo momento pasó a
 * ser también de otro lado.
 */
export async function bloquearUsuario(
  tx: Prisma.TransactionClient,
  usuarioId: number,
): Promise<void> {
  await tx.$queryRaw`SELECT id FROM usuarios WHERE id = ${usuarioId} FOR UPDATE`;
}
