import { Prisma } from '../generated/prisma/client.js';
import { variacion } from './variacion.js';

const $ = (valor: string) => new Prisma.Decimal(valor);

describe('variacion', () => {
  it.each([
    ['85400', '76250', 12],
    ['32000', '26667', 20],
    ['500', '1000', -50],
    ['1000', '1000', 0],
    ['1005', '1000', 1], // 0,5 % se redondea hacia arriba
  ])('de %s respecto de %s → %i %%', (actual, anterior, esperado) => {
    expect(variacion($(actual), $(anterior))).toBe(esperado);
  });

  it('si antes era cero no hay porcentaje', () => {
    expect(variacion($('5000'), $('0'))).toBeNull();
  });
});
