import { pedir } from './cliente-http';
import type {
  AgregarConCodigo,
  CambiosCliente,
  CambiosComercio,
  CambiosEmpleado,
  CambiosProducto,
  Cliente,
  CodigoPersonal,
  Comercio,
  ComercioDelCliente,
  CompraDetalle,
  CorregirVenta,
  Credito,
  CuentaCorriente,
  CuentaPorCodigo,
  Empleado,
  FijarCredito,
  FiltroFechas,
  FiltroListado,
  FiltroPagos,
  FiltroVentas,
  MensajeWhatsapp,
  NuevaVenta,
  NuevoCliente,
  NuevoEmpleado,
  NuevoPago,
  NuevoProducto,
  Pagina,
  Pago,
  PagoAnulado,
  PagoRegistrado,
  Permisos,
  Perfil,
  Producto,
  ProductoFrecuente,
  RegistroCliente,
  RegistroDueno,
  Resumen,
  ResumenDelMes,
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

  resumen: (comercioId: number) =>
    pedir<Resumen>('GET', `/comercios/${comercioId}/resumen`),
  /** Resumen de un mes ("AAAA-MM"). */
  resumenDelMes: (comercioId: number, mes: string) =>
    pedir<ResumenDelMes>('GET', `/comercios/${comercioId}/resumen/mes`, {
      consulta: { mes },
    }),

  productos: {
    listar: (comercioId: number, filtro: FiltroListado = {}) =>
      pedir<Producto[]>('GET', `/comercios/${comercioId}/productos`, {
        consulta: { ...filtro },
      }),
    crear: (comercioId: number, datos: NuevoProducto) =>
      pedir<Producto>('POST', `/comercios/${comercioId}/productos`, {
        cuerpo: datos,
      }),
    modificar: (
      comercioId: number,
      productoId: number,
      cambios: CambiosProducto,
    ) =>
      pedir<Producto>(
        'PATCH',
        `/comercios/${comercioId}/productos/${productoId}`,
        { cuerpo: cambios },
      ),
  },

  clientes: {
    listar: (comercioId: number, filtro: FiltroListado = {}) =>
      pedir<Cliente[]>('GET', `/comercios/${comercioId}/clientes`, {
        consulta: { ...filtro },
      }),
    obtener: (comercioId: number, clienteId: number) =>
      pedir<Cliente>('GET', `/comercios/${comercioId}/clientes/${clienteId}`),
    /** Por el código de la dirección (/panel/clientes/...). */
    porIdPublico: (comercioId: number, idPublico: string) =>
      pedir<Cliente>(
        'GET',
        `/comercios/${comercioId}/clientes/ref/${encodeURIComponent(idPublico)}`,
      ),
    crear: (comercioId: number, datos: NuevoCliente) =>
      pedir<Cliente>('POST', `/comercios/${comercioId}/clientes`, {
        cuerpo: datos,
      }),
    modificar: (
      comercioId: number,
      clienteId: number,
      cambios: CambiosCliente,
    ) =>
      pedir<Cliente>(
        'PATCH',
        `/comercios/${comercioId}/clientes/${clienteId}`,
        { cuerpo: cambios },
      ),
    /** La "libreta": compras y pagos con el saldo después de cada uno. */
    cuenta: (
      comercioId: number,
      clienteId: number,
      filtro: FiltroFechas = {},
    ) =>
      pedir<CuentaCorriente>(
        'GET',
        `/comercios/${comercioId}/clientes/${clienteId}/cuenta`,
        { consulta: { ...filtro } },
      ),
    credito: (comercioId: number, clienteId: number) =>
      pedir<Credito>(
        'GET',
        `/comercios/${comercioId}/clientes/${clienteId}/credito`,
      ),
    fijarCredito: (
      comercioId: number,
      clienteId: number,
      datos: FijarCredito,
    ) =>
      pedir<Credito>(
        'PUT',
        `/comercios/${comercioId}/clientes/${clienteId}/credito`,
        { cuerpo: datos },
      ),
    fijarSaldoInicial: (
      comercioId: number,
      clienteId: number,
      datos: { monto: string; motivo: string },
    ) =>
      pedir<Cliente>(
        'PUT',
        `/comercios/${comercioId}/clientes/${clienteId}/saldo-inicial`,
        { cuerpo: datos },
      ),
    generarCodigo: (comercioId: number, clienteId: number) =>
      pedir<{ codigo: string }>(
        'POST',
        `/comercios/${comercioId}/clientes/${clienteId}/codigo`,
      ),
    /** Separa la cuenta unida a la ficha (solo el dueño). */
    desvincular: (comercioId: number, clienteId: number) =>
      pedir<Cliente>(
        'POST',
        `/comercios/${comercioId}/clientes/${clienteId}/desvincular`,
      ),
    /** De quién es el código que pasó el cliente (no lo gasta). */
    consultarCodigo: (comercioId: number, codigo: string) =>
      pedir<CuentaPorCodigo>(
        'POST',
        `/comercios/${comercioId}/clientes/consultar-codigo`,
        { cuerpo: { codigo } },
      ),
    /** Lo agrega con el código de su cuenta (o lo une a su ficha). */
    agregarConCodigo: (comercioId: number, datos: AgregarConCodigo) =>
      pedir<Cliente>('POST', `/comercios/${comercioId}/clientes/con-codigo`, {
        cuerpo: datos,
      }),
    frecuentes: (comercioId: number, clienteId: number) =>
      pedir<ProductoFrecuente[]>(
        'GET',
        `/comercios/${comercioId}/clientes/${clienteId}/frecuentes`,
      ),
  },

  pagos: {
    registrar: (comercioId: number, clienteId: number, pago: NuevoPago) =>
      pedir<PagoRegistrado>(
        'POST',
        `/comercios/${comercioId}/clientes/${clienteId}/pagos`,
        { cuerpo: pago },
      ),
    listar: (comercioId: number, filtro: FiltroPagos = {}) =>
      pedir<Pagina<Pago>>('GET', `/comercios/${comercioId}/pagos`, {
        consulta: { ...filtro },
      }),
    anular: (comercioId: number, pagoId: number, motivo: string) =>
      pedir<PagoAnulado>(
        'POST',
        `/comercios/${comercioId}/pagos/${pagoId}/anular`,
        { cuerpo: { motivo } },
      ),
  },

  whatsapp: {
    /** Le manda al cliente un aviso de lo que debe. */
    avisarDeuda: (comercioId: number, clienteId: number) =>
      pedir<ResultadoAviso>(
        'POST',
        `/comercios/${comercioId}/clientes/${clienteId}/whatsapp/aviso-deuda`,
      ),
    /** Manda ya los recordatorios de los plazos por vencer (solo el dueño). */
    mandarRecordatorios: (comercioId: number) =>
      pedir<ResumenRecordatorios>(
        'POST',
        `/comercios/${comercioId}/whatsapp/recordatorios`,
      ),
    /** Los últimos mensajes que se le intentaron mandar. */
    historial: (comercioId: number, clienteId: number) =>
      pedir<MensajeWhatsapp[]>(
        'GET',
        `/comercios/${comercioId}/clientes/${clienteId}/whatsapp`,
      ),
  },
  ventas: {
    registrar: (comercioId: number, venta: NuevaVenta) =>
      pedir<VentaDetalle>('POST', `/comercios/${comercioId}/ventas`, {
        cuerpo: venta,
      }),
    listar: (comercioId: number, filtro: FiltroVentas = {}) =>
      pedir<Pagina<VentaResumen>>('GET', `/comercios/${comercioId}/ventas`, {
        consulta: { ...filtro },
      }),
    obtener: (comercioId: number, ventaId: number) =>
      pedir<VentaDetalle>('GET', `/comercios/${comercioId}/ventas/${ventaId}`),
    anular: (comercioId: number, ventaId: number, motivo: string) =>
      pedir<VentaDetalle>(
        'POST',
        `/comercios/${comercioId}/ventas/${ventaId}/anular`,
        { cuerpo: { motivo } },
      ),
    /** Devuelve la venta nueva (la correcta). */
    corregir: (comercioId: number, ventaId: number, datos: CorregirVenta) =>
      pedir<VentaDetalle>(
        'POST',
        `/comercios/${comercioId}/ventas/${ventaId}/corregir`,
        { cuerpo: datos },
      ),
  },

  comercio: {
    obtener: (comercioId: number) =>
      pedir<Comercio>('GET', `/comercios/${comercioId}`),
    modificar: (comercioId: number, cambios: CambiosComercio) =>
      pedir<Comercio>('PATCH', `/comercios/${comercioId}`, {
        cuerpo: cambios,
      }),
  },

  empleados: {
    listar: (comercioId: number) =>
      pedir<Empleado[]>('GET', `/comercios/${comercioId}/empleados`),
    crear: (comercioId: number, datos: NuevoEmpleado) =>
      pedir<Empleado>('POST', `/comercios/${comercioId}/empleados`, {
        cuerpo: datos,
      }),
    /** De quién es el código personal (sin gastarlo). */
    consultarCodigo: (comercioId: number, codigo: string) =>
      pedir<{ nombre: string }>(
        'POST',
        `/comercios/${comercioId}/empleados/consultar-codigo`,
        { cuerpo: { codigo } },
      ),
    /** Agrega como empleado a alguien que ya tiene cuenta, con su código. */
    agregarConCodigo: (
      comercioId: number,
      datos: { codigo: string; permisos: Permisos },
    ) =>
      pedir<Empleado>('POST', `/comercios/${comercioId}/empleados/con-codigo`, {
        cuerpo: datos,
      }),
    modificar: (
      comercioId: number,
      empleadoId: number,
      cambios: CambiosEmpleado,
    ) =>
      pedir<Empleado>(
        'PATCH',
        `/comercios/${comercioId}/empleados/${empleadoId}`,
        { cuerpo: cambios },
      ),
    restablecerPassword: (
      comercioId: number,
      empleadoId: number,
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
    cuenta: (comercioId: number, filtro: FiltroFechas = {}) =>
      pedir<CuentaCorriente>('GET', `/mi-cuenta/comercios/${comercioId}`, {
        consulta: { ...filtro },
      }),
    compra: (comercioId: number, ventaId: number) =>
      pedir<CompraDetalle>(
        'GET',
        `/mi-cuenta/comercios/${comercioId}/ventas/${ventaId}`,
      ),
  },
};
