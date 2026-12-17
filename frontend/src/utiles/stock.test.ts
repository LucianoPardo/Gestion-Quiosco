import type { Medida } from '../api/tipos';
import { unidades } from './formato';
import {
  cantidadParaCampo,
  estadoStock,
  leerCantidad,
  leerUnidades,
  ordenarParaReponer,
  textoStock,
} from './stock';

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
  /** La etiqueta, con espacios comunes (los de "3 kg" no se cortan). */
  const texto = (
    stock: number | null,
    stockMinimo: number | null = null,
    medida: Medida = 'UNIDAD',
  ) => textoStock({ stock, stockMinimo, medida }).replaceAll('\u00a0', ' ');

  it('arma cada etiqueta', () => {
    expect(texto(null)).toBe('Sin contar');
    expect(texto(0)).toBe('Sin stock');
    expect(texto(-2)).toBe('Sin stock (−2)');
    expect(texto(1, 2)).toBe('Queda 1');
    expect(texto(2, 2)).toBe('Quedan 2');
    expect(texto(1500, 10)).toBe('1.500 en stock');
  });

  it('por peso, en gramos o en kilos', () => {
    expect(texto(-500, null, 'KILO')).toBe('Sin stock (−500 g)');
    expect(texto(800, 3000, 'KILO')).toBe('Quedan 800 g');
    expect(texto(1000, 3000, 'KILO')).toBe('Queda 1 kg');
    expect(texto(1, 3000, 'KILO')).toBe('Quedan 1 g');
    expect(texto(3400, 3000, 'CIEN_GRAMOS')).toBe('3,4 kg en stock');
  });
});

describe('ordenarParaReponer', () => {
  it('lo terminado primero; después, lo que está más lejos de su mínimo', () => {
    const producto = (
      nombre: string,
      stock: number,
      stockMinimo: number | null,
      medida: Medida = 'UNIDAD',
    ) => ({ nombre, stock, stockMinimo, medida });
    expect(
      ordenarParaReponer([
        producto('Gaseosa', 5, 6),
        producto('Queso', 800, 3000, 'KILO'),
        producto('Yerba', 0, null),
        producto('Alfajor', -2, 10),
      ]).map((p) => p.nombre),
    ).toEqual(['Alfajor', 'Yerba', 'Queso', 'Gaseosa']);
  });
});

describe('leerCantidad y cantidadParaCampo', () => {
  it('unidades enteras, o kilos si va por peso', () => {
    expect(leerCantidad('12', 'UNIDAD')).toBe(12);
    expect(leerCantidad('3,4', 'UNIDAD')).toBeNull();
    expect(leerCantidad('12', 'KILO')).toBe(12_000);
    expect(leerCantidad('3,4', 'CIEN_GRAMOS')).toBe(3400);
  });

  it('lo guardado se vuelve a leer igual', () => {
    expect(cantidadParaCampo(24, 'UNIDAD')).toBe('24');
    expect(cantidadParaCampo(3400, 'KILO')).toBe('3,4');
    for (const gramos of [5, 350, 1000, 1250, 120_000]) {
      expect(leerCantidad(cantidadParaCampo(gramos, 'KILO'), 'KILO')).toBe(
        gramos,
      );
    }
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
