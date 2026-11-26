import {
  codigoVinculacionSchema,
  generarCodigo,
  mostrarCodigo,
} from './codigo-vinculacion.js';

describe('código de vinculación', () => {
  it('tiene 8 caracteres, sin los que se confunden (0, O, 1, I, L)', () => {
    for (let i = 0; i < 200; i++) {
      expect(generarCodigo()).toMatch(/^[A-HJKMNP-Z2-9]{8}$/);
    }
  });

  it('se muestra con un guion en el medio', () => {
    expect(mostrarCodigo('K7M2QX9P')).toBe('K7M2-QX9P');
  });

  it.each(['K7M2-QX9P', 'k7m2-qx9p', 'K7M2QX9P', ' k7m2 qx9p '])(
    'acepta "%s" y lo normaliza',
    (escrito) => {
      expect(codigoVinculacionSchema.parse(escrito)).toBe('K7M2QX9P');
    },
  );

  it.each(['K7M2-QX9', 'K7M2-QX9PP', 'K7M2-QX9!', ''])(
    'rechaza "%s"',
    (escrito) => {
      expect(codigoVinculacionSchema.safeParse(escrito).success).toBe(false);
    },
  );
});
