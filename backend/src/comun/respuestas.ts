/**
 * Piezas que se repiten en las respuestas de ventas y pagos.
 */

/** El cliente de una venta o un pago: su código (no el id de la base) y su nombre. */
export interface ClienteResumen {
  id: string;
  nombre: string;
}

/** Usuario mencionado en una respuesta (quién vendió, quién anuló). */
export interface PersonaResumen {
  id: number;
  nombre: string;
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
  por: PersonaResumen | null,
  motivo: string | null,
): AnulacionRespuesta | null {
  if (!en || !por) return null;
  return { anuladaEn: en, anuladaPor: por, motivo };
}
