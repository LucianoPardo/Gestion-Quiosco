import { Controller, Get, Param, Post } from '@nestjs/common';
import { CurrentUser } from '@nestjs/authentication';
import { ApiCookieAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { COOKIE_SESION } from '../auth/sesion.constants.js';
import { idSchema } from '../comun/esquemas.js';
import { PermisoComercio } from '../comercios/permiso-comercio.decorator.js';
import { AvisosService } from './avisos.service.js';
import type {
  MensajeWhatsappRespuesta,
  ResultadoAvisoRespuesta,
} from './whatsapp.schemas.js';

@ApiTags('WhatsApp')
@ApiCookieAuth(COOKIE_SESION)
@Controller('comercios/:comercioId/clientes/:clienteId/whatsapp')
export class WhatsappController {
  constructor(private readonly avisos: AvisosService) {}

  @ApiOperation({
    summary: 'Mandarle al cliente un aviso de su deuda por WhatsApp',
    description:
      'Requiere el permiso "cobrar". Solo si el cliente aceptó avisos por WhatsApp y debe algo (si no, 409 con el motivo). Si WhatsApp lo rechaza, responde igual 201 con estado FALLIDO y el motivo: el intento queda registrado.',
  })
  @PermisoComercio('cobrar')
  @Post('aviso-deuda')
  avisarDeuda(
    @Param('comercioId', { schema: idSchema }) comercioId: number,
    @Param('clienteId', { schema: idSchema }) clienteId: number,
    @CurrentUser('id') usuarioId: number,
  ): Promise<ResultadoAvisoRespuesta> {
    return this.avisos.avisarDeuda(comercioId, clienteId, usuarioId);
  }

  @ApiOperation({
    summary: 'Últimos mensajes de WhatsApp de un cliente',
    description:
      'Los 10 más recientes, del más nuevo al más viejo, con su resultado. Cualquier miembro del comercio.',
  })
  @PermisoComercio('ver')
  @Get()
  historial(
    @Param('comercioId', { schema: idSchema }) comercioId: number,
    @Param('clienteId', { schema: idSchema }) clienteId: number,
  ): Promise<MensajeWhatsappRespuesta[]> {
    return this.avisos.historial(comercioId, clienteId);
  }
}
