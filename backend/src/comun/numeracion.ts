import type { Prisma } from '../generated/prisma/client.js';

/**
 * Numeración propia de cada comercio, como un talonario: la primera venta
 * de cada comercio es la #1, la segunda la #2, y lo mismo con los pagos.
 * (El id de la base es uno solo para todos los comercios: no se muestra,
 * porque la primera venta de un comercio nuevo salía, por ejemplo, #37.)
 *
 * Suma 1 al contador del comercio y devuelve el número nuevo. La fila del
 * comercio queda bloqueada hasta que termina la transacción: si dos ventas
 * se registran a la vez, la segunda espera y recibe el número siguiente.
 * Si la venta no se llega a guardar, la transacción se deshace entera y el
 * número no se pierde. Por las dudas, la base además rechaza un número
 * repetido dentro de un mismo comercio.
 *
 * Se llama AL PRINCIPIO de la transacción: así todas las operaciones
 * bloquean primero el comercio y después al cliente, siempre en el mismo
 * orden, y dos operaciones nunca se quedan esperando una a la otra.
 */
export async function siguienteNumeroDeVenta(
  tx: Prisma.TransactionClient,
  comercioId: number,
): Promise<number> {
  const { ultimaVentaNumero } = await tx.comercio.update({
    where: { id: comercioId },
    data: { ultimaVentaNumero: { increment: 1 } },
    select: { ultimaVentaNumero: true },
  });
  return ultimaVentaNumero;
}

/** Igual que `siguienteNumeroDeVenta`, para los pagos. */
export async function siguienteNumeroDePago(
  tx: Prisma.TransactionClient,
  comercioId: number,
): Promise<number> {
  const { ultimoPagoNumero } = await tx.comercio.update({
    where: { id: comercioId },
    data: { ultimoPagoNumero: { increment: 1 } },
    select: { ultimoPagoNumero: true },
  });
  return ultimoPagoNumero;
}

/** Igual que `siguienteNumeroDeVenta`, para los pedidos de los clientes. */
export async function siguienteNumeroDePedido(
  tx: Prisma.TransactionClient,
  comercioId: number,
): Promise<number> {
  const { ultimoPedidoNumero } = await tx.comercio.update({
    where: { id: comercioId },
    data: { ultimoPedidoNumero: { increment: 1 } },
    select: { ultimoPedidoNumero: true },
  });
  return ultimoPedidoNumero;
}

/** Igual que `siguienteNumeroDeVenta`, para las compras. */
export async function siguienteNumeroDeCompra(
  tx: Prisma.TransactionClient,
  comercioId: number,
): Promise<number> {
  const { ultimaCompraNumero } = await tx.comercio.update({
    where: { id: comercioId },
    data: { ultimaCompraNumero: { increment: 1 } },
    select: { ultimaCompraNumero: true },
  });
  return ultimaCompraNumero;
}
