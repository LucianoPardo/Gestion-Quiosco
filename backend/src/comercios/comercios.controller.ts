import { Body, Controller, Get, Param, Patch } from '@nestjs/common';
import { CurrentUser } from '@nestjs/authentication';
import { ApiCookieAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { COOKIE_SESION } from '../auth/sesion.constants.js';
import { idSchema } from '../comun/esquemas.js';
import { PermisoComercio } from './permiso-comercio.decorator.js';
import { ComerciosService } from './comercios.service.js';
import {
  modificarComercioSchema,
  type ComercioRespuesta,
  type ModificarComercio,
} from './comercios.schemas.js';

@ApiTags('Comercio')
@ApiCookieAuth(COOKIE_SESION)
@Controller('comercios/:comercioId')
export class ComerciosController {
  constructor(private readonly comercios: ComerciosService) {}

  @ApiOperation({ summary: 'Datos del comercio' })
  @PermisoComercio('ver')
  @Get()
  obtener(
    @Param('comercioId', { schema: idSchema }) comercioId: number,
  ): Promise<ComercioRespuesta> {
    return this.comercios.obtener(comercioId);
  }

  @ApiOperation({
    summary: 'Modificar los datos del comercio',
    description: 'Solo el dueño.',
  })
  @PermisoComercio('administrar')
  @Patch()
  modificar(
    @Param('comercioId', { schema: idSchema }) comercioId: number,
    @CurrentUser('id') usuarioId: number,
    @Body({ schema: modificarComercioSchema }) datos: ModificarComercio,
  ): Promise<ComercioRespuesta> {
    return this.comercios.modificar(comercioId, usuarioId, datos);
  }
}
