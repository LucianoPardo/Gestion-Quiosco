import { Body, Controller, Get, HttpCode, Post, Query } from '@nestjs/common';
import { CurrentUser } from '@nestjs/authentication';
import { ApiCookieAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { COOKIE_SESION } from '../auth/sesion.constants.js';
import { IdComercio, IdCompra } from '../comun/codigos-de-la-ruta.js';
import { anularSchema, type Anular } from '../comun/esquemas.js';
import type { Pagina } from '../comun/paginacion.js';
import { PermisoComercio } from '../comercios/permiso-comercio.decorator.js';
import { ComprasService } from './compras.service.js';
import {
  crearCompraSchema,
  filtroComprasSchema,
  type CompraDetalle,
  type CompraResumen,
  type CrearCompra,
  type FiltroCompras,
} from './compras.schemas.js';

/**
 * Las compras muestran costos: verlas y cargarlas pide el permiso
 * "gestionar productos" (el mismo que ve el costo de los productos).
 */
@ApiTags('Compras')
@ApiCookieAuth(COOKIE_SESION)
@Controller('comercios/:comercioId/compras')
export class ComprasController {
  constructor(private readonly compras: ComprasService) {}

  @ApiOperation({
    summary: 'Listar compras',
    description:
      'De la factura más reciente a la más vieja, con filtros por fecha, proveedor y estado. Requiere el permiso "gestionar productos".',
  })
  @PermisoComercio('gestionarProductos')
  @Get()
  listar(
    @IdComercio() comercioId: number,
    @Query({ schema: filtroComprasSchema }) filtro: FiltroCompras,
  ): Promise<Pagina<CompraResumen>> {
    return this.compras.listar(comercioId, filtro);
  }

  @ApiOperation({
    summary: 'Cargar una compra',
    description:
      'Suma al stock lo que entró (una tanda por renglón), actualiza el costo de cada producto y, si se pide, su precio de venta. Requiere el permiso "gestionar productos".',
  })
  @PermisoComercio('gestionarProductos')
  @Post()
  registrar(
    @IdComercio() comercioId: number,
    @CurrentUser('id') usuarioId: number,
    @Body({ schema: crearCompraSchema }) datos: CrearCompra,
  ): Promise<CompraDetalle> {
    return this.compras.registrar(comercioId, usuarioId, datos);
  }

  @ApiOperation({
    summary: 'Ver una compra',
    description: 'Con sus renglones y lo que queda de cada uno.',
  })
  @PermisoComercio('gestionarProductos')
  @Get(':compraId')
  obtener(
    @IdComercio() comercioId: number,
    @IdCompra() compraId: number,
  ): Promise<CompraDetalle> {
    return this.compras.obtener(comercioId, compraId);
  }

  @ApiOperation({
    summary: 'Anular una compra',
    description:
      'Queda en el historial como anulada, y lo que había traído sale del stock (aunque ya se haya vendido una parte: las ventas conservan su costo). Requiere el permiso "gestionar productos".',
  })
  @PermisoComercio('gestionarProductos')
  @Post(':compraId/anular')
  @HttpCode(200)
  anular(
    @IdComercio() comercioId: number,
    @IdCompra() compraId: number,
    @CurrentUser('id') usuarioId: number,
    @Body({ schema: anularSchema }) datos: Anular,
  ): Promise<CompraDetalle> {
    return this.compras.anular(comercioId, usuarioId, compraId, datos.motivo);
  }
}
