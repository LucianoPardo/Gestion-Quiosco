import { ConflictException, NotFoundException } from '@nestjs/common';
import type { Prisma } from '../generated/prisma/client.js';
import type { EstadoPedido } from '../generated/prisma/enums.js';
import { ESTADOS_ABIERTOS } from './reglas-pedidos.js';

/**
 * Toma el comercio hasta que termine la transacción. Todo lo que cambia un
 * pedido lo hace primero, igual que las ventas (que arrancan pidiendo el
 * número): así siempre se espera en el mismo orden y dos operaciones nunca
 * se quedan esperando una a la otra.
 */
export async function bloquearComercio(
  tx: Prisma.TransactionClient,
  comercioId: number,
): Promise<void> {
  await tx.$queryRaw`SELECT id FROM comercios WHERE id = ${comercioId} FOR UPDATE`;
}

/** Lo que se le dice a quien llega tarde: el pedido ya cambió. */
const YA_ESTA: Record<EstadoPedido, string> = {
  PENDIENTE: 'todavía no está preparado',
  LISTO: 'ya está listo para retirar',
  ENTREGADO: 'ya se entregó',
  CANCELADO: 'lo canceló el cliente',
  RECHAZADO: 'ya se rechazó',
};

/**
 * Cambia el estado de un pedido, solo si está en uno de los `desde`. El
 * cambio y la revisión son una sola orden a la base: si dos personas tocan
 * "Entregar" a la vez, una sola lo logra y la otra recibe 409.
 */
export async function cambiarEstado(
  tx: Prisma.TransactionClient,
  pedido: { comercioId: number; pedidoId: number; clienteId?: number },
  desde: EstadoPedido[],
  datos: Prisma.PedidoUncheckedUpdateManyInput,
): Promise<void> {
  const where = {
    id: pedido.pedidoId,
    comercioId: pedido.comercioId,
    clienteId: pedido.clienteId,
  };
  const { count } = await tx.pedido.updateMany({
    where: { ...where, estado: { in: desde } },
    data: datos,
  });
  if (count > 0) return;

  const actual = await tx.pedido.findFirst({
    where,
    select: { numero: true, estado: true },
  });
  if (!actual) throw new NotFoundException('No existe ese pedido');
  throw new ConflictException(
    `El pedido #${actual.numero} ${YA_ESTA[actual.estado]}.`,
  );
}

/** Un pedido que se está entregando, con los precios que hay que respetar. */
export interface PedidoTomado {
  id: number;
  numero: number;
  /** Por id de producto: el precio que vio el cliente al pedir. */
  precios: Map<number, Prisma.Decimal>;
}

/**
 * Marca el pedido como entregado y devuelve sus precios. Lo llama la venta,
 * dentro de su transacción: si la venta no se puede registrar (por ejemplo,
 * ya no se le puede fiar), el pedido vuelve solo a como estaba.
 */
export async function tomarPedidoParaEntregar(
  tx: Prisma.TransactionClient,
  datos: {
    comercioId: number;
    codigo: string;
    clienteId: number | null;
    usuarioId: number;
  },
): Promise<PedidoTomado> {
  const pedido = await tx.pedido.findFirst({
    where: { idPublico: datos.codigo, comercioId: datos.comercioId },
    select: {
      id: true,
      numero: true,
      clienteId: true,
      cliente: { select: { nombre: true } },
      items: { select: { productoId: true, precioUnitario: true } },
    },
  });
  if (!pedido) throw new NotFoundException('No existe ese pedido');
  if (pedido.clienteId !== datos.clienteId) {
    throw new ConflictException(
      `El pedido #${pedido.numero} es de ${pedido.cliente.nombre}: la venta tiene que quedar a su nombre.`,
    );
  }
  await cambiarEstado(
    tx,
    { comercioId: datos.comercioId, pedidoId: pedido.id },
    ESTADOS_ABIERTOS,
    {
      estado: 'ENTREGADO',
      cerradoEn: new Date(),
      cerradoPorId: datos.usuarioId,
    },
  );
  return {
    id: pedido.id,
    numero: pedido.numero,
    precios: new Map(
      pedido.items.map((item) => [item.productoId, item.precioUnitario]),
    ),
  };
}
