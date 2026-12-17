import { z } from 'zod';
import {
  gramosDeStockSchema,
  textoOpcionalSchema,
  unidadesSchema,
} from '../comun/esquemas.js';
import { paginacionSchema } from '../comun/paginacion.js';
import type { PersonaResumen } from '../comun/respuestas.js';
import type {
  Medida,
  MetodoCosto,
  OrigenTanda,
  TipoMovimientoStock,
} from '../generated/prisma/enums.js';

/**
 * Un ajuste a mano. Como en las ventas, de un producto por unidad se manda
 * la cantidad y de uno por peso, los gramos: si el producto cambió de una
 * forma a la otra mientras la ventana estaba abierta, 12 unidades no se
 * anotan como 12 gramos.
 */
export const ajusteStockSchema = z
  .strictObject({
    motivo: z.enum(['CONTEO', 'ROTURA', 'VENCIDO', 'FALTANTE']).meta({
      description:
        'CONTEO: se contó la mercadería y la cantidad (o los gramos) es lo que hay. ROTURA, VENCIDO o FALTANTE (faltante, robo o pérdida): es lo que salió.',
      example: 'CONTEO',
    }),
    cantidad: unidadesSchema.optional().meta({
      description: 'Unidades. No va en los productos que se venden por peso.',
      example: 12,
    }),
    gramos: gramosDeStockSchema.optional().meta({
      description: 'Solo productos por peso: 3400 son 3,4 kilos.',
      example: 3400,
    }),
    nota: textoOpcionalSchema(200)
      .optional()
      .meta({ example: 'Conteo del lunes' }),
  })
  .refine(
    (datos) => (datos.cantidad === undefined) !== (datos.gramos === undefined),
    {
      path: ['cantidad'],
      message:
        'Va la cantidad; o, si el producto se vende por peso, los gramos',
    },
  )
  .refine((datos) => datos.motivo === 'CONTEO' || datos.cantidad !== 0, {
    path: ['cantidad'],
    message: 'Escribí cuántas unidades salieron (al menos 1)',
  })
  .refine((datos) => datos.motivo === 'CONTEO' || datos.gramos !== 0, {
    path: ['gramos'],
    message: 'Escribí cuánto salió (al menos 1 gramo)',
  })
  .transform(({ motivo, cantidad, gramos, nota }) => ({
    motivo,
    porPeso: gramos !== undefined,
    /** Unidades, o gramos si va por peso. */
    cantidad: gramos ?? cantidad ?? 0,
    nota,
  }));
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

/**
 * Una tanda con algo adentro: lo que queda de lo que entró junto. Se mide
 * como el producto: en unidades, o en gramos si va por peso.
 */
export interface TandaRespuesta {
  origen: OrigenTanda;
  /** Unidades (o gramos) que entraron con ella. */
  cantidad: number;
  /** Las que quedan. */
  restante: number;
  /** Lo que costó cada unidad, o el kilo ("83.33"); null si no se sabe. */
  costoUnitario: string | null;
  /** Cuándo entró. */
  creadoEn: Date;
  /** La compra que la trajo (con su proveedor), o null. */
  compra: { id: string; numero: number; proveedor: string | null } | null;
}

/**
 * Los costos de un producto (del kilo, si va por peso) y sus tandas. Se llevan los dos métodos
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
