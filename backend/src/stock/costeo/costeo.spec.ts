import { Prisma } from '../../generated/prisma/client.js';
import { COSTO_PEPS } from './costo-peps.js';
import {
  COSTO_PROMEDIO,
  promedioConEntrada,
  promedioSinEntrada,
} from './costo-promedio.js';
import type { DatosDelStock } from './metodo-de-costo.js';
import { METODOS_DE_COSTO } from './metodos.js';

const $ = (valor: string | number) => new Prisma.Decimal(valor);

describe('PEPS', () => {
  it('una venta que sale de una sola tanda cuesta lo que costó esa tanda', () => {
    expect(
      COSTO_PEPS.costoDeSalida({
        cantidad: 5,
        consumos: [{ cantidad: 5, costoUnitario: $(500) }],
        costo: $(700),
        costoPromedio: $(600),
      })?.toFixed(2),
    ).toBe('500.00');
  });

  it('si sale de dos tandas, pesa cada una por lo que se sacó', () => {
    // 3 a $500 y 2 a $700: (1500 + 1400) / 5 = $580.
    expect(
      COSTO_PEPS.costoDeSalida({
        cantidad: 5,
        consumos: [
          { cantidad: 3, costoUnitario: $(500) },
          { cantidad: 2, costoUnitario: $(700) },
        ],
        costo: $(700),
        costoPromedio: $(600),
      })?.toFixed(2),
    ).toBe('580.00');
  });

  it('lo vendido de más (sin tanda) va al costo del producto', () => {
    // 2 de una tanda a $500 y 2 sin tanda, al costo de $800.
    expect(
      COSTO_PEPS.costoDeSalida({
        cantidad: 4,
        consumos: [{ cantidad: 2, costoUnitario: $(500) }],
        costo: $(800),
        costoPromedio: null,
      })?.toFixed(2),
    ).toBe('650.00');
  });

  it('una tanda sin costo usa el del producto; sin ninguno, null', () => {
    expect(
      COSTO_PEPS.costoDeSalida({
        cantidad: 1,
        consumos: [{ cantidad: 1, costoUnitario: null }],
        costo: $(300),
        costoPromedio: null,
      })?.toFixed(2),
    ).toBe('300.00');
    expect(
      COSTO_PEPS.costoDeSalida({
        cantidad: 1,
        consumos: [],
        costo: null,
        costoPromedio: null,
      }),
    ).toBeNull();
  });

  it('redondea a centavos (una caja de $1.000 con 12 unidades)', () => {
    expect(
      COSTO_PEPS.costoDeSalida({
        cantidad: 1,
        consumos: [{ cantidad: 1, costoUnitario: $('83.3333') }],
        costo: $('83.33'),
        costoPromedio: null,
      })?.toFixed(2),
    ).toBe('83.33');
  });
});

describe('Promedio', () => {
  it('usa el promedio, salga de la tanda que salga', () => {
    expect(
      COSTO_PROMEDIO.costoDeSalida({
        cantidad: 5,
        consumos: [{ cantidad: 5, costoUnitario: $(500) }],
        costo: $(700),
        costoPromedio: $('633.3333'),
      })?.toFixed(2),
    ).toBe('633.33');
  });

  it('sin promedio usa el costo del producto', () => {
    expect(
      COSTO_PROMEDIO.costoDeSalida({
        cantidad: 1,
        consumos: [],
        costo: $(450),
        costoPromedio: null,
      })?.toFixed(2),
    ).toBe('450.00');
  });

  it('se recalcula con cada entrada: 10 a $500 y 10 a $700 dan $600', () => {
    expect(promedioConEntrada(10, $(500), 10, $(700)).toFixed(2)).toBe(
      '600.00',
    );
    // 5 a $500 y 10 a $700: (2500 + 7000) / 15 = $633,3333.
    expect(promedioConEntrada(5, $(500), 10, $(700)).toFixed(4)).toBe(
      '633.3333',
    );
  });

  it('sin stock antes (o en negativo, o sin contar), el promedio es el de la compra', () => {
    expect(promedioConEntrada(0, $(500), 10, $(700)).toFixed(2)).toBe('700.00');
    expect(promedioConEntrada(-3, $(500), 10, $(700)).toFixed(2)).toBe(
      '700.00',
    );
    expect(promedioConEntrada(null, null, 10, $(700)).toFixed(2)).toBe(
      '700.00',
    );
  });

  it('al anular una compra, la cuenta se hace al revés', () => {
    // Había 20 a $600 (10 a $500 + 10 a $700); sale la de $700: quedan 10 a $500.
    expect(promedioSinEntrada(20, $(600), 10, $(700))?.toFixed(2)).toBe(
      '500.00',
    );
  });

  it('si no queda nada o la cuenta no da, el promedio queda como estaba', () => {
    expect(promedioSinEntrada(10, $(700), 10, $(700))?.toFixed(2)).toBe(
      '700.00',
    );
    // Se vendió casi todo lo barato: la cuenta daría negativa.
    expect(promedioSinEntrada(12, $(100), 10, $(700))?.toFixed(2)).toBe(
      '100.00',
    );
  });
});

describe('Cuánto vale lo que hay', () => {
  // El alfajor: quedan 4 de la tanda de $500 y 10 de la de $700.
  const alfajor: DatosDelStock = {
    medida: 'UNIDAD',
    stock: 14,
    tandas: [
      { restante: 4, costoUnitario: $(500) },
      { restante: 10, costoUnitario: $(700) },
    ],
    costo: $(700),
    costoPromedio: $(600),
  };

  it('PEPS: cada tanda vale lo que costó', () => {
    const { valor, unidadesSinCosto } = COSTO_PEPS.valorDelStock(alfajor);
    expect(valor.toFixed(2)).toBe('9000.00');
    expect(unidadesSinCosto).toBe(0);
  });

  it('Promedio: las unidades por el costo promedio', () => {
    const { valor, unidadesSinCosto } = COSTO_PROMEDIO.valorDelStock(alfajor);
    expect(valor.toFixed(2)).toBe('8400.00');
    expect(unidadesSinCosto).toBe(0);
  });

  it('una tanda sin costo usa el del producto; sin ninguno, no suma', () => {
    const tandas = [
      { restante: 2, costoUnitario: null },
      { restante: 3, costoUnitario: $(100) },
    ];
    expect(
      COSTO_PEPS.valorDelStock({
        medida: 'UNIDAD',
        stock: 5,
        tandas,
        costo: $(150),
        costoPromedio: null,
      }).valor.toFixed(2),
    ).toBe('600.00');
    expect(
      COSTO_PEPS.valorDelStock({
        medida: 'UNIDAD',
        stock: 5,
        tandas,
        costo: null,
        costoPromedio: null,
      }),
    ).toEqual({ valor: $(300), unidadesSinCosto: 2 });
    expect(
      COSTO_PROMEDIO.valorDelStock({
        medida: 'UNIDAD',
        stock: 5,
        tandas,
        costo: null,
        costoPromedio: null,
      }),
    ).toEqual({ valor: $(0), unidadesSinCosto: 5 });
  });

  it('el stock en negativo o sin contar vale 0', () => {
    for (const stock of [-3, null]) {
      const datos: DatosDelStock = {
        medida: 'UNIDAD',
        stock,
        tandas: [],
        costo: $(100),
        costoPromedio: $(90),
      };
      expect(COSTO_PEPS.valorDelStock(datos).valor.toFixed(2)).toBe('0.00');
      expect(COSTO_PROMEDIO.valorDelStock(datos).valor.toFixed(2)).toBe('0.00');
    }
  });
});

describe('Lo que va por peso: gramos, con el costo del kilo', () => {
  it('PEPS: el kilo cuesta según de qué tandas salió', () => {
    // 1 kilo de la horma de $9.000 y medio de la de $10.500: $9.500 el kilo.
    expect(
      COSTO_PEPS.costoDeSalida({
        cantidad: 1500,
        consumos: [
          { cantidad: 1000, costoUnitario: $(9000) },
          { cantidad: 500, costoUnitario: $(10500) },
        ],
        costo: $(10500),
        costoPromedio: $(9800),
      })?.toFixed(2),
    ).toBe('9500.00');
  });

  it('el promedio pesa cada entrada por sus kilos', () => {
    // 1 kilo a $9.000 y entran 3 a $10.000: $9.750 el kilo.
    expect(promedioConEntrada(1000, $(9000), 3000, $(10000)).toFixed(2)).toBe(
      '9750.00',
    );
    expect(promedioSinEntrada(4000, $(9750), 3000, $(10000))?.toFixed(2)).toBe(
      '9000.00',
    );
  });

  it('lo que hay vale sus kilos, no sus gramos', () => {
    const queso: DatosDelStock = {
      medida: 'KILO',
      stock: 3500,
      tandas: [
        { restante: 500, costoUnitario: $(9000) },
        { restante: 3000, costoUnitario: $(10000) },
      ],
      costo: $(10000),
      costoPromedio: $(9800),
    };
    expect(COSTO_PEPS.valorDelStock(queso).valor.toFixed(2)).toBe('34500.00');
    expect(COSTO_PROMEDIO.valorDelStock(queso).valor.toFixed(2)).toBe(
      '34300.00',
    );
  });
});

describe('METODOS_DE_COSTO', () => {
  it('tiene una estrategia para cada método', () => {
    expect(METODOS_DE_COSTO.PEPS).toBe(COSTO_PEPS);
    expect(METODOS_DE_COSTO.PROMEDIO).toBe(COSTO_PROMEDIO);
  });
});
