import { HeartHandshake } from 'lucide-react';
import {
  faltaPrender,
  FUNCIONES,
  responder,
  type Funciones,
} from '../../utiles/funciones';
import formularios from '../../componentes/Formulario.module.css';
import estilos from './Acceso.module.css';

/**
 * "¿Qué vas a usar?": una pregunta por cada función del comercio, con su
 * llave de sí o no. Todas arrancan en no; al decir que sí aparece una
 * línea que cuenta para qué sirve.
 */
export function ElegirFunciones({
  funciones,
  alCambiar,
}: {
  funciones: Funciones;
  alCambiar: (funciones: Funciones) => void;
}) {
  return (
    <>
      <div className={estilos.tranquilo}>
        <HeartHandshake size={22} aria-hidden />
        <p>
          <strong>No te preocupes si no estás seguro.</strong> Después, en
          Configuración, lo podés prender o apagar cuando quieras, y no se borra
          ningún dato.
        </p>
      </div>

      <div className={estilos.preguntas}>
        {FUNCIONES.map((funcion) => {
          const si = funciones[funcion.clave];
          const falta = faltaPrender(funciones, funcion);
          const Icono = funcion.icono;
          return (
            <label
              key={funcion.clave}
              className={`${formularios.llave} ${estilos.preguntaFuncion}`}
            >
              <Icono size={22} aria-hidden className={estilos.iconoFuncion} />
              <span className={formularios.textoLlave}>
                {funcion.pregunta}
                {si && (
                  <span className={formularios.detalleLlave}>
                    {funcion.detalle}
                  </span>
                )}
                {falta && (
                  <span className={formularios.detalleLlave}>
                    Primero contestá que sí a “{falta.pregunta}”
                  </span>
                )}
              </span>
              <span className={estilos.respuesta}>
                <span aria-hidden>{si ? 'Sí' : 'No'}</span>
                <input
                  type="checkbox"
                  checked={si}
                  disabled={falta !== null}
                  onChange={(e) =>
                    alCambiar(
                      responder(funciones, funcion.clave, e.target.checked),
                    )
                  }
                />
              </span>
            </label>
          );
        })}
      </div>
    </>
  );
}
