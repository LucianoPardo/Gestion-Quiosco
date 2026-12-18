import type { ClaveFuncion } from '../../utiles/funciones';
import { tipsPara } from './tips';

/** Un comercio que usa solo lo que se le pasa. */
const usaSolo =
  (...prendidas: ClaveFuncion[]) =>
  (funcion: ClaveFuncion) =>
    prendidas.includes(funcion);

describe('tipsPara', () => {
  it('con el fiado prendido aparecen los consejos de deudas', () => {
    const tips = tipsPara(usaSolo('usaFiado'));
    expect(tips.some((t) => t.includes('clientes con deuda'))).toBe(true);
    expect(tips.some((t) => t.includes('plazo de pago'))).toBe(true);
  });

  it('sin fiado no habla de deudas ni de plazos', () => {
    const tips = tipsPara(usaSolo());
    expect(tips.some((t) => /deuda|plazo|saldo/.test(t))).toBe(false);
    expect(tips.length).toBeGreaterThan(0);
  });

  it('sugiere prender los pedidos solo a quien no los recibe', () => {
    const sugiere = (tips: string[]) =>
      tips.some((t) => t.startsWith('Prendé los pedidos'));
    expect(sugiere(tipsPara(usaSolo()))).toBe(true);
    expect(sugiere(tipsPara(usaSolo('recibePedidos')))).toBe(false);
  });
});
