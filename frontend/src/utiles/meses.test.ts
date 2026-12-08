import { mesAnterior, mesSiguiente, nombreDelMes, topeRedondo } from './meses';

describe('meses', () => {
  it('el nombre del mes', () => {
    expect(nombreDelMes('2026-12')).toBe('Diciembre 2026');
    expect(nombreDelMes('2027-01')).toBe('Enero 2027');
  });

  it('el anterior y el siguiente, también al cambiar de año', () => {
    expect(mesAnterior('2026-12')).toBe('2026-11');
    expect(mesAnterior('2026-01')).toBe('2025-12');
    expect(mesSiguiente('2026-11')).toBe('2026-12');
    expect(mesSiguiente('2026-12')).toBe('2027-01');
  });
});

describe('topeRedondo (eje del gráfico)', () => {
  it.each([
    [23100, 25000],
    [13400, 20000],
    [4100, 5000],
    [1000, 1000],
    [950, 1000],
    [210, 250],
  ])('%d → %d', (maximo, tope) => {
    expect(topeRedondo(maximo)).toBe(tope);
  });

  it('sin ventas, un tope cualquiera (no divide por cero)', () => {
    expect(topeRedondo(0)).toBe(1000);
  });
});
