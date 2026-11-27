import { ChevronDown } from 'lucide-react';
import estilos from './Desplegable.module.css';

/** Lista desplegable redondeada, para filtros como "Todos ▾". */
export function Desplegable<T extends string>({
  etiqueta,
  valor,
  opciones,
  alCambiar,
}: {
  /** Para lectores de pantalla ("Filtrar clientes"). */
  etiqueta: string;
  valor: T;
  opciones: ReadonlyArray<readonly [T, string]>;
  alCambiar: (valor: T) => void;
}) {
  return (
    <label className={estilos.desplegable}>
      <span className="solo-lector">{etiqueta}</span>
      <select value={valor} onChange={(e) => alCambiar(e.target.value as T)}>
        {opciones.map(([clave, texto]) => (
          <option key={clave} value={clave}>
            {texto}
          </option>
        ))}
      </select>
      <ChevronDown size={18} aria-hidden className={estilos.flecha} />
    </label>
  );
}
