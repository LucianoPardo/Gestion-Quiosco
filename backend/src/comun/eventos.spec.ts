import { Logger } from '@nestjs/common';
import { Eventos } from './eventos.js';

const VENTA = {
  comercioId: 1,
  ventaId: 10,
  numero: 5,
  tipo: 'CREDITO' as const,
  clienteId: 3,
  total: '2400.00',
};

describe('Eventos (patrón Observer)', () => {
  beforeEach(() => {
    // El error de un suscriptor se registra en el log; acá no hace falta verlo.
    vi.spyOn(Logger.prototype, 'error').mockImplementation(() => undefined);
  });

  it('les avisa a todos los suscriptos de ese evento, con sus datos', async () => {
    const eventos = new Eventos();
    const primero = vi.fn();
    const segundo = vi.fn();
    eventos.suscribir('venta.registrada', primero);
    eventos.suscribir('venta.registrada', segundo);

    eventos.emitir('venta.registrada', VENTA);
    await eventos.terminarPendientes();

    expect(primero).toHaveBeenCalledWith(VENTA);
    expect(segundo).toHaveBeenCalledWith(VENTA);
  });

  it('no les avisa a los suscriptos de otro evento', async () => {
    const eventos = new Eventos();
    const dePagos = vi.fn();
    eventos.suscribir('pago.registrado', dePagos);

    eventos.emitir('venta.registrada', VENTA);
    await eventos.terminarPendientes();

    expect(dePagos).not.toHaveBeenCalled();
  });

  it('el que anuncia no espera ni se entera si un suscriptor falla', async () => {
    const eventos = new Eventos();
    const despues = vi.fn();
    eventos.suscribir('venta.registrada', () => {
      throw new Error('se cayó WhatsApp');
    });
    eventos.suscribir('venta.registrada', despues);

    expect(() => eventos.emitir('venta.registrada', VENTA)).not.toThrow();
    await expect(eventos.terminarPendientes()).resolves.toBeUndefined();
    // Los demás suscriptores se enteran igual.
    expect(despues).toHaveBeenCalledWith(VENTA);
  });

  it('terminarPendientes espera a los suscriptores que tardan', async () => {
    const eventos = new Eventos();
    let termino = false;
    eventos.suscribir('venta.registrada', async () => {
      await new Promise((r) => setTimeout(r, 20));
      termino = true;
    });

    eventos.emitir('venta.registrada', VENTA);
    expect(termino).toBe(false);
    await eventos.terminarPendientes();
    expect(termino).toBe(true);
  });
});
