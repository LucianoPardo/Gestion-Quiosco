import { z } from 'zod';
import { SIN_FIADO_NO_HAY_WHATSAPP } from '../comercios/funciones.js';

/** Email normalizado: sin espacios y en minúsculas. */
export const emailSchema = z
  .string()
  .trim()
  .toLowerCase()
  .max(191)
  .pipe(z.email('Ingresá un email válido'));

/** Reglas para una contraseña nueva (registro y alta de empleados). */
export const passwordNuevaSchema = z
  .string()
  .min(8, 'La contraseña debe tener al menos 8 caracteres')
  .max(128);

export const registroSchema = z.strictObject({
  nombre: z.string().trim().min(2).max(100).meta({ example: 'Rosa Medina' }),
  email: emailSchema.meta({ example: 'rosa@ejemplo.com' }),
  password: passwordNuevaSchema.meta({ example: 'Demo1234!' }),
  nombreComercio: z
    .string()
    .trim()
    .min(2)
    .max(120)
    .meta({ example: 'Almacén La Esquina' }),
  funciones: z
    .strictObject({
      usaFiado: z.boolean(),
      usaWhatsapp: z.boolean(),
      usaStock: z.boolean(),
      usaCosto: z.boolean(),
      vendePorPeso: z.boolean(),
      recibePedidos: z.boolean(),
    })
    // Los avisos por WhatsApp son para recordar deudas: sin fiado, no.
    .refine((f) => f.usaFiado || !f.usaWhatsapp, {
      message: SIN_FIADO_NO_HAY_WHATSAPP,
      path: ['usaWhatsapp'],
    })
    .optional()
    .meta({
      description:
        'Lo que contestó al registrarse ("¿Qué vas a usar?"). Sin esto, el comercio arranca con todo prendido menos los pedidos. Después se cambia en Configuración.',
      example: {
        usaFiado: true,
        usaWhatsapp: false,
        usaStock: false,
        usaCosto: false,
        vendePorPeso: true,
        recibePedidos: false,
      },
    }),
});
export type Registro = z.infer<typeof registroSchema>;

/**
 * Registro de un cliente: solo la cuenta. Los comercios los suma después,
 * ya con la sesión iniciada, con el código que le dé cada uno.
 */
export const registroClienteSchema = z.strictObject({
  nombre: z.string().trim().min(2).max(100).meta({ example: 'Carlos Ruiz' }),
  email: emailSchema.meta({ example: 'carlos@ejemplo.com' }),
  password: passwordNuevaSchema.meta({ example: 'Demo1234!' }),
});
export type RegistroCliente = z.infer<typeof registroClienteSchema>;

export const loginSchema = z.strictObject({
  email: emailSchema.meta({ example: 'dueno@quiosco.test' }),
  // Al iniciar sesión no se validan reglas de largo: solo se compara.
  password: z
    .string()
    .min(1, 'Ingresá tu contraseña')
    .max(128)
    .meta({ example: 'Demo1234!' }),
});
export type Login = z.infer<typeof loginSchema>;

export const cambiarPasswordSchema = z.strictObject({
  actual: z
    .string()
    .min(1, 'Ingresá tu contraseña actual')
    .max(128)
    .meta({ example: 'Demo1234!' }),
  nueva: passwordNuevaSchema.meta({ example: 'OtraClave2026!' }),
});
export type CambiarPassword = z.infer<typeof cambiarPasswordSchema>;

/** Lo que cada usuario puede cambiar de su perfil (el email no: es su usuario). */
export const modificarPerfilSchema = z.strictObject({
  nombre: z.string().trim().min(2).max(100).meta({ example: 'Rosa Medina' }),
});
export type ModificarPerfil = z.infer<typeof modificarPerfilSchema>;
