import { Module } from '@nestjs/common';
import { InventarioController } from './inventario.controller.js';
import { InventarioService } from './inventario.service.js';

/** Los números del inventario (v3, fase 3): solo leen. */
@Module({
  controllers: [InventarioController],
  providers: [InventarioService],
})
export class InventarioModule {}
