import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { AuthenticationModule } from '@nestjs/authentication';
import { esquemaEntorno } from './config/entorno.js';
import { PrismaModule } from './prisma/prisma.module.js';
import { LimiteSolicitudesModule } from './comun/limite-solicitudes.module.js';
import { AuthModule } from './auth/auth.module.js';
import { SaludController } from './salud/salud.controller.js';

@Module({
  imports: [
    // Lee .env y valida las variables al arrancar.
    ConfigModule.forRoot({ isGlobal: true, validationSchema: esquemaEntorno }),
    // Guard global: toda ruta exige sesión salvo las marcadas con @Public().
    AuthenticationModule.forRoot({}),
    // Va después de AuthenticationModule (ver el comentario del módulo).
    LimiteSolicitudesModule,
    PrismaModule,
    AuthModule,
  ],
  controllers: [SaludController],
})
export class AppModule {}
