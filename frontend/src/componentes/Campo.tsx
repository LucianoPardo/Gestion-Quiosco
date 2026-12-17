import { useId, type InputHTMLAttributes, type ReactNode } from 'react';
import estilos from './Campo.module.css';

interface PropsCampo extends InputHTMLAttributes<HTMLInputElement> {
  etiqueta: string;
  /** Mensaje de error del campo (por ejemplo, el que mandó la API). */
  error?: string;
  ayuda?: string;
  /** Algo a la derecha del campo, dentro del recuadro (ej.: un botón). */
  adorno?: ReactNode;
}

/** Campo de formulario con su etiqueta, ayuda y error. */
export function Campo({
  etiqueta,
  error,
  ayuda,
  adorno,
  id,
  className,
  ...resto
}: PropsCampo) {
  const idGenerado = useId();
  const idCampo = id ?? idGenerado;
  const idMensaje = `${idCampo}-mensaje`;
  return (
    <div className={`${estilos.campo} ${className ?? ''}`}>
      <label htmlFor={idCampo} className={estilos.etiqueta}>
        {etiqueta}
      </label>
      <div className={`${estilos.recuadro} ${error ? estilos.conError : ''}`}>
        <input
          id={idCampo}
          className={estilos.entrada}
          aria-invalid={error ? true : undefined}
          aria-describedby={error || ayuda ? idMensaje : undefined}
          // Para que Modal sepa dónde va el foco al abrirse.
          data-foco-inicial={resto.autoFocus ? '' : undefined}
          {...resto}
        />
        {adorno}
      </div>
      {(error || ayuda) && (
        <p id={idMensaje} className={error ? estilos.error : estilos.ayuda}>
          {error ?? ayuda}
        </p>
      )}
    </div>
  );
}
