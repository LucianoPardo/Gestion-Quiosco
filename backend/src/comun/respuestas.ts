/**
 * Piezas que se repiten en las respuestas de ventas y pagos.
 */

/** El cliente de una venta o un pago: su código (no el id de la base) y su nombre. */
export interface ClienteResumen {
  id: string;
  nombre: string;
}

/**
 * Usuario mencionado en una respuesta (quién vendió, quién anuló): su
 * código (no el id de la base) y su nombre.
 */
export interface PersonaResumen {
  id: string;
  nombre: string;
}

/** Lo que se lee de la base de un usuario mencionado en una respuesta. */
export const CAMPOS_PERSONA = {
  select: { idPublico: true, nombre: true },
} as const;

type FilaPersona = { idPublico: string; nombre: string };

/** Arma la persona de la respuesta a partir de lo leído con CAMPOS_PERSONA. */
export function aPersona(fila: FilaPersona): PersonaResumen {
  return { id: fila.idPublico, nombre: fila.nombre };
}

/** Datos de la anulación de una venta o un pago (regla 8). */
export interface AnulacionRespuesta {
  anuladaEn: Date;
  anuladaPor: PersonaResumen;
  motivo: string | null;
}

/** Arma la anulación a partir de las columnas; null si no está anulada. */
export function aAnulacion(
  en: Date | null,
  por: FilaPersona | null,
  motivo: string | null,
): AnulacionRespuesta | null {
  if (!en || !por) return null;
  return { anuladaEn: en, anuladaPor: aPersona(por), motivo };
}
