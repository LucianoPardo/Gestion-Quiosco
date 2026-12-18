import { Prisma } from '../generated/prisma/client.js';
import { pesarRenglones, type RenglonParaPesar } from './renglones-pedido.js';

const $ = (valor: number) => new Prisma.Decimal(valor);

const gaseosa: RenglonParaPesar = {
  id: 1,
  codigo: 'gaseosa00001',
  descripcion: 'Gaseosa',
  medida: 'UNIDAD',
  precioUnitario: $(2500),
  subtotal: $(5000),
};
/** "Medio kilo de queso": el importe de ahora es aproximado. */
const queso: RenglonParaPesar = {
  id: 2,
  codigo: 'queso0000002',
  descripcion: 'Queso',
  medida: 'KILO',
  precioUnitario: $(11000),
  subtotal: $(5500),
};
/** "5 bollitos": sin importe. */
const pan: RenglonParaPesar = {
  id: 3,
  codigo: 'pan000000003',
  descripcion: 'Pan',
  medida: 'CIEN_GRAMOS',
  precioUnitario: $(2800),
  subtotal: null,
};

const pesar = (...args: Parameters<typeof pesarRenglones>) => {
  const { pesados, total } = pesarRenglones(...args);
  return {
    pesados: pesados.map((p) => [p.id, p.gramosPesados, p.subtotal.toFixed(2)]),
    total: total.toFixed(2),
  };
};

describe('pesarRenglones', () => {
  it('con el importe de la balanza o con los gramos, y el total confirmado', () => {
    expect(
      pesar(
        [gaseosa, queso, pan],
        [
          { productoId: pan.codigo, importe: '1150.00' },
          { productoId: queso.codigo, gramos: 520 },
        ],
      ),
    ).toEqual({
      pesados: [
        [2, 520, '5720.00'],
        // $1.150 a $2.800 el kilo son 411 g; se cobra lo que marcó.
        [3, 411, '1150.00'],
      ],
      total: '11870.00',
    });
  });

  it('sin nada por peso no hay nada que pesar', () => {
    expect(pesar([gaseosa], [])).toEqual({ pesados: [], total: '5000.00' });
  });

  it('tienen que estar todos', () => {
    expect(() =>
      pesar([queso, pan], [{ productoId: pan.codigo, gramos: 400 }]),
    ).toThrow('Falta pesar "Queso"');
  });

  it('no se pesa lo que va por unidad, ni algo que no está', () => {
    expect(() =>
      pesar([gaseosa], [{ productoId: gaseosa.codigo, gramos: 400 }]),
    ).toThrow('"Gaseosa" no se vende por peso');
    expect(() =>
      pesar([gaseosa], [{ productoId: 'otro00000009', gramos: 400 }]),
    ).toThrow('no está en el pedido');
  });

  it('avisa si al importe le sobra un cero', () => {
    expect(() =>
      pesar([pan], [{ productoId: pan.codigo, importe: '1150000.00' }]),
    ).toThrow('revisá el importe');
  });
});
