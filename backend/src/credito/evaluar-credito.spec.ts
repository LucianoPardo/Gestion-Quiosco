import { Prisma } from '../generated/prisma/client.js';
import {
  evaluarCredito,
  motivoParaNoFiar,
  type CondicionVigente,
  type SituacionCliente,
} from './evaluar-credito.js';

const $ = (valor: string) => new Prisma.Decimal(valor);

function condicion(datos: Partial<CondicionVigente> = {}): CondicionVigente {
  return { habilitado: true, limiteMonto: null, plazo: null, ...datos };
}

function situacion(datos: Partial<SituacionCliente> = {}): SituacionCliente {
  return { saldo: $('0'), pagadoEnPlazo: $('0'), hoy: '2026-11-26', ...datos };
}

describe('evaluarCredito', () => {
  it('sin condición: no puede fiar', () => {
    const resultado = evaluarCredito(null, situacion());
    expect(resultado.puedeFiar).toBe(false);
    expect(resultado.motivo).toBe('No tiene crédito autorizado.');
    expect(resultado.disponible?.toFixed(2)).toBe('0.00');
  });

  it('con el crédito deshabilitado: no puede fiar', () => {
    const resultado = evaluarCredito(
      condicion({ habilitado: false, limiteMonto: $('50000') }),
      situacion(),
    );
    expect(resultado.puedeFiar).toBe(false);
    expect(resultado.motivo).toBe('No tiene crédito autorizado.');
  });

  it('habilitado sin límite ni plazo: puede fiar sin tope', () => {
    const resultado = evaluarCredito(
      condicion(),
      situacion({ saldo: $('999999') }),
    );
    expect(resultado).toMatchObject({
      puedeFiar: true,
      motivo: null,
      disponible: null,
    });
  });

  it('con límite: el disponible es el límite menos la deuda', () => {
    const resultado = evaluarCredito(
      condicion({ limiteMonto: $('50000') }),
      situacion({ saldo: $('12400') }),
    );
    expect(resultado.puedeFiar).toBe(true);
    expect(resultado.disponible?.toFixed(2)).toBe('37600.00');
  });

  it('si la deuda ya llegó al límite: no puede fiar', () => {
    const resultado = evaluarCredito(
      condicion({ limiteMonto: $('50000') }),
      situacion({ saldo: $('50000') }),
    );
    expect(resultado.puedeFiar).toBe(false);
    expect(resultado.motivo).toBe('Llegó al límite de crédito de $50.000,00.');
  });

  it('si el dueño bajó el límite por debajo de la deuda: no puede fiar', () => {
    const resultado = evaluarCredito(
      condicion({ limiteMonto: $('10000') }),
      situacion({ saldo: $('12400') }),
    );
    expect(resultado.puedeFiar).toBe(false);
  });

  describe('plazo de pago', () => {
    const plazo = { fecha: '2026-11-26', monto: $('20000') };

    it('el día del vencimiento todavía está a tiempo', () => {
      const resultado = evaluarCredito(
        condicion({ plazo }),
        situacion({ saldo: $('30000'), hoy: '2026-11-26' }),
      );
      expect(resultado.puedeFiar).toBe(true);
      expect(resultado.plazo?.estado).toBe('EN_CURSO');
      expect(resultado.plazo?.falta.toFixed(2)).toBe('20000.00');
    });

    it('al día siguiente, sin haber pagado: queda bloqueado', () => {
      const resultado = evaluarCredito(
        condicion({ plazo }),
        situacion({
          saldo: $('25000'),
          pagadoEnPlazo: $('5000'),
          hoy: '2026-11-27',
        }),
      );
      expect(resultado.puedeFiar).toBe(false);
      expect(resultado.plazo?.estado).toBe('VENCIDO');
      expect(resultado.motivo).toBe(
        'Venció el plazo del 26/11/2026 y le faltan pagar $15.000,00.',
      );
    });

    it('si completó el monto del plazo, vuelve a poder fiar solo', () => {
      const resultado = evaluarCredito(
        condicion({ plazo }),
        situacion({
          saldo: $('10000'),
          pagadoEnPlazo: $('20000'),
          hoy: '2026-12-10',
        }),
      );
      expect(resultado.puedeFiar).toBe(true);
      expect(resultado.plazo?.estado).toBe('CUMPLIDO');
    });

    it('si pagó toda la deuda, cumplió aunque haya pagado menos que el plazo', () => {
      const resultado = evaluarCredito(
        condicion({ plazo }),
        situacion({
          saldo: $('0'),
          pagadoEnPlazo: $('8000'),
          hoy: '2026-12-10',
        }),
      );
      expect(resultado.puedeFiar).toBe(true);
      expect(resultado.plazo?.estado).toBe('CUMPLIDO');
    });

    it('lo que falta nunca es más que lo que debe', () => {
      const resultado = evaluarCredito(
        condicion({ plazo }),
        situacion({ saldo: $('8000'), hoy: '2026-11-20' }),
      );
      expect(resultado.plazo?.falta.toFixed(2)).toBe('8000.00');
    });

    it('con el crédito deshabilitado igual informa el estado del plazo', () => {
      const resultado = evaluarCredito(
        condicion({ habilitado: false, plazo }),
        situacion({ saldo: $('30000'), hoy: '2026-11-27' }),
      );
      expect(resultado.motivo).toBe('No tiene crédito autorizado.');
      expect(resultado.plazo?.estado).toBe('VENCIDO');
    });
  });
});

describe('motivoParaNoFiar', () => {
  const conLimite = evaluarCredito(
    condicion({ limiteMonto: $('50000') }),
    situacion({ saldo: $('12400') }),
  );

  it('una venta dentro del disponible se permite', () => {
    expect(motivoParaNoFiar(conLimite, $('4900'))).toBeNull();
  });

  it('una venta justo por el disponible se permite', () => {
    expect(motivoParaNoFiar(conLimite, $('37600'))).toBeNull();
  });

  it('una venta que pasa el límite se rechaza, diciendo cuánto puede fiar', () => {
    expect(motivoParaNoFiar(conLimite, $('40000'))).toBe(
      'La venta supera su límite de crédito: puede fiar hasta $37.600,00.',
    );
  });

  it('sin límite, cualquier importe se permite', () => {
    const sinLimite = evaluarCredito(condicion(), situacion());
    expect(motivoParaNoFiar(sinLimite, $('9999999'))).toBeNull();
  });

  it('si no puede fiar, devuelve el motivo general', () => {
    const sinCredito = evaluarCredito(null, situacion());
    expect(motivoParaNoFiar(sinCredito, $('100'))).toBe(
      'No tiene crédito autorizado.',
    );
  });
});
