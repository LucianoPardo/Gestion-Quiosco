import { StandardSchemaValidationPipe } from '@nestjs/common';
import type { NestExpressApplication } from '@nestjs/platform-express';
import cookieParser from 'cookie-parser';
import helmet from 'helmet';
import { z } from 'zod';

// Mensajes de validación en español (también los de las variables de
// entorno, que se validan al crear la app).
z.config(z.locales.es());

/**
 * Configuración de la app que comparten el servidor (main.ts) y las
 * pruebas de punta a punta: así las pruebas ejercitan la misma API que
 * usa el front.
 */
export function configurarApp(app: NestExpressApplication): void {
  // Todas las rutas de la API empiezan con /api.
  app.setGlobalPrefix('api');
  // Cabeceras de seguridad HTTP.
  app.use(helmet());
  // Permite leer la cookie de sesión.
  app.use(cookieParser());
  // Valida cada cuerpo/parámetro que declare un esquema Zod (@Body({ schema })).
  app.useGlobalPipes(new StandardSchemaValidationPipe());
}
