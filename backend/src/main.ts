import { StandardSchemaValidationPipe } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { ConfigService } from '@nestjs/config';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import cookieParser from 'cookie-parser';
import helmet from 'helmet';
import { z } from 'zod';
import { AppModule } from './app.module.js';
import { COOKIE_SESION } from './auth/sesion.constants.js';

// Mensajes de validación en español.
z.config(z.locales.es());

async function bootstrap() {
  const app = await NestFactory.create<NestExpressApplication>(AppModule);

  // Todas las rutas de la API empiezan con /api.
  app.setGlobalPrefix('api');
  // Cabeceras de seguridad HTTP.
  app.use(helmet());
  // Permite leer la cookie de sesión.
  app.use(cookieParser());
  // Valida cada cuerpo/parámetro que declare un esquema Zod (@Body({ schema })).
  app.useGlobalPipes(new StandardSchemaValidationPipe());
  // Cierra la conexión a la base de forma ordenada al detener el servidor.
  app.enableShutdownHooks();

  // Documentación interactiva de la API en /api/docs.
  const documento = new DocumentBuilder()
    .setTitle('Gestión Quiosco API')
    .setDescription(
      'API para la gestión de ventas, clientes y cuentas corrientes de pequeños comercios.',
    )
    .setVersion('0.1.0')
    .addCookieAuth(COOKIE_SESION)
    .build();
  SwaggerModule.setup('api/docs', app, () =>
    SwaggerModule.createDocument(app, documento),
  );

  const config = app.get(ConfigService);
  const puerto = config.getOrThrow<number>('PORT');
  await app.listen(puerto);
  console.log(`API lista en http://localhost:${puerto}/api`);
  console.log(`Documentación en http://localhost:${puerto}/api/docs`);
}

await bootstrap();
