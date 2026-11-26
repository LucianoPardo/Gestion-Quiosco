import {
  aItemsDeVenta,
  carritoReducer,
  leerPrecio,
  totalEnCentavos,
  type Renglon,
} from './carrito';

const alfajor = { id: 1, nombre: 'Alfajor triple', precio: '1200.00' };
const gaseosa = { id: 2, nombre: 'Gaseosa 500 ml', precio: '2500.00' };

function armar(...acciones: Parameters<typeof carritoReducer>[1][]): Renglon[] {
  return acciones.reduce(carritoReducer, [] as Renglon[]);
}

describe('carrito', () => {
  it('agregar el mismo producto dos veces suma la cantidad', () => {
    const carrito = armar(
      { tipo: 'agregarProducto', producto: alfajor },
      { tipo: 'agregarProducto', producto: gaseosa },
      { tipo: 'agregarProducto', producto: alfajor },
    );
    expect(carrito.map((r) => [r.nombre, r.cantidad])).toEqual([
      ['Alfajor triple', 2],
      ['Gaseosa 500 ml', 1],
    ]);
    expect(totalEnCentavos(carrito)).toBe(490000);
  });

  it('la cantidad queda entre 1 y 999', () => {
    const carrito = armar({ tipo: 'agregarProducto', producto: alfajor });
    const clave = carrito[0].clave;
    expect(
      carritoReducer(carrito, {
        tipo: 'cambiarCantidad',
        clave,
        cantidad: 0,
      })[0].cantidad,
    ).toBe(1);
    expect(
      carritoReducer(carrito, {
        tipo: 'cambiarCantidad',
        clave,
        cantidad: 5000,
      })[0].cantidad,
    ).toBe(999);
    expect(
      carritoReducer(carrito, {
        tipo: 'cambiarCantidad',
        clave,
        cantidad: 3,
      })[0].cantidad,
    ).toBe(3);
  });

  it('los renglones libres son siempre renglones nuevos', () => {
    const carrito = armar(
      { tipo: 'agregarLibre', descripcion: 'Varios', precio: '1500.00' },
      { tipo: 'agregarLibre', descripcion: 'Varios', precio: '1500.00' },
    );
    expect(carrito).toHaveLength(2);
  });

  it('se arma el pedido para la API (de los productos no se manda el precio)', () => {
    const carrito = armar(
      { tipo: 'agregarProducto', producto: alfajor },
      { tipo: 'agregarLibre', descripcion: 'Varios', precio: '1500.50' },
    );
    expect(aItemsDeVenta(carrito)).toEqual([
      { productoId: 1, cantidad: 1 },
      { descripcion: 'Varios', precioUnitario: '1500.50', cantidad: 1 },
    ]);
  });

  it('quitar y vaciar', () => {
    const carrito = armar(
      { tipo: 'agregarProducto', producto: alfajor },
      { tipo: 'agregarProducto', producto: gaseosa },
    );
    expect(
      carritoReducer(carrito, { tipo: 'quitar', clave: carrito[0].clave }),
    ).toHaveLength(1);
    expect(carritoReducer(carrito, { tipo: 'vaciar' })).toEqual([]);
  });
});

describe('leerPrecio', () => {
  it.each([
    ['1500', '1500.00'],
    ['1500,5', '1500.50'],
    ['1.500,50', '1500.50'],
    ['$ 800', '800.00'],
    ['99.99', '99.99'],
  ])('"%s" → %s', (texto, esperado) => {
    expect(leerPrecio(texto)).toBe(esperado);
  });

  it.each(['', '0', 'abc', '-5', '1,555', '12.345.678,9x'])(
    'rechaza "%s"',
    (texto) => {
      expect(leerPrecio(texto)).toBeNull();
    },
  );
});
