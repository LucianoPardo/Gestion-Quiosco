import { Controller, HttpCode, Param, Post } from '@nestjs/common';
import { CurrentUser } from '@nestjs/authentication';
import { ApiCookieAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { COOKIE_SESION } from '../auth/sesion.constants.js';
import { idSchema } from '../comun/esquemas.js';
import { PermisoComercio } from '../comercios/permiso-comercio.decorator.js';
import {
  RecordatoriosPlazo,
  type ResumenRecordatorios,
} from './recordatorios-plazo.js';

@ApiTags('WhatsApp')
@ApiCookieAuth(COOKIE_SESION)
@Controller('comercios/:comercioId/whatsapp')
export class RecordatoriosController {
  constructor(private readonly recordatorios: RecordatoriosPlazo) {}

  @ApiOperation({
    summary: 'Mandar ya los recordatorios de plazos por vencer',
    description:
      'Solo el dueño. Lo mismo que la app hace sola cada hora desde las 10: a los clientes que aceptaron avisos y tienen un plazo que vence hoy o mañana, sin pagar todavía. No repite los que ya se intentaron hoy.',
  })
  @PermisoComercio('administrar')
  @Post('recordatorios')
  @HttpCode(200)
  mandarAhora(
    @Param('comercioId', { schema: idSchema }) comercioId: number,
    @CurrentUser('id') usuarioId: number,
  ): Promise<ResumenRecordatorios> {
    return this.recordatorios.revisar({
      comercioId,
      aunqueNoSeaLaHora: true,
      enviadoPorId: usuarioId,
    });
  }
}
