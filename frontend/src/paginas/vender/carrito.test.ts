import {
  aItemsDeVenta,
  carritoReducer,
  totalEnCentavos,
  type Renglon,
} from './carrito';

const alfajor = {
  id: 'p00000000001',
  nombre: 'Alfajor triple',
  precio: '1200.00',
};
const gaseosa = {
  id: 'p00000000002',
  nombre: 'Gaseosa 500 ml',
  precio: '2500.00',
};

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
      { productoId: 'p00000000001', cantidad: 1 },
      { descripcion: 'Varios', precioUnitario: '1500.50', cantidad: 1 },
    ]);
  });

  it('cargar un pedido reemplaza lo que había, con el precio acordado', () => {
    const carrito = armar(
      { tipo: 'agregarProducto', producto: gaseosa },
      {
        tipo: 'cargarPedido',
        items: [
          {
            productoId: alfajor.id,
            descripcion: 'Alfajor triple',
            precioUnitario: '1000.00',
            cantidad: 3,
            subtotal: '3000.00',
          },
        ],
      },
      // Uno más del mismo: se suma al renglón, al precio del pedido.
      { tipo: 'agregarProducto', producto: alfajor },
    );
    expect(carrito.map((r) => [r.nombre, r.precio, r.cantidad])).toEqual([
      ['Alfajor triple', '1000.00', 4],
    ]);
    expect(totalEnCentavos(carrito)).toBe(400000);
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
