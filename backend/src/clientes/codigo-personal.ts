import { BadRequestException, ConflictException } from '@nestjs/common';
import type { Prisma } from '../generated/prisma/client.js';

/**
 * Código personal del cliente: el cliente lo genera en su panel y se lo
 * pasa al comercio, que lo agrega con eso sin llenar sus datos. Es el
 * camino inverso al código de vinculación (que el comercio le da al
 * cliente). Usa el mismo formato ("K7M2-QX9P", ver codigo-vinculacion.ts).
 *
 * - Sirve una sola vez: al usarlo se borra.
 * - Vence a las 24 horas: si alguien lo ve después, ya no le sirve.
 */
export const VIGENCIA_CODIGO_PERSONAL_MS = 24 * 60 * 60 * 1000;

// Neutro: lo usa el comercio al agregar un cliente o un empleado.
export const CODIGO_PERSONAL_INVALIDO =
  'El código no es válido, ya se usó o se venció. Pedile a la persona que genere otro.';

/** La cuenta dueña de un código personal vigente. Si no hay, 400. */
export async function cuentaDelCodigo(
  tx: Prisma.TransactionClient,
  codigo: string,
): Promise<{ id: number; nombre: string }> {
  const cuenta = await tx.usuario.findFirst({
    where: {
      codigoPersonal: codigo,
      codigoPersonalVenceEn: { gt: new Date() },
      activo: true,
    },
    select: { id: true, nombre: true },
  });
  if (!cuenta) {
    throw new BadRequestException([`codigo: ${CODIGO_PERSONAL_INVALIDO}`]);
  }
  return cuenta;
}

/** 409 si esa cuenta ya es cliente del comercio (tiene ficha ahí). */
export async function exigirQueNoSeaCliente(
  tx: Prisma.TransactionClient,
  comercioId: number,
  cuenta: { id: number; nombre: string },
): Promise<void> {
  const ficha = await tx.cliente.findFirst({
    where: { comercioId, usuarioId: cuenta.id },
    select: { nombre: true },
  });
  if (!ficha) return;
  // La ficha puede tener otro nombre: el que le puso el comercio.
  const comoFigura =
    ficha.nombre === cuenta.nombre ? '' : ` (figura como «${ficha.nombre}»)`;
  throw new ConflictException(
    `${cuenta.nombre} ya es cliente de este comercio${comoFigura}`,
  );
}

/**
 * Usa el código: lo borra, así sirve una sola vez. Con la condición sobre
 * el código, si dos comercios lo usan a la vez, solo el primero lo logra.
 */
export async function gastarCodigo(
  tx: Prisma.TransactionClient,
  usuarioId: number,
  codigo: string,
): Promise<void> {
  const { count } = await tx.usuario.updateMany({
    where: { id: usuarioId, codigoPersonal: codigo },
    data: { codigoPersonal: null, codigoPersonalVenceEn: null },
  });
  if (count === 0) {
    throw new BadRequestException([`codigo: ${CODIGO_PERSONAL_INVALIDO}`]);
  }
}
