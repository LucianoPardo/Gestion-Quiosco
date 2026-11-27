import type { Credito } from '../../api/tipos';
import {
  aFijarCredito,
  formularioDesde,
  type FormularioCredito,
} from './formulario-credito';

const base: FormularioCredito = {
  habilitado: true,
  limite: '',
  conPlazo: false,
  fechaPlazo: '',
  montoPlazo: '',
};

describe('aFijarCredito', () => {
  it('vacío = sin límite y sin plazo', () => {
    expect(aFijarCredito(base)).toEqual({
      ok: true,
      datos: { habilitado: true, limiteMonto: null, plazo: null },
    });
  });

  it('lee el límite y el plazo como los escribe la gente', () => {
    expect(
      aFijarCredito({
        ...base,
        limite: '50.000',
        conPlazo: true,
        fechaPlazo: '2026-12-15',
        montoPlazo: '20000,50',
      }),
    ).toEqual({
      ok: true,
      datos: {
        habilitado: true,
        limiteMonto: '50000.00',
        plazo: { fecha: '2026-12-15', monto: '20000.50' },
      },
    });
  });

  it('sin crédito no manda límite ni plazo, aunque estén escritos', () => {
    expect(
      aFijarCredito({
        ...base,
        habilitado: false,
        limite: 'cualquier cosa',
        conPlazo: true,
      }),
    ).toEqual({
      ok: true,
      datos: { habilitado: false, limiteMonto: null, plazo: null },
    });
  });

  it('avisa qué falta o está mal, campo por campo', () => {
    expect(aFijarCredito({ ...base, limite: 'mucho', conPlazo: true })).toEqual(
      {
        ok: false,
        errores: {
          limite: 'Escribí un importe válido, o dejalo vacío (sin límite).',
          fechaPlazo: 'Elegí hasta qué día.',
          montoPlazo: 'Escribí cuánto tiene que pagar.',
        },
      },
    );
  });
});

describe('formularioDesde', () => {
  it('arranca con el crédito que tiene hoy', () => {
    const credito: Credito = {
      habilitado: true,
      limiteMonto: '50000.00',
      plazo: {
        fecha: '2026-12-15',
        monto: '20000.50',
        pagado: '0.00',
        falta: '20000.50',
        estado: 'EN_CURSO',
      },
      saldo: '12400.00',
      disponible: '37600.00',
      puedeFiar: true,
      motivo: null,
      fijadoEn: '2026-11-20T12:00:00.000Z',
    };
    expect(formularioDesde(credito)).toEqual({
      habilitado: true,
      limite: '50000',
      conPlazo: true,
      fechaPlazo: '2026-12-15',
      montoPlazo: '20000,50',
    });
  });
});
