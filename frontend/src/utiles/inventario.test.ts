import type { ProductoDelInventario } from '../api/tipos';
import {
  alcanzaPoco,
  detalleTanda,
  dias,
  parados,
  paraRotacion,
  textoAlcanza,
  textoParada,
  textoTanda,
} from './inventario';

const producto = (
  datos: Partial<ProductoDelInventario>,
): ProductoDelInventario => ({
  id: 'abcdef123456',
  nombre: 'Alfajor',
  medida: 'UNIDAD',
  stock: 10,
  valor: '5000.00',
  unidadesSinCosto: 0,
  vendidas: 30,
  alcanzaPara: 10,
  ultimaVenta: '2026-12-08',
  diasSinVender: 1,
  parada: false,
  tandasTerminadas: [],
  ...datos,
});

describe('palabras', () => {
  it('días en singular y plural', () => {
    expect(dias(1)).toBe('1 día');
    expect(dias(12)).toBe('12 días');
  });
});

describe('textoAlcanza', () => {
  it('para cuántos días alcanza lo que hay', () => {
    expect(textoAlcanza(producto({ alcanzaPara: 14 }))).toBe('Unos 14 días');
    expect(textoAlcanza(producto({ alcanzaPara: 1 }))).toBe('Un día');
    expect(textoAlcanza(producto({ alcanzaPara: 0 }))).toBe('Menos de un día');
    expect(textoAlcanza(producto({ alcanzaPara: 400 }))).toBe('Más de un año');
  });

  it('sin stock, sin contar o sin ventas', () => {
    expect(textoAlcanza(producto({ stock: 0, alcanzaPara: 0 }))).toBe(
      'Sin stock',
    );
    expect(textoAlcanza(producto({ stock: -2, alcanzaPara: 0 }))).toBe(
      'Sin stock',
    );
    expect(textoAlcanza(producto({ stock: null, alcanzaPara: null }))).toBe(
      'Sin contar',
    );
    expect(textoAlcanza(producto({ vendidas: 0, alcanzaPara: null }))).toBe(
      'Sin ventas en 30 días',
    );
  });
});

describe('alcanzaPoco', () => {
  it('sin stock o para una semana o menos', () => {
    expect(alcanzaPoco(producto({ alcanzaPara: 7 }))).toBe(true);
    expect(alcanzaPoco(producto({ alcanzaPara: 8 }))).toBe(false);
    expect(alcanzaPoco(producto({ stock: 0, alcanzaPara: 0 }))).toBe(true);
    expect(alcanzaPoco(producto({ alcanzaPara: null }))).toBe(false);
    expect(alcanzaPoco(producto({ stock: null, alcanzaPara: null }))).toBe(
      false,
    );
  });
});

describe('tandas terminadas', () => {
  const tanda = {
    entro: '2026-11-17',
    termino: '2026-11-28',
    dias: 11,
    unidades: 6,
    costoUnitario: '800.00',
    compra: 3,
  };

  it('corto: unidades y cuánto tardó', () => {
    expect(textoTanda(tanda, 'UNIDAD')).toBe('6 u. en 11 días');
    expect(textoTanda({ ...tanda, dias: 0 }, 'UNIDAD')).toBe('6 u. en el día');
    expect(
      textoTanda({ ...tanda, unidades: 1250 }, 'KILO').replaceAll(
        '\u00a0',
        ' ',
      ),
    ).toBe('1,25 kg en 11 días');
  });

  it('con fechas y la compra que la trajo', () => {
    expect(detalleTanda(tanda)).toBe(
      'Entró el 17/11/2026 (compra #3) y se terminó el 28/11/2026',
    );
    expect(detalleTanda({ ...tanda, compra: null })).toBe(
      'Entró el 17/11/2026 y se terminó el 28/11/2026',
    );
  });
});

describe('listas', () => {
  const lista = [
    producto({ nombre: 'Yerba', vendidas: 4 }),
    producto({ nombre: 'Caramelos', stock: null, vendidas: 50 }),
    producto({ nombre: 'Alfajor', vendidas: 30 }),
    producto({ nombre: 'Chicle', vendidas: 4 }),
  ];

  it('rotación: solo los contados, el que más se vende primero', () => {
    expect(paraRotacion(lista).map((p) => p.nombre)).toEqual([
      'Alfajor',
      'Chicle',
      'Yerba',
    ]);
  });

  it('rotación: un kilo cuenta como una unidad, no como mil', () => {
    expect(
      paraRotacion([
        ...lista,
        producto({ nombre: 'Pan', medida: 'KILO', vendidas: 5500 }),
        producto({ nombre: 'Queso', medida: 'KILO', vendidas: 470 }),
      ]).map((p) => p.nombre),
    ).toEqual(['Alfajor', 'Pan', 'Chicle', 'Yerba', 'Queso']);
  });

  it('parados: el que más plata tiene quieta primero', () => {
    expect(
      parados([
        producto({ nombre: 'Pilas', parada: true, valor: '900.00' }),
        producto({ nombre: 'Alfajor' }),
        producto({ nombre: 'Repelente', parada: true, valor: '20800.00' }),
      ]).map((p) => p.nombre),
    ).toEqual(['Repelente', 'Pilas']);
  });

  it('por qué está parada', () => {
    expect(textoParada(producto({ ultimaVenta: null }))).toBe(
      'Nunca se vendió',
    );
    expect(textoParada(producto({ ultimaVenta: '2026-10-30' }))).toBe(
      'Última venta: 30/10/2026',
    );
  });
});
