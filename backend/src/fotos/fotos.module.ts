import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module.js';
import { FotosController } from './fotos.controller.js';
import { FotosService } from './fotos.service.js';

@Module({
  imports: [AuthModule],
  controllers: [FotosController],
  providers: [FotosService],
})
export class FotosModule {}
