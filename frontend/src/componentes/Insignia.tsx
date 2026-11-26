import type { ReactNode } from 'react';
import estilos from './Insignia.module.css';

export type VarianteInsignia = 'bien' | 'neutra' | 'atencion' | 'error';

/** Etiqueta chica de estado: "Activo", "Inactivo", "Anulada", ... */
export function Insignia({
  variante = 'neutra',
  children,
}: {
  variante?: VarianteInsignia;
  children: ReactNode;
}) {
  return (
    <span className={`${estilos.insignia} ${estilos[variante]}`}>
      {children}
    </span>
  );
}
