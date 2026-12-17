import { Prisma } from '../generated/prisma/client.js';
import {
  armarResumenDelMes,
  diasDelMes,
  mesSiguiente,
  type VentaParaResumen,
} from './resumen-del-mes.js';

const $ = (valor: string) => new Prisma.Decimal(valor);

/** Una venta a las 12 del mediodía (hora argentina) de ese día. */
function venta(
  dia: string,
  tipo: 'CONTADO' | 'CREDITO',
  items: Array<[number | null, string, number, string, string | null]>,
  cliente: { idPublico: string; nombre: string } | null = null,
): VentaParaResumen {
  const renglones = items.map(
    ([productoId, descripcion, cantidad, precio, costo]) => ({
      productoId,
      descripcion,
      medida: 'UNIDAD' as const,
      cantidad,
      costoUnitario: costo === null ? null : $(costo),
      subtotal: $(precio).times(cantidad),
    }),
  );
  return {
    creadoEn: new Date(`${dia}T12:00:00-03:00`),
    tipo,
    total: renglones.reduce((s, r) => s.plus(r.subtotal), $('0')),
    cliente,
    items: renglones,
  };
}

const ANA = { idPublico: 'aaaaaaaaaaaa', nombre: 'Ana' };
const BETO = { idPublico: 'bbbbbbbbbbbb', nombre: 'Beto' };

describe('armarResumenDelMes', () => {
  const ventas = [
    venta('2026-12-01', 'CONTADO', [[1, 'Alfajor', 2, '1200', '800']]),
    venta('2026-12-01', 'CREDITO', [[2, 'Gaseosa', 1, '1500', '1000']], ANA),
    venta(
      '2026-12-03',
      'CREDITO',
      [
        [1, 'Alfajor', 5, '1200', '800'],
        [null, 'Varios', 1, '300', null],
      ],
      BETO,
    ),
  ];
  const resumen = armarResumenDelMes('2026-12', '2026-12-03', ventas, [
    { monto: $('2000') },
  ]);

  it('suma lo vendido, separado en contado y fiado, y lo cobrado', () => {
    expect(resumen).toMatchObject({
      vendido: '10200.00',
      cantidadVentas: 3,
      contado: '2400.00',
      fiado: '7800.00',
      cobrado: '2000.00',
      cantidadCobros: 1,
    });
  });

  it('la ganancia es precio − costo; los renglones sin costo se cuentan aparte', () => {
    // 2×400 + 1×500 + 5×400 = 3300; "Varios" no tiene costo.
    expect(resumen.ganancia).toEqual({
      total: '3300.00',
      renglonesSinCosto: 1,
    });
  });

  it('un renglón por día hasta hoy, también los días sin ventas', () => {
    expect(resumen.porDia).toEqual([
      {
        dia: '2026-12-01',
        total: '3900.00',
        contado: '2400.00',
        fiado: '1500.00',
        cantidad: 2,
      },
      {
        dia: '2026-12-02',
        total: '0.00',
        contado: '0.00',
        fiado: '0.00',
        cantidad: 0,
      },
      {
        dia: '2026-12-03',
        total: '6300.00',
        contado: '0.00',
        fiado: '6300.00',
        cantidad: 1,
      },
    ]);
  });

  it('los productos más vendidos, por unidades, sin los renglones libres', () => {
    expect(resumen.productos).toEqual([
      {
        nombre: 'Alfajor',
        medida: 'UNIDAD',
        cantidad: 7,
        importe: '8400.00',
      },
      {
        nombre: 'Gaseosa',
        medida: 'UNIDAD',
        cantidad: 1,
        importe: '1500.00',
      },
    ]);
  });

  it('lo que va por peso suma gramos, y en el puesto cada pesada cuenta una', () => {
    const pan = (cantidad: number, subtotal: string) => ({
      productoId: 9,
      descripcion: 'Pan',
      medida: 'KILO' as const,
      cantidad,
      costoUnitario: $('1500'),
      subtotal: $(subtotal),
    });
    const conPan = armarResumenDelMes(
      '2026-12',
      '2026-12-03',
      [
        ...ventas,
        {
          ...ventas[0],
          total: $('3600'),
          items: [pan(740, '1850'), pan(700, '1750')],
        },
        // Del mismo pan, cuando todavía se vendía por unidad.
        {
          ...ventas[0],
          total: $('500'),
          items: [
            {
              ...pan(1, '500'),
              medida: 'UNIDAD' as const,
              costoUnitario: $('300'),
            },
          ],
        },
      ],
      [],
    );
    expect(
      conPan.productos.map((p) => [p.nombre, p.medida, p.cantidad, p.importe]),
    ).toEqual([
      ['Alfajor', 'UNIDAD', 7, '8400.00'],
      // Dos pesadas: más que una gaseosa, menos que 7 alfajores.
      ['Pan', 'KILO', 1440, '3600.00'],
      ['Gaseosa', 'UNIDAD', 1, '1500.00'],
      ['Pan', 'UNIDAD', 1, '500.00'],
    ]);
    // 3300 de antes + (1850 − 1110) + (1750 − 1050) + (500 − 300).
    expect(conPan.ganancia.total).toBe('4940.00');
  });

  it('los clientes que más compraron, por importe (sin consumidor final)', () => {
    expect(resumen.clientes).toEqual([
      {
        id: BETO.idPublico,
        nombre: 'Beto',
        importe: '6300.00',
        compras: 1,
      },
      {
        id: ANA.idPublico,
        nombre: 'Ana',
        importe: '1500.00',
        compras: 1,
      },
    ]);
  });

  it('un mes pasado muestra todos sus días; uno futuro, ninguno', () => {
    expect(
      armarResumenDelMes('2026-11', '2026-12-03', [], []).porDia,
    ).toHaveLength(30);
    expect(
      armarResumenDelMes('2027-01', '2026-12-03', [], []).porDia,
    ).toHaveLength(0);
  });
});

describe('fechas de los meses', () => {
  it('cuántos días tiene cada mes', () => {
    expect(diasDelMes('2026-02')).toBe(28);
    expect(diasDelMes('2028-02')).toBe(29);
    expect(diasDelMes('2026-12')).toBe(31);
  });

  it('el mes siguiente, también al cambiar de año', () => {
    expect(mesSiguiente('2026-11')).toBe('2026-12');
    expect(mesSiguiente('2026-12')).toBe('2027-01');
  });
});
