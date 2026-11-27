import { useState } from 'react';
import { NavLink, Outlet, useNavigate } from 'react-router';
import {
  History,
  House,
  KeyRound,
  LogOut,
  Package,
  Settings,
  ShoppingCart,
  Users,
  Wallet,
  type LucideIcon,
} from 'lucide-react';
import type { Permisos } from '../api/tipos';
import { Avatar } from '../componentes/Avatar';
import { Logo } from '../componentes/Logo';
import { VentanaCambiarPassword } from '../paginas/acceso/VentanaCambiarPassword';
import { useComercio } from '../sesion/comercio-actual';
import { useCerrarSesion, usePerfil } from '../sesion/sesion';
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
}

const SECCIONES: Seccion[] = [
  { ruta: '/panel', texto: 'Dashboard', corto: 'Inicio', icono: House },
  {
    ruta: '/panel/vender',
    texto: 'Registrar venta',
    corto: 'Vender',
    icono: ShoppingCart,
    permiso: 'vender',
  },
  {
    ruta: '/panel/clientes',
    texto: 'Clientes',
    corto: 'Clientes',
    icono: Users,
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
 */
export function LayoutPanel() {
  const { data: perfil } = usePerfil();
  const { comercio, puede, esDueno } = useComercio();
  const cerrarSesion = useCerrarSesion();
  const navegar = useNavigate();
  const [cambiandoClave, setCambiandoClave] = useState(false);

  const visibles = SECCIONES.filter(
    (s) => (!s.permiso || puede(s.permiso)) && (!s.soloDueno || esDueno),
  );

  const salir = () =>
    cerrarSesion.mutate(undefined, {
      onSettled: () => navegar('/', { replace: true }),
    });

  return (
    <div className={estilos.panel}>
      <aside className={estilos.menu}>
        <div className={estilos.logo}>
          <Logo variante="sobreTerracota" />
        </div>
        <nav aria-label="Secciones">
          <ul className={estilos.secciones}>
            {visibles.map(({ ruta, texto, corto, icono: Icono }) => (
              <li key={ruta}>
                <NavLink
                  to={ruta}
                  end={ruta === '/panel'}
                  className={({ isActive }) =>
                    `${estilos.seccion} ${isActive ? estilos.activa : ''}`
                  }
                >
                  <Icono size={22} aria-hidden />
                  <span className={estilos.textoLargo}>{texto}</span>
                  <span className={estilos.textoCorto}>{corto}</span>
                </NavLink>
              </li>
            ))}
          </ul>
        </nav>

        <div className={estilos.pie}>
          {perfil && (
            <div className={estilos.usuario}>
              <Avatar nombre={perfil.nombre} tamano={42} />
              <div>
                <p className={estilos.nombre}>{perfil.nombre}</p>
                <p className={estilos.rol}>
                  {comercio.rol === 'DUENO' ? 'Dueño' : 'Empleado'}
                </p>
              </div>
            </div>
          )}
          <button
            type="button"
            className={estilos.salir}
            onClick={() => setCambiandoClave(true)}
          >
            <KeyRound size={20} aria-hidden />
            Cambiar contraseña
          </button>
          <button type="button" className={estilos.salir} onClick={salir}>
            <LogOut size={20} aria-hidden />
            Cerrar sesión
          </button>
        </div>
      </aside>

      <main className={estilos.contenido}>
        {/* En el celular el menú es una barra abajo, sin la tarjeta del
            usuario: su nombre, la contraseña y salir quedan acá arriba. */}
        {perfil && (
          <div className={estilos.cuentaMovil}>
            <Avatar nombre={perfil.nombre} tamano={34} />
            <span className={estilos.nombreMovil}>{perfil.nombre}</span>
            <button
              type="button"
              className={estilos.botonMovil}
              onClick={() => setCambiandoClave(true)}
              aria-label="Cambiar contraseña"
            >
              <KeyRound size={20} aria-hidden />
            </button>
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

      {cambiandoClave && (
        <VentanaCambiarPassword alCerrar={() => setCambiandoClave(false)} />
      )}
    </div>
  );
}
