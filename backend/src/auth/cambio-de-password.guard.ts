import {
  ForbiddenException,
  Injectable,
  SetMetadata,
  type CanActivate,
  type ExecutionContext,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { Request } from 'express';
import type { UsuarioAutenticado } from './usuario-autenticado.js';

const PERMITIDO_SIN_CAMBIAR = 'permitidoSinCambiarPassword';

/**
 * Marca una ruta que se puede usar aunque la cuenta todavía tenga que
 * elegir su propia contraseña (ver el guard de abajo).
 */
export const PermitidoSinCambiarPassword = () =>
  SetMetadata(PERMITIDO_SIN_CAMBIAR, true);

export const DEBE_CAMBIAR_PASSWORD =
  'Antes de seguir, elegí tu propia contraseña.';

/**
 * Cuando la contraseña la eligió otra persona (el dueño, al crear al
 * empleado o al restablecérsela), la cuenta no puede hacer nada hasta
 * elegir la suya: solo ver quién es (GET /auth/yo) y cambiarla. Así, lo que
 * después haga con esa cuenta (por ejemplo, comprar como cliente en otro
 * comercio) queda protegido con una contraseña que el dueño no conoce.
 *
 * Se controla acá, en el servidor, y no solo en la pantalla: aunque
 * alguien use la API directamente, recibe 403.
 */
@Injectable()
export class CambioDePasswordGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    if (context.getType() !== 'http') return true;
    // En un guard, el usuario se lee del pedido (el guard de
    // @nestjs/authentication, que corre antes, lo deja ahí).
    const { user: usuario } = context
      .switchToHttp()
      .getRequest<Request & { user?: UsuarioAutenticado }>();
    if (!usuario?.debeCambiarPassword) return true;

    const permitido = this.reflector.getAllAndOverride<boolean | undefined>(
      PERMITIDO_SIN_CAMBIAR,
      [context.getHandler(), context.getClass()],
    );
    if (permitido) return true;
    throw new ForbiddenException(DEBE_CAMBIAR_PASSWORD);
  }
}
