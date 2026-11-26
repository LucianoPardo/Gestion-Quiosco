import type { ButtonHTMLAttributes, ReactNode } from 'react';
import { LoaderCircle, type LucideIcon } from 'lucide-react';
import estilos from './Boton.module.css';

export type VarianteBoton =
  'primario' | 'secundario' | 'suave' | 'fantasma' | 'peligro';
export type TamanoBoton = 'chico' | 'normal' | 'grande';

/** Clases de un botón, para usarlas también en enlaces (<Link>). */
export function clasesBoton(
  variante: VarianteBoton = 'primario',
  tamano: TamanoBoton = 'normal',
  anchoCompleto = false,
): string {
  return [
    estilos.boton,
    estilos[variante],
    estilos[tamano],
    anchoCompleto ? estilos.anchoCompleto : '',
  ].join(' ');
}

interface PropsBoton extends ButtonHTMLAttributes<HTMLButtonElement> {
  variante?: VarianteBoton;
  tamano?: TamanoBoton;
  icono?: LucideIcon;
  iconoDerecha?: LucideIcon;
  /** Muestra una ruedita y desactiva el botón mientras se espera. */
  cargando?: boolean;
  anchoCompleto?: boolean;
  children?: ReactNode;
}

export function Boton({
  variante = 'primario',
  tamano = 'normal',
  icono: Icono,
  iconoDerecha: IconoDerecha,
  cargando = false,
  anchoCompleto = false,
  disabled,
  type = 'button',
  className,
  children,
  ...resto
}: PropsBoton) {
  const tamanoIcono = tamano === 'grande' ? 22 : 18;
  return (
    <button
      type={type}
      className={`${clasesBoton(variante, tamano, anchoCompleto)} ${className ?? ''}`}
      disabled={disabled || cargando}
      aria-busy={cargando || undefined}
      {...resto}
    >
      {cargando ? (
        <LoaderCircle
          size={tamanoIcono}
          className={estilos.girando}
          aria-hidden
        />
      ) : (
        Icono && <Icono size={tamanoIcono} aria-hidden />
      )}
      {children}
      {IconoDerecha && !cargando && (
        <IconoDerecha size={tamanoIcono} aria-hidden />
      )}
    </button>
  );
}
