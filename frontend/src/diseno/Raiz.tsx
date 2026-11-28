import { useEffect } from 'react';
import { Outlet, useNavigation, useRouteError } from 'react-router';
import { RotateCcw, TriangleAlert } from 'lucide-react';
import { Boton } from '../componentes/Boton';
import paginas from '../paginas/Paginas.module.css';
import estilos from './Raiz.module.css';

/**
 * Lo que envuelve a todas las pantallas. Como cada pantalla se baja recién
 * cuando se entra (ver App.tsx), mientras baja queda la anterior con una
 * barrita arriba que avisa que algo está pasando.
 */
export function Raiz() {
  const navegacion = useNavigation();
  return (
    <>
      {navegacion.state === 'loading' && (
        <div
          className={estilos.barraDeCarga}
          role="progressbar"
          aria-label="Abriendo la pantalla"
        />
      )}
      <Outlet />
    </>
  );
}

/**
 * Si una pantalla no se pudo abrir (por ejemplo, se cortó internet justo
 * cuando se estaba bajando), en lugar de la pantalla técnica de React
 * Router se muestra este aviso.
 */
export function ErrorDePantalla() {
  const error = useRouteError();
  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <div
      className={`${paginas.aviso} ${paginas.pantallaCompleta}`}
      role="alert"
    >
      <TriangleAlert size={40} aria-hidden />
      <h1 className={paginas.titulo}>No se pudo abrir esta pantalla</h1>
      <p>
        Puede ser un problema de conexión. Recargá la página para volver a
        intentar.
      </p>
      <Boton icono={RotateCcw} onClick={() => window.location.reload()}>
        Recargar
      </Boton>
    </div>
  );
}
