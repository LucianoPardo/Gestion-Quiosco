import { Body, Controller, Get, Param, Put } from '@nestjs/common';
import { CurrentUser } from '@nestjs/authentication';
import { ApiCookieAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { COOKIE_SESION } from '../auth/sesion.constants.js';
import { idSchema } from '../comun/esquemas.js';
import { PermisoComercio } from '../comercios/permiso-comercio.decorator.js';
import { CreditoService } from './credito.service.js';
import {
  fijarCreditoSchema,
  type CreditoRespuesta,
  type FijarCredito,
} from './credito.schemas.js';

@ApiTags('Crédito')
@ApiCookieAuth(COOKIE_SESION)
@Controller('comercios/:comercioId/clientes/:clienteId/credito')
export class CreditoController {
  constructor(private readonly credito: CreditoService) {}

  @ApiOperation({
    summary: 'Ver el crédito de un cliente',
    description:
      'Condición vigente, cuánto más puede fiar y, si no puede, por qué. Cualquier miembro del comercio.',
  })
  @PermisoComercio('ver')
  @Get()
  obtener(
    @Param('comercioId', { schema: idSchema }) comercioId: number,
    @Param('clienteId', { schema: idSchema }) clienteId: number,
  ): Promise<CreditoRespuesta> {
    return this.credito.obtener(comercioId, clienteId);
  }

  @ApiOperation({
    summary: 'Fijar o cambiar el crédito de un cliente',
    description:
      'Solo el dueño. Reemplaza la condición completa (lo que no se mande queda sin límite o sin plazo). La anterior queda en el historial.',
  })
  @PermisoComercio('administrar')
  @Put()
  fijar(
    @Param('comercioId', { schema: idSchema }) comercioId: number,
    @Param('clienteId', { schema: idSchema }) clienteId: number,
    @CurrentUser('id') usuarioId: number,
    @Body({ schema: fijarCreditoSchema }) datos: FijarCredito,
  ): Promise<CreditoRespuesta> {
    return this.credito.fijar(comercioId, clienteId, usuarioId, datos);
  }
}
