import { detectarTipoImagen } from './formato-imagen.js';

const bytes = (...valores: number[]) => new Uint8Array(valores);
const texto = (s: string) => new TextEncoder().encode(s);

describe('detectarTipoImagen', () => {
  it('reconoce un JPG', () => {
    expect(detectarTipoImagen(bytes(0xff, 0xd8, 0xff, 0xe0, 0, 0x10))).toBe(
      'image/jpeg',
    );
  });

  it('reconoce un PNG', () => {
    expect(
      detectarTipoImagen(
        bytes(0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0x0d),
      ),
    ).toBe('image/png');
  });

  it('reconoce un WebP (RIFF + tamaño + WEBP)', () => {
    const webp = new Uint8Array([
      ...texto('RIFF'),
      0x24,
      0,
      0,
      0,
      ...texto('WEBPVP8 '),
    ]);
    expect(detectarTipoImagen(webp)).toBe('image/webp');
  });

  it('no acepta otro RIFF que no sea WebP (por ejemplo, un WAV)', () => {
    const wav = new Uint8Array([
      ...texto('RIFF'),
      0x24,
      0,
      0,
      0,
      ...texto('WAVEfmt '),
    ]);
    expect(detectarTipoImagen(wav)).toBeNull();
  });

  it('no se deja engañar por un archivo de texto o un GIF', () => {
    expect(detectarTipoImagen(texto('<script>alert(1)</script>'))).toBeNull();
    expect(detectarTipoImagen(texto('GIF89a......'))).toBeNull();
  });

  it('no acepta un archivo vacío ni uno cortado a la mitad de la firma', () => {
    expect(detectarTipoImagen(new Uint8Array())).toBeNull();
    expect(detectarTipoImagen(bytes(0xff, 0xd8))).toBeNull();
    expect(detectarTipoImagen(texto('RIFF1234WEB'))).toBeNull();
  });
});
