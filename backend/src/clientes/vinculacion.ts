import { BadRequestException, ConflictException } from '@nestjs/common';
import type { Prisma } from '../generated/prisma/client.js';
import { registrarAuditoria } from '../comun/auditoria.js';
import { bloquearUsuario } from '../comun/bloqueo-usuario.js';
import { esViolacionUnica } from '../comun/errores-prisma.js';

export const CODIGO_INVALIDO = 'El código no es válido o ya se usó';

/**
 * Vincula la cuenta de un usuario con la ficha de cliente que tiene ese
 * código (regla 2: un usuario puede tener fichas en varios comercios). El
 * código se borra al usarlo, así sirve una sola vez.
 */
export async function vincularFicha(
  tx: Prisma.TransactionClient,
  usuarioId: number,
  codigo: string,
): Promise<{ id: number; comercioId: number }> {
  // Mientras se une a un comercio, nadie le cambia la contraseña a esta
  // cuenta (ver comun/bloqueo-usuario.ts).
  await bloquearUsuario(tx, usuarioId);
  const ficha = await tx.cliente.findFirst({
    where: { codigoVinculacion: codigo, usuarioId: null },
    select: { id: true, comercioId: true },
  });
  if (!ficha) throw new BadRequestException(CODIGO_INVALIDO);

  try {
    // Con la condición sobre el código, si dos personas usan el mismo
    // código a la vez, solo la primera lo logra.
    const { count } = await tx.cliente.updateMany({
      where: { id: ficha.id, codigoVinculacion: codigo, usuarioId: null },
      data: { usuarioId, codigoVinculacion: null },
    });
    if (count === 0) throw new BadRequestException(CODIGO_INVALIDO);
  } catch (error) {
    // Un usuario tiene como máximo una ficha por comercio.
    if (esViolacionUnica(error)) {
      throw new ConflictException(
        'Tu cuenta ya está vinculada a otra ficha de ese comercio',
      );
    }
    throw error;
  }

  await registrarAuditoria(tx, {
    comercioId: ficha.comercioId,
    usuarioId,
    accion: 'CLIENTE_VINCULADO',
    entidad: 'cliente',
    entidadId: ficha.id,
  });
  return ficha;
}
