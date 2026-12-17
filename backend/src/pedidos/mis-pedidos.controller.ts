import { Body, Controller, Get, HttpCode, Post } from '@nestjs/common';
import { CurrentUser } from '@nestjs/authentication';
import { Can } from '@nestjs/authorization';
import { ApiCookieAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { COOKIE_SESION } from '../auth/sesion.constants.js';
import { IdComercio, IdPedido } from '../comun/codigos-de-la-ruta.js';
import { MisPedidosService } from './mis-pedidos.service.js';
import {
  crearPedidoSchema,
  type CatalogoParaPedir,
  type CrearPedido,
  type MiPedido,
  type MisPedidos,
} from './pedidos.schemas.js';

/**
 * Los pedidos del cliente, siempre en UNO de sus comercios. Cualquier
 * usuario con sesión puede usarlo (@Can.Anyone): el servicio responde 404
 * si no es cliente del comercio de la dirección.
 */
@ApiTags('Mi cuenta (panel del cliente)')
@ApiCookieAuth(COOKIE_SESION)
@Controller('mi-cuenta/comercios/:comercioId')
export class MisPedidosController {
  constructor(private readonly misPedidos: MisPedidosService) {}

  @ApiOperation({
    summary: 'Productos que puedo pedir en un comercio',
    description:
      'Solo los de ese comercio, y solo si soy su cliente y recibe pedidos. Trae el nombre, el precio y si hay; nunca el costo ni cuántas unidades quedan.',
  })
  @Can.Anyone()
  @Get('productos')
  productos(
    @CurrentUser('id') usuarioId: number,
    @IdComercio() comercioId: number,
  ): Promise<CatalogoParaPedir> {
    return this.misPedidos.catalogo(usuarioId, comercioId);
  }

  @ApiOperation({
    summary: 'Mis pedidos en un comercio',
    description: 'Los abiertos y los últimos que se cerraron.',
  })
  @Can.Anyone()
  @Get('pedidos')
  listar(
    @CurrentUser('id') usuarioId: number,
    @IdComercio() comercioId: number,
  ): Promise<MisPedidos> {
    return this.misPedidos.listar(usuarioId, comercioId);
  }

  @ApiOperation({
    summary: 'Hacer un pedido para pasar a buscar',
    description:
      'Queda guardado con los precios de este momento. No es una venta: el stock y la deuda cambian recién al retirarlo. Fiado solo si puedo (se vuelve a revisar al entregar).',
  })
  @Can.Anyone()
  @Post('pedidos')
  crear(
    @CurrentUser('id') usuarioId: number,
    @IdComercio() comercioId: number,
    @Body({ schema: crearPedidoSchema }) datos: CrearPedido,
  ): Promise<MiPedido> {
    return this.misPedidos.crear(usuarioId, comercioId, datos);
  }

  @ApiOperation({
    summary: 'Cancelar un pedido mío',
    description: 'Solo mientras el comercio no lo preparó.',
  })
  @Can.Anyone()
  @Post('pedidos/:pedidoId/cancelar')
  @HttpCode(200)
  cancelar(
    @CurrentUser('id') usuarioId: number,
    @IdComercio() comercioId: number,
    @IdPedido() pedidoId: number,
  ): Promise<MiPedido> {
    return this.misPedidos.cancelar(usuarioId, comercioId, pedidoId);
  }
}
