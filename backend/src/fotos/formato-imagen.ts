/** Tipos de imagen que se aceptan como foto de perfil. */
export type TipoImagen = 'image/jpeg' | 'image/png' | 'image/webp';

/** Firma con la que empieza cada formato, y en qué byte empieza. */
const FIRMAS: Array<{ tipo: TipoImagen; partes: Array<[number, number[]]> }> = [
  { tipo: 'image/jpeg', partes: [[0, [0xff, 0xd8, 0xff]]] },
  {
    tipo: 'image/png',
    partes: [[0, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]]],
  },
  {
    // "RIFF", cuatro bytes con el tamaño y después "WEBP".
    tipo: 'image/webp',
    partes: [
      [0, [0x52, 0x49, 0x46, 0x46]],
      [8, [0x57, 0x45, 0x42, 0x50]],
    ],
  },
];

/**
 * Reconoce el tipo de imagen por sus primeros bytes (los "bytes mágicos"),
 * no por el nombre del archivo ni por lo que diga el navegador: cada
 * formato empieza siempre con la misma firma. Devuelve null si no es un
 * JPG, un PNG ni un WebP.
 */
export function detectarTipoImagen(bytes: Uint8Array): TipoImagen | null {
  const coincide = ([desde, firma]: [number, number[]]) =>
    bytes.length >= desde + firma.length &&
    firma.every((valor, i) => bytes[desde + i] === valor);
  return FIRMAS.find((f) => f.partes.every(coincide))?.tipo ?? null;
}
