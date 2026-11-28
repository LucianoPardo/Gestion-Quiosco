import { Injectable, type ExecutionContext } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import {
  AuthenticationError,
  AuthenticationProvider,
  AuthenticationRegistry,
} from '@nestjs/authentication';
import type { Request } from 'express';
import { PrismaService } from '../prisma/prisma.service.js';
import { COOKIE_SESION } from './sesion.constants.js';
import type { UsuarioAutenticado } from './usuario-autenticado.js';

const SESION_INVALIDA =
  'La sesión expiró o no es válida. Iniciá sesión nuevamente.';

/**
 * Identifica al usuario de cada pedido a partir de la cookie de sesión.
 *
 * El guard global de @nestjs/authentication lo llama en todas las rutas
 * que no estén marcadas con @Public():
 *  - sin cookie            -> null  -> el guard responde 401;
 *  - token inválido/vencido -> 401;
 *  - usuario inactivo       -> 401;
 *  - todo bien              -> el usuario queda disponible con @CurrentUser().
 */
@Injectable()
export class CookieSesionProvider extends AuthenticationProvider<UsuarioAutenticado> {
  constructor(
    private readonly jwt: JwtService,
    private readonly prisma: PrismaService,
    registry: AuthenticationRegistry,
  ) {
    super();
    registry.registerProvider(this);
  }

  async authenticate(context: ExecutionContext) {
    const request = context.switchToHttp().getRequest<Request>();
    const token: unknown = request.cookies?.[COOKIE_SESION];
    if (typeof token !== 'string' || token === '') return null;

    let usuarioId: number;
    try {
      const { sub } = await this.jwt.verifyAsync<{ sub: string }>(token);
      usuarioId = Number(sub);
    } catch {
      throw new AuthenticationError(SESION_INVALIDA);
    }

    // Se consulta la base en cada pedido: si el usuario fue desactivado
    // después de iniciar sesión, pierde el acceso ahora mismo.
    const usuario = await this.prisma.usuario.findFirst({
      where: { id: usuarioId, activo: true },
      select: {
        id: true,
        nombre: true,
        email: true,
        debeCambiarPassword: true,
      },
    });
    if (!usuario) throw new AuthenticationError(SESION_INVALIDA);

    return { user: usuario };
  }
}
