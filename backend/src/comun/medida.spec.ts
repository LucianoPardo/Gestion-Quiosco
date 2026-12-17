import { Prisma } from '../generated/prisma/client.js';
import {
  excesoDeStock,
  gramosPorImporte,
  importeDe,
  seMidenIgual,
  textoPeso,
} from './medida.js';

const $ = (valor: string) => new Prisma.Decimal(valor);

describe('medida: por unidad o por peso', () => {
  it('por unidad, el precio es de cada una', () => {
    expect(importeDe($('500'), 3, 'UNIDAD').toFixed(2)).toBe('1500.00');
  });

  it('por peso, la cantidad son gramos y el precio es por kilo', () => {
    expect(importeDe($('2500'), 740, 'KILO').toFixed(2)).toBe('1850.00');
    // "Los 100 g" es solo cómo se muestra: la cuenta es la misma.
    expect(importeDe($('12000'), 150, 'CIEN_GRAMOS').toFixed(2)).toBe(
      '1800.00',
    );
  });

  it('del importe de la balanza salen los gramos', () => {
    expect(gramosPorImporte($('1850'), $('2500'))).toBe(740);
    // Un importe redondeado al cobrar: 1.137 → 1.150 son 460 g.
    expect(gramosPorImporte($('1150'), $('2500'))).toBe(460);
    // No da justo: al gramo más cercano.
    expect(gramosPorImporte($('1000'), $('3000'))).toBe(333);
  });

  it('aunque sea muy poco, al menos un gramo', () => {
    expect(gramosPorImporte($('1'), $('9000'))).toBe(1);
  });

  it('kilo y 100 gramos se miden igual; la unidad, no', () => {
    expect(seMidenIgual('KILO', 'CIEN_GRAMOS')).toBe(true);
    expect(seMidenIgual('UNIDAD', 'UNIDAD')).toBe(true);
    expect(seMidenIgual('UNIDAD', 'KILO')).toBe(false);
  });

  it('lo más que puede haber depende de cómo se mide', () => {
    expect(excesoDeStock(99_999, 'UNIDAD')).toBeNull();
    expect(excesoDeStock(100_000, 'UNIDAD')).toBe(
      'Como máximo 99.999 unidades',
    );
    // 100.000 gramos son 100 kilos: está bien.
    expect(excesoDeStock(100_000, 'KILO')).toBeNull();
    expect(excesoDeStock(10_000_001, 'CIEN_GRAMOS')).toBe(
      'Como máximo 10.000 kilos',
    );
  });

  it('el peso se lee en gramos o en kilos', () => {
    expect(textoPeso(740)).toBe('740 g');
    expect(textoPeso(1000)).toBe('1 kg');
    expect(textoPeso(1250)).toBe('1,25 kg');
    expect(textoPeso(1005)).toBe('1,005 kg');
  });
});
