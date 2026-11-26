import { Module } from '@nestjs/common';
import { CreditoController } from './credito.controller.js';
import { CreditoService } from './credito.service.js';

@Module({
  controllers: [CreditoController],
  providers: [CreditoService],
})
export class CreditoModule {}
