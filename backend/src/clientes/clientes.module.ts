import { Module } from '@nestjs/common';
import { ClientesController } from './clientes.controller.js';
import { ClientesService } from './clientes.service.js';
import { CuentaCorrienteService } from './cuenta-corriente.service.js';

@Module({
  controllers: [ClientesController],
  providers: [ClientesService, CuentaCorrienteService],
  // El panel del cliente (MiCuentaModule) muestra la misma cuenta corriente.
  exports: [CuentaCorrienteService],
})
export class ClientesModule {}
