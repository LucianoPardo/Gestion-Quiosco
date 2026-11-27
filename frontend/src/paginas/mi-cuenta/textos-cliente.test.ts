import type { Credito } from '../../api/tipos';
import { creditoParaCliente } from './textos-cliente';

const base: Credito = {
  habilitado: true,
  limiteMonto: '50000.00',
  plazo: null,
  saldo: '12400.00',
  disponible: '37600.00',
  puedeFiar: true,
  motivo: null,
  fijadoEn: null,
};

describe('creditoParaCliente', () => {
  it('cuánto más puede comprar fiado, con su límite', () => {
    expect(creditoParaCliente(base)).toEqual({
      puedeFiar: true,
      texto: 'Podés comprar fiado hasta $37.600 más.',
      detalles: ['Tu límite: $50.000.'],
    });
  });

  it('sin límite', () => {
    expect(
      creditoParaCliente({ ...base, limiteMonto: null, disponible: null }),
    ).toEqual({
      puedeFiar: true,
      texto: 'Podés comprar fiado, sin límite.',
      detalles: [],
    });
  });

  it('sin crédito: compra al contado', () => {
    expect(
      creditoParaCliente({ ...base, habilitado: false, puedeFiar: false }),
    ).toMatchObject({
      puedeFiar: false,
      texto: 'En este comercio comprás al contado.',
    });
  });

  it('el plazo: cuánto pagó y cuánto le falta, o si venció', () => {
    const plazo = {
      fecha: '2026-12-15',
      monto: '20000.00',
      pagado: '5000.00',
      falta: '15000.00',
      estado: 'EN_CURSO' as const,
    };
    expect(creditoParaCliente({ ...base, plazo }).detalles[1]).toBe(
      'Tenés que pagar $20.000 hasta el 15/12/2026: pagaste $5.000 y te faltan $15.000.',
    );
    const vencido = creditoParaCliente({
      ...base,
      plazo: { ...plazo, estado: 'VENCIDO' },
      puedeFiar: false,
      motivo: 'Venció el plazo del 15/12/2026 y le faltan pagar $15.000,00.',
    });
    expect(vencido.texto).toBe(
      'Por ahora no podés comprar fiado. Venció el plazo del 15/12/2026 y le faltan pagar $15.000,00.',
    );
    expect(vencido.detalles[1]).toBe(
      'Tenés que pagar $20.000 hasta el 15/12/2026: venció y te faltan $15.000.',
    );
  });
});
