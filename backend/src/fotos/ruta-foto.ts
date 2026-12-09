import { PREFIJO_API } from '../comun/prefijo-api.js';

/** Lo que hace falta leer de la base para armar la URL de una foto. */
export const CAMPOS_FOTO = { select: { actualizadaEn: true } } as const;

/**
 * URL de la foto de un usuario, o null si no tiene (o si la ficha del
 * cliente no tiene cuenta). Va con el código del usuario, no con su id.
 * Lleva la fecha de la última vez que se cambió (?v=...): cuando cambia la
 * foto cambia la URL, y así el navegador puede guardar cada versión sin
 * volver a pedirla.
 */
export function rutaFoto(
  codigoUsuario: string | null | undefined,
  foto: { actualizadaEn: Date } | null | undefined,
): string | null {
  if (!codigoUsuario || !foto) return null;
  return `/${PREFIJO_API}/usuarios/${codigoUsuario}/foto?v=${foto.actualizadaEn.getTime()}`;
}
