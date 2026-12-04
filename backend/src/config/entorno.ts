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
  // WhatsApp (opcional). Sin el token y el número, los mensajes se simulan:
  // se muestran en la consola del servidor y no salen.
  WHATSAPP_TOKEN: z.string().optional(),
  WHATSAPP_PHONE_NUMBER_ID: z
    .string()
    .regex(/^\d*$/, 'WHATSAPP_PHONE_NUMBER_ID lleva solo números')
    .optional(),
  WHATSAPP_API_VERSION: z
    .string()
    .regex(/^(v\d+\.\d+)?$/, 'WHATSAPP_API_VERSION es como v23.0')
    .optional(),
  WHATSAPP_IDIOMA: z.string().optional(),
});

export type Entorno = z.infer<typeof esquemaEntorno>;
