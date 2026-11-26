import { Controller, Get, Param } from '@nestjs/common';
import { ApiCookieAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { COOKIE_SESION } from '../auth/sesion.constants.js';
import { idSchema } from '../comun/esquemas.js';
import { PermisoComercio } from '../comercios/permiso-comercio.decorator.js';
import { ResumenService } from './resumen.service.js';
import type { Resumen } from './resumen.schemas.js';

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
}
