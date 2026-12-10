import { estadoStock, leerUnidades, textoStock, unidades } from './stock';

describe('estadoStock', () => {
  it('sin contar cuando nunca se cargó', () => {
    expect(estadoStock({ stock: null, stockMinimo: 5 })).toBe('sin-contar');
  });

  it('sin stock en 0 y en negativo', () => {
    expect(estadoStock({ stock: 0, stockMinimo: null })).toBe('sin-stock');
    expect(estadoStock({ stock: -2, stockMinimo: 3 })).toBe('sin-stock');
  });

  it('queda poco en el mínimo justo, no por encima', () => {
    expect(estadoStock({ stock: 3, stockMinimo: 3 })).toBe('poco');
    expect(estadoStock({ stock: 4, stockMinimo: 3 })).toBe('bien');
  });

  it('sin mínimo, cualquier cantidad positiva está bien', () => {
    expect(estadoStock({ stock: 1, stockMinimo: null })).toBe('bien');
  });
});

describe('textoStock', () => {
  it('arma cada etiqueta', () => {
    expect(textoStock({ stock: null, stockMinimo: null })).toBe('Sin contar');
    expect(textoStock({ stock: 0, stockMinimo: null })).toBe('Sin stock');
    expect(textoStock({ stock: -2, stockMinimo: null })).toBe('Sin stock (−2)');
    expect(textoStock({ stock: 1, stockMinimo: 2 })).toBe('Queda 1');
    expect(textoStock({ stock: 2, stockMinimo: 2 })).toBe('Quedan 2');
    expect(textoStock({ stock: 1500, stockMinimo: 10 })).toBe('1.500 en stock');
  });
});

describe('unidades', () => {
  it('usa el signo menos de verdad', () => {
    expect(unidades(-4)).toBe('−4');
    expect(unidades(4)).toBe('4');
  });
});

describe('leerUnidades', () => {
  it('acepta enteros, con o sin punto de miles', () => {
    expect(leerUnidades('12')).toBe(12);
    expect(leerUnidades(' 0 ')).toBe(0);
    expect(leerUnidades('1.500')).toBe(1500);
    expect(leerUnidades('99999')).toBe(99_999);
  });

  it('rechaza lo que no son unidades enteras', () => {
    expect(leerUnidades('')).toBeNull();
    expect(leerUnidades('-3')).toBeNull();
    expect(leerUnidades('2,5')).toBeNull();
    expect(leerUnidades('1.5')).toBeNull();
    expect(leerUnidades('100000')).toBeNull();
    expect(leerUnidades('doce')).toBeNull();
  });
});
