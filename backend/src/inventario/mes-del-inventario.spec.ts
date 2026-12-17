import { Prisma } from '../generated/prisma/client.js';
import {
  armarMesDelInventario,
  valorDeLoQueSalio,
  type DatosDelMes,
} from './mes-del-inventario.js';

const $ = (valor: string | number) => new Prisma.Decimal(valor);

const ALFAJOR = { idPublico: 'alfajor00001', nombre: 'Alfajor' };
const YERBA = { idPublico: 'yerba0000002', nombre: 'Yerba' };
const CHICLE = { idPublico: 'chicle000003', nombre: 'Chicle' };

describe('valorDeLoQueSalio', () => {
  it('cada unidad al costo de su tanda; lo que no salió de una tanda, al del producto', () => {
    // 2 de una tanda de $500, 1 de una tanda sin costo y 2 sin tanda
    // (el stock quedó en negativo); el producto cuesta $700.
    expect(
      valorDeLoQueSalio(
        5,
        [
          { cantidad: 2, costoUnitario: $(500) },
          { cantidad: 1, costoUnitario: null },
        ],
        $(700),
      ).toFixed(2),
    ).toBe('3100.00');
  });

  it('sin ningún costo conocido no suma', () => {
    expect(
      valorDeLoQueSalio(
        3,
        [{ cantidad: 3, costoUnitario: null }],
        null,
      ).toFixed(2),
    ).toBe('0.00');
  });
});

describe('armarMesDelInventario', () => {
  const datos: DatosDelMes = {
    mes: '2026-12',
    compras: [
      {
        total: $(10000),
        items: [
          { productoId: 1, producto: ALFAJOR, unidades: 12, subtotal: $(8400) },
          { productoId: 3, producto: CHICLE, unidades: 50, subtotal: $(1600) },
        ],
      },
      {
        total: $(3000),
        items: [
          { productoId: 2, producto: YERBA, unidades: 6, subtotal: $(3000) },
        ],
      },
    ],
    ventas: [
      {
        total: $(2400),
        items: [
          {
            productoId: 1,
            producto: ALFAJOR,
            cantidad: 2,
            subtotal: $(2400),
            medida: 'UNIDAD',
            costoUnitario: $(700),
          },
        ],
      },
      {
        total: $(1500),
        items: [
          // Un renglón libre (sin producto ni costo).
          {
            productoId: null,
            producto: null,
            cantidad: 1,
            subtotal: $(500),
            medida: 'UNIDAD',
            costoUnitario: null,
          },
          {
            productoId: 2,
            producto: YERBA,
            cantidad: 1,
            subtotal: $(1000),
            medida: 'UNIDAD',
            costoUnitario: null,
          },
        ],
      },
    ],
    ajustes: [
      {
        productoId: 1,
        producto: { ...ALFAJOR, costo: $(700) },
        tipo: 'ROTURA',
        cantidad: -2,
        consumos: [{ cantidad: 2, costoUnitario: $(500) }],
      },
      {
        productoId: 2,
        producto: { ...YERBA, costo: $(800) },
        tipo: 'VENCIDO',
        cantidad: -1,
        consumos: [],
      },
      {
        productoId: 1,
        producto: { ...ALFAJOR, costo: $(700) },
        tipo: 'CONTEO',
        cantidad: -1,
        consumos: [{ cantidad: 1, costoUnitario: $(700) }],
      },
      // Un conteo que encontró 3 de más.
      {
        productoId: 3,
        producto: { ...CHICLE, costo: $(200) },
        tipo: 'CONTEO',
        cantidad: 3,
        consumos: [],
      },
    ],
  };
  const mes = armarMesDelInventario(datos);

  it('compraste contra vendiste, en total', () => {
    expect(mes.compras).toEqual({ total: '13000.00', cantidad: 2 });
    expect(mes.ventas).toEqual({ total: '3900.00', cantidad: 2 });
    // Solo los renglones con costo: 2 alfajores a $700.
    expect(mes.costoDeLoVendido).toBe('1400.00');
    expect(mes.ganancia).toBe('1000.00');
    expect(mes.renglonesSinCosto).toBe(2);
  });

  it('las pérdidas, por motivo y al costo de la tanda', () => {
    expect(mes.perdidas).toEqual({
      total: '2500.00',
      porMotivo: [
        { motivo: 'ROTURA', unidades: 2, importe: '1000.00' },
        { motivo: 'VENCIDO', unidades: 1, importe: '800.00' },
        { motivo: 'CONTEO', unidades: 1, importe: '700.00' },
      ],
    });
    expect(mes.sobrante).toEqual({ unidades: 3, importe: '600.00' });
  });

  it('cada producto: lo comprado, lo vendido y lo perdido, el que más vendió primero', () => {
    expect(mes.productos).toEqual([
      {
        id: 'alfajor00001',
        nombre: 'Alfajor',
        medida: 'UNIDAD',
        compradas: 12,
        comprado: '8400.00',
        vendidas: 2,
        vendido: '2400.00',
        costoDeLoVendido: '1400.00',
        ganancia: '1000.00',
        sinCosto: false,
        perdidas: 3,
        importePerdido: '1700.00',
      },
      {
        id: 'yerba0000002',
        nombre: 'Yerba',
        medida: 'UNIDAD',
        compradas: 6,
        comprado: '3000.00',
        vendidas: 1,
        vendido: '1000.00',
        costoDeLoVendido: '0.00',
        ganancia: '0.00',
        sinCosto: true,
        perdidas: 1,
        importePerdido: '800.00',
      },
      {
        id: 'chicle000003',
        nombre: 'Chicle',
        medida: 'UNIDAD',
        compradas: 50,
        comprado: '1600.00',
        vendidas: 0,
        vendido: '0.00',
        costoDeLoVendido: '0.00',
        ganancia: '0.00',
        sinCosto: false,
        perdidas: 0,
        importePerdido: '0.00',
      },
    ]);
  });

  it('un mes sin movimientos da todo en cero', () => {
    expect(
      armarMesDelInventario({
        mes: '2026-11',
        compras: [],
        ventas: [],
        ajustes: [],
      }),
    ).toEqual({
      mes: '2026-11',
      compras: { total: '0.00', cantidad: 0 },
      ventas: { total: '0.00', cantidad: 0 },
      costoDeLoVendido: '0.00',
      ganancia: '0.00',
      renglonesSinCosto: 0,
      perdidas: { total: '0.00', porMotivo: [] },
      sobrante: { unidades: 0, importe: '0.00' },
      productos: [],
    });
  });
});

describe('armarMesDelInventario, con productos por peso', () => {
  const PAN = { idPublico: 'pan000000004', nombre: 'Pan' };

  it('el costo y la ganancia salen de los gramos y de lo cobrado', () => {
    const mes = armarMesDelInventario({
      mes: '2026-12',
      compras: [],
      ajustes: [],
      ventas: [
        {
          total: $(2350),
          items: [
            {
              productoId: 4,
              producto: PAN,
              medida: 'KILO',
              cantidad: 740,
              subtotal: $(1850),
              costoUnitario: $(1500),
            },
            // Vendido antes, cuando iba por unidad: un renglón aparte.
            {
              productoId: 4,
              producto: PAN,
              medida: 'UNIDAD',
              cantidad: 1,
              subtotal: $(500),
              costoUnitario: $(300),
            },
          ],
        },
      ],
    });
    expect(mes.costoDeLoVendido).toBe('1410.00');
    expect(mes.ganancia).toBe('940.00');
    expect(
      mes.productos.map((p) => [p.medida, p.vendidas, p.vendido, p.ganancia]),
    ).toEqual([
      ['KILO', 740, '1850.00', '740.00'],
      ['UNIDAD', 1, '500.00', '200.00'],
    ]);
  });
});
