import { Prisma } from '../generated/prisma/client.js';

/**
 * true si el error es una violación de restricción única (código P2002),
 * por ejemplo un email repetido. Se usa para responder 409 en lugar de
 * consultar antes "¿existe?": dos pedidos simultáneos podrían pasar los
 * dos esa consulta previa, pero la base nunca deja entrar al segundo.
 */
export function esViolacionUnica(error: unknown): boolean {
  return (
    error instanceof Prisma.PrismaClientKnownRequestError &&
    error.code === 'P2002'
  );
}
