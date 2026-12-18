import { Prisma } from '../generated/prisma/client.js';
import { calcularTotales, describirRenglones } from './renglones.js';

const $ = (valor: string) => new Prisma.Decimal(valor);

describe('calcularTotales', () => {
  it('calcula cada subtotal y el total', () => {
    const { renglones, total } = calcularTotales([
      {
        productoId: 1,
        descripcion: 'Alfajor triple',
        medida: 'UNIDAD',
        precioUnitario: $('1200.00'),
        cantidad: 2,
      },
      {
        productoId: null,
        descripcion: 'Varios',
        medida: 'UNIDAD',
        precioUnitario: $('1500.50'),
        cantidad: 1,
      },
    ]);
    expect(renglones.map((r) => r.subtotal.toFixed(2))).toEqual([
      '2400.00',
      '1500.50',
    ]);
    expect(total.toFixed(2)).toBe('3900.50');
  });

  it('no pierde centavos (0.10 x 3 da 0.30 exacto)', () => {
    const { total } = calcularTotales([
      {
        productoId: null,
        descripcion: 'Caramelo',
        medida: 'UNIDAD',
        precioUnitario: $('0.10'),
        cantidad: 3,
      },
    ]);
    expect(total.toFixed(2)).toBe('0.30');
    expect(total.equals($('0.3'))).toBe(true);
  });

  it('por peso: vale el importe de la balanza; sin él, precio × gramos', () => {
    const pan = {
      productoId: 1,
      descripcion: 'Pan',
      medida: 'KILO' as const,
      precioUnitario: $('2500'),
    };
    const { renglones, total } = calcularTotales([
      // La balanza marcó $1.847 y se cobró $1.850.
      { ...pan, cantidad: 740, subtotal: $('1850') },
      { ...pan, cantidad: 333 },
    ]);
    expect(renglones.map((r) => r.subtotal.toFixed(2))).toEqual([
      '1850.00',
      // 832,50 justo.
      '832.50',
    ]);
    expect(total.toFixed(2)).toBe('2682.50');
  });

  it('lo que sale por peso se redondea a centavos', () => {
    const { total } = calcularTotales([
      {
        productoId: 1,
        descripcion: 'Queso',
        medida: 'CIEN_GRAMOS',
        precioUnitario: $('9999.99'),
        cantidad: 333,
      },
    ]);
    // 3329,99667 → 3330,00.
    expect(total.toFixed(2)).toBe('3330.00');
    expect(total.decimalPlaces()).toBeLessThanOrEqual(2);
  });
});

describe('describirRenglones', () => {
  it('cantidades por unidad y peso en gramos o kilos', () => {
    expect(
      describirRenglones([
        { descripcion: 'Alfajor', cantidad: 2, medida: 'UNIDAD' },
        { descripcion: 'Pan', cantidad: 740, medida: 'KILO' },
        { descripcion: 'Jamón', cantidad: 1250, medida: 'CIEN_GRAMOS' },
        { descripcion: 'Varios', cantidad: 1, medida: 'UNIDAD' },
      ]),
    ).toBe('Alfajor x2, Pan 740 g, Jamón 1,25 kg, Varios');
  });
});
