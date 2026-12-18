import { Body, Controller, Get, HttpCode, Post, Query } from '@nestjs/common';
import { CurrentUser } from '@nestjs/authentication';
import { ApiCookieAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { COOKIE_SESION } from '../auth/sesion.constants.js';
import { IdComercio, IdPedido } from '../comun/codigos-de-la-ruta.js';
import type { Pagina } from '../comun/paginacion.js';
import { PermisoComercio } from '../comercios/permiso-comercio.decorator.js';
import { PedidosService } from './pedidos.service.js';
import {
  filtroPedidosSchema,
  pedidoListoSchema,
  rechazarPedidoSchema,
  type FiltroPedidos,
  type PedidoDelComercio,
  type PedidoListo,
  type RechazarPedido,
  type ResumenPedidos,
} from './pedidos.schemas.js';

/** Los pedidos que recibe el comercio. Los atiende quien puede vender. */
@ApiTags('Pedidos')
@ApiCookieAuth(COOKIE_SESION)
@Controller('comercios/:comercioId/pedidos')
export class PedidosController {
  constructor(private readonly pedidos: PedidosService) {}

  @ApiOperation({
    summary: 'Pedidos recibidos',
    description:
      'Requiere el permiso "vender". Los abiertos van por orden de llegada; los cerrados, del último al primero. Cada renglón dice cuánto queda (en unidades, o en gramos si va por peso).',
  })
  @PermisoComercio('vender')
  @Get()
  listar(
    @IdComercio() comercioId: number,
    @Query({ schema: filtroPedidosSchema }) filtro: FiltroPedidos,
  ): Promise<Pagina<PedidoDelComercio>> {
    return this.pedidos.listar(comercioId, filtro);
  }

  // Antes que :pedidoId, para que "resumen" no se tome como un código.
  @ApiOperation({
    summary: 'Cuántos pedidos hay por preparar y por retirar',
    description: 'Requiere el permiso "vender".',
  })
  @PermisoComercio('vender')
  @Get('resumen')
  resumen(@IdComercio() comercioId: number): Promise<ResumenPedidos> {
    return this.pedidos.resumen(comercioId);
  }

  @ApiOperation({
    summary: 'Ver un pedido',
    description: 'Requiere el permiso "vender".',
  })
  @PermisoComercio('vender')
  @Get(':pedidoId')
  obtener(
    @IdComercio() comercioId: number,
    @IdPedido() pedidoId: number,
  ): Promise<PedidoDelComercio> {
    return this.pedidos.obtener(comercioId, pedidoId);
  }

  @ApiOperation({
    summary: 'Marcar un pedido como listo para retirar',
    description:
      'Requiere el permiso "vender". El cliente lo ve en su panel. Si el pedido lleva algo que se vende por peso, hay que mandar lo que pesó cada cosa: el total pasa a ser el confirmado. Para entregarlo se registra la venta con su pedidoId (POST /ventas).',
  })
  @PermisoComercio('vender')
  @Post(':pedidoId/listo')
  @HttpCode(200)
  listo(
    @IdComercio() comercioId: number,
    @IdPedido() pedidoId: number,
    @CurrentUser('id') usuarioId: number,
    @Body({ schema: pedidoListoSchema }) datos: PedidoListo,
  ): Promise<PedidoDelComercio> {
    return this.pedidos.marcarListo(comercioId, pedidoId, usuarioId, datos);
  }

  @ApiOperation({
    summary: 'Rechazar un pedido',
    description:
      'Requiere el permiso "vender". Sirve también si el cliente no pasó a buscarlo. El motivo lo ve el cliente. Como el pedido no movió el stock ni la deuda, no hay nada que corregir.',
  })
  @PermisoComercio('vender')
  @Post(':pedidoId/rechazar')
  @HttpCode(200)
  rechazar(
    @IdComercio() comercioId: number,
    @IdPedido() pedidoId: number,
    @CurrentUser('id') usuarioId: number,
    @Body({ schema: rechazarPedidoSchema }) datos: RechazarPedido,
  ): Promise<PedidoDelComercio> {
    return this.pedidos.rechazar(comercioId, pedidoId, usuarioId, datos.motivo);
  }
}
