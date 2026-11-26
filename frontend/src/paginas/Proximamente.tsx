import { Hammer, type LucideIcon } from 'lucide-react';
import { Encabezado } from '../diseno/Encabezado';
import estilos from './Paginas.module.css';

/** Sección que todavía se está construyendo (días 6 y 7). */
export function Proximamente({
  titulo,
  bajada,
  icono,
}: {
  titulo: string;
  bajada: string;
  icono: LucideIcon;
}) {
  return (
    <>
      <Encabezado titulo={titulo} bajada={bajada} icono={icono} />
      <div className={estilos.aviso}>
        <Hammer size={40} aria-hidden />
        <p>Esta sección está en construcción.</p>
      </div>
    </>
  );
}
