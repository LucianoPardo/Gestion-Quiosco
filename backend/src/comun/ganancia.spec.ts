import { Prisma } from '../generated/prisma/client.js';
import { gananciaDeRenglones } from './ganancia.js';

const $ = (valor: string) => new Prisma.Decimal(valor);

describe('gananciaDeRenglones (precio de venta − costo)', () => {
  it('suma (precio − costo) × cantidad de cada renglón', () => {
    const { total, renglonesSinCosto } = gananciaDeRenglones([
      { precioUnitario: $('1200'), costoUnitario: $('800'), cantidad: 2 },
      {
        precioUnitario: $('1500.50'),
        costoUnitario: $('1000.25'),
        cantidad: 1,
      },
    ]);
    expect(total.toFixed(2)).toBe('1300.25');
    expect(renglonesSinCosto).toBe(0);
  });

  it('los renglones sin costo no suman: se cuentan aparte', () => {
    const { total, renglonesSinCosto } = gananciaDeRenglones([
      { precioUnitario: $('1200'), costoUnitario: $('800'), cantidad: 1 },
      { precioUnitario: $('2500'), costoUnitario: null, cantidad: 1 },
    ]);
    expect(total.toFixed(2)).toBe('400.00');
    expect(renglonesSinCosto).toBe(1);
  });

  it('si se vende por debajo del costo, la ganancia es negativa', () => {
    const { total } = gananciaDeRenglones([
      { precioUnitario: $('500'), costoUnitario: $('700'), cantidad: 3 },
    ]);
    expect(total.toFixed(2)).toBe('-600.00');
  });

  it('sin renglones, cero', () => {
    expect(gananciaDeRenglones([]).total.toFixed(2)).toBe('0.00');
  });
});
