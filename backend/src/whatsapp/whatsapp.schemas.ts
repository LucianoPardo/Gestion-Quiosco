import type { EstadoMensaje, TipoMensaje } from '../generated/prisma/enums.js';

/**
 * Un mensaje de WhatsApp que la app intentó mandarle al cliente. No lleva
 * id: ninguna ruta lo pide, y el de la base es un contador.
 */
export interface MensajeWhatsappRespuesta {
  tipo: TipoMensaje;
  estado: EstadoMensaje;
  /** Por qué no salió; null si salió. */
  error: string | null;
  creadoEn: Date;
  /** Quién lo mandó; null si lo mandó la app sola. */
  enviadoPor: string | null;
}

/**
 * Cómo terminó un aviso. Si WhatsApp lo rechazó (FALLIDO), igual queda
 * registrado, con el motivo.
 */
export interface ResultadoAvisoRespuesta {
  estado: 'ENVIADO' | 'FALLIDO';
  /** Por qué no salió; null si salió. */
  motivo: string | null;
  mensaje: MensajeWhatsappRespuesta;
}
