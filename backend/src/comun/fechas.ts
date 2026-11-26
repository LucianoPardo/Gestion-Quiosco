import { z } from 'zod';

/**
 * Fechas del negocio.
 *
 * La base guarda cada momento en UTC, pero "hoy", "el 26" o "las ventas
 * del 21/11" se refieren al día en Argentina, que está 3 horas atrás de
 * UTC (Argentina no usa horario de verano desde 2009). Por ejemplo, una
 * venta del 26/11 a las 22:00 queda guardada como 27/11 01:00 UTC, pero
 * es una venta del 26.
 *
 * Los días viajan como texto "AAAA-MM-DD" (ej.: "2026-11-26").
 */

const ZONA_HORARIA = 'America/Argentina/Buenos_Aires';
const DESFASE_ARGENTINA = '-03:00';
const UN_DIA_MS = 24 * 60 * 60 * 1000;

// en-CA formatea las fechas como AAAA-MM-DD.
const formatoDia = new Intl.DateTimeFormat('en-CA', {
  timeZone: ZONA_HORARIA,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});

/** Un día del calendario como texto "AAAA-MM-DD". */
export const fechaSchema = z.iso.date({
  error: 'Ingresá una fecha válida con el formato AAAA-MM-DD',
});

/** Fecha de hoy en Argentina: "AAAA-MM-DD". */
export function hoyEnArgentina(ahora: Date = new Date()): string {
  return formatoDia.format(ahora);
}

/** Columna DATE de la base (Prisma la devuelve a las 00:00 UTC) → "AAAA-MM-DD". */
export function diaDeColumna(valor: Date): string {
  return valor.toISOString().slice(0, 10);
}

/** "AAAA-MM-DD" → valor para guardar en una columna DATE. */
export function columnaDeDia(dia: string): Date {
  return new Date(`${dia}T00:00:00Z`);
}

/** Momento en que empieza un día en Argentina (00:00 hora argentina). */
export function inicioDelDia(dia: string): Date {
  return new Date(`${dia}T00:00:00${DESFASE_ARGENTINA}`);
}

/** "2026-11-21" → "21/11/2026", para los mensajes. */
export function diaParaMensaje(dia: string): string {
  const [anio, mes, diaDelMes] = dia.split('-');
  return `${diaDelMes}/${mes}/${anio}`;
}

/**
 * Filtro de Prisma para "desde el día X hasta el día Y, ambos incluidos",
 * en días argentinos. Sin ninguno de los dos devuelve undefined (sin filtro).
 */
export function rangoDeDias(
  desde?: string,
  hasta?: string,
): { gte?: Date; lt?: Date } | undefined {
  if (!desde && !hasta) return undefined;
  return {
    ...(desde ? { gte: inicioDelDia(desde) } : {}),
    ...(hasta
      ? { lt: new Date(inicioDelDia(hasta).getTime() + UN_DIA_MS) }
      : {}),
  };
}

/** Campos "desde" y "hasta" de los filtros de búsqueda. */
export const filtroFechasSchema = {
  desde: fechaSchema
    .optional()
    .meta({ description: 'Desde este día, incluido (AAAA-MM-DD)' }),
  hasta: fechaSchema
    .optional()
    .meta({ description: 'Hasta este día, incluido (AAAA-MM-DD)' }),
};

/** Para .refine(): "desde" no puede ser posterior a "hasta". */
export function rangoValido(filtro: {
  desde?: string;
  hasta?: string;
}): boolean {
  return !filtro.desde || !filtro.hasta || filtro.desde <= filtro.hasta;
}
export const MENSAJE_RANGO_INVALIDO = {
  message: 'La fecha "desde" no puede ser posterior a "hasta"',
  path: ['desde'],
};
