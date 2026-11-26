import { useNavigate } from 'react-router';
import { LogOut, Store } from 'lucide-react';
import { Boton } from '../componentes/Boton';
import { Logo } from '../componentes/Logo';
import { useCerrarSesion, usePerfil } from '../sesion/sesion';
import estilos from './Paginas.module.css';

/** Panel del cliente: provisorio hasta el día 7. */
export function MiCuentaProvisoria() {
  const { data: perfil } = usePerfil();
  const cerrarSesion = useCerrarSesion();
  const navegar = useNavigate();
  return (
    <div className={`${estilos.aviso} ${estilos.pantallaCompleta}`}>
      <Logo />
      <h1 className={estilos.titulo}>Hola, {perfil?.nombre}</h1>
      <p>Sos cliente de:</p>
      <ul className={estilos.lista}>
        {perfil?.cuentasCliente.map((c) => (
          <li key={c.comercioId}>
            <Store size={18} aria-hidden /> {c.nombre}
          </li>
        ))}
      </ul>
      <p>Muy pronto vas a ver acá tus compras y tu saldo.</p>
      <Boton
        variante="secundario"
        icono={LogOut}
        onClick={() =>
          cerrarSesion.mutate(undefined, {
            onSettled: () => navegar('/', { replace: true }),
          })
        }
      >
        Cerrar sesión
      </Boton>
    </div>
  );
}
