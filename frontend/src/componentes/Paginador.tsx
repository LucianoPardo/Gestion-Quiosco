import { ChevronLeft, ChevronRight } from 'lucide-react';
import { Boton } from './Boton';
import estilos from './Paginador.module.css';

/** "Anterior · Página 2 de 5 · 87 resultados · Siguiente". */
export function Paginador({
  pagina,
  totalPaginas,
  total,
  alCambiar,
}: {
  pagina: number;
  totalPaginas: number;
  total: number;
  alCambiar: (pagina: number) => void;
}) {
  if (total === 0) return null;
  return (
    <nav className={estilos.paginador} aria-label="Páginas">
      <Boton
        variante="suave"
        tamano="chico"
        icono={ChevronLeft}
        disabled={pagina <= 1}
        onClick={() => alCambiar(pagina - 1)}
      >
        Anterior
      </Boton>
      <span>
        Página {pagina} de {Math.max(totalPaginas, 1)} · {total}{' '}
        {total === 1 ? 'resultado' : 'resultados'}
      </span>
      <Boton
        variante="suave"
        tamano="chico"
        iconoDerecha={ChevronRight}
        disabled={pagina >= totalPaginas}
        onClick={() => alCambiar(pagina + 1)}
      >
        Siguiente
      </Boton>
    </nav>
  );
}
