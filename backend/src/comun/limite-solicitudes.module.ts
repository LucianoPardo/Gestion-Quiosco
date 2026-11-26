import { Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';

/**
 * Límite estricto para las rutas donde alguien podría probar contraseñas
 * o códigos al azar (registro, login, vinculación): 10 intentos por
 * minuto. Se usa con @Throttle(LIMITE_INTENTOS).
 */
export const LIMITE_INTENTOS = { default: { limit: 10, ttl: 60_000 } };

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
  // Se registra así (y no con useClass) para que las pruebas de punta a
  // punta puedan reemplazar el guard y no chocar contra el límite.
  providers: [
    ThrottlerGuard,
    { provide: APP_GUARD, useExisting: ThrottlerGuard },
  ],
})
export class LimiteSolicitudesModule {}
