import { aNumeroParaEnlace, aNumeroWhatsapp } from './telefono-whatsapp.js';

describe('aNumeroWhatsapp', () => {
  it.each([
    ['11 5555-0101', '541155550101'],
    ['1155550101', '541155550101'],
    ['011 15 5555-0101', '541155550101'],
    ['11 15 5555 0101', '541155550101'],
    ['+54 9 11 5555-0101', '541155550101'],
    ['+54 11 5555-0101', '541155550101'],
    ['54 9 11 5555 0101', '541155550101'],
    ['(0351) 15-412-3456', '543514123456'],
    ['351 412 3456', '543514123456'],
    ['2945 15-123456', '542945123456'],
  ])('%s → %s', (escrito, esperado) => {
    expect(aNumeroWhatsapp(escrito)).toBe(esperado);
  });

  it('un número de otro país, con + y su código, va tal cual', () => {
    expect(aNumeroWhatsapp('+598 99 123 456')).toBe('59899123456');
  });

  it.each([
    ['sin código de área', '5555-0101'],
    ['solo el 15 y el número', '15 5555-0101'],
    ['un número de más', '11 5555-01011'],
    ['sin dígitos', 'no tiene'],
    ['vacío', ''],
    ['null', null],
  ])('%s: no se puede armar (null)', (_caso, escrito) => {
    expect(aNumeroWhatsapp(escrito)).toBeNull();
  });
});

describe('aNumeroParaEnlace (enlaces wa.me)', () => {
  it('los celulares de Argentina van con el 9', () => {
    expect(aNumeroParaEnlace('011 15 5555-0101')).toBe('5491155550101');
    expect(aNumeroParaEnlace('+54 9 351 412-3456')).toBe('5493514123456');
  });

  it('otro país, tal cual; sin número completo, null', () => {
    expect(aNumeroParaEnlace('+598 99 123 456')).toBe('59899123456');
    expect(aNumeroParaEnlace('5555-0101')).toBeNull();
  });
});
