import { z } from 'zod';
import {
  MENSAJE_SIN_CAMBIOS,
  textoOpcionalSchema,
  textoSchema,
  tieneAlgunCampo,
} from '../comun/esquemas.js';

export const modificarComercioSchema = z
  .strictObject({
    nombre: textoSchema(2, 120)
      .optional()
      .meta({ example: 'Almacén La Esquina' }),
    direccion: textoOpcionalSchema(200)
      .optional()
      .meta({ example: 'Av. Siempre Viva 742' }),
  })
  .refine(tieneAlgunCampo, MENSAJE_SIN_CAMBIOS);
export type ModificarComercio = z.infer<typeof modificarComercioSchema>;

/** Lo que la API devuelve de un comercio. */
export interface ComercioRespuesta {
  id: number;
  nombre: string;
  direccion: string | null;
  creadoEn: Date;
}
