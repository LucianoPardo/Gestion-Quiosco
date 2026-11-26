import { Body, Controller, Get, Param, Post, Query } from '@nestjs/common';
import { CurrentUser } from '@nestjs/authentication';
import { ApiCookieAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { COOKIE_SESION } from '../auth/sesion.constants.js';
import { idSchema } from '../comun/esquemas.js';
import type { Pagina } from '../comun/paginacion.js';
import { PermisoComercio } from '../comercios/permiso-comercio.decorator.js';
import { VentasService } from './ventas.service.js';
import {
  crearVentaSchema,
  filtroVentasSchema,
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
}
