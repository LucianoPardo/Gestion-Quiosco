import { Controller, Get, Param, Query } from '@nestjs/common';
import { ApiCookieAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { COOKIE_SESION } from '../auth/sesion.constants.js';
import { idSchema } from '../comun/esquemas.js';
import { PermisoComercio } from '../comercios/permiso-comercio.decorator.js';
import { ResumenService } from './resumen.service.js';
import type { Resumen } from './resumen.schemas.js';
import { mesSchema, type ResumenDelMes } from './resumen-del-mes.js';

@ApiTags('Resumen (dashboard)')
@ApiCookieAuth(COOKIE_SESION)
@Controller('comercios/:comercioId/resumen')
export class ResumenController {
  constructor(private readonly resumen: ResumenService) {}

  @ApiOperation({
    summary: 'Números del dashboard',
    description:
      'Ventas y pagos de hoy (comparados con ayer a la misma hora), deuda pendiente y clientes con deuda (comparados con el cierre de ayer) y los últimos movimientos. Cualquier miembro del comercio.',
  })
  @PermisoComercio('ver')
  @Get()
  obtener(
    @Param('comercioId', { schema: idSchema }) comercioId: number,
  ): Promise<Resumen> {
    return this.resumen.obtener(comercioId);
  }

  @ApiOperation({
    summary: 'Resumen de un mes',
    description:
      'Lo vendido (contado y fiado) y lo cobrado en el mes, la ganancia, las ventas de cada día y los 5 productos más vendidos y los 5 clientes que más compraron. Sin `mes`, el actual. Cualquier miembro del comercio.',
  })
  @PermisoComercio('ver')
  @Get('mes')
  delMes(
    @Param('comercioId', { schema: idSchema }) comercioId: number,
    @Query('mes', { schema: mesSchema.optional() }) mes?: string,
  ): Promise<ResumenDelMes> {
    return this.resumen.delMes(comercioId, mes);
  }
}
