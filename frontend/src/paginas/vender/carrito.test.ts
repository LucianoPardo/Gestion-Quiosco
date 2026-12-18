import {
  aItemsDeVenta,
  carritoReducer,
  cuantosProductos,
  pesadaPorGramos,
  pesadaPorImporte,
  sinPesar,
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

const pan = {
  id: 'p00000000003',
  nombre: 'Pan francés',
  medida: 'KILO' as const,
  precio: '2500.00',
};

/** Las cantidades de lo que va por unidad. */
const cantidades = (renglones: Renglon[]) =>
  renglones.map((r) => (r.tipo === 'peso' ? null : r.cantidad));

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
    expect(carrito.map((r) => r.nombre)).toEqual([
      'Alfajor triple',
      'Gaseosa 500 ml',
    ]);
    expect(cantidades(carrito)).toEqual([2, 1]);
    expect(totalEnCentavos(carrito)).toBe(490000);
  });

  it('la cantidad queda entre 1 y 999', () => {
    const carrito = armar({ tipo: 'agregarProducto', producto: alfajor });
    const clave = carrito[0].clave;
    const cambiarA = (cantidad: number) =>
      cantidades(
        carritoReducer(carrito, { tipo: 'cambiarCantidad', clave, cantidad }),
      );
    expect(cambiarA(0)).toEqual([1]);
    expect(cambiarA(5000)).toEqual([999]);
    expect(cambiarA(3)).toEqual([3]);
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
            medida: 'UNIDAD',
            precioUnitario: '1000.00',
            cantidad: 3,
            piezas: null,
            pesado: null,
            subtotal: '3000.00',
            quedan: null,
            precioDeHoy: '1200.00',
          },
        ],
      },
      // Uno más del mismo: se suma al renglón, al precio del pedido.
      { tipo: 'agregarProducto', producto: alfajor },
    );
    expect(carrito.map((r) => [r.nombre, r.precio])).toEqual([
      ['Alfajor triple', '1000.00'],
    ]);
    expect(cantidades(carrito)).toEqual([4]);
    expect(totalEnCentavos(carrito)).toBe(400000);
  });

  it('de un pedido, lo ya pesado llega pesado y lo demás queda por pesar', () => {
    const deUnPedido = {
      productoId: pan.id,
      descripcion: 'Pan',
      medida: 'KILO' as const,
      precioUnitario: '2000.00',
      cantidad: null,
      piezas: 5,
      quedan: null,
      precioDeHoy: '2500.00',
    };
    const carrito = armar({
      tipo: 'cargarPedido',
      items: [
        { ...deUnPedido, pesado: 480, subtotal: '950.00' },
        {
          ...deUnPedido,
          productoId: 'p00000000009',
          descripcion: 'Facturas',
          pesado: null,
          subtotal: null,
        },
      ],
    });
    expect(sinPesar(carrito)?.nombre).toBe('Facturas');
    // Lo que falta pesar todavía no suma, ni se puede mandar.
    expect(totalEnCentavos(carrito)).toBe(95000);
    expect(() => aItemsDeVenta(carrito)).toThrow('Falta pesar Facturas');

    const pesado = carritoReducer(carrito, {
      tipo: 'cambiarPesada',
      clave: carrito[1].clave,
      pesada: pesadaPorGramos(300, carrito[1].precio),
    });
    expect(sinPesar(pesado)).toBeUndefined();
    expect(aItemsDeVenta(pesado)).toEqual([
      // Tal cual se pesó al prepararlo.
      { productoId: pan.id, importe: '950.00', gramos: 480 },
      { productoId: 'p00000000009', gramos: 300 },
    ]);
    // Al precio que vio al pedir, no al de hoy.
    expect(totalEnCentavos(pesado)).toBe(95000 + 60000);
  });

  it('cada pesada es un renglón aparte, y suma lo que marcó la balanza', () => {
    const carrito = armar(
      {
        tipo: 'agregarPesada',
        producto: pan,
        pesada: pesadaPorImporte('1850.00', pan.precio),
      },
      {
        tipo: 'agregarPesada',
        producto: pan,
        pesada: pesadaPorGramos(300, pan.precio),
      },
      { tipo: 'agregarProducto', producto: alfajor },
      { tipo: 'agregarProducto', producto: alfajor },
    );
    expect(carrito).toHaveLength(3);
    expect(new Set(carrito.map((r) => r.clave)).size).toBe(3);
    // $1.850 + $750 + 2 × $1.200.
    expect(totalEnCentavos(carrito)).toBe(500000);
    // Una bolsa de pan cuenta como uno, no como 740.
    expect(cuantosProductos(carrito)).toBe(4);
    // A la API va lo que se escribió; el resto lo calcula ella.
    expect(aItemsDeVenta(carrito)).toEqual([
      { productoId: pan.id, importe: '1850.00' },
      { productoId: pan.id, gramos: 300 },
      { productoId: alfajor.id, cantidad: 2 },
    ]);
  });

  it('una pesada se puede volver a cargar', () => {
    const carrito = armar({
      tipo: 'agregarPesada',
      producto: pan,
      pesada: pesadaPorImporte('1850.00', pan.precio),
    });
    const corregido = carritoReducer(carrito, {
      tipo: 'cambiarPesada',
      clave: carrito[0].clave,
      pesada: pesadaPorImporte('1000.00', pan.precio),
    });
    expect(corregido).toEqual([
      {
        ...carrito[0],
        pesada: { importe: '1000.00', gramos: 400, segun: 'importe' },
      },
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
