import { iniciales } from '../utiles/formato';
import estilos from './Avatar.module.css';

// Fondos de la paleta: cada persona tiene siempre el mismo color.
const COLORES = [
  ['#fbe1cc', '#b4532a'],
  ['#e2e7cd', '#4f6631'],
  ['#f3c4a2', '#7a3a1c'],
  ['#efe0d2', '#6b4a3a'],
  ['#f8d7c7', '#a24524'],
];

/**
 * Avatar con las iniciales de la persona ("JP" para Juan Pérez). Cuando
 * estén las ilustraciones de Figma, se pueden usar en su lugar.
 */
export function Avatar({
  nombre,
  tamano = 44,
}: {
  nombre: string;
  tamano?: number;
}) {
  let suma = 0;
  for (const letra of nombre) suma += letra.charCodeAt(0);
  const [fondo, texto] = COLORES[suma % COLORES.length];
  return (
    <span
      className={estilos.avatar}
      style={{
        width: tamano,
        height: tamano,
        fontSize: tamano * 0.38,
        background: fondo,
        color: texto,
      }}
      aria-hidden
    >
      {iniciales(nombre)}
    </span>
  );
}
