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
import { paginacionSchema } from '../comun/paginacion.js';
import type {
  AnulacionRespuesta,
  PersonaResumen,
} from '../comun/respuestas.js';
import { estadoOperacionSchema } from '../ventas/ventas.schemas.js';
import type {
  EstadoOperacion,
  PresentacionCompra,
} from '../generated/prisma/enums.js';

/** Como el stock: hasta 99.999 unidades por renglón. */
const UNIDADES_MAXIMAS = 99_999;

/**
 * Un renglón de la compra, como figura en la factura: un producto, en
 * unidades ("24 alfajores a $500") o en cajas ("2 cajas de 12 a $6.000").
 */
const renglonCompraSchema = z
  .strictObject({
    productoId: idPublicoSchema.meta({ example: '3c9e0a7d52f1' }),
    presentacion: z.enum(['UNIDAD', 'CAJA']).default('UNIDAD').meta({
      description: 'UNIDAD (por defecto) o CAJA',
      example: 'CAJA',
    }),
    cantidad: z
      .number()
      .int('Tiene que ser un número entero')
      .min(1, 'Tiene que ser al menos 1')
      .max(UNIDADES_MAXIMAS, 'Como máximo 99.999')
      .meta({
        description: 'Unidades o cajas, según la presentación',
        example: 2,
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
    costo: importePositivoSchema.meta({
      description: 'Lo que se pagó por cada unidad o por cada caja',
      example: '6000.00',
    }),
    nuevoPrecio: importePositivoSchema.optional().meta({
      description:
        'Opcional: el nuevo precio de venta del producto (para no perder ganancia si subió el costo).',
      example: '800.00',
    }),
  })
  .superRefine((renglon, ctx) => {
    if (
      renglon.presentacion === 'CAJA' &&
      renglon.unidadesPorCaja === undefined
    ) {
      ctx.addIssue({
        code: 'custom',
        path: ['unidadesPorCaja'],
        message: 'Escribí cuántas unidades trae cada caja',
      });
    }
    if (
      renglon.presentacion === 'UNIDAD' &&
      renglon.unidadesPorCaja !== undefined
    ) {
      ctx.addIssue({
        code: 'custom',
        path: ['unidadesPorCaja'],
        message: 'Las unidades por caja van solo en las compras por caja',
      });
    }
    if (
      renglon.presentacion === 'CAJA' &&
      renglon.cantidad * (renglon.unidadesPorCaja ?? 1) > UNIDADES_MAXIMAS
    ) {
      ctx.addIssue({
        code: 'custom',
        path: ['cantidad'],
        message: 'Como máximo 99.999 unidades por renglón',
      });
    }
  });
export type RenglonCompra = z.infer<typeof renglonCompraSchema>;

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
  /** "Alfajor triple x24, Chicle x40": lo que entró, en una línea. */
  descripcion: string;
  creadoEn: Date;
  cargadaPor: PersonaResumen;
}

/** Un renglón de una compra, con lo que queda de su tanda. */
export interface RenglonCompraRespuesta {
  productoId: string;
  descripcion: string;
  presentacion: PresentacionCompra;
  cantidad: number;
  unidadesPorCaja: number | null;
  /** Lo que se pagó por cada unidad o caja. */
  costo: string;
  /** Unidades que entraron. */
  unidades: number;
  /** Lo que costó cada unidad, en centavos: "83.33". */
  costoUnitario: string;
  subtotal: string;
  /** Si se subió el precio de venta al cargarla: el de antes y el nuevo. */
  precioAnterior: string | null;
  precioNuevo: string | null;
  /** Cuántas quedan de las que entraron (0 si la compra se anuló). */
  quedan: number;
}

export interface CompraDetalle extends CompraResumen {
  nota: string | null;
  items: RenglonCompraRespuesta[];
  anulacion: AnulacionRespuesta | null;
}
