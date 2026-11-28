import { Navigate, Outlet, useLocation } from 'react-router';
import type { Permisos } from '../api/tipos';
import { Cargando } from '../componentes/Cargando';
import { MensajeError } from '../componentes/MensajeError';
import { ElegirPassword } from '../paginas/acceso/ElegirPassword';
import { SinPermiso } from '../paginas/SinPermiso';
import { ProveedorComercio, useComercio } from './comercio-actual';
import { destinoInicial, usePerfil } from './sesion';

/** Solo con sesión iniciada; si no, manda a iniciar sesión. */
export function ConSesion() {
  const perfil = usePerfil();
  const ubicacion = useLocation();

  if (perfil.isPending) return <Cargando pantallaCompleta />;
  if (perfil.isError) {
    return <MensajeError error={perfil.error} reintentar={perfil.refetch} />;
  }
  if (!perfil.data) {
    return (
      <Navigate to="/ingresar" replace state={{ desde: ubicacion.pathname }} />
    );
  }
  // La contraseña la eligió el dueño: antes que nada, elige la suya.
  if (perfil.data.debeCambiarPassword) {
    return <ElegirPassword perfil={perfil.data} />;
  }
  return <Outlet />;
}

/** Bienvenida, login y registro: si ya inició sesión, va a su panel. */
export function SoloSinSesion() {
  const perfil = usePerfil();
  if (perfil.isPending) return <Cargando pantallaCompleta />;
  if (perfil.data) return <Navigate to={destinoInicial(perfil.data)} replace />;
  return <Outlet />;
}

/**
 * Panel del comercio: solo para quien trabaja en alguno. Un usuario que
 * solo es cliente va a su panel de cliente.
 */
export function ConComercio() {
  const { data: perfil } = usePerfil();
  if (!perfil) return null;
  if (perfil.comercios.length === 0)
    return <Navigate to="/mi-cuenta" replace />;
  return (
    <ProveedorComercio comercios={perfil.comercios}>
      <Outlet />
    </ProveedorComercio>
  );
}

/** Una sección que requiere un permiso (el dueño los tiene todos). */
export function ConPermiso({ permiso }: { permiso: keyof Permisos }) {
  const { puede } = useComercio();
  return puede(permiso) ? <Outlet /> : <SinPermiso />;
}

/** Una sección solo para el dueño. */
export function SoloDueno() {
  const { esDueno } = useComercio();
  return esDueno ? <Outlet /> : <SinPermiso />;
}
