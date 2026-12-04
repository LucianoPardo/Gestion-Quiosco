import type { Prisma } from '../generated/prisma/client.js';

const conCentavos = new Intl.NumberFormat('es-AR', {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});
const sinCentavos = new Intl.NumberFormat('es-AR', {
  maximumFractionDigits: 0,
});

/**
 * Un importe como lo lee el cliente en el mensaje: "$12.400", o con
 * centavos solo si los tiene ("$12.400,50"). Igual que en la pantalla.
 */
export function importeParaMensaje(valor: Prisma.Decimal): string {
  const numero = valor.toNumber();
  const formato = Number.isInteger(numero) ? sinCentavos : conCentavos;
  return `$${formato.format(numero)}`;
}
