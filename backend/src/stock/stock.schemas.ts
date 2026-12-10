import { z } from 'zod';
import { textoOpcionalSchema, unidadesSchema } from '../comun/esquemas.js';
import { paginacionSchema } from '../comun/paginacion.js';
import type { PersonaResumen } from '../comun/respuestas.js';
import type { TipoMovimientoStock } from '../generated/prisma/enums.js';

export const ajusteStockSchema = z
  .strictObject({
    motivo: z.enum(['CONTEO', 'ROTURA', 'VENCIDO', 'FALTANTE']).meta({
      description:
        'CONTEO: se contó la mercadería y "cantidad" es cuántas hay. ROTURA, VENCIDO o FALTANTE (faltante, robo o pérdida): "cantidad" es cuántas salieron.',
      example: 'CONTEO',
    }),
    cantidad: unidadesSchema.meta({ example: 12 }),
    nota: textoOpcionalSchema(200)
      .optional()
      .meta({ example: 'Conteo del lunes' }),
  })
  .refine((datos) => datos.motivo === 'CONTEO' || datos.cantidad > 0, {
    path: ['cantidad'],
    message: 'Escribí cuántas unidades salieron (al menos 1)',
  });
export type AjusteStock = z.infer<typeof ajusteStockSchema>;

export const filtroMovimientosSchema = z.object({ ...paginacionSchema });
export type FiltroMovimientos = z.infer<typeof filtroMovimientosSchema>;

/** Un renglón del libro de movimientos de un producto. */
export interface MovimientoStockRespuesta {
  tipo: TipoMovimientoStock;
  /** Unidades que entraron (+) o salieron (−). */
  cantidad: number;
  /** Cuántas quedaron; null si el producto seguía sin contar. */
  stockResultante: number | null;
  nota: string | null;
  creadoEn: Date;
  creadoPor: PersonaResumen;
  /** La venta que lo causó (su código y su número), o null. */
  venta: { id: string; numero: number | null } | null;
}
