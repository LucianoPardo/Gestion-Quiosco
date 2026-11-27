import { useState } from 'react';
import { useNavigate } from 'react-router';
import { KeyRound, LogOut, Plus, Store } from 'lucide-react';
import { Boton } from '../../componentes/Boton';
import { Logo } from '../../componentes/Logo';
import { VentanaCambiarPassword } from '../acceso/VentanaCambiarPassword';
import { useCerrarSesion, usePerfil } from '../../sesion/sesion';
import { primerNombre } from '../../utiles/formato';
import { SumarComercio } from './SumarComercio';
import estilos from './MiCuenta.module.css';

/**
 * Panel del cliente. Por ahora: sus comercios y el formulario para sumar
 * uno nuevo con su código. Las compras y el saldo de cada comercio llegan
 * el día 7.
 */
export function MiCuenta() {
  const { data: perfil } = usePerfil();
  const cerrarSesion = useCerrarSesion();
  const navegar = useNavigate();
  const [sumandoOtro, setSumandoOtro] = useState(false);
  const [cambiandoClave, setCambiandoClave] = useState(false);

  if (!perfil) return null;
  const comercios = perfil.cuentasCliente;

  return (
    <div className={estilos.pagina}>
      <header className={estilos.barra}>
        <Logo />
        <div className={estilos.botonesBarra}>
          <Boton
            variante="fantasma"
            tamano="chico"
            icono={KeyRound}
            onClick={() => setCambiandoClave(true)}
          >
            Contraseña
          </Boton>
          <Boton
            variante="fantasma"
            tamano="chico"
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
      </header>
      {cambiandoClave && (
        <VentanaCambiarPassword alCerrar={() => setCambiandoClave(false)} />
      )}

      <main className={estilos.contenido}>
        <h1 className={estilos.saludo}>Hola, {primerNombre(perfil.nombre)}</h1>

        {comercios.length === 0 ? (
          <section className={estilos.tarjeta}>
            <span className={estilos.iconoGrande} aria-hidden>
              <Store size={34} />
            </span>
            <h2 className={estilos.tituloTarjeta}>
              Todavía no sumaste ningún comercio
            </h2>
            <p className={estilos.explicacion}>
              Pedí tu código en el comercio donde comprás y cargalo acá. Así vas
              a ver tus compras y lo que debés. Podés sumar todos los comercios
              que quieras.
            </p>
            <SumarComercio />
          </section>
        ) : (
          <section className={estilos.tarjeta}>
            <h2 className={estilos.tituloTarjeta}>Tus comercios</h2>
            <ul className={estilos.comercios}>
              {comercios.map((c) => (
                <li key={c.comercioId} className={estilos.comercio}>
                  <span className={estilos.iconoComercio} aria-hidden>
                    <Store size={20} />
                  </span>
                  {c.nombre}
                </li>
              ))}
            </ul>
            {sumandoOtro ? (
              <SumarComercio
                alSumar={() => setSumandoOtro(false)}
                alCancelar={() => setSumandoOtro(false)}
              />
            ) : (
              <Boton
                variante="secundario"
                icono={Plus}
                onClick={() => setSumandoOtro(true)}
              >
                Sumar otro comercio
              </Boton>
            )}
          </section>
        )}

        <p className={estilos.pronto}>
          Muy pronto vas a ver acá tus compras y tu saldo en cada comercio.
        </p>
      </main>
    </div>
  );
}
