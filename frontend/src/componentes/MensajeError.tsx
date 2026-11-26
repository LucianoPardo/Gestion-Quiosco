import { RotateCcw, TriangleAlert } from 'lucide-react';
import { mensajeDeError } from '../api/cliente-http';
import { Boton } from './Boton';
import estilos from './MensajeError.module.css';

/**
 * Cartel de error. Recibe el error tal cual (muestra el mensaje en
 * castellano que mandó la API) o un texto.
 */
export function MensajeError({
  error,
  reintentar,
}: {
  error: unknown;
  reintentar?: () => void;
}) {
  const texto = typeof error === 'string' ? error : mensajeDeError(error);
  return (
    <div className={estilos.mensaje} role="alert">
      <TriangleAlert size={20} aria-hidden className={estilos.icono} />
      <p>{texto}</p>
      {reintentar && (
        <Boton
          variante="fantasma"
          tamano="chico"
          icono={RotateCcw}
          onClick={reintentar}
        >
          Reintentar
        </Boton>
      )}
    </div>
  );
}
