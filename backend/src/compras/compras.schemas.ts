import { z } from 'zod';
import { importePositivoSchema } from '../comun/dinero.js';
import { textoOpcionalSchema } from '../comun/esquemas.js';
import {
  fechaSchema,
  filtroFechasSchema,
  hoyEnArgentina,
  MENSAJE_RANGO_INVALIDO,
  rangoValido,
} from '../comun/fechas.js';
import { idPublicoSchema } from '../comun/id-publico.js';
import {
  excesoDeStock,
  GRAMOS_DE_STOCK_MAXIMOS,
  GRAMOS_MAXIMOS,
  UNIDADES_DE_STOCK_MAXIMAS,
} from '../comun/medida.js';
import { paginacionSchema } from '../comun/paginacion.js';
import type {
  AnulacionRespuesta,
  PersonaResumen,
} from '../comun/respuestas.js';
import { estadoOperacionSchema } from '../ventas/ventas.schemas.js';
import type {
  EstadoOperacion,
  Medida,
  PresentacionCompra,
} from '../generated/prisma/enums.js';

/**
 * Un renglón de la compra, como figura en la factura:
 *  - Por unidad: "24 alfajores a $500" o "2 cajas de 12 a $6.000".
 *  - Por peso: "3,4 kilos de queso a $9.000 el kilo" o "2 bolsas de 10
 *    kilos de pan a $18.000 cada una" (la bolsa o la horma es la "caja").
 *
 * Como en las ventas, los gramos van en sus propios campos: si el producto
 * pasó a venderse de otra forma mientras se cargaba la factura, 24 unidades
 * no entran como 24 gramos.
 */
const renglonCompraSchema = z
  .strictObject({
    productoId: idPublicoSchema.meta({ example: '3c9e0a7d52f1' }),
    presentacion: z.enum(['UNIDAD', 'CAJA']).default('UNIDAD').meta({
      description:
        'UNIDAD (por defecto): suelto, por unidad o por kilo. CAJA: en cajas, o en bolsas u hormas si va por peso.',
      example: 'CAJA',
    }),
    cantidad: z
      .number()
      .int('Tiene que ser un número entero')
      .min(1, 'Tiene que ser al menos 1')
      .max(UNIDADES_DE_STOCK_MAXIMAS, 'Como máximo 99.999')
      .optional()
      .meta({
        description:
          'Unidades o cajas, según la presentación. Lo que se compra suelto por peso lleva "gramos" en su lugar.',
        example: 2,
      }),
    gramos: z
      .number()
      .int('El peso va en gramos enteros')
      .min(1, 'El peso mínimo es 1 gramo')
      .max(GRAMOS_DE_STOCK_MAXIMOS, 'Como máximo 10.000 kilos')
      .optional()
      .meta({
        description:
          'Solo productos por peso, sueltos: cuánto entró (3400 son 3,4 kilos).',
        example: 3400,
      }),
    unidadesPorCaja: z
      .number()
      .int('Tiene que ser un número entero')
      .min(2, 'Una caja trae al menos 2 unidades')
      .max(10_000, 'Como máximo 10.000 unidades por caja')
      .optional()
      .meta({
        description: 'Solo en cajas: cuántas trae cada una',
        example: 12,
      }),
    gramosPorCaja: z
      .number()
      .int('El peso va en gramos enteros')
      .min(1, 'El peso mínimo es 1 gramo')
      .max(GRAMOS_MAXIMOS, 'Como máximo 100 kilos cada una')
      .optional()
      .meta({
        description:
          'Solo productos por peso en bolsas u hormas: cuánto pesa cada una.',
        example: 10_000,
      }),
    costo: importePositivoSchema.meta({
      description:
        'Lo que se pagó por cada unidad (o por el kilo), o por cada caja',
      example: '6000.00',
    }),
    nuevoPrecio: importePositivoSchema.optional().meta({
      description:
        'Opcional: el nuevo precio de venta del producto (para no perder ganancia si subió el costo).',
      example: '800.00',
    }),
  })
  .superRefine((renglon, ctx) => {
    const error = (campo: keyof typeof renglon, message: string) =>
      ctx.addIssue({ code: 'custom', path: [campo], message });
    const { cantidad, gramos, unidadesPorCaja, gramosPorCaja } = renglon;

    if (renglon.presentacion === 'UNIDAD') {
      if (unidadesPorCaja !== undefined) {
        error(
          'unidadesPorCaja',
          'Las unidades por caja van solo en las compras por caja',
        );
      }
      if (gramosPorCaja !== undefined) {
        error(
          'gramosPorCaja',
          'El peso de cada una va solo en las compras por bolsa u horma',
        );
      }
      if ((cantidad === undefined) === (gramos === undefined)) {
        error(
          'cantidad',
          'Va la cantidad; o, si el producto se vende por peso, los gramos',
        );
      }
      return;
    }

    if (gramos !== undefined) {
      error('gramos', 'En cajas va cuántas son y cuánto trae cada una');
    }
    if (cantidad === undefined) {
      error('cantidad', 'Escribí cuántas cajas son');
    }
    if ((unidadesPorCaja === undefined) === (gramosPorCaja === undefined)) {
      error('unidadesPorCaja', 'Escribí cuántas unidades trae cada caja');
      return;
    }
    const exceso = excesoDeStock(
      (cantidad ?? 0) * (unidadesPorCaja ?? gramosPorCaja ?? 0),
      gramosPorCaja === undefined ? 'UNIDAD' : 'KILO',
    );
    if (exceso) error('cantidad', `${exceso} por renglón`);
  })
  // Con todo revisado, queda en una sola forma.
  .transform((renglon): RenglonCompra => {
    const { gramos, gramosPorCaja } = renglon;
    return {
      productoId: renglon.productoId,
      presentacion: renglon.presentacion,
      porPeso: gramos !== undefined || gramosPorCaja !== undefined,
      cantidad: gramos ?? renglon.cantidad ?? 0,
      porCaja: gramosPorCaja ?? renglon.unidadesPorCaja ?? null,
      costo: renglon.costo,
      nuevoPrecio: renglon.nuevoPrecio,
    };
  });

export interface RenglonCompra {
  productoId: string;
  presentacion: PresentacionCompra;
  /** Si las cantidades son gramos (y el costo suelto, del kilo). */
  porPeso: boolean;
  /** Unidades o gramos si va suelto; si no, cuántas cajas. */
  cantidad: number;
  /** Cuántas unidades (o gramos) trae cada caja; null si va suelto. */
  porCaja: number | null;
  /** De cada unidad, del kilo o de cada caja. */
  costo: string;
  nuevoPrecio?: string;
}

export const crearCompraSchema = z.strictObject({
  proveedorId: idPublicoSchema.nullable().optional().meta({
    description: 'Código del proveedor. Sin proveedor: el súper, el mayorista…',
    example: '5e1f7a2c9b30',
  }),
  fecha: fechaSchema
    .refine((dia) => dia <= hoyEnArgentina(), {
      message: 'La fecha de la factura no puede ser futura',
    })
    .optional()
    .meta({ description: 'Día de la factura (AAAA-MM-DD). Sin indicar: hoy.' }),
  numeroFactura: textoOpcionalSchema(40)
    .optional()
    .meta({ example: '0003-00012345' }),
  nota: textoOpcionalSchema(200).optional(),
  items: z
    .array(renglonCompraSchema)
    .min(1, 'La compra tiene que tener al menos un renglón')
    .max(100, 'Una compra puede tener hasta 100 renglones'),
});
export type CrearCompra = z.infer<typeof crearCompraSchema>;

export const filtroComprasSchema = z
  .object({
    ...filtroFechasSchema,
    proveedorId: idPublicoSchema
      .optional()
      .meta({ description: 'Código del proveedor: solo sus compras' }),
    estado: estadoOperacionSchema
      .optional()
      .meta({ description: 'Sin indicar, trae activas y anuladas' }),
    ...paginacionSchema,
  })
  .refine(rangoValido, MENSAJE_RANGO_INVALIDO);
export type FiltroCompras = z.infer<typeof filtroComprasSchema>;

/** Una compra en un listado. */
export interface CompraResumen {
  /** Código de la compra (12 letras y números): el que usa la API. */
  id: string;
  /** Número dentro del comercio (#1, #2...). */
  numero: number;
  /** Día de la factura: "AAAA-MM-DD". */
  fecha: string;
  proveedor: { id: string; nombre: string } | null;
  numeroFactura: string | null;
  total: string;
  estado: EstadoOperacion;
  /** "Alfajor triple x24, Pan 20 kg": lo que entró, en una línea. */
  descripcion: string;
  creadoEn: Date;
  cargadaPor: PersonaResumen;
}

/** Un renglón de una compra, con lo que queda de su tanda. */
export interface RenglonCompraRespuesta {
  productoId: string;
  descripcion: string;
  /**
   * Cómo se vendía el producto al cargarla. Por peso, todas las cantidades
   * del renglón (menos las de cajas) son gramos, y el costo unitario es el
   * del kilo.
   */
  medida: Medida;
  presentacion: PresentacionCompra;
  /** Unidades o gramos si fue suelto; si no, cuántas cajas. */
  cantidad: number;
  /** Cuántas unidades (o gramos) trae cada caja. */
  unidadesPorCaja: number | null;
  /** Lo que se pagó por cada unidad, por el kilo o por cada caja. */
  costo: string;
  /** Unidades (o gramos) que entraron. */
  unidades: number;
  /** Lo que costó cada unidad, o el kilo: "83.33". */
  costoUnitario: string;
  subtotal: string;
  /** Si se subió el precio de venta al cargarla: el de antes y el nuevo. */
  precioAnterior: string | null;
  precioNuevo: string | null;
  /**
   * Cuántas quedan de las que entraron. 0 si la compra se anuló, o si el
   * producto pasó de unidad a peso (o al revés) después.
   */
  quedan: number;
}

export interface CompraDetalle extends CompraResumen {
  nota: string | null;
  items: RenglonCompraRespuesta[];
  anulacion: AnulacionRespuesta | null;
}
