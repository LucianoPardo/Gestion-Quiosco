/**
 * Forma de los datos que manda y recibe la API (los mismos tipos que
 * define el backend). Los importes viajan como texto con dos decimales
 * ("1200.00") y las fechas como texto ISO.
 */

export type Rol = 'DUENO' | 'EMPLEADO';
export type TipoVenta = 'CONTADO' | 'CREDITO';
export type EstadoOperacion = 'ACTIVA' | 'ANULADA';
export type MedioPago = 'EFECTIVO' | 'TRANSFERENCIA' | 'TARJETA' | 'OTRO';

/**
 * Cómo se vende un producto. Por peso (KILO o CIEN_GRAMOS), las cantidades
 * van en gramos, y el precio y el costo siempre por kilo: CIEN_GRAMOS solo
 * cambia cómo se muestra el precio. Ver utiles/medida.ts.
 */
export type Medida = 'UNIDAD' | 'KILO' | 'CIEN_GRAMOS';

/**
 * Comercios, clientes, productos, ventas, pagos, empleados y usuarios se
 * identifican con un código al azar de 12 letras y números ("7f3a9c2e41b8"),
 * no con el número de la base: es el `id` que manda la API y el que va en
 * las direcciones. Así nadie puede contar cuántas ventas o clientes hay ni
 * probar el "siguiente". Lo que se le muestra a la gente es el número de
 * la venta o del pago dentro del comercio (#1, #2...).
 */
export type Codigo = string;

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
  id: Codigo;
  nombre: string;
  rol: Rol;
  permisos: Permisos;
  /** Qué funciones usa el comercio: la app muestra solo esas. */
  funciones: FuncionesComercio;
}

export interface Perfil {
  id: Codigo;
  nombre: string;
  email: string;
  /**
   * La contraseña la eligió el dueño (al crearlo como empleado o al
   * restablecérsela): hasta que elija la suya, solo puede hacer eso.
   */
  debeCambiarPassword: boolean;
  /** URL de su foto de perfil, o null si no subió ninguna. */
  foto: string | null;
  /** Comercios donde trabaja (dueño o empleado). */
  comercios: ComercioDelUsuario[];
  /** Comercios donde es cliente. */
  cuentasCliente: Array<{ comercioId: Codigo; nombre: string }>;
}

export interface RegistroDueno {
  nombre: string;
  email: string;
  password: string;
  nombreComercio: string;
  /** Lo que contestó en "¿Qué vas a usar?". */
  funciones?: FuncionesComercio;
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

/** Un renglón de una venta ya hecha. */
export interface RenglonVendido {
  productoId: Codigo | null;
  descripcion: string;
  medida: Medida;
  /** De cada unidad, o del kilo si se vendió por peso. */
  precioUnitario: string;
  /** Unidades, o gramos si se vendió por peso. */
  cantidad: number;
  subtotal: string;
}

/** Una compra vista por el cliente (sin datos internos del comercio). */
export interface CompraDetalle {
  id: Codigo;
  creadoEn: string;
  tipo: TipoVenta;
  estado: EstadoOperacion;
  total: string;
  esSaldoInicial: boolean;
  items: RenglonVendido[];
  /** Si el comercio la anuló, cuándo (el motivo es interno del comercio). */
  anulacion: { anuladaEn: string } | null;
}

export interface ComercioDelCliente {
  comercio: { id: Codigo; nombre: string };
  /** Lo que debe hoy en ese comercio. */
  saldo: string;
  /** Si el comercio fía: si no, no hay cuenta ni fiado que mostrar. */
  usaFiado: boolean;
  puedeFiar: boolean;
  /** Por qué no puede fiar; null si puede. */
  motivo: string | null;
  /** Si le puede mandar pedidos para pasar a buscar. */
  recibePedidos: boolean;
}

// ---------------------------------------------------------------------
// Pedidos: el cliente encarga desde su panel y lo pasa a buscar. No son
// ventas: el stock y la deuda se mueven recién al entregarlos.
// ---------------------------------------------------------------------

/**
 * PENDIENTE (sin preparar) → LISTO (para retirar) → ENTREGADO. O se corta
 * antes: CANCELADO por el cliente, RECHAZADO por el comercio.
 */
export type EstadoPedido =
  'PENDIENTE' | 'LISTO' | 'ENTREGADO' | 'CANCELADO' | 'RECHAZADO';

/** Un producto visto por el cliente: sin costos ni cuántas unidades hay. */
export interface ProductoParaPedir {
  id: Codigo;
  nombre: string;
  /** Por peso, el cliente elige los gramos o cuántos quiere. */
  medida: Medida;
  /** De cada unidad, o del kilo si va por peso. */
  precio: string;
  /** false = figura sin stock, o ya está encargado todo lo que hay. */
  disponible: boolean;
}

/** Lo que hace falta para armar un pedido en un comercio. */
export interface CatalogoParaPedir {
  productos: ProductoParaPedir[];
  /**
   * Hasta cuánto puede pedir fiado; `disponible` null = sin límite. null:
   * el comercio no fía (apagó el fiado), solo se paga al retirar.
   */
  fiado: { puede: boolean; disponible: string | null } | null;
}

/**
 * Un renglón de un pedido nuevo: unidades; o, de algo que va por peso, los
 * gramos ("medio kilo") o las piezas ("5 bollitos", con el precio por kilo
 * que está viendo, porque todavía no hay importe).
 */
export type ItemDePedido =
  | { productoId: Codigo; cantidad: number }
  | { productoId: Codigo; gramos: number }
  | { productoId: Codigo; piezas: number; precioVisto: string };

export interface NuevoPedido {
  tipo: TipoVenta;
  items: ItemDePedido[];
  /**
   * El total que está viendo (sin lo que pidió por piezas): si cambió un
   * precio, la API avisa.
   */
  total: string;
  nota?: string;
}

export interface RenglonPedido {
  productoId: Codigo;
  descripcion: string;
  medida: Medida;
  /** El precio que vio el cliente al pedir (por peso, del kilo): vale ese. */
  precioUnitario: string;
  /** Unidades o gramos que pidió; null si pidió piezas. */
  cantidad: number | null;
  /** "5 bollitos" de algo que va por peso; null si no lo pidió así. */
  piezas: number | null;
  /** Los gramos que pesó al prepararlo; null = sin pesar (o no va). */
  pesado: number | null;
  /** Aproximado hasta que se pesa; null si pidió piezas sin pesar. */
  subtotal: string | null;
}

/** Un pedido visto por el cliente que lo hizo. */
export interface MiPedido {
  id: Codigo;
  numero: number;
  estado: EstadoPedido;
  tipo: TipoVenta;
  nota: string | null;
  total: string;
  /** false = falta pesar algo: el total es aproximado. */
  totalConfirmado: boolean;
  creadoEn: string;
  cerradoEn: string | null;
  /** Si el comercio no lo tomó, por qué. */
  motivo: string | null;
  /** La compra que quedó al retirarlo. */
  ventaId: Codigo | null;
  items: RenglonPedido[];
}

/** Los pedidos del cliente en un comercio. */
export interface MisPedidos {
  recibePedidos: boolean;
  /** Cuántos puede tener sin retirar a la vez. */
  maximoAbiertos: number;
  /** Primero los abiertos; después, los últimos que se cerraron. */
  pedidos: MiPedido[];
}

export interface RenglonPedidoDelComercio extends RenglonPedido {
  /** Unidades (o gramos) en stock; null = sin contar. */
  quedan: number | null;
  /** El de la lista, que puede no ser ya el del pedido. */
  precioDeHoy: string;
}

/** Lo que marcó la balanza para algo de un pedido: uno de los dos. */
export interface PesadaDelPedido {
  productoId: Codigo;
  importe?: string;
  gramos?: number;
}

/** Un pedido visto por el comercio. */
export interface PedidoDelComercio extends Omit<MiPedido, 'ventaId' | 'items'> {
  cliente: {
    id: Codigo;
    nombre: string;
    telefono: string | null;
    /** Su número para abrir el chat de WhatsApp, o null. */
    whatsapp: string | null;
  };
  listoEn: string | null;
  cerradoPor: PersonaResumen | null;
  /** La venta con la que se entregó. */
  venta: { id: Codigo; numero: number | null } | null;
  items: RenglonPedidoDelComercio[];
}

export interface FiltroPedidos {
  estado?: 'ABIERTOS' | 'CERRADOS';
  pagina?: number;
  porPagina?: number;
}

/** Para el número del menú y la tarjeta de Inicio. */
export interface ResumenPedidos {
  recibePedidos: boolean;
  /** Sin preparar. */
  pendientes: number;
  /** Preparados, esperando que los retiren. */
  listos: number;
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
  id: Codigo;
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
  /** Precio de venta − costo de lo vendido hoy. */
  gananciaHoy: {
    total: string;
    /** Renglones sin costo cargado (no suman a la ganancia). */
    renglonesSinCosto: number;
  };
  pagosHoy: ImporteDelDia;
  deudaPendiente: { total: string; ayer: string; variacion: number | null };
  clientesConDeuda: { cantidad: number; ayer: number; diferencia: number };
  movimientosRecientes: MovimientoReciente[];
  /** Productos sin stock o en su mínimo (no entran los "sin contar"). */
  paraReponer: { productos: ProductoParaReponer[]; total: number };
}

// ---------------------------------------------------------------------
// Productos y clientes
// ---------------------------------------------------------------------

export interface Producto {
  id: Codigo;
  nombre: string;
  medida: Medida;
  /** De cada unidad, o del kilo si va por peso (igual que el costo). */
  precio: string;
  /** Lo que le cuesta al comercio; null si no se cargó. */
  costo: string | null;
  /**
   * Unidades (o gramos, si va por peso) que hay; null = "sin contar" (nunca
   * se cargó cuántos hay). Puede ser negativo: se deja vender aunque figure
   * sin stock.
   */
  stock: number | null;
  /** Avisar "queda poco" desde esta cantidad; null = sin aviso. */
  stockMinimo: number | null;
  /**
   * Cuántas trae la caja con que se compra, o cuántos gramos la bolsa o la
   * horma (lo recuerda de la última).
   */
  unidadesPorCaja: number | null;
  activo: boolean;
}

/** Por qué cambió el stock (cada renglón del libro de movimientos). */
export type TipoMovimientoStock =
  | 'VENTA'
  | 'ANULACION_VENTA'
  | 'COMPRA'
  | 'ANULACION_COMPRA'
  | 'PRIMER_CONTEO'
  | 'CONTEO'
  | 'ROTURA'
  | 'VENCIDO'
  | 'FALTANTE'
  /** Pasó de venderse por unidad a por peso, o al revés. */
  | 'CAMBIO_DE_MEDIDA';

/** Un renglón del libro de movimientos del stock de un producto. */
export interface MovimientoStock {
  tipo: TipoMovimientoStock;
  medida: Medida;
  /** Unidades (o gramos) que entraron (+) o salieron (−). */
  cantidad: number;
  /** Cuántas quedaron; null si el producto seguía sin contar. */
  stockResultante: number | null;
  nota: string | null;
  creadoEn: string;
  creadoPor: PersonaResumen;
  /** La venta que lo causó, o null. */
  venta: { id: Codigo; numero: number | null } | null;
  /** La compra que lo causó, o null. */
  compra: { id: Codigo; numero: number } | null;
}

/** Cómo se calcula el costo de lo que se vende (lo elige el dueño). */
export type MetodoCosto = 'PEPS' | 'PROMEDIO';

/**
 * Una tanda: lo que entró junto y al mismo costo (y cuánto queda). Se mide
 * como el producto: unidades, o gramos con el costo del kilo.
 */
export interface Tanda {
  origen: 'INICIAL' | 'COMPRA' | 'CONTEO' | 'AJUSTE';
  cantidad: number;
  restante: number;
  costoUnitario: string | null;
  creadoEn: string;
  compra: { id: Codigo; numero: number; proveedor: string | null } | null;
}

/** Los costos de un producto: se llevan los dos métodos siempre. */
export interface CostosDeProducto {
  /** El que eligió el comercio para sus ventas. */
  metodo: MetodoCosto;
  costoUltimaCompra: string | null;
  costoPromedio: string | null;
  /** Lo que cuesta lo próximo que sale por PEPS (la tanda más vieja). */
  costoProximaSalida: string | null;
  /** Las tandas con unidades, de la más vieja a la más nueva. */
  tandas: Tanda[];
}

/**
 * Un ajuste a mano. CONTEO: la cantidad es lo que hay. ROTURA, VENCIDO y
 * FALTANTE: lo que salió. De lo que va por peso se mandan los gramos.
 */
export type AjusteStock = {
  motivo: 'CONTEO' | 'ROTURA' | 'VENCIDO' | 'FALTANTE';
  nota?: string;
} & ({ cantidad: number } | { gramos: number });

/** Un producto de la tarjeta "Para reponer" de Inicio. */
export interface ProductoParaReponer {
  id: Codigo;
  nombre: string;
  medida: Medida;
  stock: number;
  stockMinimo: number | null;
}

export interface Cliente {
  /** Su código: el que va en la dirección (/panel/clientes/...). */
  id: Codigo;
  nombre: string;
  telefono: string | null;
  direccion: string | null;
  notas: string | null;
  activo: boolean;
  /** Aceptó recibir avisos por WhatsApp. */
  aceptaWhatsapp: boolean;
  /** Su número para abrir el chat de WhatsApp, o null (sin código de área). */
  whatsapp: string | null;
  tieneCuenta: boolean;
  /** URL de la foto de su cuenta, o null (sin cuenta o sin foto). */
  foto: string | null;
  /** Lo que debe hoy. */
  saldo: string;
  creadoEn: string;
}

export interface ProductoFrecuente {
  productoId: Codigo;
  nombre: string;
  medida: Medida;
  precio: string;
  /** Unidades, o gramos si va por peso. */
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

/** Datos de un cliente nuevo. El saldo inicial solo lo carga el dueño. */
export interface NuevoCliente {
  nombre: string;
  telefono?: string | null;
  direccion?: string | null;
  notas?: string | null;
  /** Aceptó recibir avisos por WhatsApp (necesita teléfono con código de área). */
  aceptaWhatsapp?: boolean;
  /** Deuda que ya tenía anotada en la libreta. */
  saldoInicial?: string;
}

/**
 * Agregar a alguien que ya tiene cuenta, con el código que generó en su
 * panel. Con `clienteId` se une a una ficha (sin cuenta) que ya existía;
 * sin eso se crea una ficha nueva, con la deuda de la libreta opcional.
 */
export interface AgregarConCodigo {
  codigo: string;
  clienteId?: Codigo;
  saldoInicial?: string;
}

/** De quién es un código, para confirmar antes de agregarlo. */
export interface CuentaPorCodigo {
  nombre: string;
}

/** El código del cliente para que un comercio lo agregue (null si no tiene). */
export interface CodigoPersonal {
  /** Ej.: "K7M2-QX9P". Sirve una sola vez. */
  codigo: string | null;
  venceEn: string | null;
}

/** Cambios a un cliente: lo que no se manda queda igual. */
export interface CambiosCliente {
  nombre?: string;
  telefono?: string | null;
  direccion?: string | null;
  notas?: string | null;
  aceptaWhatsapp?: boolean;
  /** false = dar de baja; true = reactivar. */
  activo?: boolean;
}

export interface NuevoProducto {
  nombre: string;
  medida: Medida;
  precio: string;
  /**
   * Con el costo se calcula la ganancia: obligatorio si el comercio usa
   * "Costo y ganancia"; si no, opcional.
   */
  costo?: string;
  /** Unidades o gramos que hay ahora; sin esto queda "sin contar". */
  stock?: number;
  stockMinimo?: number | null;
}

export interface CambiosProducto {
  nombre?: string;
  /**
   * Pasar de unidad a peso (o al revés) pide también el precio y el costo,
   * y deja el stock "sin contar".
   */
  medida?: Medida;
  precio?: string;
  /** Se puede cambiar, pero no quitar. */
  costo?: string;
  activo?: boolean;
  /** El stock no se cambia acá: solo con un ajuste (queda anotado). */
  stockMinimo?: number | null;
}

/** Condición de crédito completa: reemplaza a la anterior. */
export interface FijarCredito {
  habilitado: boolean;
  /** null = sin límite. */
  limiteMonto: string | null;
  /** null = sin plazo. */
  plazo: { fecha: string; monto: string } | null;
}

export type TipoMovimiento =
  'SALDO_INICIAL' | 'VENTA_FIADA' | 'VENTA_CONTADO' | 'PAGO';

/** Una línea de la cuenta corriente del cliente. */
export interface MovimientoCuenta {
  tipo: TipoMovimiento;
  /** Código de la venta o del pago. */
  id: Codigo;
  fecha: string;
  /** Renglones de la venta ("Alfajor triple x2, Varios") o medio del pago. */
  descripcion: string;
  importe: string;
  estado: EstadoOperacion;
  /** Saldo después del movimiento; null si no lo mueve. */
  saldo: string | null;
}

export interface CuentaCorriente {
  cliente: { id: Codigo; nombre: string; activo: boolean };
  saldo: string;
  credito: Credito;
  desde: string | null;
  hasta: string | null;
  /** Lo que debía antes de "desde". */
  saldoAnterior: string;
  /** Del más viejo al más nuevo. */
  movimientos: MovimientoCuenta[];
}

export interface FiltroFechas {
  /** "2026-11-01" */
  desde?: string;
  hasta?: string;
}

// ---------------------------------------------------------------------
// Pagos
// ---------------------------------------------------------------------

export interface NuevoPago {
  monto: string;
  medio: MedioPago;
  nota?: string | null;
}

export interface Pago {
  id: Codigo;
  /** Número del pago dentro del comercio (#1, #2...): el que se muestra. */
  numero: number;
  creadoEn: string;
  cliente: ClienteResumen;
  monto: string;
  medio: MedioPago;
  nota: string | null;
  estado: EstadoOperacion;
  cobradoPor: PersonaResumen;
  anulacion: {
    anuladaEn: string;
    anuladaPor: PersonaResumen;
    motivo: string | null;
  } | null;
}

/** Respuesta al cobrar: incluye cuánto sigue debiendo. */
export interface PagoRegistrado extends Pago {
  saldoRestante: string;
}

/** Respuesta al anular un pago: cuánto debe ahora el cliente. */
export interface PagoAnulado extends Pago {
  saldoCliente: string;
}

export interface FiltroPagos extends FiltroFechas {
  clienteId?: Codigo;
  medio?: MedioPago;
  estado?: EstadoOperacion;
  pagina?: number;
  porPagina?: number;
}

/** Una página de un listado largo. */
export interface Pagina<T> {
  resultados: T[];
  pagina: number;
  porPagina: number;
  total: number;
  totalPaginas: number;
}

// ---------------------------------------------------------------------
// Ventas
// ---------------------------------------------------------------------

export type ItemVentaNuevo =
  | { productoId: Codigo; cantidad: number }
  /**
   * Por peso: el importe que marcó la balanza o los gramos. Los dos juntos,
   * solo al corregir una venta (para no cambiarle el peso).
   */
  | { productoId: Codigo; importe?: string; gramos?: number }
  | { descripcion: string; precioUnitario: string; cantidad: number };

export interface NuevaVenta {
  tipo: TipoVenta;
  clienteId?: Codigo;
  items: ItemVentaNuevo[];
  /** El pedido que se entrega con esta venta. */
  pedidoId?: Codigo;
}

/** Quién vendió, cobró o anuló (un usuario). */
export interface PersonaResumen {
  id: Codigo;
  nombre: string;
}

/** El cliente de una venta o un pago. */
export interface ClienteResumen {
  id: Codigo;
  nombre: string;
}

/** Venta en un listado (sin los renglones). */
export interface VentaResumen {
  /** Su código, para pedirla a la API. No se muestra: se muestra el número. */
  id: Codigo;
  /**
   * Número de la venta dentro del comercio (#1, #2...): el que se muestra.
   * null solo en la deuda de la libreta.
   */
  numero: number | null;
  creadoEn: string;
  tipo: TipoVenta;
  estado: EstadoOperacion;
  total: string;
  /** "Alfajor triple x2, Varios" */
  descripcion: string;
  /** null = consumidor final. */
  cliente: ClienteResumen | null;
  vendidoPor: PersonaResumen;
}

export interface FiltroVentas extends FiltroFechas {
  clienteId?: Codigo;
  tipo?: TipoVenta;
  estado?: EstadoOperacion;
  pagina?: number;
  porPagina?: number;
}

/** Corregir = anular la venta y registrar la correcta, con un motivo. */
export interface CorregirVenta extends Omit<NuevaVenta, 'pedidoId'> {
  motivo: string;
}

export interface VentaDetalle extends VentaResumen {
  esSaldoInicial: boolean;
  items: RenglonVendido[];
  anulacion: {
    anuladaEn: string;
    anuladaPor: PersonaResumen;
    motivo: string | null;
  } | null;
  reemplazaAVentaId: Codigo | null;
  reemplazaANumero: number | null;
  reemplazadaPorVentaId: Codigo | null;
  reemplazadaPorNumero: number | null;
}

// ---------------------------------------------------------------------
// Configuración: comercio y empleados
// ---------------------------------------------------------------------

export interface Comercio {
  id: Codigo;
  nombre: string;
  direccion: string | null;
  metodoCosto: MetodoCosto;
  /** Si los clientes pueden mandar pedidos desde su panel. */
  recibePedidos: boolean;
  /** Las otras funciones que usa (ver utiles/funciones.ts). */
  usaFiado: boolean;
  usaStock: boolean;
  usaCosto: boolean;
  usaWhatsapp: boolean;
  vendePorPeso: boolean;
  creadoEn: string;
}

/** Las funciones que el comercio eligió usar (ver utiles/funciones.ts). */
export type FuncionesComercio = Pick<
  Comercio,
  | 'usaFiado'
  | 'usaWhatsapp'
  | 'usaStock'
  | 'usaCosto'
  | 'vendePorPeso'
  | 'recibePedidos'
>;

export interface CambiosComercio {
  nombre?: string;
  direccion?: string | null;
  metodoCosto?: MetodoCosto;
  recibePedidos?: boolean;
  usaFiado?: boolean;
  usaStock?: boolean;
  usaCosto?: boolean;
  usaWhatsapp?: boolean;
  vendePorPeso?: boolean;
}

/** Por qué hoy no se puede apagar el fiado o la venta por peso (null: se puede). */
export interface ImpedimentosFunciones {
  usaFiado: string | null;
  vendePorPeso: string | null;
}

// ---------------------------------------------------------------------
// Compras de mercadería y proveedores
// ---------------------------------------------------------------------

export interface Proveedor {
  id: Codigo;
  nombre: string;
  telefono: string | null;
  nota: string | null;
  activo: boolean;
}

export interface NuevoProveedor {
  nombre: string;
  telefono?: string | null;
  nota?: string | null;
}

export interface CambiosProveedor extends Partial<NuevoProveedor> {
  /** false = dar de baja; true = reactivar. */
  activo?: boolean;
}

export type PresentacionCompra = 'UNIDAD' | 'CAJA';

/**
 * Un renglón de la factura: suelto (unidades, o gramos si va por peso) o en
 * cajas (por peso, bolsas u hormas de tantos gramos).
 */
export type RenglonCompraNuevo = {
  productoId: Codigo;
  /** Lo que se pagó por cada unidad, por el kilo o por cada caja. */
  costo: string;
  /** Para subir el precio de venta al cargarla (por kilo, si va por peso). */
  nuevoPrecio?: string;
} & (
  | { presentacion: 'UNIDAD'; cantidad: number }
  | { presentacion: 'UNIDAD'; gramos: number }
  | { presentacion: 'CAJA'; cantidad: number; unidadesPorCaja: number }
  | { presentacion: 'CAJA'; cantidad: number; gramosPorCaja: number }
);

export interface NuevaCompra {
  proveedorId?: Codigo | null;
  /** "AAAA-MM-DD"; sin indicar, hoy. */
  fecha?: string;
  numeroFactura?: string;
  nota?: string;
  items: RenglonCompraNuevo[];
}

/**
 * Una compra de mercadería a un proveedor, en un listado. (No confundir
 * con CompraDetalle, que es una venta vista por el cliente.)
 */
export interface CompraDeMercaderia {
  id: Codigo;
  numero: number;
  /** Día de la factura: "AAAA-MM-DD". */
  fecha: string;
  proveedor: { id: Codigo; nombre: string } | null;
  numeroFactura: string | null;
  total: string;
  estado: EstadoOperacion;
  /** "Alfajor x24, Pan 20 kg" */
  descripcion: string;
  creadoEn: string;
  cargadaPor: PersonaResumen;
}

export interface RenglonCompra {
  productoId: Codigo;
  descripcion: string;
  /**
   * Cómo se vendía el producto al cargarla: por peso, las cantidades (menos
   * las de cajas) son gramos y el costo unitario es el del kilo.
   */
  medida: Medida;
  presentacion: PresentacionCompra;
  cantidad: number;
  unidadesPorCaja: number | null;
  costo: string;
  /** Unidades (o gramos) que entraron. */
  unidades: number;
  /** Lo que costó cada unidad, o el kilo. */
  costoUnitario: string;
  subtotal: string;
  /** Si se subió el precio al cargarla: el de antes y el nuevo. */
  precioAnterior: string | null;
  precioNuevo: string | null;
  /** Cuántas quedan de las que entraron. */
  quedan: number;
}

export interface CompraDeMercaderiaDetalle extends CompraDeMercaderia {
  nota: string | null;
  items: RenglonCompra[];
  anulacion: {
    anuladaEn: string;
    anuladaPor: PersonaResumen;
    motivo: string | null;
  } | null;
}

export interface FiltroCompras extends FiltroFechas {
  proveedorId?: Codigo;
  estado?: EstadoOperacion;
  pagina?: number;
  porPagina?: number;
}

export interface Empleado {
  /** Código de su membresía en el comercio (el que va en la URL). */
  id: Codigo;
  nombre: string;
  email: string;
  /** URL de su foto de perfil, o null si no subió ninguna. */
  foto: string | null;
  activo: boolean;
  permisos: Permisos;
  creadoEn: string;
}

export interface NuevoEmpleado {
  nombre: string;
  email: string;
  /** Contraseña inicial: el dueño se la pasa al empleado. */
  password: string;
  permisos: Partial<Permisos>;
}

export interface CambiosEmpleado {
  activo?: boolean;
  permisos?: Partial<Permisos>;
}

/** Qué le avisa la app al cliente por WhatsApp. */
export type TipoMensaje =
  | 'AVISO_DEUDA'
  | 'COMPROBANTE_COMPRA'
  | 'COMPROBANTE_PAGO'
  | 'RECORDATORIO_PLAZO';

/** Un WhatsApp que la app intentó mandarle a un cliente. */
export interface MensajeWhatsapp {
  tipo: TipoMensaje;
  /** ENVIADO: WhatsApp lo aceptó. FALLIDO: lo rechazó (ver `error`). */
  estado: 'ENVIADO' | 'FALLIDO';
  error: string | null;
  creadoEn: string;
  /** Quién lo mandó; null si lo mandó la app sola. */
  enviadoPor: string | null;
}

/** Cómo terminó un aviso: si no salió, `motivo` dice por qué. */
export interface ResultadoAviso {
  estado: 'ENVIADO' | 'FALLIDO';
  motivo: string | null;
  mensaje: MensajeWhatsapp;
}

/** Cómo terminó el envío de los recordatorios de plazo. */
export interface ResumenRecordatorios {
  /** Clientes con un plazo por vencer (hoy o mañana) sin recordar todavía. */
  porRecordar: number;
  enviados: number;
  /** WhatsApp los rechazó (el motivo queda en la ficha de cada cliente). */
  fallidos: number;
}

/** Resumen de un mes (Historial → Resumen del mes). */
export interface ResumenDelMes {
  /** "AAAA-MM". */
  mes: string;
  vendido: string;
  cantidadVentas: number;
  contado: string;
  fiado: string;
  cobrado: string;
  cantidadCobros: number;
  ganancia: { total: string; renglonesSinCosto: number };
  /** Un renglón por día (hasta hoy, si es el mes en curso). */
  porDia: VentasDelDia[];
  /**
   * Los 5 más vendidos, por unidades; de lo que va por peso, cada vez que
   * se pesó cuenta como una.
   */
  productos: Array<{
    nombre: string;
    medida: Medida;
    /** Unidades, o gramos si va por peso. */
    cantidad: number;
    importe: string;
  }>;
  /** Los 5 clientes que más compraron, por importe. */
  clientes: Array<{
    id: Codigo;
    nombre: string;
    importe: string;
    compras: number;
  }>;
}

export interface VentasDelDia {
  /** "AAAA-MM-DD". */
  dia: string;
  total: string;
  contado: string;
  fiado: string;
  cantidad: number;
}

// ---------------------------------------------------------------------
// Números del inventario (Productos → Números): solo con el permiso de
// manejar productos, porque muestran costos.
// ---------------------------------------------------------------------

/** La mercadería de hoy: cuánto vale, cuánto rota y qué está parado. */
export interface Inventario {
  /** Hoy: "AAAA-MM-DD". */
  fecha: string;
  /** El método del comercio: con él se calcula `valor`. */
  metodo: MetodoCosto;
  valor: string;
  /** Lo mismo con el otro método, para comparar. */
  valorConOtroMetodo: string;
  unidades: number;
  /** Lo que hay de lo que va por peso: aparte, porque no se suman. */
  gramos: number;
  /** Productos sin contar: no se sabe cuánto hay, no suman. */
  sinContar: number;
  /** Productos con algo en stock sin costo (no suma). */
  conValorParcial: number;
  /** Con stock y sin ventas hace 30 días o más. */
  parada: { productos: number; valor: string };
  /** Cuántos días se miran para "vendidas" y "parada" (30). */
  diasDeVentas: number;
  productos: ProductoDelInventario[];
}

export interface ProductoDelInventario {
  id: Codigo;
  nombre: string;
  medida: Medida;
  /** null: sin contar. Puede ser negativo. */
  stock: number | null;
  valor: string;
  unidadesSinCosto: number;
  /** Unidades (o gramos) vendidas en los últimos 30 días. */
  vendidas: number;
  /** Días que alcanza lo que hay; 0 sin stock; null si no se sabe. */
  alcanzaPara: number | null;
  /** "AAAA-MM-DD", o null si nunca se vendió. */
  ultimaVenta: string | null;
  /** Días que lleva sin moverse lo que hay; null sin stock. */
  diasSinVender: number | null;
  parada: boolean;
  /** Las últimas tandas que se vendieron todas (la más nueva primero). */
  tandasTerminadas: TandaTerminada[];
}

export interface TandaTerminada {
  /** "AAAA-MM-DD". */
  entro: string;
  termino: string;
  /** Días que tardó en venderse (0: en el día). */
  dias: number;
  unidades: number;
  costoUnitario: string | null;
  /** Número de la compra que la trajo, o null. */
  compra: number | null;
}

/** Por qué salió mercadería sin venderse. CONTEO: faltó al contar. */
export type MotivoDePerdida = 'ROTURA' | 'VENCIDO' | 'FALTANTE' | 'CONTEO';

/** Un mes: compras contra ventas, ganancia y pérdidas. */
export interface InventarioDelMes {
  /** "AAAA-MM". */
  mes: string;
  compras: { total: string; cantidad: number };
  ventas: { total: string; cantidad: number };
  costoDeLoVendido: string;
  ganancia: string;
  renglonesSinCosto: number;
  perdidas: {
    total: string;
    porMotivo: Array<{
      motivo: MotivoDePerdida;
      unidades: number;
      gramos: number;
      importe: string;
    }>;
  };
  /** Lo que apareció al contar. */
  sobrante: { unidades: number; gramos: number; importe: string };
  productos: ProductoDelMesDelInventario[];
}

export interface ProductoDelMesDelInventario {
  id: Codigo;
  nombre: string;
  /**
   * Si las cantidades son unidades o gramos. Si en el mes pasó de una a la
   * otra, el producto viene dos veces.
   */
  medida: Medida;
  compradas: number;
  comprado: string;
  vendidas: number;
  vendido: string;
  costoDeLoVendido: string;
  ganancia: string;
  /** Alguna venta no tenía costo: la ganancia es parcial. */
  sinCosto: boolean;
  perdidas: number;
  importePerdido: string;
}
