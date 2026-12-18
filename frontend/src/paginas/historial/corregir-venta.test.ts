import type { Producto, VentaDetalle } from '../../api/tipos';
import { avisosDeCorreccion, renglonesDeVenta } from './corregir-venta';

type Item = VentaDetalle['items'][number];

const alfajor: Producto = {
  id: 'p00000000001',
  nombre: 'Alfajor triple',
  medida: 'UNIDAD',
  precio: '1300.00',
  costo: null,
  stock: null,
  stockMinimo: null,
  unidadesPorCaja: null,
  activo: true,
};
const chicle: Producto = {
  id: 'p00000000002',
  nombre: 'Chicle',
  medida: 'UNIDAD',
  precio: '400.00',
  costo: null,
  stock: null,
  stockMinimo: null,
  unidadesPorCaja: null,
  activo: false,
};
const pan: Producto = {
  ...alfajor,
  id: 'p00000000003',
  nombre: 'Pan francés',
  medida: 'KILO',
  precio: '3000.00',
};
/** 740 g de cuando el pan estaba a $2.500 el kilo. */
const panVendido: Item = {
  productoId: pan.id,
  descripcion: 'Pan francés',
  medida: 'KILO',
  precioUnitario: '2500.00',
  cantidad: 740,
  subtotal: '1850.00',
};

function item(
  productoId: string | null,
  descripcion: string,
  precioUnitario: string,
  cantidad: number,
): Item {
  return {
    productoId,
    descripcion,
    medida: 'UNIDAD',
    precioUnitario,
    cantidad,
    subtotal: (Number(precioUnitario) * cantidad).toFixed(2),
  };
}

describe('renglonesDeVenta', () => {
  it('los productos con el precio de hoy y los libres con el suyo', () => {
    const renglones = renglonesDeVenta(
      [
        item('p00000000001', 'Alfajor triple', '1200.00', 2),
        item(null, 'Varios', '500.00', 1),
      ],
      [alfajor],
    );
    expect(renglones).toEqual([
      {
        clave: 'producto-p00000000001',
        tipo: 'producto',
        productoId: 'p00000000001',
        nombre: 'Alfajor triple',
        precio: '1300.00',
        cantidad: 2,
      },
      {
        clave: 'libre-original-1',
        tipo: 'libre',
        nombre: 'Varios',
        precio: '500.00',
        cantidad: 1,
      },
    ]);
  });

  it('junta en un renglón el mismo producto repetido', () => {
    const renglones = renglonesDeVenta(
      [
        item('p00000000001', 'Alfajor triple', '1200.00', 2),
        item('p00000000001', 'Alfajor triple', '1200.00', 1),
      ],
      [alfajor],
    );
    expect(renglones).toHaveLength(1);
    expect(renglones[0]).toMatchObject({ cantidad: 3 });
  });

  it('lo que se pesó conserva su peso y lo que se cobró, sin juntarse', () => {
    const renglones = renglonesDeVenta([panVendido, panVendido], [pan]);
    expect(renglones).toHaveLength(2);
    expect(renglones[0]).toEqual({
      clave: 'peso-original-0',
      tipo: 'peso',
      productoId: pan.id,
      nombre: 'Pan francés',
      medida: 'KILO',
      precio: '2500.00',
      pesada: { importe: '1850.00', gramos: 740, segun: 'ambos' },
    });
    // Aunque el kilo haya aumentado, no hay nada que avisar.
    expect(avisosDeCorreccion(renglones, [pan], [panVendido])).toEqual([]);
  });

  it('si el producto pasó a venderse de otra forma, avisa', () => {
    const porUnidad = item(pan.id, 'Pan francés', '500.00', 3);
    const renglones = renglonesDeVenta([porUnidad], [pan]);
    // No muestra 3 panes al precio del kilo.
    expect(renglones[0]).toMatchObject({ tipo: 'producto', precio: '500.00' });
    expect(avisosDeCorreccion(renglones, [pan], [porUnidad])).toEqual([
      'Pan francés ahora se vende por peso: quitalo y volvé a agregarlo.',
    ]);
    const ahoraPorUnidad: Producto = { ...pan, medida: 'UNIDAD' };
    expect(
      avisosDeCorreccion(
        renglonesDeVenta([panVendido], [ahoraPorUnidad]),
        [ahoraPorUnidad],
        [panVendido],
      ),
    ).toEqual([
      'Pan francés ahora se vende por unidad: quitalo y volvé a agregarlo.',
    ]);
  });
});

describe('avisosDeCorreccion', () => {
  const original = [
    item('p00000000001', 'Alfajor triple', '1200.00', 2),
    item('p00000000002', 'Chicle', '400.00', 1),
  ];

  it('avisa si un precio cambió o si un producto está dado de baja', () => {
    const renglones = renglonesDeVenta(original, [alfajor, chicle]);
    expect(avisosDeCorreccion(renglones, [alfajor, chicle], original)).toEqual([
      'Alfajor triple cambió de precio: era $1.200 y hoy es $1.300. La corrección usa el de hoy.',
      'Chicle está dado de baja: quitalo o agregalo como renglón libre.',
    ]);
  });

  it('si se quita el producto dado de baja, deja de avisar', () => {
    const renglones = renglonesDeVenta(original, [alfajor, chicle]).filter(
      (r) => r.clave !== 'producto-p00000000002',
    );
    expect(
      avisosDeCorreccion(renglones, [alfajor, chicle], original),
    ).toHaveLength(1);
  });

  it('sin cambios de precio, no hay avisos', () => {
    const mismoPrecio = { ...alfajor, precio: '1200.00' };
    const renglones = renglonesDeVenta([original[0]], [mismoPrecio]);
    expect(avisosDeCorreccion(renglones, [mismoPrecio], original)).toEqual([]);
  });
});
