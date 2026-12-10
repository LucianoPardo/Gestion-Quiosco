import { Prisma } from '../generated/prisma/client.js';
import { planDeSalida } from './tandas.js';

const tanda = (id: number, restante: number, costo: number | null = 100) => ({
  id,
  restante,
  costoUnitario: costo === null ? null : new Prisma.Decimal(costo),
});

const sinCosto = (consumos: ReturnType<typeof planDeSalida>) =>
  consumos.map(({ tandaId, cantidad }) => ({ tandaId, cantidad }));

describe('planDeSalida (de la tanda más vieja a la más nueva)', () => {
  it('saca todo de la primera si alcanza', () => {
    expect(sinCosto(planDeSalida([tanda(1, 10), tanda(2, 10)], 4))).toEqual([
      { tandaId: 1, cantidad: 4 },
    ]);
  });

  it('termina la primera y sigue con la siguiente', () => {
    expect(sinCosto(planDeSalida([tanda(1, 3), tanda(2, 10)], 5))).toEqual([
      { tandaId: 1, cantidad: 3 },
      { tandaId: 2, cantidad: 2 },
    ]);
  });

  it('si no alcanzan, saca lo que hay (el resto sale sin tanda)', () => {
    expect(sinCosto(planDeSalida([tanda(1, 2), tanda(2, 1)], 5))).toEqual([
      { tandaId: 1, cantidad: 2 },
      { tandaId: 2, cantidad: 1 },
    ]);
  });

  it('saltea las tandas vacías y no saca nada si no hace falta', () => {
    expect(sinCosto(planDeSalida([tanda(1, 0), tanda(2, 4)], 1))).toEqual([
      { tandaId: 2, cantidad: 1 },
    ]);
    expect(planDeSalida([tanda(1, 4)], 0)).toEqual([]);
  });

  it('cada consumo lleva el costo de su tanda', () => {
    const [consumo] = planDeSalida([tanda(1, 5, 250)], 2);
    expect(consumo.costoUnitario?.toFixed(2)).toBe('250.00');
  });
});
