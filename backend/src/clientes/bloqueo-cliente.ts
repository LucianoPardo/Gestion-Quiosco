import { NotFoundException } from '@nestjs/common';
import { Prisma } from '../generated/prisma/client.js';

/** Lo mínimo de un cliente que necesitan ventas, pagos y crédito. */
export interface ClienteBasico {
  id: number;
  /** Su código: lo que sale en la API en lugar del id. */
  idPublico: string;
  nombre: string;
  activo: boolean;
}

/**
 * Opciones de las transacciones que leen la deuda de un cliente para
 * decidir algo (fiar, cobrar, cambiar su crédito). Con READ COMMITTED,
 * después de esperar el candado se leen los datos que la otra operación
 * acaba de confirmar, y no una foto vieja tomada antes de esperar.
 */
export const TX_CON_BLOQUEO = {
  isolationLevel: Prisma.TransactionIsolationLevel.ReadCommitted,
};

/** Busca un cliente DENTRO del comercio; si es de otro, responde 404. */
export async function buscarClienteDelComercio(
  db: Prisma.TransactionClient,
  comercioId: number,
  clienteId: number,
): Promise<ClienteBasico> {
  const cliente = await db.cliente.findFirst({
    where: { id: clienteId, comercioId },
    select: { id: true, idPublico: true, nombre: true, activo: true },
  });
  if (!cliente) {
    throw new NotFoundException('No existe ese cliente en este comercio');
  }
  return cliente;
}

/**
 * "Toma la libreta" de un cliente hasta que termine la transacción: si
 * otra operación sobre el mismo cliente (una venta fiada, un pago, un
 * cambio de crédito) llega al mismo tiempo, espera a que esta termine.
 * Así dos cajeros no pueden, por ejemplo, cobrarle dos veces la misma
 * deuda y dejarle saldo a favor, ni pasarlo del límite con dos ventas
 * simultáneas.
 *
 * Es un SELECT ... FOR UPDATE de MySQL (una técnica de la base de datos,
 * no un patrón de diseño). Hay que usarlo dentro de una transacción con
 * TX_CON_BLOQUEO. Responde 404 si el cliente no es de este comercio.
 */
export async function bloquearCliente(
  tx: Prisma.TransactionClient,
  comercioId: number,
  clienteId: number,
): Promise<ClienteBasico> {
  await tx.$queryRaw`SELECT id FROM clientes WHERE id = ${clienteId} AND comercio_id = ${comercioId} FOR UPDATE`;
  return buscarClienteDelComercio(tx, comercioId, clienteId);
}
