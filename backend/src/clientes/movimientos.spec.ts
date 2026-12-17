import { Prisma } from '../generated/prisma/client.js';
import {
  armarMovimientos,
  type PagoDeCuenta,
  type VentaDeCuenta,
} from './movimientos.js';

const $ = (valor: string) => new Prisma.Decimal(valor);

function venta(
  datos: Partial<VentaDeCuenta> & { id: number; fecha: string },
): VentaDeCuenta {
  return {
    idPublico: `v${String(datos.id).padStart(11, '0')}`,
    tipo: 'CREDITO',
    esSaldoInicial: false,
    total: $('1000'),
    estado: 'ACTIVA',
    items: [{ descripcion: 'Alfajor', cantidad: 1, medida: 'UNIDAD' }],
    creadoEn: new Date(datos.fecha),
    ...datos,
  };
}

function pago(
  datos: Partial<PagoDeCuenta> & { id: number; fecha: string },
): PagoDeCuenta {
  return {
    idPublico: `p${String(datos.id).padStart(11, '0')}`,
    monto: $('500'),
    medio: 'EFECTIVO',
    nota: null,
    estado: 'ACTIVA',
    creadoEn: new Date(datos.fecha),
    ...datos,
  };
}

describe('armarMovimientos', () => {
  it('ordena por fecha y acumula el saldo como en la libreta', () => {
    const movimientos = armarMovimientos(
      $('0'),
      [
        venta({
          id: 1,
          fecha: '2026-11-01T12:00:00Z',
          esSaldoInicial: true,
          total: $('12500'),
          items: [
            {
              descripcion: 'Saldo inicial (deuda de la libreta)',
              cantidad: 1,
              medida: 'UNIDAD',
            },
          ],
        }),
        venta({
          id: 2,
          fecha: '2026-11-10T12:00:00Z',
          total: $('4900'),
          items: [
            { descripcion: 'Alfajor', cantidad: 2, medida: 'UNIDAD' },
            { descripcion: 'Varios', cantidad: 1, medida: 'UNIDAD' },
          ],
        }),
      ],
      [
        pago({
          id: 1,
          fecha: '2026-11-05T12:00:00Z',
          monto: $('5000'),
          medio: 'TRANSFERENCIA',
        }),
      ],
    );

    expect(movimientos.map((m) => [m.tipo, m.saldo])).toEqual([
      ['SALDO_INICIAL', '12500.00'],
      ['PAGO', '7500.00'],
      ['VENTA_FIADA', '12400.00'],
    ]);
    expect(movimientos[1].descripcion).toBe('Pago por transferencia');
    expect(movimientos[2].descripcion).toBe('Alfajor x2, Varios');
  });

  it('las ventas al contado y lo anulado aparecen pero no mueven el saldo', () => {
    const movimientos = armarMovimientos(
      $('1000'),
      [
        venta({
          id: 1,
          fecha: '2026-11-01T12:00:00Z',
          tipo: 'CONTADO',
          total: $('800'),
        }),
        venta({
          id: 2,
          fecha: '2026-11-02T12:00:00Z',
          estado: 'ANULADA',
          total: $('3000'),
        }),
      ],
      [pago({ id: 1, fecha: '2026-11-03T12:00:00Z', estado: 'ANULADA' })],
    );

    expect(movimientos.map((m) => [m.tipo, m.estado, m.saldo])).toEqual([
      ['VENTA_CONTADO', 'ACTIVA', null],
      ['VENTA_FIADA', 'ANULADA', null],
      ['PAGO', 'ANULADA', null],
    ]);
  });

  it('parte del saldo anterior cuando se filtra por fechas', () => {
    const movimientos = armarMovimientos(
      $('20000'),
      [],
      [
        pago({
          id: 1,
          fecha: '2026-11-03T12:00:00Z',
          monto: $('5000'),
          nota: 'Resto el viernes',
        }),
      ],
    );
    expect(movimientos[0].saldo).toBe('15000.00');
    expect(movimientos[0].descripcion).toBe(
      'Pago en efectivo: Resto el viernes',
    );
  });

  it('a la misma hora, primero la venta y después el pago', () => {
    const fecha = '2026-11-03T12:00:00Z';
    const movimientos = armarMovimientos(
      $('0'),
      [venta({ id: 9, fecha, total: $('1000') })],
      [pago({ id: 1, fecha, monto: $('1000') })],
    );
    expect(movimientos.map((m) => m.saldo)).toEqual(['1000.00', '0.00']);
  });
});
