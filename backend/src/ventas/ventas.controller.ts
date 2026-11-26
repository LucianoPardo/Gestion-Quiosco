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
import type { UsuarioAutenticado } from '../auth/usuario-autenticado.js';
import { anularSchema, idSchema, type Anular } from '../comun/esquemas.js';
import type { Pagina } from '../comun/paginacion.js';
import { PermisoComercio } from '../comercios/permiso-comercio.decorator.js';
import { VentasService } from './ventas.service.js';
import {
  corregirVentaSchema,
  crearVentaSchema,
  filtroVentasSchema,
  type CorregirVenta,
  type CrearVenta,
  type FiltroVentas,
  type VentaDetalle,
  type VentaResumen,
} from './ventas.schemas.js';

@ApiTags('Ventas')
@ApiCookieAuth(COOKIE_SESION)
@Controller('comercios/:comercioId/ventas')
export class VentasController {
  constructor(private readonly ventas: VentasService) {}

  @ApiOperation({
    summary: 'Registrar una venta al contado o fiada',
    description:
      'Requiere el permiso "vender". El precio de cada producto se toma de la lista de precios en ese momento. Fiado solo si el cliente tiene crédito habilitado, no tiene un plazo vencido y no se pasa del límite (si no, responde 409 con el motivo).',
  })
  @PermisoComercio('vender')
  @Post()
  registrar(
    @Param('comercioId', { schema: idSchema }) comercioId: number,
    @CurrentUser('id') usuarioId: number,
    @Body({ schema: crearVentaSchema }) datos: CrearVenta,
  ): Promise<VentaDetalle> {
    return this.ventas.registrar(comercioId, usuarioId, datos);
  }

  @ApiOperation({
    summary: 'Listar o buscar ventas',
    description:
      'De la más reciente a la más vieja, paginadas. Sin filtros trae las últimas; con filtros (fechas, cliente, tipo, estado) busca ventas viejas o una en concreto. No incluye los saldos iniciales. Cualquier miembro del comercio.',
  })
  @PermisoComercio('ver')
  @Get()
  listar(
    @Param('comercioId', { schema: idSchema }) comercioId: number,
    @Query({ schema: filtroVentasSchema }) filtro: FiltroVentas,
  ): Promise<Pagina<VentaResumen>> {
    return this.ventas.listar(comercioId, filtro);
  }

  @ApiOperation({ summary: 'Ver una venta con sus renglones' })
  @PermisoComercio('ver')
  @Get(':ventaId')
  obtener(
    @Param('comercioId', { schema: idSchema }) comercioId: number,
    @Param('ventaId', { schema: idSchema }) ventaId: number,
  ): Promise<VentaDetalle> {
    return this.ventas.obtener(comercioId, ventaId);
  }

  @ApiOperation({
    summary: 'Anular una venta',
    description:
      'Requiere el permiso "anular" (el saldo inicial, solo el dueño). No se borra: queda ANULADA con quién, cuándo y por qué, y deja de contar para el saldo. Una venta fiada que el cliente ya pagó no se puede anular hasta anular el pago (no se admite saldo a favor).',
  })
  @PermisoComercio('anular')
  @Post(':ventaId/anular')
  @HttpCode(200)
  anular(
    @Param('comercioId', { schema: idSchema }) comercioId: number,
    @Param('ventaId', { schema: idSchema }) ventaId: number,
    @CurrentUser() usuario: UsuarioAutenticado,
    @Body({ schema: anularSchema }) datos: Anular,
  ): Promise<VentaDetalle> {
    return this.ventas.anular(comercioId, usuario, ventaId, datos.motivo);
  }

  @ApiOperation({
    summary: 'Corregir una venta',
    description:
      'Requiere los permisos "vender" y "anular". Anula la venta y registra la correcta, enlazadas entre sí. Devuelve la venta nueva. Si la nueva no se puede registrar, la original queda como estaba.',
  })
  @PermisoComercio('corregir')
  @Post(':ventaId/corregir')
  corregir(
    @Param('comercioId', { schema: idSchema }) comercioId: number,
    @Param('ventaId', { schema: idSchema }) ventaId: number,
    @CurrentUser('id') usuarioId: number,
    @Body({ schema: corregirVentaSchema }) datos: CorregirVenta,
  ): Promise<VentaDetalle> {
    return this.ventas.corregir(comercioId, usuarioId, ventaId, datos);
  }
}
