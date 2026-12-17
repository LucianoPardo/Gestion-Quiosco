import { Module } from '@nestjs/common';
import { MisPedidosController } from './mis-pedidos.controller.js';
import { MisPedidosService } from './mis-pedidos.service.js';
import { PedidosController } from './pedidos.controller.js';
import { PedidosService } from './pedidos.service.js';

/**
 * Pedidos de los clientes para pasar a buscar. Dos caras de lo mismo: la
 * del cliente (mi-cuenta/...) y la del comercio (comercios/:id/pedidos).
 */
@Module({
  controllers: [PedidosController, MisPedidosController],
  providers: [PedidosService, MisPedidosService],
})
export class PedidosModule {}
