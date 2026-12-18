import { Prisma } from '../generated/prisma/client.js';
import type { EvaluacionCredito } from '../credito/evaluar-credito.js';
import {
  cantidadParaPedir,
  cuantoOcupa,
  faltaPesar,
  fiadoDisponible,
  motivoParaNoPedirFiado,
} from './reglas-pedidos.js';

const $ = (valor: string) => new Prisma.Decimal(valor);
const credito = (disponible: string | null): EvaluacionCredito => ({
  puedeFiar: true,
  motivo: null,
  disponible: disponible === null ? null : $(disponible),
  plazo: null,
});
const SIN_CREDITO: EvaluacionCredito = {
  puedeFiar: false,
  motivo: 'No tiene crédito autorizado.',
  disponible: $('0'),
  plazo: null,
};

describe('cantidadParaPedir', () => {
  it('descuenta lo que ya está encargado', () => {
    expect(cantidadParaPedir(10, 4)).toBe(6);
  });
  it('nunca da negativo, aunque el stock lo esté', () => {
    expect(cantidadParaPedir(2, 5)).toBe(0);
    expect(cantidadParaPedir(-3, 0)).toBe(0);
  });
  it('sin contar: no hay tope', () => {
    expect(cantidadParaPedir(null, 8)).toBeNull();
  });
});

describe('cuantoOcupa y faltaPesar', () => {
  const alfajores = {
    medida: 'UNIDAD',
    cantidad: 3,
    gramosPesados: null,
  } as const;
  const medioKilo = {
    medida: 'KILO',
    cantidad: 500,
    gramosPesados: null,
  } as const;
  const bollitos = { ...medioKilo, cantidad: null };

  it('aparta lo que pidió; una vez pesado, lo que pesó', () => {
    expect(cuantoOcupa(alfajores)).toBe(3);
    expect(cuantoOcupa(medioKilo)).toBe(500);
    expect(cuantoOcupa({ ...medioKilo, gramosPesados: 480 })).toBe(480);
  });
  it('de "5 bollitos" no se sabe cuánto hasta pesarlos', () => {
    expect(cuantoOcupa(bollitos)).toBe(0);
    expect(cuantoOcupa({ ...bollitos, gramosPesados: 410 })).toBe(410);
  });
  it('solo lo que va por peso pasa por la balanza', () => {
    expect(faltaPesar(alfajores)).toBe(false);
    expect(faltaPesar(medioKilo)).toBe(true);
    expect(faltaPesar({ ...bollitos, gramosPesados: 410 })).toBe(false);
  });
});

describe('fiadoDisponible', () => {
  it('lo encargado fiado ocupa lugar en el límite', () => {
    const { puede, disponible } = fiadoDisponible(credito('5000'), $('1200'));
    expect(puede).toBe(true);
    expect(disponible?.toFixed(2)).toBe('3800.00');
  });
  it('si lo encargado ya llena el límite, no puede más', () => {
    expect(fiadoDisponible(credito('5000'), $('5000')).puede).toBe(false);
    expect(fiadoDisponible(credito('5000'), $('6000')).puede).toBe(false);
  });
  it('sin límite de monto sigue sin límite', () => {
    expect(fiadoDisponible(credito(null), $('90000'))).toEqual({
      puede: true,
      disponible: null,
    });
  });
});

describe('motivoParaNoPedirFiado', () => {
  it('justo hasta el límite se puede', () => {
    expect(
      motivoParaNoPedirFiado(credito('5000'), $('2000'), $('3000')),
    ).toBeNull();
  });
  it('pasado del límite dice hasta cuánto', () => {
    expect(
      motivoParaNoPedirFiado(credito('5000'), $('2000'), $('3000.01')),
    ).toContain('$3.000,00');
  });
  it('sin crédito no cuenta el motivo interno del comercio', () => {
    const motivo = motivoParaNoPedirFiado(SIN_CREDITO, $('0'), $('100'));
    expect(motivo).toContain('no podés pedir fiado');
    expect(motivo).not.toContain('autorizado');
  });
});
