import { useEffect, useId, useRef, type ReactNode } from 'react';
import { X } from 'lucide-react';
import estilos from './Modal.module.css';

/**
 * Ventana emergente. Se muestra mientras está en pantalla, así que se usa
 * así: `{abierto && <Modal ...>}` (y cada vez que se abre, el formulario
 * de adentro empieza de cero).
 *
 * Usa el <dialog> del navegador: el foco queda adentro, se cierra con Esc
 * y lo de atrás no se puede tocar.
 */
export function Modal({
  titulo,
  alCerrar,
  children,
  ancho = 'normal',
}: {
  titulo: ReactNode;
  alCerrar: () => void;
  children: ReactNode;
  ancho?: 'normal' | 'ancho' | 'muyAncho';
}) {
  const refDialogo = useRef<HTMLDialogElement>(null);
  // Se cierra al tocar afuera solo si el clic EMPEZÓ afuera: así no se
  // cierra al seleccionar texto de un campo y soltar el mouse afuera.
  const empezoAfuera = useRef(false);
  const idTitulo = useId();

  useEffect(() => {
    const dialogo = refDialogo.current;
    if (dialogo && !dialogo.open) {
      dialogo.showModal();
      // React pone el foco (autoFocus) al crear el campo, pero ahí la
      // ventana todavía estaba cerrada, y al abrirse el navegador lo deja
      // en el botón de cerrar. Se lo lleva al campo que lo pidió.
      dialogo.querySelector<HTMLElement>('[data-foco-inicial]')?.focus();
    }
    return () => dialogo?.close();
  }, []);

  return (
    <dialog
      ref={refDialogo}
      className={`${estilos.dialogo} ${ancho === 'normal' ? '' : estilos[ancho]}`}
      aria-labelledby={idTitulo}
      onCancel={(evento) => {
        // Con una ventana abierta sobre otra, Esc cierra solo la de
        // adelante (React también le avisa a la de atrás).
        if (evento.target !== evento.currentTarget) return;
        // Esc: lo cierra quien lo abrió (así se entera).
        evento.preventDefault();
        alCerrar();
      }}
      onMouseDown={(evento) => {
        empezoAfuera.current = evento.target === evento.currentTarget;
      }}
      onClick={(evento) => {
        if (empezoAfuera.current && evento.target === evento.currentTarget) {
          alCerrar();
        }
      }}
    >
      <div className={estilos.contenido}>
        <header className={estilos.cabecera}>
          <h2 id={idTitulo} className={estilos.titulo}>
            {titulo}
          </h2>
          <button
            type="button"
            className={estilos.cerrar}
            onClick={alCerrar}
            aria-label="Cerrar"
          >
            <X size={22} />
          </button>
        </header>
        {children}
      </div>
    </dialog>
  );
}
