import { Search } from 'lucide-react';
import estilos from './Buscador.module.css';

/** Campo de búsqueda redondeado, con la lupa. */
export function Buscador({
  valor,
  alCambiar,
  etiqueta,
  placeholder,
  className,
}: {
  valor: string;
  alCambiar: (texto: string) => void;
  /** Para lectores de pantalla ("Buscar cliente"). */
  etiqueta: string;
  placeholder?: string;
  className?: string;
}) {
  return (
    <label className={`${estilos.buscador} ${className ?? ''}`}>
      <Search size={20} aria-hidden />
      <span className="solo-lector">{etiqueta}</span>
      <input
        type="search"
        value={valor}
        onChange={(e) => alCambiar(e.target.value)}
        placeholder={placeholder}
        autoComplete="off"
      />
    </label>
  );
}
