import { Link, Outlet, useLocation, useNavigate } from 'react-router';
import {
  LayoutDashboard,
  LogOut,
  ShoppingBag,
  UserRound,
  type LucideIcon,
} from 'lucide-react';
import { Avatar } from '../../componentes/Avatar';
import { Logo } from '../../componentes/Logo';
import { useCerrarSesion, usePerfil } from '../../sesion/sesion';
import estilos from './MiCuenta.module.css';

interface Seccion {
  ruta: string;
  texto: string;
  icono: LucideIcon;
  activa: (ruta: string) => boolean;
}

const MIS_COMPRAS: Seccion = {
  ruta: '/mi-cuenta',
  texto: 'Mis compras',
  icono: ShoppingBag,
  // También adentro de cada comercio (/mi-cuenta/comercios/:id).
  activa: (ruta) =>
    ruta === '/mi-cuenta' || ruta.startsWith('/mi-cuenta/comercios'),
};
const MI_PERFIL: Seccion = {
  ruta: '/mi-cuenta/perfil',
  texto: 'Mi perfil',
  icono: UserRound,
  activa: (ruta) => ruta === '/mi-cuenta/perfil',
};
const PANEL: Seccion = {
  ruta: '/panel',
  texto: 'Panel del comercio',
  icono: LayoutDashboard,
  activa: () => false,
};

/**
 * El área del cliente: barra de arriba con sus secciones y el contenido.
 * Si además trabaja en algún comercio, tiene un acceso a su panel.
 */
export function LayoutCliente() {
  const { data: perfil } = usePerfil();
  const { pathname } = useLocation();
  const cerrarSesion = useCerrarSesion();
  const navegar = useNavigate();
  if (!perfil) return null;

  const secciones = [MIS_COMPRAS, MI_PERFIL];
  if (perfil.comercios.length > 0) secciones.push(PANEL);

  return (
    <div className={estilos.pagina}>
      <header className={estilos.barra}>
        <Logo />
        <nav aria-label="Secciones">
          <ul className={estilos.secciones}>
            {secciones.map(({ ruta, texto, icono: Icono, activa }) => (
              <li key={ruta}>
                <Link
                  to={ruta}
                  aria-current={activa(pathname) ? 'page' : undefined}
                  className={`${estilos.seccion} ${activa(pathname) ? estilos.seccionActiva : ''}`}
                >
                  {ruta === MI_PERFIL.ruta ? (
                    // Su cara (o sus iniciales) en lugar del ícono.
                    <Avatar
                      nombre={perfil.nombre}
                      foto={perfil.foto}
                      tamano={26}
                    />
                  ) : (
                    <Icono size={18} aria-hidden />
                  )}
                  {texto}
                </Link>
              </li>
            ))}
            <li>
              <button
                type="button"
                className={`${estilos.seccion} ${estilos.salir}`}
                onClick={() =>
                  cerrarSesion.mutate(undefined, {
                    onSettled: () => navegar('/', { replace: true }),
                  })
                }
              >
                <LogOut size={18} aria-hidden />
                Salir
              </button>
            </li>
          </ul>
        </nav>
      </header>
      <main className={estilos.contenido}>
        <Outlet />
      </main>
    </div>
  );
}
