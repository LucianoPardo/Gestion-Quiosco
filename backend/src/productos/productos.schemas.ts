import { z } from 'zod';
import { importePositivoSchema } from '../comun/dinero.js';
import {
  MENSAJE_SIN_CAMBIOS,
  textoSchema,
  tieneAlgunCampo,
} from '../comun/esquemas.js';

export const crearProductoSchema = z.strictObject({
  nombre: textoSchema(2, 120).meta({ example: 'Alfajor triple' }),
  precio: importePositivoSchema.meta({ example: '1200.00' }),
  /** Lo que le cuesta al comercio: con eso se calcula la ganancia. */
  costo: importePositivoSchema.meta({
    description:
      'Lo que le cuesta al comercio. Obligatorio: con el costo, la app calcula la ganancia.',
    example: '800.00',
  }),
});
export type CrearProducto = z.infer<typeof crearProductoSchema>;

export const modificarProductoSchema = z
  .strictObject({
    nombre: textoSchema(2, 120).optional().meta({ example: 'Alfajor triple' }),
    /** Cambiar el precio no afecta a las ventas ya hechas (regla 6). */
    precio: importePositivoSchema.optional().meta({ example: '1350.00' }),
    /** Cambiarlo no afecta a las ventas ya hechas. No se puede quitar. */
    costo: importePositivoSchema.optional().meta({ example: '850.00' }),
    /** false = dar de baja (no se borra: las ventas viejas lo referencian). */
    activo: z.boolean().optional(),
  })
  .refine(tieneAlgunCampo, MENSAJE_SIN_CAMBIOS);
export type ModificarProducto = z.infer<typeof modificarProductoSchema>;

/** Lo que la API devuelve de un producto. */
export interface ProductoRespuesta {
  /** Código del producto (12 letras y números): el que usa la API. */
  id: string;
  nombre: string;
  /** Precio actual con dos decimales: "1200.00". */
  precio: string;
  /** Costo actual ("800.00"), o null si no se cargó. */
  costo: string | null;
  activo: boolean;
}
