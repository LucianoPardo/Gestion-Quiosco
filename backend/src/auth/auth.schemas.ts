import { z } from 'zod';
import { codigoVinculacionSchema } from '../clientes/codigo-vinculacion.js';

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
});
export type Registro = z.infer<typeof registroSchema>;

/** Registro de un cliente con el código que le dio el comercio. */
export const registroClienteSchema = z.strictObject({
  nombre: z.string().trim().min(2).max(100).meta({ example: 'Carlos Ruiz' }),
  email: emailSchema.meta({ example: 'carlos@ejemplo.com' }),
  password: passwordNuevaSchema.meta({ example: 'Demo1234!' }),
  codigo: codigoVinculacionSchema,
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
