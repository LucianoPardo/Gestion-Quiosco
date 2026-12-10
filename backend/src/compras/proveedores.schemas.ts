import { z } from 'zod';
import {
  MENSAJE_SIN_CAMBIOS,
  textoOpcionalSchema,
  textoSchema,
  tieneAlgunCampo,
} from '../comun/esquemas.js';

/** Teléfono para llamarlo o escribirle: números, espacios, +, - y ( ). */
const telefonoSchema = textoOpcionalSchema(30)
  .refine((texto) => texto === null || /^[0-9+()\-\s]+$/.test(texto), {
    message: 'Escribí solo números, espacios, +, - y paréntesis',
  })
  .meta({ example: '11 4555-0101' });

export const crearProveedorSchema = z.strictObject({
  nombre: textoSchema(2, 120).meta({ example: 'Distribuidora Norte' }),
  telefono: telefonoSchema.optional(),
  nota: textoOpcionalSchema(200)
    .optional()
    .meta({ example: 'Pasa los martes a la mañana' }),
});
export type CrearProveedor = z.infer<typeof crearProveedorSchema>;

export const modificarProveedorSchema = z
  .strictObject({
    nombre: textoSchema(2, 120).optional(),
    telefono: telefonoSchema.optional(),
    nota: textoOpcionalSchema(200).optional(),
    /** false = dar de baja (no se borra: sus compras lo nombran). */
    activo: z.boolean().optional(),
  })
  .refine(tieneAlgunCampo, MENSAJE_SIN_CAMBIOS);
export type ModificarProveedor = z.infer<typeof modificarProveedorSchema>;

/** Lo que la API devuelve de un proveedor. */
export interface ProveedorRespuesta {
  /** Su código (12 letras y números), no el id de la base. */
  id: string;
  nombre: string;
  telefono: string | null;
  nota: string | null;
  activo: boolean;
}
