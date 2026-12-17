import { Prisma } from '../generated/prisma/client.js';
import { gananciaDeRenglones } from './ganancia.js';

const $ = (valor: string) => new Prisma.Decimal(valor);

describe('gananciaDeRenglones (precio de venta − costo)', () => {
  it('suma lo cobrado menos lo que costó cada renglón', () => {
    const { total, renglonesSinCosto } = gananciaDeRenglones([
      {
        subtotal: $('2400'),
        costoUnitario: $('800'),
        medida: 'UNIDAD',
        cantidad: 2,
      },
      {
        subtotal: $('1500.50'),
        costoUnitario: $('1000.25'),
        medida: 'UNIDAD',
        cantidad: 1,
      },
    ]);
    expect(total.toFixed(2)).toBe('1300.25');
    expect(renglonesSinCosto).toBe(0);
  });

  it('los renglones sin costo no suman: se cuentan aparte', () => {
    const { total, renglonesSinCosto } = gananciaDeRenglones([
      {
        subtotal: $('1200'),
        costoUnitario: $('800'),
        medida: 'UNIDAD',
        cantidad: 1,
      },
      {
        subtotal: $('2500'),
        costoUnitario: null,
        medida: 'UNIDAD',
        cantidad: 1,
      },
    ]);
    expect(total.toFixed(2)).toBe('400.00');
    expect(renglonesSinCosto).toBe(1);
  });

  it('si se vende por debajo del costo, la ganancia es negativa', () => {
    const { total } = gananciaDeRenglones([
      {
        subtotal: $('1500'),
        costoUnitario: $('700'),
        medida: 'UNIDAD',
        cantidad: 3,
      },
    ]);
    expect(total.toFixed(2)).toBe('-600.00');
  });

  it('por peso: lo que marcó la balanza menos el costo de esos gramos', () => {
    // 740 g de pan que cuesta $1.500 el kilo ($1.110), cobrados $1.850.
    const { total } = gananciaDeRenglones([
      {
        subtotal: $('1850'),
        costoUnitario: $('1500'),
        medida: 'KILO',
        cantidad: 740,
      },
    ]);
    expect(total.toFixed(2)).toBe('740.00');
  });

  it('sin renglones, cero', () => {
    expect(gananciaDeRenglones([]).total.toFixed(2)).toBe('0.00');
  });
});
