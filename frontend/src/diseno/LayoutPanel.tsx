import { Link, NavLink, Outlet } from 'react-router';
import {
  ClipboardList,
  History,
  House,
  LogOut,
  Package,
  Settings,
  ShoppingBag,
  ShoppingCart,
  Users,
  Wallet,
  type LucideIcon,
} from 'lucide-react';
import type { Permisos } from '../api/tipos';
import type { ClaveFuncion } from '../utiles/funciones';
import { Avatar } from '../componentes/Avatar';
import { Logo } from '../componentes/Logo';
import { useComercio } from '../sesion/comercio-actual';
import { useCerrarSesion, usePerfil } from '../sesion/sesion';
import { useResumenPedidos } from '../paginas/pedidos/useResumenPedidos';
import estilos from './LayoutPanel.module.css';

interface Seccion {
  ruta: string;
  texto: string;
  /** Texto corto para la barra del celular. */
  corto: string;
  icono: LucideIcon;
  /** Si hace falta un permiso para verla. */
  permiso?: keyof Permisos;
  soloDueno?: boolean;
  /** Se ve si el comercio usa alguna de estas funciones. */
  funciones?: ClaveFuncion[];
}

const INICIO = '/panel';
const PEDIDOS = '/panel/pedidos';

const SECCIONES: Seccion[] = [
  { ruta: INICIO, texto: 'Inicio', corto: 'Inicio', icono: House },
  {
    ruta: '/panel/vender',
    texto: 'Registrar venta',
    corto: 'Vender',
    icono: ShoppingCart,
    permiso: 'vender',
  },
  {
    ruta: PEDIDOS,
    texto: 'Pedidos',
    corto: 'Pedidos',
    icono: ClipboardList,
    permiso: 'vender',
  },
  {
    ruta: '/panel/clientes',
    texto: 'Clientes',
    corto: 'Clientes',
    icono: Users,
    // Sin fiado, igual hacen falta para darles el código de los pedidos.
    funciones: ['usaFiado', 'recibePedidos'],
  },
  {
    ruta: '/panel/productos',
    texto: 'Productos',
    corto: 'Productos',
    icono: Package,
  },
  {
    ruta: '/panel/pagos',
    texto: 'Pagos y cuentas',
    corto: 'Pagos',
    icono: Wallet,
    funciones: ['usaFiado'],
  },
  {
    ruta: '/panel/historial',
    texto: 'Historial',
    corto: 'Historial',
    icono: History,
  },
  {
    ruta: '/panel/configuracion',
    texto: 'Configuración',
    corto: 'Ajustes',
    icono: Settings,
    soloDueno: true,
  },
];

/**
 * Esqueleto del panel del comercio: menú lateral terracota y el contenido
 * de cada sección a la derecha. El menú solo muestra lo que la persona
 * puede hacer. En el celular, el menú pasa a ser una barra abajo.
 *
 * Lo que el dueño apagó en "Qué usás en tu comercio" no aparece. "Pedidos"
 * aparece si el comercio los recibe (o si le quedó alguno por terminar). En la barra del celular no entra un botón más: ahí se llega
 * desde Inicio, que lleva el número.
 */
export function LayoutPanel() {
  const { data: perfil } = usePerfil();
  const { comercio, puede, usa, esDueno } = useComercio();
  const cerrarSesion = useCerrarSesion();

  const { data: pedidos } = useResumenPedidos();
  const pendientes = pedidos?.pendientes ?? 0;
  const conPedidos =
    pedidos !== undefined &&
    (pedidos.recibePedidos || pendientes + pedidos.listos > 0);

  const visibles = SECCIONES.filter(
    (s) =>
      (!s.permiso || puede(s.permiso)) &&
      (!s.soloDueno || esDueno) &&
      (!s.funciones || s.funciones.some(usa)) &&
      (s.ruta !== PEDIDOS || conPedidos),
  );

  const salir = () => cerrarSesion.mutate();

  return (
    <div className={estilos.panel}>
      <aside className={estilos.menu}>
        <div className={estilos.logo}>
          <Logo variante="sobreTerracota" />
        </div>
        <nav aria-label="Secciones">
          <ul className={estilos.secciones}>
            {visibles.map(({ ruta, texto, corto, icono: Icono }) => (
              <li
                key={ruta}
                className={ruta === PEDIDOS ? estilos.soloCompu : undefined}
              >
                <NavLink
                  to={ruta}
                  end={ruta === INICIO}
                  className={({ isActive }) =>
                    `${estilos.seccion} ${isActive ? estilos.activa : ''}`
                  }
                >
                  <Icono size={22} aria-hidden />
                  <span className={estilos.textoLargo}>{texto}</span>
                  <span className={estilos.textoCorto}>{corto}</span>
                  {pendientes > 0 && (ruta === PEDIDOS || ruta === INICIO) && (
                    <span
                      className={`${estilos.contador} ${ruta === INICIO ? estilos.soloCelular : ''}`}
                    >
                      {pendientes}
                      <span className="solo-lector">
                        {pendientes === 1
                          ? ' pedido para preparar'
                          : ' pedidos para preparar'}
                      </span>
                    </span>
                  )}
                </NavLink>
              </li>
            ))}
          </ul>
        </nav>

        <div className={estilos.pie}>
          {perfil && (
            // La tarjeta del usuario lleva a "Mi perfil".
            <NavLink
              to="/panel/perfil"
              className={({ isActive }) =>
                `${estilos.usuario} ${isActive ? estilos.activa : ''}`
              }
              title="Mi perfil"
            >
              <Avatar nombre={perfil.nombre} foto={perfil.foto} tamano={42} />
              <div>
                <p className={estilos.nombre}>{perfil.nombre}</p>
                <p className={estilos.rol}>
                  {comercio.rol === 'DUENO' ? 'Dueño' : 'Empleado'} · Mi perfil
                </p>
              </div>
            </NavLink>
          )}
          {/* Siempre: ahí ve lo que compra en otros comercios y su código,
              para que otro comercio lo agregue (como cliente o empleado). */}
          <Link to="/mi-cuenta" className={estilos.salir}>
            <ShoppingBag size={20} aria-hidden />
            Mis compras
          </Link>
          <button type="button" className={estilos.salir} onClick={salir}>
            <LogOut size={20} aria-hidden />
            Cerrar sesión
          </button>
        </div>
      </aside>

      <main className={estilos.contenido}>
        {/* En el celular el menú es una barra abajo, sin la tarjeta del
            usuario: su nombre (que lleva al perfil) y salir quedan acá. */}
        {perfil && (
          <div className={estilos.cuentaMovil}>
            <Link to="/panel/perfil" className={estilos.perfilMovil}>
              <Avatar nombre={perfil.nombre} foto={perfil.foto} tamano={34} />
              <span className={estilos.nombreMovil}>{perfil.nombre}</span>
            </Link>
            <Link
              to="/mi-cuenta"
              className={estilos.botonMovil}
              aria-label="Mis compras"
            >
              <ShoppingBag size={20} aria-hidden />
            </Link>
            <button
              type="button"
              className={estilos.botonMovil}
              onClick={salir}
              aria-label="Cerrar sesión"
            >
              <LogOut size={20} aria-hidden />
            </button>
          </div>
        )}
        <Outlet />
      </main>
    </div>
  );
}
