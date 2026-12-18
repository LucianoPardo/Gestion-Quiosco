import { Link } from 'react-router';
import { ToggleLeft } from 'lucide-react';
import { clasesBoton } from '../componentes/Boton';
import { useComercio } from '../sesion/comercio-actual';
import estilos from './Paginas.module.css';

/**
 * Para quien entra a una sección que el dueño apagó en "Qué usás en tu
 * comercio" (por ejemplo, con un link guardado). No se borró nada: al
 * prenderla, vuelve todo.
 */
export function FuncionApagada() {
  const { esDueno } = useComercio();
  return (
    <div className={estilos.aviso}>
      <ToggleLeft size={40} aria-hidden />
      <h1 className={estilos.titulo}>Esta función está apagada</h1>
      {esDueno ? (
        <p>
          La podés prender en Configuración, en “Qué usás en tu comercio”. No se
          borró ningún dato: al prenderla vuelve todo como estaba.
        </p>
      ) : (
        <p>El dueño del comercio la puede prender en Configuración.</p>
      )}
      {esDueno ? (
        <Link to="/panel/configuracion" className={clasesBoton('secundario')}>
          Ir a Configuración
        </Link>
      ) : (
        <Link to="/panel" className={clasesBoton('secundario')}>
          Volver al inicio
        </Link>
      )}
    </div>
  );
}
