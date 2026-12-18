import { z } from 'zod';
import { idPublicoSchema } from '../comun/id-publico.js';
import { importePositivoSchema, importeSchema } from '../comun/dinero.js';
import {
  gramosPesadosSchema,
  motivoSchema,
  textoOpcionalSchema,
} from '../comun/esquemas.js';
import { paginacionSchema } from '../comun/paginacion.js';
import type { PersonaResumen } from '../comun/respuestas.js';
import type {
  EstadoPedido,
  Medida,
  TipoVenta,
} from '../generated/prisma/enums.js';

/** Cuántas unidades (o piezas, de lo que va por peso) de cada producto. */
const cuantasSchema = z
  .number()
  .int('La cantidad tiene que ser un número entero')
  .min(1, 'La cantidad mínima es 1')
  .max(99, 'Podés pedir hasta 99 de cada producto');

/**
 * Un renglón del pedido. De un producto por unidad se manda la cantidad. De
 * uno por peso, una de dos: los gramos ("medio kilo") o las piezas ("5
 * bollitos"), que recién se sabe cuánto salen cuando se pesan.
 */
const itemPedidoSchema = z
  .strictObject({
    productoId: idPublicoSchema.meta({ example: '3c9e0a7d52f1' }),
    cantidad: cuantasSchema.optional().meta({
      description: 'Unidades. No va en los productos que se venden por peso.',
      example: 2,
    }),
    gramos: z
      .number()
      .int('El peso va en gramos enteros')
      .min(50, 'Lo mínimo son 50 gramos')
      .max(20_000, 'Podés pedir hasta 20 kilos de cada producto')
      .optional()
      .meta({
        description: 'Solo productos por peso: cuánto quiere.',
        example: 500,
      }),
    piezas: cuantasSchema.optional().meta({
      description:
        'Solo productos por peso: cuántos quiere ("5 bollitos"). Va con precioVisto.',
      example: 5,
    }),
    precioVisto: importePositivoSchema.optional().meta({
      description:
        'Solo con piezas: el precio por kilo que vio el cliente. Como todavía no hay importe para comparar en el total, se compara esto.',
      example: '2800.00',
    }),
  })
  .refine(
    ({ cantidad, gramos, piezas }) =>
      [cantidad, gramos, piezas].filter((valor) => valor !== undefined)
        .length === 1,
    {
      path: ['cantidad'],
      message:
        'Va la cantidad; o, si el producto se vende por peso, los gramos o las piezas',
    },
  )
  .refine(
    ({ piezas, precioVisto }) =>
      (piezas === undefined) === (precioVisto === undefined),
    {
      path: ['precioVisto'],
      message: 'El precio por kilo va con las piezas, y solo con ellas',
    },
  )
  // Después de los refine, cada renglón es una de las tres formas.
  .transform(
    ({ productoId, cantidad, gramos, piezas, precioVisto }): ItemPedido => {
      if (cantidad !== undefined) return { productoId, cantidad };
      if (gramos !== undefined) return { productoId, gramos };
      return { productoId, piezas: piezas!, precioVisto: precioVisto! };
    },
  );

export type ItemPorPiezas = {
  productoId: string;
  piezas: number;
  /** Por kilo. */
  precioVisto: string;
};
export type ItemPedido =
  | { productoId: string; cantidad: number }
  | { productoId: string; gramos: number }
  | ItemPorPiezas;

/** Lo que manda el cliente al hacer un pedido. */
export const crearPedidoSchema = z.strictObject({
  tipo: z.enum(['CONTADO', 'CREDITO']).meta({
    description: 'Cómo piensa pagar: al retirar (CONTADO) o fiado (CREDITO)',
    example: 'CONTADO',
  }),
  items: z
    .array(itemPedidoSchema)
    .min(1, 'Elegí al menos un producto')
    .max(30, 'Un pedido puede tener hasta 30 productos distintos')
    .refine(
      (items) =>
        new Set(items.map((item) => item.productoId)).size === items.length,
      'Cada producto va una sola vez: sumá la cantidad',
    ),
  total: importeSchema.meta({
    description:
      'El total que vio el cliente: la suma de lo que tiene importe (lo que pidió por piezas no suma). Si mientras tanto cambió un precio, responde 409 para que lo vuelva a mirar: nadie encarga algo a un precio que no vio.',
    example: '2400.00',
  }),
  nota: textoOpcionalSchema(200).optional().meta({ example: 'Paso a las 18' }),
});
export type CrearPedido = z.infer<typeof crearPedidoSchema>;

/**
 * Al marcarlo listo, lo que pesó cada cosa que va por peso: ahí el cliente
 * ve el total de verdad. Sin productos por peso, no hace falta mandar nada.
 */
export const pedidoListoSchema = z
  .strictObject({
    pesadas: z
      .array(
        z
          .strictObject({
            productoId: idPublicoSchema.meta({ example: '3c9e0a7d52f1' }),
            importe: importePositivoSchema.optional().meta({
              description: 'Lo que marcó la balanza, que es lo que se cobra.',
              example: '1344.00',
            }),
            gramos: gramosPesadosSchema.optional().meta({
              description:
                'Cuánto pesó. Sin importe, se cobra precio del pedido × peso.',
              example: 480,
            }),
          })
          .refine(
            ({ importe, gramos }) =>
              importe !== undefined || gramos !== undefined,
            {
              path: ['importe'],
              message: 'Va el importe que marcó la balanza, o los gramos',
            },
          ),
      )
      .max(30)
      .refine(
        (pesadas) =>
          new Set(pesadas.map((pesada) => pesada.productoId)).size ===
          pesadas.length,
        'Cada producto se pesa una sola vez',
      )
      .default([]),
  })
  .default({ pesadas: [] });
export type PedidoListo = z.infer<typeof pedidoListoSchema>;

export const rechazarPedidoSchema = z.strictObject({
  motivo: motivoSchema.meta({
    description: 'Lo ve el cliente',
    example: 'Hoy cerramos temprano',
  }),
});
export type RechazarPedido = z.infer<typeof rechazarPedidoSchema>;

export const filtroPedidosSchema = z.object({
  estado: z.enum(['ABIERTOS', 'CERRADOS']).default('ABIERTOS').meta({
    description:
      'ABIERTOS: sin preparar o listos para retirar. CERRADOS: entregados, cancelados o rechazados.',
  }),
  ...paginacionSchema,
});
export type FiltroPedidos = z.infer<typeof filtroPedidosSchema>;

// ---------------------------------------------------------------- cliente

/**
 * Un producto visto por el cliente: solo el nombre, el precio y si hay. Ni
 * el costo, ni la ganancia, ni cuántas unidades quedan.
 */
export interface ProductoParaPedir {
  id: string;
  nombre: string;
  /** Por peso, el cliente elige los gramos o cuántas piezas. */
  medida: Medida;
  /** De cada unidad, o del kilo si va por peso. */
  precio: string;
  /** false = figura sin stock, o ya está encargado todo lo que hay. */
  disponible: boolean;
}

/** Lo que hace falta para armar un pedido en UN comercio. */
export interface CatalogoParaPedir {
  productos: ProductoParaPedir[];
  /** null: el comercio no fía (apagó el fiado); solo se paga al retirar. */
  fiado: {
    puede: boolean;
    /**
     * Hasta cuánto puede pedir fiado, descontados sus otros pedidos fiados
     * sin retirar. null = sin límite.
     */
    disponible: string | null;
  } | null;
}

export interface RenglonPedido {
  productoId: string;
  descripcion: string;
  medida: Medida;
  /**
   * El precio que vio el cliente al pedir (por peso, el del kilo): es el que
   * vale.
   */
  precioUnitario: string;
  /** Las unidades o los gramos que pidió; null si pidió piezas. */
  cantidad: number | null;
  /** "5 bollitos" de algo que va por peso; null si no lo pidió así. */
  piezas: number | null;
  /** Lo que pesó al prepararlo, en gramos; null = sin pesar (o no va). */
  pesado: number | null;
  /**
   * Lo que se cobra. Por peso, es aproximado hasta que se pesa; null si
   * pidió piezas y todavía no se pesaron.
   */
  subtotal: string | null;
}

/** Un pedido visto por el cliente que lo hizo. */
export interface MiPedido {
  id: string;
  numero: number;
  estado: EstadoPedido;
  tipo: TipoVenta;
  nota: string | null;
  /** Si ya se entregó, lo que se cobró. */
  total: string;
  /**
   * false = falta pesar algo: el total es aproximado, y no incluye lo que se
   * pidió por piezas.
   */
  totalConfirmado: boolean;
  creadoEn: Date;
  cerradoEn: Date | null;
  /** Si el comercio no lo tomó, por qué. */
  motivo: string | null;
  /** La compra que quedó al retirarlo. */
  ventaId: string | null;
  items: RenglonPedido[];
}

/** Los pedidos del cliente en un comercio. */
export interface MisPedidos {
  /** Si puede mandar un pedido nuevo a este comercio. */
  recibePedidos: boolean;
  /** Cuántos puede tener sin retirar a la vez. */
  maximoAbiertos: number;
  /** Primero los abiertos; después, los últimos que se cerraron. */
  pedidos: MiPedido[];
}

// --------------------------------------------------------------- comercio

/** Un renglón visto por el comercio: además, cuánto le queda. */
export interface RenglonPedidoDelComercio extends RenglonPedido {
  /** Unidades (o gramos) en stock; null = sin contar. */
  quedan: number | null;
  /**
   * El precio de la lista. Si ya no es el del pedido, por peso hay que
   * cargar los gramos: el importe de la balanza es al precio de hoy.
   */
  precioDeHoy: string;
}

/** Un pedido visto por el comercio. */
export interface PedidoDelComercio extends Omit<MiPedido, 'ventaId' | 'items'> {
  cliente: {
    id: string;
    nombre: string;
    telefono: string | null;
    /** Su número para abrir el chat de WhatsApp, o null. */
    whatsapp: string | null;
  };
  listoEn: Date | null;
  /** Quién lo entregó, lo canceló o lo rechazó. */
  cerradoPor: PersonaResumen | null;
  /** La venta con la que se entregó. */
  venta: { id: string; numero: number | null } | null;
  items: RenglonPedidoDelComercio[];
}

/** Para el número del menú y la tarjeta de Inicio. */
export interface ResumenPedidos {
  recibePedidos: boolean;
  /** Sin preparar. */
  pendientes: number;
  /** Preparados, esperando que los retiren. */
  listos: number;
}
