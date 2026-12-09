import { NotFoundException } from '@nestjs/common';
import type { Prisma } from '../generated/prisma/client.js';

/**
 * El id de la base de un cliente, a partir de su código (el que viaja en la
 * API, ver comun/id-publico.ts). Solo dentro del comercio: el código de un
 * cliente de otro comercio "no existe" (404), igual que uno inventado.
 */
export async function idDeClientePorCodigo(
  db: Prisma.TransactionClient,
  comercioId: number,
  codigo: string,
): Promise<number> {
  const cliente = await db.cliente.findFirst({
    where: { idPublico: codigo, comercioId },
    select: { id: true },
  });
  if (!cliente) {
    throw new NotFoundException('No existe ese cliente en este comercio');
  }
  return cliente.id;
}
