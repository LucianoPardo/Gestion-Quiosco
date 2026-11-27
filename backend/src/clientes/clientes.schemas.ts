import { z } from 'zod';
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
import type { EstadoOperacion } from '../generated/prisma/enums.js';
import type { CreditoRespuesta } from '../credito/credito.schemas.js';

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
    /** false = dar de baja (no se borra ni pierde su historial). */
    activo: z.boolean().optional(),
  })
  .refine(tieneAlgunCampo, MENSAJE_SIN_CAMBIOS);
export type ModificarCliente = z.infer<typeof modificarClienteSchema>;

/** Lo que la API devuelve de un cliente. */
export interface ClienteRespuesta {
  id: number;
  nombre: string;
  telefono: string | null;
  direccion: string | null;
  notas: string | null;
  activo: boolean;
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
  productoId: number;
  nombre: string;
  /** Precio actual de la lista. */
  precio: string;
  /** Cuántas unidades compró en total (sin contar lo anulado). */
  cantidadComprada: number;
}

export interface CodigoVinculacionRespuesta {
  /** Código para darle al cliente, ej.: "K7M2-QX9P". Sirve una sola vez. */
  codigo: string;
}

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
  /** Id de la venta o del pago. */
  id: number;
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
  cliente: { id: number; nombre: string; activo: boolean };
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
