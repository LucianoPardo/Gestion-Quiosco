import { pedir } from './cliente-http';
import type {
  CambiosCliente,
  CambiosProducto,
  Cliente,
  ComercioDelCliente,
  Credito,
  CuentaCorriente,
  FijarCredito,
  FiltroFechas,
  FiltroListado,
  FiltroPagos,
  NuevaVenta,
  NuevoCliente,
  NuevoPago,
  NuevoProducto,
  Pagina,
  Pago,
  PagoRegistrado,
  Perfil,
  Producto,
  ProductoFrecuente,
  RegistroCliente,
  RegistroDueno,
  Resumen,
  VentaDetalle,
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
  },

  resumen: (comercioId: number) =>
    pedir<Resumen>('GET', `/comercios/${comercioId}/resumen`),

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
  },

  ventas: {
    registrar: (comercioId: number, venta: NuevaVenta) =>
      pedir<VentaDetalle>('POST', `/comercios/${comercioId}/ventas`, {
        cuerpo: venta,
      }),
  },

  /** Panel del cliente: sus propias cuentas en cada comercio. */
  miCuenta: {
    vincular: (codigo: string) =>
      pedir<ComercioDelCliente>('POST', '/mi-cuenta/vincular', {
        cuerpo: { codigo },
      }),
  },
};
