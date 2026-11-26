import {
  Body,
  Controller,
  Get,
  HttpCode,
  Param,
  Post,
  Query,
} from '@nestjs/common';
import { CurrentUser } from '@nestjs/authentication';
import { ApiCookieAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { COOKIE_SESION } from '../auth/sesion.constants.js';
import { anularSchema, idSchema, type Anular } from '../comun/esquemas.js';
import type { Pagina } from '../comun/paginacion.js';
import { PermisoComercio } from '../comercios/permiso-comercio.decorator.js';
import { PagosService } from './pagos.service.js';
import {
  filtroPagosSchema,
  registrarPagoSchema,
  type FiltroPagos,
  type PagoAnulado,
  type PagoRegistrado,
  type PagoRespuesta,
  type RegistrarPago,
} from './pagos.schemas.js';

@ApiTags('Pagos')
@ApiCookieAuth(COOKIE_SESION)
@Controller('comercios/:comercioId')
export class PagosController {
  constructor(private readonly pagos: PagosService) {}

  @ApiOperation({
    summary: 'Registrar un pago de un cliente',
    description:
      'Requiere el permiso "cobrar". Parcial o total, pero nunca mayor a lo que debe (si no, responde 409). Devuelve cuánto sigue debiendo.',
  })
  @PermisoComercio('cobrar')
  @Post('clientes/:clienteId/pagos')
  registrar(
    @Param('comercioId', { schema: idSchema }) comercioId: number,
    @Param('clienteId', { schema: idSchema }) clienteId: number,
    @CurrentUser('id') usuarioId: number,
    @Body({ schema: registrarPagoSchema }) datos: RegistrarPago,
  ): Promise<PagoRegistrado> {
    return this.pagos.registrar(comercioId, clienteId, usuarioId, datos);
  }

  @ApiOperation({
    summary: 'Anular un pago',
    description:
      'Requiere el permiso "anular". No se borra: queda ANULADO con quién, cuándo y por qué, y vuelve a sumar a la deuda. Devuelve cuánto debe el cliente ahora.',
  })
  @PermisoComercio('anular')
  @Post('pagos/:pagoId/anular')
  @HttpCode(200)
  anular(
    @Param('comercioId', { schema: idSchema }) comercioId: number,
    @Param('pagoId', { schema: idSchema }) pagoId: number,
    @CurrentUser('id') usuarioId: number,
    @Body({ schema: anularSchema }) datos: Anular,
  ): Promise<PagoAnulado> {
    return this.pagos.anular(comercioId, pagoId, usuarioId, datos.motivo);
  }

  @ApiOperation({
    summary: 'Listar o buscar pagos',
    description:
      'Del más reciente al más viejo, paginados. Sin filtros trae los últimos. Cualquier miembro del comercio.',
  })
  @PermisoComercio('ver')
  @Get('pagos')
  listar(
    @Param('comercioId', { schema: idSchema }) comercioId: number,
    @Query({ schema: filtroPagosSchema }) filtro: FiltroPagos,
  ): Promise<Pagina<PagoRespuesta>> {
    return this.pagos.listar(comercioId, filtro);
  }
}
