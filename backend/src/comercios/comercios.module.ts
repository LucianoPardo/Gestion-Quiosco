import { Module } from '@nestjs/common';
import { ComercioPolicy } from './comercio.policy.js';
import { ComerciosController } from './comercios.controller.js';
import { ComerciosService } from './comercios.service.js';

/**
 * Datos del comercio y la política de permisos por comercio. La política
 * se registra acá una sola vez; @nestjs/authorization la encuentra desde
 * cualquier módulo que use @PermisoComercio().
 */
@Module({
  controllers: [ComerciosController],
  providers: [ComercioPolicy, ComerciosService],
})
export class ComerciosModule {}
