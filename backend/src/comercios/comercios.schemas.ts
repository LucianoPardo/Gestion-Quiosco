import { z } from 'zod';
import type { MetodoCosto } from '../generated/prisma/enums.js';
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
    metodoCosto: z.enum(['PEPS', 'PROMEDIO']).optional().meta({
      description:
        'Qué costo se anota en cada venta: PEPS (el de la tanda de donde sale) o PROMEDIO. Las ventas ya hechas no cambian.',
      example: 'PEPS',
    }),
    recibePedidos: z.boolean().optional().meta({
      description:
        'Si los clientes pueden hacerle pedidos desde su panel. Al apagarlo no entran nuevos; los que ya están se pueden terminar.',
      example: true,
    }),
  })
  .refine(tieneAlgunCampo, MENSAJE_SIN_CAMBIOS);
export type ModificarComercio = z.infer<typeof modificarComercioSchema>;

/** Lo que la API devuelve de un comercio. */
export interface ComercioRespuesta {
  /** Su código (12 letras y números al azar), no el id de la base. */
  id: string;
  nombre: string;
  direccion: string | null;
  /** Qué costo se anota en cada venta: PEPS o PROMEDIO. */
  metodoCosto: MetodoCosto;
  /** Si los clientes pueden hacerle pedidos desde su panel. */
  recibePedidos: boolean;
  creadoEn: Date;
}
