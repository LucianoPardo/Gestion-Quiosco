import { useState } from 'react';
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
 * La cara de una persona: su foto de perfil si tiene, y si no sus
 * iniciales ("JP" para Juan Pérez). Las iniciales quedan debajo de la
 * foto: se ven mientras carga, o si no se puede mostrar.
 */
export function Avatar({
  nombre,
  foto,
  tamano = 44,
}: {
  nombre: string;
  /** URL de la foto (la que manda la API), o null/undefined si no tiene. */
  foto?: string | null;
  tamano?: number;
}) {
  // La URL de la foto que no se pudo cargar (porque se quitó, o porque no
  // corresponde verla): con esa, quedan las iniciales.
  const [fallida, setFallida] = useState<string | null>(null);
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
      {foto && foto !== fallida && (
        <img
          src={foto}
          alt=""
          className={estilos.foto}
          loading="lazy"
          decoding="async"
          draggable={false}
          onError={() => setFallida(foto)}
        />
      )}
    </span>
  );
}
