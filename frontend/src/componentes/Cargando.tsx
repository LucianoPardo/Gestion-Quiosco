import { LoaderCircle } from 'lucide-react';
import estilos from './Cargando.module.css';

/** Ruedita de "cargando". */
export function Cargando({
  texto = 'Cargando…',
  pantallaCompleta = false,
}: {
  texto?: string;
  pantallaCompleta?: boolean;
}) {
  return (
    <div
      className={`${estilos.cargando} ${pantallaCompleta ? estilos.pantallaCompleta : ''}`}
      role="status"
    >
      <LoaderCircle size={28} className={estilos.girando} aria-hidden />
      <span>{texto}</span>
    </div>
  );
}
