import {
  Injectable,
  type OnModuleDestroy,
  type OnModuleInit,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { crearAdaptadorMysql } from './adaptador-mysql.js';
import { PrismaClient } from '../generated/prisma/client.js';

/**
 * Única conexión a la base de datos de toda la aplicación.
 * Los servicios la reciben por inyección de dependencias; nunca se crea
 * un `new PrismaClient()` por separado (cada uno abriría su propio pool).
 */
@Injectable()
export class PrismaService
  extends PrismaClient
  implements OnModuleInit, OnModuleDestroy
{
  constructor(config: ConfigService) {
    super({
      adapter: crearAdaptadorMysql(config.getOrThrow<string>('DATABASE_URL')),
    });
  }

  async onModuleInit(): Promise<void> {
    await this.$connect();
  }

  async onModuleDestroy(): Promise<void> {
    await this.$disconnect();
  }
}
