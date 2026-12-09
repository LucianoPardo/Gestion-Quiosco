import type { CuentaCorriente, MovimientoCuenta } from '../../api/tipos';
import { armarLibreta, ultimasCompras } from './armar-libreta';

const credito: CuentaCorriente['credito'] = {
  habilitado: true,
  limiteMonto: null,
  plazo: null,
  saldo: '0.00',
  disponible: null,
  puedeFiar: true,
  motivo: null,
  fijadoEn: null,
};

function movimiento(
  tipo: MovimientoCuenta['tipo'],
  id: number,
  importe: string,
  saldo: string | null,
  estado: MovimientoCuenta['estado'] = 'ACTIVA',
): MovimientoCuenta {
  return {
    tipo,
    id: `m${String(id).padStart(11, '0')}`,
    fecha: `2026-11-${String(10 + id).padStart(2, '0')}T15:00:00.000Z`,
    descripcion: tipo === 'PAGO' ? 'Pago en efectivo' : 'Alfajor triple x2',
    importe,
    estado,
    saldo,
  };
}

function cuenta(
  movimientos: MovimientoCuenta[],
  extra: Partial<CuentaCorriente> = {},
): CuentaCorriente {
  return {
    cliente: { id: 'c00000000001', nombre: 'Carlos Ruiz', activo: true },
    saldo: '0.00',
    credito,
    desde: null,
    hasta: null,
    saldoAnterior: '0.00',
    movimientos,
    ...extra,
  };
}

describe('armarLibreta', () => {
  it('pone cada movimiento en su columna, con el saldo después', () => {
    const libreta = armarLibreta(
      cuenta([
        movimiento('SALDO_INICIAL', 1, '10000.00', '10000.00'),
        movimiento('VENTA_FIADA', 2, '2400.00', '12400.00'),
        movimiento('VENTA_CONTADO', 3, '1200.00', null),
        movimiento('PAGO', 4, '5000.00', '7400.00'),
      ]),
    );
    expect(
      libreta.map(({ compro, pago, saldo, etiqueta }) => ({
        compro,
        pago,
        saldo,
        etiqueta,
      })),
    ).toEqual([
      { compro: '10000.00', pago: null, saldo: '10000.00', etiqueta: null },
      { compro: '2400.00', pago: null, saldo: '12400.00', etiqueta: null },
      // Al contado: se ve la compra, pero el saldo no cambia.
      { compro: '1200.00', pago: null, saldo: null, etiqueta: 'Contado' },
      { compro: null, pago: '5000.00', saldo: '7400.00', etiqueta: null },
    ]);
  });

  it('lo anulado queda a la vista, marcado y sin saldo', () => {
    const [venta, pago] = armarLibreta(
      cuenta([
        movimiento('VENTA_FIADA', 1, '2400.00', null, 'ANULADA'),
        movimiento('PAGO', 2, '500.00', null, 'ANULADA'),
      ]),
    );
    expect(venta).toMatchObject({ anulado: true, etiqueta: 'Anulada' });
    expect(pago).toMatchObject({ anulado: true, etiqueta: 'Anulado' });
  });

  it('con filtro de fechas, empieza con lo que debía antes', () => {
    const [primero, segundo] = armarLibreta(
      cuenta([movimiento('PAGO', 5, '1000.00', '4000.00')], {
        desde: '2026-11-15',
        saldoAnterior: '5000.00',
      }),
    );
    expect(primero).toMatchObject({
      fecha: null,
      detalle: 'Saldo anterior al 15/11/2026',
      saldo: '5000.00',
    });
    expect(segundo.clave).toBe('pago-m00000000005');
  });

  it('las claves no se repiten entre ventas y pagos con el mismo id', () => {
    const libreta = armarLibreta(
      cuenta([
        movimiento('VENTA_FIADA', 7, '100.00', '100.00'),
        movimiento('PAGO', 7, '100.00', '0.00'),
      ]),
    );
    expect(new Set(libreta.map((r) => r.clave)).size).toBe(2);
  });

  it('las compras llevan el id de su venta (para ver el detalle); los pagos no', () => {
    const [venta, pago] = armarLibreta(
      cuenta([
        movimiento('VENTA_FIADA', 7, '100.00', '100.00'),
        movimiento('PAGO', 8, '100.00', '0.00'),
      ]),
    );
    expect(venta.ventaId).toBe('m00000000007');
    expect(pago.ventaId).toBeNull();
  });
});

describe('ultimasCompras', () => {
  it('solo compras, de la más nueva a la más vieja', () => {
    const compras = ultimasCompras(
      cuenta([
        movimiento('SALDO_INICIAL', 1, '10000.00', '10000.00'),
        movimiento('VENTA_FIADA', 2, '2400.00', '12400.00'),
        movimiento('PAGO', 3, '5000.00', '7400.00'),
        movimiento('VENTA_CONTADO', 4, '1200.00', null),
        movimiento('VENTA_FIADA', 5, '800.00', '8200.00'),
      ]),
      2,
    );
    expect(compras.map((c) => c.id)).toEqual(['m00000000005', 'm00000000004']);
  });
});
