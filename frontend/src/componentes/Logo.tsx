import { Store } from 'lucide-react';
import estilos from './Logo.module.css';

/**
 * Logo de Gestión Quiosco. "sobreTerracota" es para el menú lateral.
 * Cuando estén las ilustraciones de Figma, el ícono se reemplaza por la
 * imagen del logo.
 */
export function Logo({
  variante = 'sobreClaro',
  tamano = 'normal',
  conTexto = true,
}: {
  variante?: 'sobreClaro' | 'sobreTerracota';
  tamano?: 'normal' | 'grande';
  conTexto?: boolean;
}) {
  const claseTamano =
    tamano === 'grande' ? estilos.tamanoGrande : estilos.tamanoNormal;
  return (
    <div className={`${estilos.logo} ${estilos[variante]} ${claseTamano}`}>
      <span className={estilos.icono} aria-hidden>
        <Store size={tamano === 'grande' ? 56 : 30} strokeWidth={2.2} />
      </span>
      {conTexto && (
        <span className={estilos.texto}>
          Gestión
          <br />
          Quiosco
        </span>
      )}
    </div>
  );
}
