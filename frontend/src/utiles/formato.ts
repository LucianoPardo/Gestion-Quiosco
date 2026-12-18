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
 * se muestran si hay. Los negativos llevan el signo adelante: "-$600".
 */
export function pesos(importe: string | number): string {
  const numero = typeof importe === 'string' ? Number(importe) : importe;
  const formato = Number.isInteger(numero) ? pesosEnteros : pesosConCentavos;
  const signo = numero < 0 ? '-' : '';
  return `${signo}$${formato.format(Math.abs(numero))}`;
}

/** Las unidades con el signo de verdad: "−2" (no "-2"). */
export function unidades(cantidad: number): string {
  const texto = Math.abs(cantidad).toLocaleString('es-AR');
  return cantidad < 0 ? `−${texto}` : texto;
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

/** "24/11/2025 10:24" */
export function fechaYHora(iso: string): string {
  const p = partes(new Date(iso));
  return `${p.dia}/${p.mes}/${p.anio} ${p.hora}:${p.minuto}`;
}

/** Cómo se muestra cada medio de pago. */
export const NOMBRE_MEDIO = {
  EFECTIVO: 'Efectivo',
  TRANSFERENCIA: 'Transferencia',
  TARJETA: 'Tarjeta',
  OTRO: 'Otro',
} as const;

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

/**
 * Lee un importe escrito a mano ("1500", "1500,50", "1.500,50", "50.000",
 * "$ 800") y lo devuelve como lo espera la API ("1500.50"), o null si no
 * es válido o no es mayor a cero.
 */
export function leerImporte(texto: string): string | null {
  let limpio = texto.trim().replace(/\s|\$/g, '');
  // "1.500,50" → "1500.50"; "1500,5" → "1500.5"
  if (limpio.includes(','))
    limpio = limpio.replace(/\./g, '').replace(',', '.');
  // Sin coma, puntos cada tres cifras son de miles: "50.000" → "50000".
  else if (/^\d{1,3}(\.\d{3})+$/.test(limpio))
    limpio = limpio.replace(/\./g, '');
  if (!/^\d{1,10}(\.\d{1,2})?$/.test(limpio)) return null;
  const valor = Number(limpio);
  return valor > 0 ? valor.toFixed(2) : null;
}

/** "1500.50" → "1500,50": para mostrar un importe dentro de un campo. */
export function importeParaCampo(importe: string): string {
  const numero = Number(importe);
  return Number.isInteger(numero)
    ? String(numero)
    : numero.toFixed(2).replace('.', ',');
}

/** La fecha de hoy en Argentina como "2026-11-26" (para los campos de fecha). */
export function hoyIso(ahora: Date = new Date()): string {
  const p = partes(ahora);
  return `${p.anio}-${p.mes}-${p.dia}`;
}

/** "2026-12-15" → "15/12/2026" (una fecha sin hora, tal cual viene). */
export function fechaDeDia(dia: string): string {
  const [anio, mes, numero] = dia.split('-');
  return `${numero}/${mes}/${anio}`;
}
