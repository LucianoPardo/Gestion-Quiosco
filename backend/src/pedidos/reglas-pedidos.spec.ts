import { Prisma } from '../generated/prisma/client.js';
import type { EvaluacionCredito } from '../credito/evaluar-credito.js';
import {
  fiadoDisponible,
  motivoParaNoPedirFiado,
  unidadesParaPedir,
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

describe('unidadesParaPedir', () => {
  it('descuenta lo que ya está encargado', () => {
    expect(unidadesParaPedir(10, 4)).toBe(6);
  });
  it('nunca da negativo, aunque el stock lo esté', () => {
    expect(unidadesParaPedir(2, 5)).toBe(0);
    expect(unidadesParaPedir(-3, 0)).toBe(0);
  });
  it('sin contar: no hay tope', () => {
    expect(unidadesParaPedir(null, 8)).toBeNull();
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
