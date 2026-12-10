import { Body, Controller, Get, Post, Query } from '@nestjs/common';
import { CurrentUser } from '@nestjs/authentication';
import { ApiCookieAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { COOKIE_SESION } from '../auth/sesion.constants.js';
import { IdComercio, IdProducto } from '../comun/codigos-de-la-ruta.js';
import type { Pagina } from '../comun/paginacion.js';
import { PermisoComercio } from '../comercios/permiso-comercio.decorator.js';
import type { ProductoRespuesta } from '../productos/productos.schemas.js';
import { StockService } from './stock.service.js';
import {
  ajusteStockSchema,
  filtroMovimientosSchema,
  type AjusteStock,
  type CostosDeProducto,
  type FiltroMovimientos,
  type MovimientoStockRespuesta,
} from './stock.schemas.js';

@ApiTags('Stock')
@ApiCookieAuth(COOKIE_SESION)
@Controller('comercios/:comercioId/productos/:productoId')
export class StockController {
  constructor(private readonly stock: StockService) {}

  @ApiOperation({
    summary: 'Movimientos del stock de un producto',
    description:
      'El libro de entradas y salidas, del más nuevo al más viejo: ventas, compras, anulaciones, conteos y ajustes. Cualquier miembro del comercio.',
  })
  @PermisoComercio('ver')
  @Get('movimientos')
  movimientos(
    @IdComercio() comercioId: number,
    @IdProducto() productoId: number,
    @Query({ schema: filtroMovimientosSchema }) filtro: FiltroMovimientos,
  ): Promise<Pagina<MovimientoStockRespuesta>> {
    return this.stock.movimientos(comercioId, productoId, filtro);
  }

  @ApiOperation({
    summary: 'Costos y tandas de un producto',
    description:
      'El costo de la última compra, el promedio y lo próximo que sale por PEPS, y las tandas con unidades (de la más vieja a la más nueva). Muestra costos: requiere el permiso "gestionar productos".',
  })
  @PermisoComercio('gestionarProductos')
  @Get('costos')
  costos(
    @IdComercio() comercioId: number,
    @IdProducto() productoId: number,
  ): Promise<CostosDeProducto> {
    return this.stock.costos(comercioId, productoId);
  }

  @ApiOperation({
    summary: 'Ajustar el stock de un producto',
    description:
      'Un conteo (cuántas hay) o una salida por rotura, vencimiento o faltante. Queda en el libro de movimientos con quién y cuándo. Devuelve el producto como queda. Requiere el permiso "gestionar productos".',
  })
  @PermisoComercio('gestionarProductos')
  @Post('ajustes')
  ajustar(
    @IdComercio() comercioId: number,
    @IdProducto() productoId: number,
    @CurrentUser('id') usuarioId: number,
    @Body({ schema: ajusteStockSchema }) datos: AjusteStock,
  ): Promise<ProductoRespuesta> {
    return this.stock.ajustar(comercioId, productoId, usuarioId, datos);
  }
}
