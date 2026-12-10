import { Controller, Get, Query, StreamableFile } from '@nestjs/common';
import { ApiCookieAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { COOKIE_SESION } from '../auth/sesion.constants.js';
import { IdComercio } from '../comun/codigos-de-la-ruta.js';
import { TIPO_XLSX } from '../comun/planilla/xlsx.js';
import { PermisoComercio } from '../comercios/permiso-comercio.decorator.js';
import { mesSchema } from '../resumen/resumen-del-mes.js';
import { InventarioService } from './inventario.service.js';
import type { InventarioDelMes } from './mes-del-inventario.js';
import type { Inventario } from './numeros-del-inventario.js';

/**
 * Los números del inventario para el contador. Muestran costos y lo que
 * vale la mercadería: requieren el permiso "gestionar productos", como
 * las compras.
 */
@ApiTags('Inventario (números)')
@ApiCookieAuth(COOKIE_SESION)
@Controller('comercios/:comercioId/inventario')
export class InventarioController {
  constructor(private readonly inventario: InventarioService) {}

  @ApiOperation({
    summary: 'La mercadería de hoy',
    description:
      'Cuánto vale lo que hay (con el método de costo del comercio, y con el otro para comparar), y de cada producto: lo vendido en los últimos 30 días, para cuántos días alcanza, cuántos días lleva sin venderse, si está parado (30 días o más) y cuánto tardaron sus últimas tandas en venderse.',
  })
  @PermisoComercio('gestionarProductos')
  @Get()
  obtener(@IdComercio() comercioId: number): Promise<Inventario> {
    return this.inventario.obtener(comercioId);
  }

  @ApiOperation({
    summary: 'Compras contra ventas de un mes',
    description:
      'Lo comprado (por fecha de factura), lo vendido, lo que costó lo vendido, la ganancia y las pérdidas (roturas, vencidos, faltantes y conteos que dieron menos), en total y por producto. Sin `mes`, el actual.',
  })
  @PermisoComercio('gestionarProductos')
  @Get('mes')
  delMes(
    @IdComercio() comercioId: number,
    @Query('mes', { schema: mesSchema.optional() }) mes?: string,
  ): Promise<InventarioDelMes> {
    return this.inventario.delMes(comercioId, mes);
  }

  @ApiOperation({
    summary: 'Descargar la planilla para el contador',
    description:
      'Un archivo de Excel (.xlsx) con la mercadería de hoy y el mes elegido: resumen, mercadería, productos del mes, compras del mes y tandas terminadas. Sin `mes`, el actual.',
  })
  @PermisoComercio('gestionarProductos')
  @Get('planilla')
  async planilla(
    @IdComercio() comercioId: number,
    @Query('mes', { schema: mesSchema.optional() }) mes?: string,
  ): Promise<StreamableFile> {
    const { archivo, nombre } = await this.inventario.planilla(comercioId, mes);
    return new StreamableFile(archivo, {
      type: TIPO_XLSX,
      disposition: `attachment; filename="${nombre}"`,
      length: archivo.length,
    });
  }
}
