import { Controller, Get } from '@nestjs/common';
import { Public } from '@nestjs/authentication';
import { SkipThrottle } from '@nestjs/throttler';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { PrismaService } from '../prisma/prisma.service.js';

@ApiTags('Salud')
@Public()
@SkipThrottle()
@Controller('salud')
export class SaludController {
  constructor(private readonly prisma: PrismaService) {}

  @ApiOperation({
    summary: 'Estado del servidor y de la conexión a la base de datos',
  })
  @Get()
  async estado() {
    await this.prisma.$queryRaw`SELECT 1`;
    return { estado: 'ok', baseDeDatos: 'ok' };
  }
}
