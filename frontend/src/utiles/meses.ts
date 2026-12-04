/** Los meses van como texto "AAAA-MM" (ej.: "2026-12"). */

const NOMBRES = [
  'Enero',
  'Febrero',
  'Marzo',
  'Abril',
  'Mayo',
  'Junio',
  'Julio',
  'Agosto',
  'Septiembre',
  'Octubre',
  'Noviembre',
  'Diciembre',
];

/** "2026-12" → "Diciembre 2026". */
export function nombreDelMes(mes: string): string {
  const [anio, numero] = mes.split('-').map(Number);
  return `${NOMBRES[numero - 1]} ${anio}`;
}

/** "2026-01" → "2025-12". */
export function mesAnterior(mes: string): string {
  const [anio, numero] = mes.split('-').map(Number);
  return numero === 1
    ? `${anio - 1}-12`
    : `${anio}-${String(numero - 1).padStart(2, '0')}`;
}

/** "2026-12" → "2027-01". */
export function mesSiguiente(mes: string): string {
  const [anio, numero] = mes.split('-').map(Number);
  return numero === 12
    ? `${anio + 1}-01`
    : `${anio}-${String(numero + 1).padStart(2, '0')}`;
}

/**
 * El tope redondo del eje de un gráfico: el primer número redondo (1, 2,
 * 2,5, 3, 4, 5, 6 u 8, por 10, 100, 1000...) que llega al valor más alto,
 * para que las barras usen casi todo el alto. 23.100 → 25.000.
 */
export function topeRedondo(maximo: number): number {
  if (maximo <= 0) return 1000;
  const escala = 10 ** Math.floor(Math.log10(maximo));
  for (const paso of [1, 2, 2.5, 3, 4, 5, 6, 8, 10]) {
    if (paso * escala >= maximo) return paso * escala;
  }
  return 10 * escala;
}
