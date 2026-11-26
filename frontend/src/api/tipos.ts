/**
 * Forma de los datos que manda y recibe la API (los mismos tipos que
 * define el backend). Los importes viajan como texto con dos decimales
 * ("1200.00") y las fechas como texto ISO.
 */

export type Rol = 'DUENO' | 'EMPLEADO';
export type TipoVenta = 'CONTADO' | 'CREDITO';
export type EstadoOperacion = 'ACTIVA' | 'ANULADA';
export type MedioPago = 'EFECTIVO' | 'TRANSFERENCIA' | 'TARJETA' | 'OTRO';

// ---------------------------------------------------------------------
// Sesión
// ---------------------------------------------------------------------

export interface Permisos {
  vender: boolean;
  cobrar: boolean;
  anular: boolean;
  gestionarProductos: boolean;
  gestionarClientes: boolean;
}

export interface ComercioDelUsuario {
  id: number;
  nombre: string;
  rol: Rol;
  permisos: Permisos;
}

export interface Perfil {
  id: number;
  nombre: string;
  email: string;
  /** Comercios donde trabaja (dueño o empleado). */
  comercios: ComercioDelUsuario[];
  /** Comercios donde es cliente. */
  cuentasCliente: Array<{ comercioId: number; nombre: string }>;
}

export interface RegistroDueno {
  nombre: string;
  email: string;
  password: string;
  nombreComercio: string;
}

/** El cliente crea solo su cuenta: los comercios los suma después. */
export interface RegistroCliente {
  nombre: string;
  email: string;
  password: string;
}

// ---------------------------------------------------------------------
// Panel del cliente
// ---------------------------------------------------------------------

export interface ComercioDelCliente {
  comercio: { id: number; nombre: string };
  /** Lo que debe hoy en ese comercio. */
  saldo: string;
  puedeFiar: boolean;
  /** Por qué no puede fiar; null si puede. */
  motivo: string | null;
}

// ---------------------------------------------------------------------
// Dashboard
// ---------------------------------------------------------------------

export interface ImporteDelDia {
  total: string;
  cantidad: number;
  ayer: string;
  variacion: number | null;
}

export interface MovimientoReciente {
  tipo: 'VENTA' | 'PAGO';
  id: number;
  fecha: string;
  cliente: string | null;
  importe: string;
  modalidad: TipoVenta | null;
  medio: MedioPago | null;
  estado: EstadoOperacion;
}

export interface Resumen {
  fecha: string;
  ventasHoy: ImporteDelDia;
  pagosHoy: ImporteDelDia;
  deudaPendiente: { total: string; ayer: string; variacion: number | null };
  clientesConDeuda: { cantidad: number; ayer: number; diferencia: number };
  movimientosRecientes: MovimientoReciente[];
}

// ---------------------------------------------------------------------
// Productos y clientes
// ---------------------------------------------------------------------

export interface Producto {
  id: number;
  nombre: string;
  precio: string;
  activo: boolean;
}

export interface Cliente {
  id: number;
  nombre: string;
  telefono: string | null;
  direccion: string | null;
  notas: string | null;
  activo: boolean;
  tieneCuenta: boolean;
  /** Lo que debe hoy. */
  saldo: string;
  creadoEn: string;
}

export interface ProductoFrecuente {
  productoId: number;
  nombre: string;
  precio: string;
  cantidadComprada: number;
}

export type EstadoPlazo = 'EN_CURSO' | 'CUMPLIDO' | 'VENCIDO';

export interface Credito {
  habilitado: boolean;
  limiteMonto: string | null;
  plazo: {
    fecha: string;
    monto: string;
    pagado: string;
    falta: string;
    estado: EstadoPlazo;
  } | null;
  saldo: string;
  /** Cuánto más puede fiar; null = sin límite. */
  disponible: string | null;
  puedeFiar: boolean;
  motivo: string | null;
  fijadoEn: string | null;
}

export interface FiltroListado {
  buscar?: string;
  incluirInactivos?: boolean;
}

// ---------------------------------------------------------------------
// Ventas
// ---------------------------------------------------------------------

export type ItemVentaNuevo =
  | { productoId: number; cantidad: number }
  | { descripcion: string; precioUnitario: string; cantidad: number };

export interface NuevaVenta {
  tipo: TipoVenta;
  clienteId?: number;
  items: ItemVentaNuevo[];
}

export interface PersonaResumen {
  id: number;
  nombre: string;
}

export interface VentaDetalle {
  id: number;
  creadoEn: string;
  tipo: TipoVenta;
  estado: EstadoOperacion;
  total: string;
  cliente: PersonaResumen | null;
  vendidoPor: PersonaResumen;
  esSaldoInicial: boolean;
  items: Array<{
    productoId: number | null;
    descripcion: string;
    precioUnitario: string;
    cantidad: number;
    subtotal: string;
  }>;
  anulacion: {
    anuladaEn: string;
    anuladaPor: PersonaResumen;
    motivo: string | null;
  } | null;
  reemplazaAVentaId: number | null;
  reemplazadaPorVentaId: number | null;
}
