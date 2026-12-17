import { z } from 'zod';
import { importePositivoSchema } from '../comun/dinero.js';
import { esPorPeso, medidaSchema } from '../comun/medida.js';
import {
  MENSAJE_SIN_CAMBIOS,
  textoSchema,
  tieneAlgunCampo,
  unidadesSchema,
} from '../comun/esquemas.js';
import type { Medida } from '../generated/prisma/enums.js';

/** Avisar "queda poco" desde estas unidades; null = sin aviso. */
const stockMinimoSchema = unidadesSchema.nullable().meta({
  description:
    'Avisar "queda poco" cuando queden estas unidades o menos. null: sin aviso.',
  example: 5,
});

/** El stock en kilos llega con las compras por peso (ver el README). */
export const MENSAJE_STOCK_POR_PESO =
  'De lo que se vende por peso todavía no se lleva el stock';

export const crearProductoSchema = z
  .strictObject({
    nombre: textoSchema(2, 120).meta({ example: 'Alfajor triple' }),
    medida: medidaSchema.default('UNIDAD'),
    precio: importePositivoSchema.meta({
      description: 'De cada unidad, o del kilo si se vende por peso.',
      example: '1200.00',
    }),
    /** Lo que le cuesta al comercio: con eso se calcula la ganancia. */
    costo: importePositivoSchema.meta({
      description:
        'Lo que le cuesta al comercio cada unidad (o el kilo). Obligatorio: con el costo, la app calcula la ganancia.',
      example: '800.00',
    }),
    /** Sin este campo, el producto queda "sin contar" hasta que se cuente. */
    stock: unidadesSchema.optional().meta({
      description:
        'Cuántos hay ahora (opcional). Sin este campo, el producto queda "sin contar" hasta que se cuente. Solo productos por unidad.',
      example: 24,
    }),
    stockMinimo: stockMinimoSchema.optional(),
  })
  .refine(
    (datos) =>
      !esPorPeso(datos.medida) ||
      (datos.stock === undefined && datos.stockMinimo == null),
    { message: MENSAJE_STOCK_POR_PESO, path: ['stock'] },
  );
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
   * Unidades que hay; null = "sin contar" (nunca se cargó cuántos hay).
   * Puede ser negativo: se deja vender aunque figure sin stock.
   */
  stock: number | null;
  /** Avisar "queda poco" desde estas unidades; null = sin aviso. */
  stockMinimo: number | null;
  /** Cuántas trae su caja (de la última compra en cajas), o null. */
  unidadesPorCaja: number | null;
  activo: boolean;
}
