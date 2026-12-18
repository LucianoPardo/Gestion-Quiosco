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
    usaFiado: z.boolean().optional().meta({
      description:
        'Fiado y cuentas de clientes. No se puede apagar mientras alguien deba plata o haya pedidos para fiar sin entregar (409). Apagarlo apaga también los avisos por WhatsApp.',
      example: true,
    }),
    usaStock: z.boolean().optional().meta({
      description:
        'Stock y compras. Apagado, la app sigue contando por detrás: si se vuelve a prender, no falta nada.',
      example: true,
    }),
    usaCosto: z.boolean().optional().meta({
      description:
        'Costo y ganancia. Apagado, el costo es opcional al cargar un producto.',
      example: true,
    }),
    usaWhatsapp: z.boolean().optional().meta({
      description:
        'Avisos por WhatsApp. Necesita el fiado prendido (409 si no).',
      example: true,
    }),
    vendePorPeso: z.boolean().optional().meta({
      description:
        'Venta por peso. No se puede apagar mientras haya productos activos que se venden por kilo (409).',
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
  /** Las otras funciones que usa (ver funciones.ts). */
  usaFiado: boolean;
  usaStock: boolean;
  usaCosto: boolean;
  usaWhatsapp: boolean;
  vendePorPeso: boolean;
  creadoEn: Date;
}

/** Lo que hoy impide apagar una función: el motivo, o null si se puede. */
export interface ImpedimentosRespuesta {
  usaFiado: string | null;
  vendePorPeso: string | null;
}
