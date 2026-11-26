import { importePositivoSchema } from './dinero.js';

describe('importePositivoSchema', () => {
  it.each([
    [1200, '1200.00'],
    [1200.5, '1200.50'],
    [0.29, '0.29'],
    ['1500', '1500.00'],
    ['1500.5', '1500.50'],
    [' 99.99 ', '99.99'],
    ['9999999999.99', '9999999999.99'],
  ])('acepta %j y lo normaliza a "%s"', (entrada, esperado) => {
    expect(importePositivoSchema.parse(entrada)).toBe(esperado);
  });

  it.each([
    0,
    '0.00',
    -5,
    '-5',
    1.005,
    '1.005',
    '1,50',
    '12abc',
    '',
    Number.NaN,
    Number.POSITIVE_INFINITY,
    '10000000000.00', // 11 dígitos enteros: no entra en DECIMAL(12,2)
    null,
    true,
  ])('rechaza %j', (entrada) => {
    expect(importePositivoSchema.safeParse(entrada).success).toBe(false);
  });
});
