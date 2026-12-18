import { ConflictException } from '@nestjs/common';
import { Prisma } from '../generated/prisma/client.js';
import {
  funcionesDespues,
  impedimentoFiado,
  impedimentoPeso,
  soloFunciones,
  type Funciones,
} from './funciones.js';

const TODAS: Funciones = {
  usaFiado: true,
  usaStock: true,
  usaCosto: true,
  usaWhatsapp: true,
  recibePedidos: true,
  vendePorPeso: true,
};

describe('soloFunciones', () => {
  it('deja solo las seis funciones, sin el resto de los datos', () => {
    const comercio = { ...TODAS, nombre: 'Kiosco', ultimaVentaNumero: 3 };
    expect(soloFunciones(comercio)).toEqual(TODAS);
  });
});

describe('impedimentoFiado', () => {
  const pesos = (valor: string) => new Prisma.Decimal(valor);

  it('sin deudas ni pedidos para fiar, se puede apagar', () => {
    expect(impedimentoFiado(0, pesos('0'), 0)).toBeNull();
  });

  it('con deudas, dice cuántos deben y cuánto', () => {
    expect(impedimentoFiado(3, pesos('45300'), 0)).toBe(
      'No podés apagar el fiado: 3 clientes te deben $45.300,00. Cuando cobres todo, lo vas a poder apagar.',
    );
    expect(impedimentoFiado(1, pesos('1500'), 0)).toBe(
      'No podés apagar el fiado: 1 cliente te debe $1.500,00. Cuando cobres todo, lo vas a poder apagar.',
    );
  });

  it('con pedidos para fiar sin entregar, también lo impide', () => {
    expect(impedimentoFiado(0, pesos('0'), 1)).toBe(
      'No podés apagar el fiado: tenés 1 pedido para fiar sin entregar. Cuando los entregues o los rechaces, lo vas a poder apagar.',
    );
  });

  it('con las dos cosas, nombra las dos', () => {
    expect(impedimentoFiado(2, pesos('8000'), 3)).toBe(
      'No podés apagar el fiado: 2 clientes te deben $8.000,00 y tenés 3 pedidos para fiar sin entregar. Cuando cobres todo y termines esos pedidos, lo vas a poder apagar.',
    );
  });
});

describe('impedimentoPeso', () => {
  it('sin productos por kilo, se puede apagar', () => {
    expect(impedimentoPeso(0)).toBeNull();
  });

  it('con productos por kilo, dice cuántos y qué hacer', () => {
    expect(impedimentoPeso(1)).toBe(
      'No podés apagar la venta por peso: tenés 1 producto que se vende por kilo. Pasalo a unidad o dalo de baja, y después la vas a poder apagar.',
    );
    expect(impedimentoPeso(4)).toContain('tenés 4 productos que se venden');
  });
});

describe('funcionesDespues', () => {
  it('cambia solo lo pedido', () => {
    expect(funcionesDespues(TODAS, { usaStock: false })).toEqual({
      ...TODAS,
      usaStock: false,
    });
  });

  it('apagar el fiado apaga también los avisos por WhatsApp', () => {
    expect(funcionesDespues(TODAS, { usaFiado: false })).toEqual({
      ...TODAS,
      usaFiado: false,
      usaWhatsapp: false,
    });
  });

  it('prender el fiado no prende solos los avisos', () => {
    const sinFiado = { ...TODAS, usaFiado: false, usaWhatsapp: false };
    expect(funcionesDespues(sinFiado, { usaFiado: true }).usaWhatsapp).toBe(
      false,
    );
    expect(
      funcionesDespues(sinFiado, { usaFiado: true, usaWhatsapp: true }),
    ).toEqual(TODAS);
  });

  it('los avisos por WhatsApp no se prenden sin el fiado', () => {
    const sinFiado = { ...TODAS, usaFiado: false, usaWhatsapp: false };
    expect(() => funcionesDespues(sinFiado, { usaWhatsapp: true })).toThrow(
      ConflictException,
    );
    expect(() =>
      funcionesDespues(TODAS, { usaFiado: false, usaWhatsapp: true }),
    ).toThrow(ConflictException);
  });

  it('deja afuera los otros datos del comercio', () => {
    const conNombre = { ...TODAS, nombre: 'Almacén' };
    expect(funcionesDespues(conNombre, {})).toEqual(TODAS);
  });
});
