import { Module } from '@nestjs/common';
import { VentasController } from './ventas.controller.js';
import { VentasService } from './ventas.service.js';
import { VentaAlContado } from './tipos-venta/venta-al-contado.js';
import { VentaACredito } from './tipos-venta/venta-a-credito.js';

@Module({
  controllers: [VentasController],
  // Las estrategias de cada tipo de venta (patrón Strategy) se registran
  // como providers para que Nest se las pase a VentasService.
  providers: [VentasService, VentaAlContado, VentaACredito],
})
export class VentasModule {}
