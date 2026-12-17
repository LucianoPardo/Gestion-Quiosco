import { z } from 'zod';
import { idPublicoSchema } from '../comun/id-publico.js';
import { importePositivoSchema } from '../comun/dinero.js';
import { motivoSchema, textoOpcionalSchema } from '../comun/esquemas.js';
import { paginacionSchema } from '../comun/paginacion.js';
import type { PersonaResumen } from '../comun/respuestas.js';
import type { EstadoPedido, TipoVenta } from '../generated/prisma/enums.js';

/** Lo que manda el cliente al hacer un pedido. */
export const crearPedidoSchema = z.strictObject({
  tipo: z.enum(['CONTADO', 'CREDITO']).meta({
    description: 'Cómo piensa pagar: al retirar (CONTADO) o fiado (CREDITO)',
    example: 'CONTADO',
  }),
  items: z
    .array(
      z.strictObject({
        productoId: idPublicoSchema.meta({ example: '3c9e0a7d52f1' }),
        cantidad: z
          .number()
          .int('La cantidad tiene que ser un número entero')
          .min(1, 'La cantidad mínima es 1')
          .max(99, 'Podés pedir hasta 99 de cada producto')
          .meta({ example: 2 }),
      }),
    )
    .min(1, 'Elegí al menos un producto')
    .max(30, 'Un pedido puede tener hasta 30 productos distintos')
    .refine(
      (items) =>
        new Set(items.map((item) => item.productoId)).size === items.length,
      'Cada producto va una sola vez: sumá la cantidad',
    ),
  total: importePositivoSchema.meta({
    description:
      'El total que vio el cliente. Si mientras tanto cambió un precio, responde 409 para que lo vuelva a mirar: nadie encarga algo a un precio que no vio.',
    example: '2400.00',
  }),
  nota: textoOpcionalSchema(200).optional().meta({ example: 'Paso a las 18' }),
});
export type CrearPedido = z.infer<typeof crearPedidoSchema>;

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
  precio: string;
  /** false = figura sin stock, o ya está encargado todo lo que hay. */
  disponible: boolean;
}

/** Lo que hace falta para armar un pedido en UN comercio. */
export interface CatalogoParaPedir {
  productos: ProductoParaPedir[];
  fiado: {
    puede: boolean;
    /**
     * Hasta cuánto puede pedir fiado, descontados sus otros pedidos fiados
     * sin retirar. null = sin límite.
     */
    disponible: string | null;
  };
}

export interface RenglonPedido {
  productoId: string;
  descripcion: string;
  /** El precio que vio el cliente al pedir: es el que vale. */
  precioUnitario: string;
  cantidad: number;
  subtotal: string;
}

/** Un pedido visto por el cliente que lo hizo. */
export interface MiPedido {
  id: string;
  numero: number;
  estado: EstadoPedido;
  tipo: TipoVenta;
  nota: string | null;
  total: string;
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

/** Un renglón visto por el comercio: además, cuántas unidades le quedan. */
export interface RenglonPedidoDelComercio extends RenglonPedido {
  /** Unidades en stock; null = sin contar. */
  quedan: number | null;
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
