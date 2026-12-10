import { agruparPorProducto } from './movimientos-stock.js';

describe('agruparPorProducto', () => {
  it('suma el mismo producto de varios renglones y deja afuera los libres', () => {
    expect(
      agruparPorProducto([
        { productoId: 7, cantidad: 2 },
        { productoId: null, cantidad: 5 },
        { productoId: 7, cantidad: 1 },
        { productoId: 3, cantidad: 4 },
      ]),
    ).toEqual([
      { productoId: 3, cantidad: 4 },
      { productoId: 7, cantidad: 3 },
    ]);
  });

  it('los ordena por id: dos ventas toman los productos en el mismo orden', () => {
    const orden = (ids: number[]) =>
      agruparPorProducto(
        ids.map((productoId) => ({ productoId, cantidad: 1 })),
      ).map((p) => p.productoId);
    expect(orden([9, 2, 5])).toEqual([2, 5, 9]);
    expect(orden([5, 9, 2])).toEqual([2, 5, 9]);
  });

  it('una venta sin productos de la lista no mueve nada', () => {
    expect(agruparPorProducto([{ productoId: null, cantidad: 1 }])).toEqual([]);
  });
});
