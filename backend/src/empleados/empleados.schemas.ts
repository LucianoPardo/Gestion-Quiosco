import { z } from 'zod';
import { emailSchema, passwordNuevaSchema } from '../auth/auth.schemas.js';
import {
  MENSAJE_SIN_CAMBIOS,
  textoSchema,
  tieneAlgunCampo,
} from '../comun/esquemas.js';
import type { MapaPermisos } from '../comun/permisos.js';
import { codigoVinculacionSchema } from '../clientes/codigo-vinculacion.js';

/** Permisos que el dueño puede activar o desactivar (los omitidos no cambian). */
const permisosSchema = z.strictObject({
  vender: z.boolean().optional(),
  cobrar: z.boolean().optional(),
  anular: z.boolean().optional(),
  gestionarProductos: z.boolean().optional(),
  gestionarClientes: z.boolean().optional(),
});

export const crearEmpleadoSchema = z.strictObject({
  nombre: textoSchema(2, 100).meta({ example: 'Tomás Herrera' }),
  email: emailSchema.meta({ example: 'tomas@ejemplo.com' }),
  /** Contraseña inicial: el dueño se la comunica al empleado. */
  password: passwordNuevaSchema.meta({ example: 'Inicio1234!' }),
  /** Los permisos no enviados quedan desactivados. */
  permisos: permisosSchema
    .default({})
    .meta({ example: { vender: true, cobrar: true } }),
});
export type CrearEmpleado = z.infer<typeof crearEmpleadoSchema>;

export const modificarEmpleadoSchema = z
  .strictObject({
    /** false = dar de baja (no se borra); true = reactivar. */
    activo: z.boolean().optional(),
    permisos: permisosSchema
      .optional()
      .meta({ example: { anular: true, gestionarClientes: false } }),
  })
  .refine(tieneAlgunCampo, MENSAJE_SIN_CAMBIOS);
export type ModificarEmpleado = z.infer<typeof modificarEmpleadoSchema>;

/**
 * Agregar como empleado a alguien que ya tiene cuenta en la app, con el
 * código que genera en "Mis compras" (el mismo con el que un comercio lo
 * agrega como cliente). El dueño nunca conoce su contraseña.
 */
export const agregarConCodigoSchema = z.strictObject({
  codigo: codigoVinculacionSchema,
  /** Los permisos no enviados quedan desactivados. */
  permisos: permisosSchema
    .default({})
    .meta({ example: { vender: true, cobrar: true } }),
});
export type AgregarEmpleadoConCodigo = z.infer<typeof agregarConCodigoSchema>;

/** Contraseña nueva para un empleado que se olvidó la suya. */
export const restablecerPasswordSchema = z.strictObject({
  password: passwordNuevaSchema.meta({ example: 'Nueva1234!' }),
});
export type RestablecerPassword = z.infer<typeof restablecerPasswordSchema>;

/** Lo que la API devuelve de un empleado. */
export interface EmpleadoRespuesta {
  /**
   * Código de la membresía (12 letras y números): el que va en la URL para
   * modificarlo. No es el de su usuario: la misma persona puede trabajar
   * en otro comercio.
   */
  id: string;
  nombre: string;
  email: string;
  /** URL de su foto de perfil, o null si no subió ninguna. */
  foto: string | null;
  activo: boolean;
  permisos: MapaPermisos;
  creadoEn: Date;
}
