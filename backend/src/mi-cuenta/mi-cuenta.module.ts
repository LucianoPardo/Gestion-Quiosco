import { Module } from '@nestjs/common';
import { ClientesModule } from '../clientes/clientes.module.js';
import { MiCuentaController } from './mi-cuenta.controller.js';
import { MiCuentaService } from './mi-cuenta.service.js';

@Module({
  imports: [ClientesModule],
  controllers: [MiCuentaController],
  providers: [MiCuentaService],
})
export class MiCuentaModule {}
