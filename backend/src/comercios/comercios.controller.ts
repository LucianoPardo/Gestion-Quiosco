import { Body, Controller, Get, Patch } from '@nestjs/common';
import { IdComercio } from '../comun/codigos-de-la-ruta.js';
import { CurrentUser } from '@nestjs/authentication';
import { ApiCookieAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { COOKIE_SESION } from '../auth/sesion.constants.js';
import { PermisoComercio } from './permiso-comercio.decorator.js';
import { ComerciosService } from './comercios.service.js';
import {
  modificarComercioSchema,
  type ComercioRespuesta,
  type ImpedimentosRespuesta,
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
  obtener(@IdComercio() comercioId: number): Promise<ComercioRespuesta> {
    return this.comercios.obtener(comercioId);
  }

  @ApiOperation({
    summary: 'Lo que impide apagar una función',
    description:
      'Solo el dueño. Por qué hoy no se puede apagar el fiado (deudas o pedidos para fiar) o la venta por peso (productos por kilo); null si se puede.',
  })
  @PermisoComercio('administrar')
  @Get('impedimentos')
  impedimentos(
    @IdComercio() comercioId: number,
  ): Promise<ImpedimentosRespuesta> {
    return this.comercios.impedimentos(comercioId);
  }

  @ApiOperation({
    summary: 'Modificar los datos del comercio',
    description:
      'Solo el dueño. También prende o apaga las funciones que usa: apagar una no borra ningún dato.',
  })
  @PermisoComercio('administrar')
  @Patch()
  modificar(
    @IdComercio() comercioId: number,
    @CurrentUser('id') usuarioId: number,
    @Body({ schema: modificarComercioSchema }) datos: ModificarComercio,
  ): Promise<ComercioRespuesta> {
    return this.comercios.modificar(comercioId, usuarioId, datos);
  }
}
