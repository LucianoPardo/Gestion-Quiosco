import { ConflictException } from '@nestjs/common';
import type { Prisma } from '../generated/prisma/client.js';
import { devolverPorAnulacion } from '../stock/movimientos-stock.js';

/**
 * Marca una venta como anulada, con quién, cuándo y por qué (regla 8:
 * nunca se borra), y devuelve al stock lo que se había llevado. Solo
 * cambia si sigue ACTIVA: si dos personas la anulan al mismo tiempo, la
 * segunda recibe "ya está anulada".
 */
export async function marcarVentaAnulada(
  tx: Prisma.TransactionClient,
  ventaId: number,
  usuarioId: number,
  motivo: string,
): Promise<void> {
  const { count } = await tx.venta.updateMany({
    where: { id: ventaId, estado: 'ACTIVA' },
    data: {
      estado: 'ANULADA',
      anuladaEn: new Date(),
      anuladaPorId: usuarioId,
      motivoAnulacion: motivo,
    },
  });
  if (count === 0) {
    throw new ConflictException('La venta ya está anulada');
  }
  await devolverPorAnulacion(tx, ventaId, usuarioId);
}
