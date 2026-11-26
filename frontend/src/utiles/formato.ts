/**
 * Cómo se muestran importes, fechas y nombres en la pantalla.
 * Las fechas siempre en hora argentina, aunque la compu tenga otra zona.
 */

const ZONA = 'America/Argentina/Buenos_Aires';

const pesosEnteros = new Intl.NumberFormat('es-AR', {
  maximumFractionDigits: 0,
});
const pesosConCentavos = new Intl.NumberFormat('es-AR', {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

/**
 * "12500.00" → "$12.500" y "1500.50" → "$1.500,50": los centavos solo
 * se muestran si hay.
 */
export function pesos(importe: string | number): string {
  const numero = typeof importe === 'string' ? Number(importe) : importe;
  const formato = Number.isInteger(numero) ? pesosEnteros : pesosConCentavos;
  return `$${formato.format(numero)}`;
}

/** Partes de una fecha en hora argentina. */
function partes(fecha: Date) {
  const valores = new Intl.DateTimeFormat('es-AR', {
    timeZone: ZONA,
    weekday: 'long',
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(fecha);
  const parte = (tipo: Intl.DateTimeFormatPartTypes) =>
    valores.find((p) => p.type === tipo)?.value ?? '';
  return {
    diaSemana: parte('weekday'),
    dia: parte('day'),
    mes: parte('month'),
    anio: parte('year'),
    hora: parte('hour'),
    minuto: parte('minute'),
  };
}

function capitalizar(texto: string): string {
  return texto.charAt(0).toUpperCase() + texto.slice(1);
}

/** "Lunes" */
export function diaDeLaSemana(fecha: Date): string {
  return capitalizar(partes(fecha).diaSemana);
}

/** "Lun. 24/11/2025" */
export function fechaCorta(fecha: Date): string {
  const p = partes(fecha);
  return `${capitalizar(p.diaSemana.slice(0, 3))}. ${p.dia}/${p.mes}/${p.anio}`;
}

/** "24/11/2025" */
export function fechaNumerica(fecha: Date): string {
  const p = partes(fecha);
  return `${p.dia}/${p.mes}/${p.anio}`;
}

/** "Hoy, 10:24", "Ayer, 19:30" o "21/11, 09:15". */
export function cuandoFue(iso: string, ahora: Date = new Date()): string {
  const p = partes(new Date(iso));
  const hoy = partes(ahora);
  const ayer = partes(new Date(ahora.getTime() - 24 * 60 * 60 * 1000));
  const hora = `${p.hora}:${p.minuto}`;
  const mismoDia = (o: typeof p) =>
    o.dia === p.dia && o.mes === p.mes && o.anio === p.anio;
  if (mismoDia(hoy)) return `Hoy, ${hora}`;
  if (mismoDia(ayer)) return `Ayer, ${hora}`;
  return `${p.dia}/${p.mes}, ${hora}`;
}

/** "¡Buen día", "¡Buenas tardes" o "¡Buenas noches", según la hora. */
export function saludo(ahora: Date = new Date()): string {
  const hora = Number(partes(ahora).hora);
  if (hora >= 5 && hora < 13) return '¡Buen día';
  if (hora >= 13 && hora < 20) return '¡Buenas tardes';
  return '¡Buenas noches';
}

/** "Rosa Medina" → "Rosa" */
export function primerNombre(nombre: string): string {
  return nombre.trim().split(/\s+/)[0] ?? nombre;
}

/** "Juan Pérez" → "JP"; "Marta" → "M". */
export function iniciales(nombre: string): string {
  const palabras = nombre.trim().split(/\s+/).filter(Boolean);
  const primeras = [palabras[0], palabras.length > 1 ? palabras.at(-1) : '']
    .map((palabra) => palabra?.charAt(0) ?? '')
    .join('');
  return primeras.toUpperCase();
}

/**
 * Para buscar sin importar mayúsculas ni tildes: "Lucía" → "lucia".
 */
export function normalizar(texto: string): string {
  // NFD separa cada letra de su tilde ("í" → "i" + "´"); después se
  // borran las tildes.
  return texto
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase()
    .trim();
}

/** "1200.00" → 120000 centavos (para sumar sin errores de redondeo). */
export function aCentavos(importe: string): number {
  return Math.round(Number(importe) * 100);
}

/** 120000 centavos → "1200.00" */
export function deCentavos(centavos: number): string {
  return (centavos / 100).toFixed(2);
}
