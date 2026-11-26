import {
  diaDeColumna,
  diaParaMensaje,
  fechaSchema,
  hoyEnArgentina,
  rangoDeDias,
  rangoValido,
} from './fechas.js';

describe('hoyEnArgentina', () => {
  it('a las 23:30 del 26 en Argentina todavía es el 26 (en UTC ya es el 27)', () => {
    expect(hoyEnArgentina(new Date('2026-11-27T02:30:00Z'))).toBe('2026-11-26');
  });

  it('a las 00:00 del 27 en Argentina ya es el 27', () => {
    expect(hoyEnArgentina(new Date('2026-11-27T03:00:00Z'))).toBe('2026-11-27');
  });
});

describe('rangoDeDias', () => {
  it('un mismo día abarca de 00:00 a 24:00 hora argentina', () => {
    expect(rangoDeDias('2026-11-26', '2026-11-26')).toEqual({
      gte: new Date('2026-11-26T03:00:00Z'),
      lt: new Date('2026-11-27T03:00:00Z'),
    });
  });

  it('sin fechas no filtra', () => {
    expect(rangoDeDias()).toBeUndefined();
  });

  it('solo "desde"', () => {
    expect(rangoDeDias('2026-11-01')).toEqual({
      gte: new Date('2026-11-01T03:00:00Z'),
    });
  });
});

describe('rangoValido', () => {
  it.each([
    [{}, true],
    [{ desde: '2026-11-01' }, true],
    [{ desde: '2026-11-01', hasta: '2026-11-01' }, true],
    [{ desde: '2026-11-02', hasta: '2026-11-01' }, false],
  ])('%j → %s', (filtro, esperado) => {
    expect(rangoValido(filtro)).toBe(esperado);
  });
});

describe('fechaSchema', () => {
  it.each(['2026-11-26', '2028-02-29'])('acepta %s', (dia) => {
    expect(fechaSchema.safeParse(dia).success).toBe(true);
  });

  it.each(['26/11/2026', '2026-13-01', '2026-02-30', '2026-11-26T10:00', ''])(
    'rechaza %j',
    (dia) => {
      expect(fechaSchema.safeParse(dia).success).toBe(false);
    },
  );
});

it('diaDeColumna y diaParaMensaje', () => {
  expect(diaDeColumna(new Date('2026-11-21T00:00:00Z'))).toBe('2026-11-21');
  expect(diaParaMensaje('2026-11-21')).toBe('21/11/2026');
});
