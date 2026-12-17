import {
  cantidadCorta,
  esPorPeso,
  gramosPorImporte,
  importePorGramos,
  leerGramos,
  precioParaLaApi,
  precioQueSeVe,
  textoCantidad,
  textoPeso,
  textoPrecio,
} from './medida';

/** Con espacios comunes (los de "740 g" son de los que no se cortan). */
const leer = (texto: string) => texto.replaceAll('\u00a0', ' ');

describe('cómo se muestran las cantidades', () => {
  it('por peso, en gramos hasta el kilo y después en kilos', () => {
    expect(leer(textoPeso(740))).toBe('740 g');
    expect(leer(textoPeso(1000))).toBe('1 kg');
    expect(leer(textoPeso(1250))).toBe('1,25 kg');
    expect(leer(textoPeso(12_345))).toBe('12,345 kg');
    expect(leer(textoPeso(-1500))).toBe('−1,5 kg');
    expect(textoPeso(740)).toBe('740\u00a0g');
  });

  it('por unidad, como siempre', () => {
    expect(leer(textoCantidad(1, 'UNIDAD'))).toBe('1 unidad');
    expect(leer(textoCantidad(1500, 'UNIDAD'))).toBe('1.500 unidades');
    expect(leer(textoCantidad(1500, 'KILO'))).toBe('1,5 kg');
    expect(leer(cantidadCorta(3, 'UNIDAD'))).toBe('3');
    expect(leer(cantidadCorta(155, 'CIEN_GRAMOS'))).toBe('155 g');
  });
});

describe('textoPrecio', () => {
  it('dice de qué es el precio', () => {
    expect(leer(textoPrecio('1500.00', 'UNIDAD'))).toBe('$1.500');
    expect(leer(textoPrecio('2500.00', 'KILO'))).toBe('$2.500 el kilo');
    // Se guarda por kilo y se muestra cada 100 gramos.
    expect(leer(textoPrecio('12000.00', 'CIEN_GRAMOS'))).toBe(
      '$1.200 los 100 g',
    );
    expect(leer(textoPrecio('12505.00', 'CIEN_GRAMOS'))).toBe(
      '$1.250,50 los 100 g',
    );
  });

  it('ida y vuelta entre lo que se escribe y lo que se guarda', () => {
    expect(precioParaLaApi('1200.00', 'CIEN_GRAMOS')).toBe('12000.00');
    expect(precioQueSeVe('12000.00', 'CIEN_GRAMOS')).toBe('1200.00');
    expect(precioParaLaApi('1250.55', 'CIEN_GRAMOS')).toBe('12505.50');
    expect(precioQueSeVe('12505.50', 'CIEN_GRAMOS')).toBe('1250.55');
    expect(precioParaLaApi('2500.00', 'KILO')).toBe('2500.00');
    expect(precioQueSeVe('2500.00', 'UNIDAD')).toBe('2500.00');
  });

  it('solo la unidad no se pesa', () => {
    expect(esPorPeso('UNIDAD')).toBe(false);
    expect(esPorPeso('KILO')).toBe(true);
    expect(esPorPeso('CIEN_GRAMOS')).toBe(true);
  });
});

describe('la cuenta de la balanza', () => {
  it('del importe salen los gramos', () => {
    expect(gramosPorImporte('1850.00', '2500.00')).toBe(740);
    // $1.000 a $2.300 el kilo: 434,78 g.
    expect(gramosPorImporte('1000.00', '2300.00')).toBe(435);
    // Por lo menos 1: algo se llevó.
    expect(gramosPorImporte('1.00', '9000.00')).toBe(1);
  });

  it('de los gramos sale el importe', () => {
    expect(importePorGramos(740, '2500.00')).toBe('1850.00');
    expect(importePorGramos(155, '12000.00')).toBe('1860.00');
    expect(importePorGramos(333, '2499.99')).toBe('832.50');
  });
});

describe('leerGramos', () => {
  it.each([
    ['740', 740],
    ['740 g', 740],
    ['0,740', 740],
    ['0.740', 740],
    ['0,5', 500],
    ['1.250', 1250],
    ['1,250', 1250],
    ['1,25', 1250],
    ['1.5', 1500],
    ['2 kg', 2000],
    ['1,5 kilos', 1500],
    ['100000', 100_000],
  ])('%s son %i gramos', (texto, gramos) => {
    expect(leerGramos(texto)).toBe(gramos);
  });

  it.each([
    '',
    '0',
    'pan',
    '-5',
    '0,0001',
    '0,7405',
    '100001',
    '101 kg',
    '1.2.3',
  ])('no entiende "%s"', (texto) => {
    expect(leerGramos(texto)).toBeNull();
  });
});
