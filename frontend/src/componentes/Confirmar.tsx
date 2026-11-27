import type { ReactNode } from 'react';
import { Boton, type VarianteBoton } from './Boton';
import { MensajeError } from './MensajeError';
import { Modal } from './Modal';
import estilos from './Formulario.module.css';

/** Pregunta "¿Seguro?" antes de algo importante, como dar de baja. */
export function Confirmar({
  titulo,
  children,
  textoConfirmar,
  variante = 'peligro',
  cargando = false,
  error,
  alConfirmar,
  alCerrar,
}: {
  titulo: string;
  children: ReactNode;
  textoConfirmar: string;
  variante?: VarianteBoton;
  cargando?: boolean;
  error?: unknown;
  alConfirmar: () => void;
  alCerrar: () => void;
}) {
  return (
    <Modal titulo={titulo} alCerrar={alCerrar}>
      <div className={estilos.texto}>{children}</div>
      {error != null && <MensajeError error={error} />}
      <div className={estilos.botones}>
        <Boton variante="fantasma" onClick={alCerrar}>
          Cancelar
        </Boton>
        <Boton variante={variante} cargando={cargando} onClick={alConfirmar}>
          {textoConfirmar}
        </Boton>
      </div>
    </Modal>
  );
}
