import { Injectable, type ExecutionContext } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import {
  AuthenticationError,
  AuthenticationProvider,
  AuthenticationRegistry,
} from '@nestjs/authentication';
import type { Request } from 'express';
import { idPublicoSchema } from '../comun/id-publico.js';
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

    let codigoUsuario: string;
    try {
      const { sub } = await this.jwt.verifyAsync<{ sub: unknown }>(token);
      // El token guarda el código del usuario. Se revisa la forma antes de
      // buscar: un valor vacío haría que la búsqueda no filtre nada. Un
      // token viejo (de cuando guardaba el id) cae acá y pide entrar de nuevo.
      codigoUsuario = idPublicoSchema.parse(sub);
    } catch {
      throw new AuthenticationError(SESION_INVALIDA);
    }

    // Se consulta la base en cada pedido: si el usuario fue desactivado
    // después de iniciar sesión, pierde el acceso ahora mismo.
    const usuario = await this.prisma.usuario.findFirst({
      where: { idPublico: codigoUsuario, activo: true },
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
