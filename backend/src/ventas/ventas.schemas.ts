import { z } from 'zod';
import { idPublicoSchema } from '../comun/id-publico.js';
import { importePositivoSchema } from '../comun/dinero.js';
import { GRAMOS_MAXIMOS } from '../comun/medida.js';
import { motivoSchema, textoSchema } from '../comun/esquemas.js';
import {
  filtroFechasSchema,
  MENSAJE_RANGO_INVALIDO,
  rangoValido,
} from '../comun/fechas.js';
import { paginacionSchema } from '../comun/paginacion.js';
import type {
  AnulacionRespuesta,
  ClienteResumen,
  PersonaResumen,
} from '../comun/respuestas.js';
import type {
  EstadoOperacion,
  Medida,
  TipoVenta,
} from '../generated/prisma/enums.js';

export const tipoVentaSchema = z.enum(['CONTADO', 'CREDITO']);
export const estadoOperacionSchema = z.enum(['ACTIVA', 'ANULADA']);

const cantidadSchema = z
  .number()
  .int('La cantidad tiene que ser un número entero')
  .min(1, 'La cantidad mínima es 1')
  .max(999, 'La cantidad máxima es 999');

const gramosSchema = z
  .number()
  .int('El peso va en gramos enteros')
  .min(1, 'El peso mínimo es 1 gramo')
  .max(GRAMOS_MAXIMOS, 'El peso máximo es 100 kilos');

/**
 * Renglón de una venta: un producto de la lista de precios, o un renglón
 * libre ("Varios $1.500"). De un producto por unidad se manda la cantidad;
 * de uno por peso, el importe que marcó la balanza (o los gramos). De los
 * productos NO se manda el precio: se toma de la base en ese momento (regla
 * 6), así nadie puede cambiarlo desde el front.
 */
const itemVentaSchema = z
  .strictObject({
    productoId: idPublicoSchema.optional().meta({
      description:
        'Código del producto de la lista de precios (su nombre y precio se toman de la base)',
      example: '3c9e0a7d52f1',
    }),
    descripcion: textoSchema(2, 120).optional().meta({
      description: 'Solo para renglones libres, sin producto',
      example: 'Varios',
    }),
    precioUnitario: importePositivoSchema.optional().meta({
      description: 'Solo para renglones libres, sin producto',
      example: '1500.00',
    }),
    cantidad: cantidadSchema.optional().meta({
      description: 'Unidades. No va en los productos que se venden por peso.',
      example: 2,
    }),
    importe: importePositivoSchema.optional().meta({
      description:
        'Solo productos por peso: lo que marcó la balanza, que es lo que se cobra. Los gramos se calculan con el precio por kilo.',
      example: '1850.00',
    }),
    gramos: gramosSchema.optional().meta({
      description:
        'Solo productos por peso: cuánto pesó. Sin importe, se cobra precio × peso.',
      example: 740,
    }),
  })
  .refine(
    (item) =>
      item.productoId !== undefined
        ? item.descripcion === undefined && item.precioUnitario === undefined
        : item.descripcion !== undefined && item.precioUnitario !== undefined,
    {
      message:
        'Cada renglón lleva un productoId, o bien descripcion y precioUnitario (renglón libre), pero no las dos cosas',
    },
  )
  .refine(
    (item) => {
      const pesado = item.importe !== undefined || item.gramos !== undefined;
      return item.productoId === undefined
        ? item.cantidad !== undefined && !pesado
        : (item.cantidad !== undefined) !== pesado;
    },
    {
      message:
        'Cada renglón lleva la cantidad; o, si el producto se vende por peso, el importe de la balanza o los gramos',
    },
  )
  // Después de los refine, cada renglón es una de las tres formas.
  .transform((item): ItemVenta => {
    if (item.productoId === undefined) {
      return {
        descripcion: item.descripcion!,
        precioUnitario: item.precioUnitario!,
        cantidad: item.cantidad!,
      };
    }
    return item.cantidad !== undefined
      ? { productoId: item.productoId, cantidad: item.cantidad }
      : {
          productoId: item.productoId,
          importe: item.importe,
          gramos: item.gramos,
        };
  });

export type ItemVenta =
  | { productoId: string; cantidad: number }
  /** Por peso: llega al menos uno de los dos. */
  | { productoId: string; importe?: string; gramos?: number }
  | { descripcion: string; precioUnitario: string; cantidad: number };

const ventaSchema = z.strictObject({
  tipo: tipoVentaSchema.meta({
    description: 'CONTADO o CREDITO (fiado)',
    example: 'CREDITO',
  }),
  clienteId: idPublicoSchema.optional().meta({
    description:
      'Código del cliente. Obligatorio para fiar. Al contado se puede omitir (consumidor final).',
    example: '0b5d1e93a7c4',
  }),
  items: z
    .array(itemVentaSchema)
    .min(1, 'La venta tiene que tener al menos un renglón')
    .max(50, 'Una venta puede tener hasta 50 renglones')
    .meta({
      example: [
        { productoId: '3c9e0a7d52f1', cantidad: 2 },
        { productoId: '8f21b6d40c9a', importe: '1850.00' },
        { descripcion: 'Varios', precioUnitario: '1500.00', cantidad: 1 },
      ],
    }),
});

export const crearVentaSchema = ventaSchema.extend({
  pedidoId: idPublicoSchema.optional().meta({
    description:
      'Código del pedido que se entrega con esta venta. Sus productos se cobran al precio que vio el cliente al pedir, y el pedido queda como entregado.',
    example: '5d20c7be91f4',
  }),
});
export type CrearVenta = z.infer<typeof crearVentaSchema>;

/**
 * Corrección: la venta como tenía que ser, más el motivo. La original se
 * anula y queda enlazada con la nueva (regla 8).
 */
export const corregirVentaSchema = ventaSchema.extend({
  motivo: motivoSchema,
});
export type CorregirVenta = z.infer<typeof corregirVentaSchema>;

/**
 * Búsqueda de ventas. Sin filtros trae las últimas (la pantalla rápida);
 * con filtros sirve para buscar ventas viejas o una en concreto.
 * No incluye los saldos iniciales: no son ventas del día, se ven en la
 * cuenta del cliente.
 */
export const filtroVentasSchema = z
  .object({
    ...filtroFechasSchema,
    clienteId: idPublicoSchema
      .optional()
      .meta({ description: 'Código del cliente: solo sus ventas' }),
    tipo: tipoVentaSchema.optional(),
    estado: estadoOperacionSchema
      .optional()
      .meta({ description: 'Sin indicar, trae activas y anuladas' }),
    ...paginacionSchema,
  })
  .refine(rangoValido, MENSAJE_RANGO_INVALIDO);
export type FiltroVentas = z.infer<typeof filtroVentasSchema>;

/** Venta en un listado: lo justo para una fila de la pantalla. */
export interface VentaResumen {
  /** Código de la venta (12 letras y números): el que usa la API. */
  id: string;
  /**
   * Número de la venta dentro del comercio (#1, #2...): el que se muestra.
   * null solo en el saldo inicial (deuda de la libreta).
   */
  numero: number | null;
  creadoEn: Date;
  tipo: TipoVenta;
  estado: EstadoOperacion;
  total: string;
  /** Lo que se vendió en una línea: "Alfajor triple x2, Pan 740 g". */
  descripcion: string;
  /** null = consumidor final (venta al contado sin cliente). */
  cliente: ClienteResumen | null;
  vendidoPor: PersonaResumen;
}

export interface RenglonRespuesta {
  /** Código del producto; null = renglón libre. */
  productoId: string | null;
  descripcion: string;
  /** Cómo se vendió: por unidad o por peso. */
  medida: Medida;
  /**
   * Precio del momento de la venta (regla 6): de cada unidad, o del kilo
   * si se vendió por peso (también con CIEN_GRAMOS).
   */
  precioUnitario: string;
  /** Unidades, o gramos si se vendió por peso. */
  cantidad: number;
  /** Lo que se cobró. */
  subtotal: string;
}

/** Venta completa, con sus renglones. */
export interface VentaDetalle extends VentaResumen {
  /** true = deuda de la libreta cargada al crear el cliente. */
  esSaldoInicial: boolean;
  items: RenglonRespuesta[];
  anulacion: AnulacionRespuesta | null;
  /** Si es una corrección: la venta que reemplaza (ya anulada). */
  reemplazaAVentaId: string | null;
  /** Su número (null si era la deuda de la libreta). */
  reemplazaANumero: number | null;
  /** Si fue corregida: la venta que la reemplaza. */
  reemplazadaPorVentaId: string | null;
  /** Su número (null si es la deuda de la libreta corregida). */
  reemplazadaPorNumero: number | null;
}
