import { z } from 'zod';
import { idPublicoSchema } from '../comun/id-publico.js';
import { importePositivoSchema } from '../comun/dinero.js';
import {
  MENSAJE_SIN_CAMBIOS,
  motivoSchema,
  textoOpcionalSchema,
  textoSchema,
  tieneAlgunCampo,
} from '../comun/esquemas.js';
import {
  filtroFechasSchema,
  MENSAJE_RANGO_INVALIDO,
  rangoValido,
} from '../comun/fechas.js';
import type { EstadoOperacion, Medida } from '../generated/prisma/enums.js';
import type { CreditoRespuesta } from '../credito/credito.schemas.js';
import { codigoVinculacionSchema } from './codigo-vinculacion.js';

export const crearClienteSchema = z.strictObject({
  nombre: textoSchema(2, 120).meta({ example: 'Marta Gómez' }),
  telefono: textoOpcionalSchema(30)
    .optional()
    .meta({ example: '11 5555-0101' }),
  direccion: textoOpcionalSchema(200)
    .optional()
    .meta({ example: 'Av. San Martín 123' }),
  notas: textoOpcionalSchema(500)
    .optional()
    .meta({ example: 'Vecina del 3°B' }),
  aceptaWhatsapp: z.boolean().optional().meta({
    description:
      'El cliente aceptó recibir avisos por WhatsApp. Necesita el teléfono con código de área.',
    example: true,
  }),
  /**
   * Deuda que el cliente ya tenía anotada en la libreta. Solo el dueño
   * puede cargarla.
   */
  saldoInicial: importePositivoSchema.optional().meta({
    description:
      'Deuda que ya tenía anotada en la libreta. Solo el dueño puede cargarla.',
    example: '12500.00',
  }),
});
export type CrearCliente = z.infer<typeof crearClienteSchema>;

export const modificarClienteSchema = z
  .strictObject({
    nombre: textoSchema(2, 120).optional().meta({ example: 'Marta Gómez' }),
    telefono: textoOpcionalSchema(30)
      .optional()
      .meta({ example: '11 5555-0101' }),
    direccion: textoOpcionalSchema(200)
      .optional()
      .meta({ example: 'Av. San Martín 123' }),
    notas: textoOpcionalSchema(500)
      .optional()
      .meta({ example: 'Vecina del 3°B' }),
    aceptaWhatsapp: z.boolean().optional().meta({
      description: 'El cliente aceptó recibir avisos por WhatsApp.',
      example: true,
    }),
    /** false = dar de baja (no se borra ni pierde su historial). */
    activo: z.boolean().optional(),
  })
  .refine(tieneAlgunCampo, MENSAJE_SIN_CAMBIOS);
export type ModificarCliente = z.infer<typeof modificarClienteSchema>;

/** Lo que la API devuelve de un cliente. */
export interface ClienteRespuesta {
  /**
   * Su código: 12 letras y números al azar. Es lo que va en las direcciones
   * (de la API y de la página). El id de la base no sale nunca.
   */
  id: string;
  nombre: string;
  telefono: string | null;
  direccion: string | null;
  notas: string | null;
  activo: boolean;
  /** Aceptó recibir avisos por WhatsApp. */
  aceptaWhatsapp: boolean;
  /**
   * Su número para abrir el chat de WhatsApp (https://wa.me/...), o null
   * si el teléfono no tiene el código de área.
   */
  whatsapp: string | null;
  /** true si el cliente vinculó su cuenta para ver su panel. */
  tieneCuenta: boolean;
  /** URL de la foto de su cuenta, o null (sin cuenta o sin foto). */
  foto: string | null;
  /** Lo que debe hoy, con dos decimales: "12400.00". */
  saldo: string;
  creadoEn: Date;
}

/** Corrección (o carga tardía) de la deuda de la libreta. Solo el dueño. */
export const fijarSaldoInicialSchema = z.strictObject({
  monto: importePositivoSchema.meta({
    description: 'La deuda correcta que traía anotada en la libreta',
    example: '12000.00',
  }),
  motivo: motivoSchema.meta({ example: 'Se cargó mal: eran $12.000' }),
});
export type FijarSaldoInicial = z.infer<typeof fijarSaldoInicialSchema>;

/** Un producto de la "lista personal de compras" del cliente. */
export interface ProductoFrecuente {
  /** Código del producto (para cargarlo en la venta). */
  productoId: string;
  nombre: string;
  medida: Medida;
  /** Precio actual de la lista (del kilo, si se vende por peso). */
  precio: string;
  /** Unidades (o gramos) que compró en total, sin contar lo anulado. */
  cantidadComprada: number;
}

export interface CodigoVinculacionRespuesta {
  /** Código para darle al cliente, ej.: "K7M2-QX9P". Sirve una sola vez. */
  codigo: string;
}

/** El código que el cliente generó en su cuenta y le pasó al comercio. */
export const consultarCodigoSchema = z.strictObject({
  codigo: codigoVinculacionSchema,
});
export type ConsultarCodigo = z.infer<typeof consultarCodigoSchema>;

/** De quién es un código, para confirmar antes de agregarlo. */
export interface CuentaPorCodigo {
  nombre: string;
}

export const agregarConCodigoSchema = z
  .strictObject({
    codigo: codigoVinculacionSchema,
    clienteId: idPublicoSchema.optional().meta({
      description:
        'Si ya lo tenían anotado: la ficha (sin cuenta) a la que se une. Conserva su deuda y sus compras. Sin esto, se crea una ficha nueva.',
      example: '0b5d1e93a7c4',
    }),
    saldoInicial: importePositivoSchema.optional().meta({
      description:
        'Solo para una ficha nueva: la deuda que ya tenía anotada en la libreta. Solo el dueño puede cargarla.',
      example: '12500.00',
    }),
  })
  .refine((datos) => !(datos.clienteId && datos.saldoInicial), {
    message:
      'Si lo unís a una ficha que ya tenías, su deuda ya está cargada ahí',
    path: ['saldoInicial'],
  });
export type AgregarConCodigo = z.infer<typeof agregarConCodigoSchema>;

/** Filtro de la cuenta corriente: sin fechas trae todo el historial. */
export const filtroCuentaSchema = z
  .object(filtroFechasSchema)
  .refine(rangoValido, MENSAJE_RANGO_INVALIDO);
export type FiltroCuenta = z.infer<typeof filtroCuentaSchema>;

export type TipoMovimiento =
  'SALDO_INICIAL' | 'VENTA_FIADA' | 'VENTA_CONTADO' | 'PAGO';

/** Una línea de la cuenta corriente. */
export interface MovimientoCuenta {
  tipo: TipoMovimiento;
  /** Código de la venta o del pago (12 letras y números). */
  id: string;
  fecha: Date;
  /** Renglones de la venta ("Alfajor triple x2, Varios") o medio del pago. */
  descripcion: string;
  importe: string;
  estado: EstadoOperacion;
  /**
   * Saldo después de este movimiento. null si no lo mueve: ventas al
   * contado y movimientos anulados.
   */
  saldo: string | null;
}

/** Cuenta corriente de un cliente: como la hoja de la libreta. */
export interface CuentaCorriente {
  /** id: el código del cliente, no el de la base. */
  cliente: { id: string; nombre: string; activo: boolean };
  /** Lo que debe hoy. */
  saldo: string;
  credito: CreditoRespuesta;
  desde: string | null;
  hasta: string | null;
  /** Lo que debía antes de "desde" ("0.00" si no se filtra por fecha). */
  saldoAnterior: string;
  /** En orden cronológico, del más viejo al más nuevo. */
  movimientos: MovimientoCuenta[];
}
