import { z } from 'zod';

/**
 * Variables de entorno que necesita la aplicación. Se validan al arrancar:
 * si falta alguna o tiene un formato inválido, el servidor no inicia
 * (mejor fallar al arrancar que en medio de una venta).
 */
export const esquemaEntorno = z.object({
  NODE_ENV: z
    .enum(['development', 'test', 'production'])
    .default('development'),
  PORT: z.coerce.number().int().positive().default(3000),
  DATABASE_URL: z
    .string()
    .startsWith('mysql://', 'DATABASE_URL debe empezar con mysql://'),
  JWT_SECRET: z
    .string()
    .min(32, 'JWT_SECRET debe tener al menos 32 caracteres'),
});

export type Entorno = z.infer<typeof esquemaEntorno>;
