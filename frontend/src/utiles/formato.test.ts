import {
  aCentavos,
  cuandoFue,
  deCentavos,
  diaDeLaSemana,
  fechaCorta,
  iniciales,
  normalizar,
  pesos,
  primerNombre,
  saludo,
} from './formato';

describe('pesos', () => {
  it.each([
    ['12500.00', '$12.500'],
    ['1500.50', '$1.500,50'],
    ['0.00', '$0'],
    [85400, '$85.400'],
    ['1234567.89', '$1.234.567,89'],
  ])('%j → %s', (importe, esperado) => {
    expect(pesos(importe)).toBe(esperado);
  });
});

describe('fechas en hora argentina', () => {
  // 24/11/2025 a las 23:30 en Argentina = 25/11 02:30 UTC.
  const lunesALaNoche = new Date('2025-11-25T02:30:00Z');

  it('usa el día argentino, no el de UTC', () => {
    expect(fechaCorta(lunesALaNoche)).toBe('Lun. 24/11/2025');
    expect(diaDeLaSemana(lunesALaNoche)).toBe('Lunes');
  });

  it('cuandoFue: hoy, ayer u otra fecha', () => {
    const ahora = new Date('2025-11-24T15:00:00Z'); // 12:00 en Argentina
    expect(cuandoFue('2025-11-24T13:24:00Z', ahora)).toBe('Hoy, 10:24');
    expect(cuandoFue('2025-11-23T22:30:00Z', ahora)).toBe('Ayer, 19:30');
    expect(cuandoFue('2025-11-21T12:15:00Z', ahora)).toBe('21/11, 09:15');
  });

  it('saludo según la hora', () => {
    expect(saludo(new Date('2025-11-24T12:00:00Z'))).toBe('¡Buen día'); // 9:00
    expect(saludo(new Date('2025-11-24T18:00:00Z'))).toBe('¡Buenas tardes'); // 15:00
    expect(saludo(new Date('2025-11-25T01:00:00Z'))).toBe('¡Buenas noches'); // 22:00
  });
});

describe('nombres', () => {
  it('iniciales', () => {
    expect(iniciales('Juan Pérez')).toBe('JP');
    expect(iniciales('María José López')).toBe('ML');
    expect(iniciales('Marta')).toBe('M');
  });

  it('primer nombre', () => {
    expect(primerNombre('Rosa Medina')).toBe('Rosa');
  });

  it('normalizar ignora mayúsculas y tildes', () => {
    expect(normalizar('  Lucía FERNÁNDEZ ')).toBe('lucia fernandez');
  });
});

describe('centavos', () => {
  it('suma sin errores de redondeo', () => {
    const total = aCentavos('0.10') + aCentavos('0.20');
    expect(deCentavos(total)).toBe('0.30');
  });
});
