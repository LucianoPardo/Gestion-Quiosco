import { z } from 'zod';
import { textoOpcionalSchema, unidadesSchema } from '../comun/esquemas.js';
import { paginacionSchema } from '../comun/paginacion.js';
import type { PersonaResumen } from '../comun/respuestas.js';
import type {
  Medida,
  MetodoCosto,
  OrigenTanda,
  TipoMovimientoStock,
} from '../generated/prisma/enums.js';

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
  /** Dice si la cantidad son unidades o gramos. */
  medida: Medida;
  /** Unidades (o gramos) que entraron (+) o salieron (−). */
  cantidad: number;
  /** Cuántas quedaron; null si el producto seguía sin contar. */
  stockResultante: number | null;
  nota: string | null;
  creadoEn: Date;
  creadoPor: PersonaResumen;
  /** La venta que lo causó (su código y su número), o null. */
  venta: { id: string; numero: number | null } | null;
  /** La compra que lo causó (su código y su número), o null. */
  compra: { id: string; numero: number } | null;
}

/** Una tanda con unidades: lo que queda de lo que entró junto. */
export interface TandaRespuesta {
  origen: OrigenTanda;
  /** Unidades que entraron con ella. */
  cantidad: number;
  /** Las que quedan. */
  restante: number;
  /** Lo que costó cada unidad ("83.33"); null si no se sabe. */
  costoUnitario: string | null;
  /** Cuándo entró. */
  creadoEn: Date;
  /** La compra que la trajo (con su proveedor), o null. */
  compra: { id: string; numero: number; proveedor: string | null } | null;
}

/**
 * Los costos de un producto y sus tandas. Se llevan los dos métodos
 * siempre: `metodo` es el que eligió el comercio para sus ventas.
 */
export interface CostosDeProducto {
  metodo: MetodoCosto;
  /** El de la última compra (o el cargado a mano). */
  costoUltimaCompra: string | null;
  /** El promedio ponderado. */
  costoPromedio: string | null;
  /** Lo que cuesta lo próximo que sale por PEPS: el de la tanda más vieja. */
  costoProximaSalida: string | null;
  /** Las tandas con unidades, de la más vieja a la más nueva. */
  tandas: TandaRespuesta[];
}
