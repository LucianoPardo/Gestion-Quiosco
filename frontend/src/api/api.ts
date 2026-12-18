import { pedir } from './cliente-http';
import type {
  AgregarConCodigo,
  AjusteStock,
  CambiosCliente,
  CambiosComercio,
  CambiosEmpleado,
  CambiosProducto,
  CambiosProveedor,
  CatalogoParaPedir,
  Cliente,
  Codigo,
  CodigoPersonal,
  Comercio,
  ComercioDelCliente,
  CompraDeMercaderia,
  CompraDeMercaderiaDetalle,
  CompraDetalle,
  CorregirVenta,
  CostosDeProducto,
  Credito,
  CuentaCorriente,
  CuentaPorCodigo,
  Empleado,
  FijarCredito,
  FiltroCompras,
  FiltroFechas,
  FiltroListado,
  FiltroPagos,
  FiltroPedidos,
  FiltroVentas,
  ImpedimentosFunciones,
  Inventario,
  InventarioDelMes,
  MensajeWhatsapp,
  MiPedido,
  MisPedidos,
  MovimientoStock,
  NuevaCompra,
  NuevaVenta,
  NuevoCliente,
  NuevoEmpleado,
  NuevoPago,
  NuevoPedido,
  NuevoProducto,
  NuevoProveedor,
  Pagina,
  Pago,
  PagoAnulado,
  PagoRegistrado,
  PedidoDelComercio,
  PesadaDelPedido,
  Permisos,
  Perfil,
  Producto,
  ProductoFrecuente,
  Proveedor,
  RegistroCliente,
  RegistroDueno,
  Resumen,
  ResumenDelMes,
  ResumenPedidos,
  ResumenRecordatorios,
  ResultadoAviso,
  VentaDetalle,
  VentaResumen,
} from './tipos';

/**
 * PATRÓN FACADE (estructural)
 *
 * La "fachada" de la API: las pantallas piden lo que necesitan con
 * funciones simples, como `api.ventas.registrar(comercioId, venta)`, y no
 * se enteran de cómo se arma el pedido HTTP, cómo viaja la cookie ni cómo
 * se leen los errores. Todo eso queda escondido en cliente-http.ts.
 *
 * Como el repartidor del quiosco: le pedís "traeme 3 cajas de alfajores"
 * y él se ocupa del camión, la ruta y los papeles.
 *
 * Si mañana cambia algo de la API (una ruta, una cabecera), se cambia acá
 * y ninguna pantalla se entera.
 */
/** Cuántos movimientos del stock trae cada página. */
export const MOVIMIENTOS_POR_PAGINA = 15;

export const api = {
  auth: {
    yo: () => pedir<Perfil>('GET', '/auth/yo'),
    ingresar: (email: string, password: string) =>
      pedir<Perfil>('POST', '/auth/login', { cuerpo: { email, password } }),
    salir: () => pedir<void>('POST', '/auth/logout'),
    registrarDueno: (datos: RegistroDueno) =>
      pedir<Perfil>('POST', '/auth/registro', { cuerpo: datos }),
    registrarCliente: (datos: RegistroCliente) =>
      pedir<Perfil>('POST', '/auth/registro-cliente', { cuerpo: datos }),
    cambiarNombre: (nombre: string) =>
      pedir<Perfil>('PATCH', '/auth/yo', { cuerpo: { nombre } }),
    cambiarPassword: (actual: string, nueva: string) =>
      pedir<void>('POST', '/auth/cambiar-password', {
        cuerpo: { actual, nueva },
      }),
    /** La foto ya recortada, en base64. Devuelve el perfil con la URL nueva. */
    subirFoto: (imagen: string) =>
      pedir<Perfil>('PUT', '/auth/yo/foto', { cuerpo: { imagen } }),
    quitarFoto: () => pedir<Perfil>('DELETE', '/auth/yo/foto'),
  },

  resumen: (comercioId: Codigo) =>
    pedir<Resumen>('GET', `/comercios/${comercioId}/resumen`),
  /** Resumen de un mes ("AAAA-MM"). */
  resumenDelMes: (comercioId: Codigo, mes: string) =>
    pedir<ResumenDelMes>('GET', `/comercios/${comercioId}/resumen/mes`, {
      consulta: { mes },
    }),

  productos: {
    listar: (comercioId: Codigo, filtro: FiltroListado = {}) =>
      pedir<Producto[]>('GET', `/comercios/${comercioId}/productos`, {
        consulta: { ...filtro },
      }),
    crear: (comercioId: Codigo, datos: NuevoProducto) =>
      pedir<Producto>('POST', `/comercios/${comercioId}/productos`, {
        cuerpo: datos,
      }),
    modificar: (
      comercioId: Codigo,
      productoId: Codigo,
      cambios: CambiosProducto,
    ) =>
      pedir<Producto>(
        'PATCH',
        `/comercios/${comercioId}/productos/${productoId}`,
        { cuerpo: cambios },
      ),
    /** El libro de movimientos del stock, del más nuevo al más viejo. */
    movimientos: (comercioId: Codigo, productoId: Codigo, pagina = 1) =>
      pedir<Pagina<MovimientoStock>>(
        'GET',
        `/comercios/${comercioId}/productos/${productoId}/movimientos`,
        { consulta: { pagina, porPagina: MOVIMIENTOS_POR_PAGINA } },
      ),
    /** Un conteo o una salida (rotura, vencido, faltante). */
    ajustarStock: (
      comercioId: Codigo,
      productoId: Codigo,
      datos: AjusteStock,
    ) =>
      pedir<Producto>(
        'POST',
        `/comercios/${comercioId}/productos/${productoId}/ajustes`,
        { cuerpo: datos },
      ),
    /** Costo de la última compra, promedio, próximo PEPS y las tandas. */
    costos: (comercioId: Codigo, productoId: Codigo) =>
      pedir<CostosDeProducto>(
        'GET',
        `/comercios/${comercioId}/productos/${productoId}/costos`,
      ),
  },

  /** Los números del inventario, para el contador. */
  inventario: {
    obtener: (comercioId: Codigo) =>
      pedir<Inventario>('GET', `/comercios/${comercioId}/inventario`),
    /** Compras contra ventas de un mes ("AAAA-MM"). */
    delMes: (comercioId: Codigo, mes: string) =>
      pedir<InventarioDelMes>(
        'GET',
        `/comercios/${comercioId}/inventario/mes`,
        {
          consulta: { mes },
        },
      ),
    /**
     * La dirección de la planilla de Excel, para un enlace de descarga: el
     * navegador la baja solo, con la cookie de la sesión.
     */
    urlPlanilla: (comercioId: Codigo, mes: string) =>
      `/api/comercios/${comercioId}/inventario/planilla?mes=${encodeURIComponent(mes)}`,
  },

  proveedores: {
    listar: (comercioId: Codigo, filtro: FiltroListado = {}) =>
      pedir<Proveedor[]>('GET', `/comercios/${comercioId}/proveedores`, {
        consulta: { ...filtro },
      }),
    crear: (comercioId: Codigo, datos: NuevoProveedor) =>
      pedir<Proveedor>('POST', `/comercios/${comercioId}/proveedores`, {
        cuerpo: datos,
      }),
    modificar: (
      comercioId: Codigo,
      proveedorId: Codigo,
      cambios: CambiosProveedor,
    ) =>
      pedir<Proveedor>(
        'PATCH',
        `/comercios/${comercioId}/proveedores/${proveedorId}`,
        { cuerpo: cambios },
      ),
  },

  compras: {
    listar: (comercioId: Codigo, filtro: FiltroCompras = {}) =>
      pedir<Pagina<CompraDeMercaderia>>(
        'GET',
        `/comercios/${comercioId}/compras`,
        { consulta: { ...filtro } },
      ),
    obtener: (comercioId: Codigo, compraId: Codigo) =>
      pedir<CompraDeMercaderiaDetalle>(
        'GET',
        `/comercios/${comercioId}/compras/${compraId}`,
      ),
    registrar: (comercioId: Codigo, compra: NuevaCompra) =>
      pedir<CompraDeMercaderiaDetalle>(
        'POST',
        `/comercios/${comercioId}/compras`,
        { cuerpo: compra },
      ),
    anular: (comercioId: Codigo, compraId: Codigo, motivo: string) =>
      pedir<CompraDeMercaderiaDetalle>(
        'POST',
        `/comercios/${comercioId}/compras/${compraId}/anular`,
        { cuerpo: { motivo } },
      ),
  },

  clientes: {
    listar: (comercioId: Codigo, filtro: FiltroListado = {}) =>
      pedir<Cliente[]>('GET', `/comercios/${comercioId}/clientes`, {
        consulta: { ...filtro },
      }),
    obtener: (comercioId: Codigo, clienteId: Codigo) =>
      pedir<Cliente>('GET', `/comercios/${comercioId}/clientes/${clienteId}`),
    crear: (comercioId: Codigo, datos: NuevoCliente) =>
      pedir<Cliente>('POST', `/comercios/${comercioId}/clientes`, {
        cuerpo: datos,
      }),
    modificar: (
      comercioId: Codigo,
      clienteId: Codigo,
      cambios: CambiosCliente,
    ) =>
      pedir<Cliente>(
        'PATCH',
        `/comercios/${comercioId}/clientes/${clienteId}`,
        { cuerpo: cambios },
      ),
    /** La "libreta": compras y pagos con el saldo después de cada uno. */
    cuenta: (
      comercioId: Codigo,
      clienteId: Codigo,
      filtro: FiltroFechas = {},
    ) =>
      pedir<CuentaCorriente>(
        'GET',
        `/comercios/${comercioId}/clientes/${clienteId}/cuenta`,
        { consulta: { ...filtro } },
      ),
    credito: (comercioId: Codigo, clienteId: Codigo) =>
      pedir<Credito>(
        'GET',
        `/comercios/${comercioId}/clientes/${clienteId}/credito`,
      ),
    fijarCredito: (
      comercioId: Codigo,
      clienteId: Codigo,
      datos: FijarCredito,
    ) =>
      pedir<Credito>(
        'PUT',
        `/comercios/${comercioId}/clientes/${clienteId}/credito`,
        { cuerpo: datos },
      ),
    fijarSaldoInicial: (
      comercioId: Codigo,
      clienteId: Codigo,
      datos: { monto: string; motivo: string },
    ) =>
      pedir<Cliente>(
        'PUT',
        `/comercios/${comercioId}/clientes/${clienteId}/saldo-inicial`,
        { cuerpo: datos },
      ),
    generarCodigo: (comercioId: Codigo, clienteId: Codigo) =>
      pedir<{ codigo: string }>(
        'POST',
        `/comercios/${comercioId}/clientes/${clienteId}/codigo`,
      ),
    /** Separa la cuenta unida a la ficha (solo el dueño). */
    desvincular: (comercioId: Codigo, clienteId: Codigo) =>
      pedir<Cliente>(
        'POST',
        `/comercios/${comercioId}/clientes/${clienteId}/desvincular`,
      ),
    /** De quién es el código que pasó el cliente (no lo gasta). */
    consultarCodigo: (comercioId: Codigo, codigo: string) =>
      pedir<CuentaPorCodigo>(
        'POST',
        `/comercios/${comercioId}/clientes/consultar-codigo`,
        { cuerpo: { codigo } },
      ),
    /** Lo agrega con el código de su cuenta (o lo une a su ficha). */
    agregarConCodigo: (comercioId: Codigo, datos: AgregarConCodigo) =>
      pedir<Cliente>('POST', `/comercios/${comercioId}/clientes/con-codigo`, {
        cuerpo: datos,
      }),
    frecuentes: (comercioId: Codigo, clienteId: Codigo) =>
      pedir<ProductoFrecuente[]>(
        'GET',
        `/comercios/${comercioId}/clientes/${clienteId}/frecuentes`,
      ),
  },

  pagos: {
    registrar: (comercioId: Codigo, clienteId: Codigo, pago: NuevoPago) =>
      pedir<PagoRegistrado>(
        'POST',
        `/comercios/${comercioId}/clientes/${clienteId}/pagos`,
        { cuerpo: pago },
      ),
    listar: (comercioId: Codigo, filtro: FiltroPagos = {}) =>
      pedir<Pagina<Pago>>('GET', `/comercios/${comercioId}/pagos`, {
        consulta: { ...filtro },
      }),
    anular: (comercioId: Codigo, pagoId: Codigo, motivo: string) =>
      pedir<PagoAnulado>(
        'POST',
        `/comercios/${comercioId}/pagos/${pagoId}/anular`,
        { cuerpo: { motivo } },
      ),
  },

  whatsapp: {
    /** Le manda al cliente un aviso de lo que debe. */
    avisarDeuda: (comercioId: Codigo, clienteId: Codigo) =>
      pedir<ResultadoAviso>(
        'POST',
        `/comercios/${comercioId}/clientes/${clienteId}/whatsapp/aviso-deuda`,
      ),
    /** Manda ya los recordatorios de los plazos por vencer (solo el dueño). */
    mandarRecordatorios: (comercioId: Codigo) =>
      pedir<ResumenRecordatorios>(
        'POST',
        `/comercios/${comercioId}/whatsapp/recordatorios`,
      ),
    /** Los últimos mensajes que se le intentaron mandar. */
    historial: (comercioId: Codigo, clienteId: Codigo) =>
      pedir<MensajeWhatsapp[]>(
        'GET',
        `/comercios/${comercioId}/clientes/${clienteId}/whatsapp`,
      ),
  },
  ventas: {
    registrar: (comercioId: Codigo, venta: NuevaVenta) =>
      pedir<VentaDetalle>('POST', `/comercios/${comercioId}/ventas`, {
        cuerpo: venta,
      }),
    listar: (comercioId: Codigo, filtro: FiltroVentas = {}) =>
      pedir<Pagina<VentaResumen>>('GET', `/comercios/${comercioId}/ventas`, {
        consulta: { ...filtro },
      }),
    obtener: (comercioId: Codigo, ventaId: Codigo) =>
      pedir<VentaDetalle>('GET', `/comercios/${comercioId}/ventas/${ventaId}`),
    anular: (comercioId: Codigo, ventaId: Codigo, motivo: string) =>
      pedir<VentaDetalle>(
        'POST',
        `/comercios/${comercioId}/ventas/${ventaId}/anular`,
        { cuerpo: { motivo } },
      ),
    /** Devuelve la venta nueva (la correcta). */
    corregir: (comercioId: Codigo, ventaId: Codigo, datos: CorregirVenta) =>
      pedir<VentaDetalle>(
        'POST',
        `/comercios/${comercioId}/ventas/${ventaId}/corregir`,
        { cuerpo: datos },
      ),
  },

  /**
   * Los pedidos de los clientes. Entregar uno es registrar la venta:
   * `ventas.registrar` con `pedidoId`.
   */
  pedidos: {
    resumen: (comercioId: Codigo) =>
      pedir<ResumenPedidos>('GET', `/comercios/${comercioId}/pedidos/resumen`),
    listar: (comercioId: Codigo, filtro: FiltroPedidos = {}) =>
      pedir<Pagina<PedidoDelComercio>>(
        'GET',
        `/comercios/${comercioId}/pedidos`,
        { consulta: { ...filtro } },
      ),
    obtener: (comercioId: Codigo, pedidoId: Codigo) =>
      pedir<PedidoDelComercio>(
        'GET',
        `/comercios/${comercioId}/pedidos/${pedidoId}`,
      ),
    /**
     * Ya está preparado: el cliente ve que lo puede pasar a buscar. Con lo
     * que pesó cada cosa que va por peso, así también ve el total.
     */
    marcarListo: (
      comercioId: Codigo,
      pedidoId: Codigo,
      pesadas: PesadaDelPedido[],
    ) =>
      pedir<PedidoDelComercio>(
        'POST',
        `/comercios/${comercioId}/pedidos/${pedidoId}/listo`,
        { cuerpo: { pesadas } },
      ),
    /** El motivo lo ve el cliente. */
    rechazar: (comercioId: Codigo, pedidoId: Codigo, motivo: string) =>
      pedir<PedidoDelComercio>(
        'POST',
        `/comercios/${comercioId}/pedidos/${pedidoId}/rechazar`,
        { cuerpo: { motivo } },
      ),
  },

  comercio: {
    obtener: (comercioId: Codigo) =>
      pedir<Comercio>('GET', `/comercios/${comercioId}`),
    modificar: (comercioId: Codigo, cambios: CambiosComercio) =>
      pedir<Comercio>('PATCH', `/comercios/${comercioId}`, {
        cuerpo: cambios,
      }),
    impedimentos: (comercioId: Codigo) =>
      pedir<ImpedimentosFunciones>(
        'GET',
        `/comercios/${comercioId}/impedimentos`,
      ),
  },

  empleados: {
    listar: (comercioId: Codigo) =>
      pedir<Empleado[]>('GET', `/comercios/${comercioId}/empleados`),
    crear: (comercioId: Codigo, datos: NuevoEmpleado) =>
      pedir<Empleado>('POST', `/comercios/${comercioId}/empleados`, {
        cuerpo: datos,
      }),
    /** De quién es el código personal (sin gastarlo). */
    consultarCodigo: (comercioId: Codigo, codigo: string) =>
      pedir<{ nombre: string }>(
        'POST',
        `/comercios/${comercioId}/empleados/consultar-codigo`,
        { cuerpo: { codigo } },
      ),
    /** Agrega como empleado a alguien que ya tiene cuenta, con su código. */
    agregarConCodigo: (
      comercioId: Codigo,
      datos: { codigo: string; permisos: Permisos },
    ) =>
      pedir<Empleado>('POST', `/comercios/${comercioId}/empleados/con-codigo`, {
        cuerpo: datos,
      }),
    modificar: (
      comercioId: Codigo,
      empleadoId: Codigo,
      cambios: CambiosEmpleado,
    ) =>
      pedir<Empleado>(
        'PATCH',
        `/comercios/${comercioId}/empleados/${empleadoId}`,
        { cuerpo: cambios },
      ),
    restablecerPassword: (
      comercioId: Codigo,
      empleadoId: Codigo,
      password: string,
    ) =>
      pedir<void>(
        'PUT',
        `/comercios/${comercioId}/empleados/${empleadoId}/password`,
        { cuerpo: { password } },
      ),
  },

  /** Panel del cliente: sus propias cuentas en cada comercio. */
  miCuenta: {
    vincular: (codigo: string) =>
      pedir<ComercioDelCliente>('POST', '/mi-cuenta/vincular', {
        cuerpo: { codigo },
      }),
    /** Su código para que un comercio lo agregue (si tiene uno vigente). */
    codigo: () => pedir<CodigoPersonal>('GET', '/mi-cuenta/codigo'),
    /** Genera un código nuevo: vence en 24 horas, el anterior deja de servir. */
    generarCodigo: () => pedir<CodigoPersonal>('POST', '/mi-cuenta/codigo'),
    /** Los comercios donde es cliente, con cuánto debe en cada uno. */
    comercios: () => pedir<ComercioDelCliente[]>('GET', '/mi-cuenta/comercios'),
    /** Su libreta en un comercio (sin las notas internas). */
    cuenta: (comercioId: Codigo, filtro: FiltroFechas = {}) =>
      pedir<CuentaCorriente>('GET', `/mi-cuenta/comercios/${comercioId}`, {
        consulta: { ...filtro },
      }),
    compra: (comercioId: Codigo, ventaId: Codigo) =>
      pedir<CompraDetalle>(
        'GET',
        `/mi-cuenta/comercios/${comercioId}/ventas/${ventaId}`,
      ),
    /** Lo que puede pedir en ESE comercio: nombre, precio y si hay. */
    productos: (comercioId: Codigo) =>
      pedir<CatalogoParaPedir>(
        'GET',
        `/mi-cuenta/comercios/${comercioId}/productos`,
      ),
    pedidos: (comercioId: Codigo) =>
      pedir<MisPedidos>('GET', `/mi-cuenta/comercios/${comercioId}/pedidos`),
    hacerPedido: (comercioId: Codigo, pedido: NuevoPedido) =>
      pedir<MiPedido>('POST', `/mi-cuenta/comercios/${comercioId}/pedidos`, {
        cuerpo: pedido,
      }),
    cancelarPedido: (comercioId: Codigo, pedidoId: Codigo) =>
      pedir<MiPedido>(
        'POST',
        `/mi-cuenta/comercios/${comercioId}/pedidos/${pedidoId}/cancelar`,
      ),
  },
};
