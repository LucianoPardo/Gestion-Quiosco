import { Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';

/**
 * Límite general de pedidos por minuto (por usuario si inició sesión,
 * por IP si no). Las rutas de login y registro tienen un límite propio,
 * más estricto, para frenar intentos de adivinar contraseñas.
 *
 * Debe importarse DESPUÉS de AuthenticationModule: los guards globales
 * se ejecutan en orden y este necesita saber quién es el usuario.
 */
@Module({
  imports: [
    ThrottlerModule.forRoot({
      throttlers: [{ ttl: 60_000, limit: 300 }],
      getTracker: (req) =>
        req.user ? `usuario:${req.user.id}` : `ip:${req.ip}`,
    }),
  ],
  providers: [{ provide: APP_GUARD, useClass: ThrottlerGuard }],
})
export class LimiteSolicitudesModule {}
