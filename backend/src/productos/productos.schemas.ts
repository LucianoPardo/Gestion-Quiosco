import { z } from 'zod';
import { importePositivoSchema } from '../comun/dinero.js';
import { excesoDeStock, medidaSchema } from '../comun/medida.js';
import {
  gramosDeStockSchema,
  MENSAJE_SIN_CAMBIOS,
  textoSchema,
  tieneAlgunCampo,
} from '../comun/esquemas.js';
import type { Medida } from '../generated/prisma/enums.js';

/**
 * El stock y su mínimo van como se vende el producto: unidades, o gramos si
 * va por peso. El máximo también depende de eso (ver excesoDeStock): acá se
 * deja pasar el de los gramos, que es el más grande.
 */
const stockSchema = gramosDeStockSchema;

/** Avisar "queda poco" desde esta cantidad; null = sin aviso. */
const stockMinimoSchema = stockSchema.nullable().meta({
  description:
    'Avisar "queda poco" cuando queden estas unidades (o gramos, si va por peso) o menos. null: sin aviso.',
  example: 5,
});

export const crearProductoSchema = z
  .strictObject({
    nombre: textoSchema(2, 120).meta({ example: 'Alfajor triple' }),
    medida: medidaSchema.default('UNIDAD'),
    precio: importePositivoSchema.meta({
      description: 'De cada unidad, o del kilo si se vende por peso.',
      example: '1200.00',
    }),
    /** Lo que le cuesta al comercio: con eso se calcula la ganancia. */
    costo: importePositivoSchema.optional().meta({
      description:
        'Lo que le cuesta al comercio cada unidad (o el kilo). Obligatorio si el comercio usa "Costo y ganancia" (400 si falta); si no, opcional.',
      example: '800.00',
    }),
    /** Sin este campo, el producto queda "sin contar" hasta que se cuente. */
    stock: stockSchema.optional().meta({
      description:
        'Cuánto hay ahora (opcional): unidades, o gramos si va por peso. Sin este campo, el producto queda "sin contar" hasta que se cuente.',
      example: 24,
    }),
    stockMinimo: stockMinimoSchema.optional(),
  })
  .superRefine((datos, ctx) => {
    for (const campo of ['stock', 'stockMinimo'] as const) {
      const exceso = excesoDeStock(datos[campo] ?? 0, datos.medida);
      if (exceso) {
        ctx.addIssue({ code: 'custom', path: [campo], message: exceso });
      }
    }
  });
export type CrearProducto = z.infer<typeof crearProductoSchema>;

export const modificarProductoSchema = z
  .strictObject({
    nombre: textoSchema(2, 120).optional().meta({ example: 'Alfajor triple' }),
    /**
     * Pasar de unidad a peso (o al revés) pide el precio y el costo nuevos,
     * y el stock queda "sin contar".
     */
    medida: medidaSchema.optional(),
    /** Cambiar el precio no afecta a las ventas ya hechas (regla 6). */
    precio: importePositivoSchema.optional().meta({ example: '1350.00' }),
    /** Cambiarlo no afecta a las ventas ya hechas. No se puede quitar. */
    costo: importePositivoSchema.optional().meta({ example: '850.00' }),
    /** false = dar de baja (no se borra: las ventas viejas lo referencian). */
    activo: z.boolean().optional(),
    stockMinimo: stockMinimoSchema.optional(),
    // El stock no se cambia acá: solo con un ajuste (POST .../ajustes), que
    // queda en el libro de movimientos. Mandarlo da 400 (objeto estricto).
  })
  .refine(tieneAlgunCampo, MENSAJE_SIN_CAMBIOS);
export type ModificarProducto = z.infer<typeof modificarProductoSchema>;

/** Lo que la API devuelve de un producto. */
export interface ProductoRespuesta {
  /** Código del producto (12 letras y números): el que usa la API. */
  id: string;
  nombre: string;
  /** Cómo se vende: por unidad, por kilo o cada 100 gramos. */
  medida: Medida;
  /**
   * Precio actual con dos decimales: "1200.00". De cada unidad, o del KILO
   * si se vende por peso (también cuando se muestra cada 100 gramos).
   */
  precio: string;
  /** Costo actual ("800.00"; del kilo si va por peso), o null sin cargar. */
  costo: string | null;
  /**
   * Unidades (o gramos, si va por peso) que hay; null = "sin contar"
   * (nunca se cargó cuántos hay). Puede ser negativo: se deja vender
   * aunque figure sin stock.
   */
  stock: number | null;
  /** Avisar "queda poco" desde esta cantidad; null = sin aviso. */
  stockMinimo: number | null;
  /**
   * Cuántas unidades trae su caja, o cuántos gramos su bulto si va por
   * peso (de la última compra así), o null.
   */
  unidadesPorCaja: number | null;
  activo: boolean;
}
