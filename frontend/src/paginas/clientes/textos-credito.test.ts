import type { Credito } from '../../api/tipos';
import { resumenCredito, textoPlazo } from './textos-credito';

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

describe('resumenCredito', () => {
  it('cuánto más puede fiar, o sin límite', () => {
    expect(resumenCredito(base)).toEqual({
      puedeFiar: true,
      texto: 'Puede fiar hasta $37.600 más.',
    });
    expect(
      resumenCredito({ ...base, limiteMonto: null, disponible: null }).texto,
    ).toBe('Puede fiar sin límite.');
  });

  it('sin crédito, solo contado', () => {
    expect(
      resumenCredito({ ...base, habilitado: false, puedeFiar: false }),
    ).toEqual({
      puedeFiar: false,
      texto: 'Sin crédito: compra solo al contado.',
    });
  });

  it('si no puede fiar, dice por qué (el motivo de la API)', () => {
    const motivo = 'Llegó al límite de crédito de $50.000,00.';
    expect(resumenCredito({ ...base, puedeFiar: false, motivo }).texto).toBe(
      motivo,
    );
  });
});

describe('textoPlazo', () => {
  const plazo = {
    fecha: '2026-12-15',
    monto: '20000.00',
    pagado: '5000.00',
    falta: '15000.00',
    estado: 'EN_CURSO' as const,
  };

  it('en curso: cuánto pagó y cuánto falta', () => {
    expect(textoPlazo(plazo)).toBe(
      'Pagar $20.000 hasta el 15/12/2026 · Pagó $5.000, le faltan $15.000',
    );
  });

  it('cumplido o vencido', () => {
    expect(textoPlazo({ ...plazo, estado: 'CUMPLIDO' })).toBe(
      'Pagar $20.000 hasta el 15/12/2026 · Cumplido',
    );
    expect(textoPlazo({ ...plazo, estado: 'VENCIDO' })).toBe(
      'Pagar $20.000 hasta el 15/12/2026 · Venció: le faltan $15.000',
    );
  });
});
