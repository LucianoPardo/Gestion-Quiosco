import { Module } from '@nestjs/common';
import { ComprasController } from './compras.controller.js';
import { ComprasService } from './compras.service.js';
import { ProveedoresController } from './proveedores.controller.js';
import { ProveedoresService } from './proveedores.service.js';

/** Compras de mercadería y proveedores. */
@Module({
  controllers: [ProveedoresController, ComprasController],
  providers: [ProveedoresService, ComprasService],
})
export class ComprasModule {}
