import {
  faltaPrender,
  FUNCIONES,
  puedeTenerImpedimento,
  seApaganConEsta,
  type Funciones,
} from './funciones';

const TODAS: Funciones = {
  usaFiado: true,
  usaWhatsapp: true,
  usaStock: true,
  usaCosto: true,
  vendePorPeso: true,
  recibePedidos: true,
};

const funcion = (clave: keyof Funciones) =>
  FUNCIONES.find((f) => f.clave === clave)!;

describe('FUNCIONES', () => {
  it('están las seis, una vez cada una', () => {
    const claves = FUNCIONES.map((f) => f.clave);
    expect(new Set(claves).size).toBe(6);
    expect(claves).toEqual(
      expect.arrayContaining(Object.keys(TODAS) as Array<keyof Funciones>),
    );
  });

  it('cada una dice qué pasa al prenderla y al apagarla', () => {
    for (const f of FUNCIONES) {
      expect(f.detalle).not.toBe('');
      expect(f.alPrender).not.toBe('');
      expect(f.alApagar).not.toBe('');
      expect(f.elNombre).toMatch(/^(el|la|los|las) /);
    }
  });
});

describe('seApaganConEsta', () => {
  it('apagar el fiado apaga los avisos por WhatsApp, si estaban prendidos', () => {
    expect(seApaganConEsta(TODAS, 'usaFiado').map((f) => f.clave)).toEqual([
      'usaWhatsapp',
    ]);
    expect(
      seApaganConEsta({ ...TODAS, usaWhatsapp: false }, 'usaFiado'),
    ).toEqual([]);
  });

  it('las demás no se llevan nada', () => {
    expect(seApaganConEsta(TODAS, 'usaStock')).toEqual([]);
    expect(seApaganConEsta(TODAS, 'usaWhatsapp')).toEqual([]);
  });
});

describe('faltaPrender', () => {
  it('los avisos por WhatsApp necesitan el fiado', () => {
    const sinFiado = { ...TODAS, usaFiado: false, usaWhatsapp: false };
    expect(faltaPrender(sinFiado, funcion('usaWhatsapp'))?.clave).toBe(
      'usaFiado',
    );
    expect(faltaPrender(TODAS, funcion('usaWhatsapp'))).toBeNull();
    expect(faltaPrender(sinFiado, funcion('usaStock'))).toBeNull();
  });
});

describe('puedeTenerImpedimento', () => {
  it('solo el fiado y la venta por peso', () => {
    expect(
      FUNCIONES.filter((f) => puedeTenerImpedimento(f.clave)).map(
        (f) => f.clave,
      ),
    ).toEqual(['usaFiado', 'vendePorPeso']);
  });
});
