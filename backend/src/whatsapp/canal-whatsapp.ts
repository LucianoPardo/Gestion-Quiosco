import type { TipoMensaje } from '../generated/prisma/enums.js';

/**
 * Lo que el resto de la app sabe de "mandar un WhatsApp": un número, una
 * plantilla y sus datos. Cómo se habla con quien lo manda de verdad queda
 * en cada implementación (ver whatsapp-cloud-api.ts y canal-simulado.ts).
 */
export interface CanalWhatsapp {
  /** Qué canal es, para mostrarlo al arrancar el servidor. */
  readonly descripcion: string;
  enviarPlantilla(mensaje: MensajePlantilla): Promise<ResultadoEnvio>;
}

/** Token para pedirle el canal a Nest (una interfaz no existe al ejecutar). */
export const CANAL_WHATSAPP = Symbol('CANAL_WHATSAPP');

export interface MensajePlantilla {
  /** Número en formato WhatsApp: "541155550101". */
  para: string;
  /** Nombre de la plantilla aprobada por Meta, ej.: "aviso_deuda". */
  plantilla: string;
  /** Idioma de la plantilla, ej.: "es_AR". */
  idioma: string;
  /** Los valores de {{1}}, {{2}}, ... en orden. */
  parametros: string[];
}

/** Salió (con el id que le dio WhatsApp) o no salió (y por qué). */
export type ResultadoEnvio =
  { ok: true; idExterno: string | null } | { ok: false; error: string };

/**
 * La plantilla de Meta que corresponde a cada tipo de mensaje. El Record
 * obliga a que estén todas: un tipo nuevo no compila sin su plantilla.
 */
export const PLANTILLAS: Record<TipoMensaje, string> = {
  AVISO_DEUDA: 'aviso_deuda',
  COMPROBANTE_COMPRA: 'comprobante_compra',
  COMPROBANTE_PAGO: 'comprobante_pago',
  RECORDATORIO_PLAZO: 'recordatorio_plazo',
};
