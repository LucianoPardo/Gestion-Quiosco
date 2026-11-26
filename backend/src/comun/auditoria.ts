import type { Prisma } from '../generated/prisma/client.js';

/**
 * Registro de auditoría (regla 9: toda operación registra quién y cuándo).
 * Además de las columnas creadoPor/creadoEn de cada tabla, las altas y
 * modificaciones importantes dejan una fila en `auditoria` con los datos
 * de antes y después.
 */

type ValorAuditable = string | number | boolean | null;
export type DatosAuditables = Record<string, ValorAuditable>;

export interface EventoAuditoria {
  comercioId: number;
  usuarioId: number;
  /** Ej.: "PRODUCTO_PRECIO_MODIFICADO". */
  accion: string;
  /** Tabla afectada, ej.: "producto". */
  entidad: string;
  entidadId: number;
  antes?: DatosAuditables;
  despues?: DatosAuditables;
}

/**
 * Guarda un evento de auditoría. Recibe la transacción en curso para que
 * el registro se guarde junto con el cambio, o no se guarde ninguno.
 */
export async function registrarAuditoria(
  db: Prisma.TransactionClient,
  evento: EventoAuditoria,
): Promise<void> {
  await db.auditoria.create({
    data: {
      comercioId: evento.comercioId,
      usuarioId: evento.usuarioId,
      accion: evento.accion,
      entidad: evento.entidad,
      entidadId: evento.entidadId,
      datosAntes: evento.antes,
      datosDespues: evento.despues,
    },
  });
}

/**
 * Compara los valores actuales con los enviados y devuelve solo los que
 * cambian, con su valor de antes y de después. Los campos no enviados
 * (undefined) se ignoran. Devuelve null si no cambia nada.
 */
export function diferencias<T extends DatosAuditables>(
  actual: T,
  enviados: { [K in keyof T]?: T[K] },
): { antes: Partial<T>; despues: Partial<T> } | null {
  const antes: Partial<T> = {};
  const despues: Partial<T> = {};
  for (const campo of Object.keys(enviados) as Array<keyof T>) {
    const nuevo = enviados[campo];
    if (nuevo !== undefined && nuevo !== actual[campo]) {
      antes[campo] = actual[campo];
      despues[campo] = nuevo;
    }
  }
  return Object.keys(despues).length > 0 ? { antes, despues } : null;
}
