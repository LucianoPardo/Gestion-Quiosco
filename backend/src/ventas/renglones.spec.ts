import { Prisma } from '../generated/prisma/client.js';
import { calcularTotales } from './renglones.js';

const $ = (valor: string) => new Prisma.Decimal(valor);

describe('calcularTotales', () => {
  it('calcula cada subtotal y el total', () => {
    const { renglones, total } = calcularTotales([
      {
        productoId: 1,
        descripcion: 'Alfajor triple',
        precioUnitario: $('1200.00'),
        cantidad: 2,
      },
      {
        productoId: null,
        descripcion: 'Varios',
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
        precioUnitario: $('0.10'),
        cantidad: 3,
      },
    ]);
    expect(total.toFixed(2)).toBe('0.30');
    expect(total.equals($('0.3'))).toBe(true);
  });
});
