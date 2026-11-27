import { z } from 'zod';

/**
 * Peso máximo de una foto. El navegador la recorta a 256x256 antes de
 * mandarla y queda en unos 20-30 KB: 60 KB deja margen de sobra.
 */
export const PESO_MAXIMO_FOTO = 60 * 1024;

/** En base64, cada 3 bytes se escriben con 4 caracteres. */
const LARGO_MAXIMO_BASE64 = Math.ceil(PESO_MAXIMO_FOTO / 3) * 4;

export const subirFotoSchema = z.strictObject({
  imagen: z
    .base64('La foto no llegó bien: probá de nuevo')
    .max(
      LARGO_MAXIMO_BASE64,
      'La foto pesa demasiado: tiene que ser de 60 KB o menos',
    )
    .meta({
      description:
        'La foto ya recortada, en base64 (sin el prefijo data:). JPG, PNG o WebP de hasta 60 KB.',
    }),
});
export type SubirFoto = z.infer<typeof subirFotoSchema>;
