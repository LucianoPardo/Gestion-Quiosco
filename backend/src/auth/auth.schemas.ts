import { z } from 'zod';

/** Email normalizado: sin espacios y en minúsculas. */
const email = z
  .string()
  .trim()
  .toLowerCase()
  .max(191)
  .pipe(z.email('Ingresá un email válido'));

export const registroSchema = z.strictObject({
  nombre: z.string().trim().min(2).max(100),
  email,
  password: z
    .string()
    .min(8, 'La contraseña debe tener al menos 8 caracteres')
    .max(128),
  nombreComercio: z.string().trim().min(2).max(120),
});
export type Registro = z.infer<typeof registroSchema>;

export const loginSchema = z.strictObject({
  email,
  // Al iniciar sesión no se validan reglas de largo: solo se compara.
  password: z.string().min(1, 'Ingresá tu contraseña').max(128),
});
export type Login = z.infer<typeof loginSchema>;
