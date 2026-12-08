import type { CanalWhatsapp } from './canal-whatsapp.js';
import { CanalSimulado } from './canal-simulado.js';
import { WhatsappCloudApi } from './whatsapp-cloud-api.js';

/** Versión de la API de Meta si el .env no dice otra. */
export const VERSION_API_POR_DEFECTO = 'v23.0';

export interface ConfiguracionWhatsapp {
  NODE_ENV?: string;
  WHATSAPP_TOKEN?: string;
  WHATSAPP_PHONE_NUMBER_ID?: string;
  WHATSAPP_API_VERSION?: string;
}

/**
 * Elige el canal según la configuración: la API de Meta si están el token
 * y el número, o el canal simulado si no está ninguno. Las pruebas
 * automáticas usan siempre el simulado, aunque el .env tenga el token.
 */
export function crearCanalWhatsapp(
  config: ConfiguracionWhatsapp,
): CanalWhatsapp {
  if (config.NODE_ENV === 'test') return new CanalSimulado();

  const token = config.WHATSAPP_TOKEN?.trim();
  const idNumero = config.WHATSAPP_PHONE_NUMBER_ID?.trim();
  if (!token && !idNumero) return new CanalSimulado();
  if (!token || !idNumero) {
    throw new Error(
      'Para conectar WhatsApp hacen falta WHATSAPP_TOKEN y WHATSAPP_PHONE_NUMBER_ID en el .env (o ninguna de las dos, para simular los mensajes).',
    );
  }
  return new WhatsappCloudApi({
    token,
    idNumero,
    version: config.WHATSAPP_API_VERSION?.trim() || VERSION_API_POR_DEFECTO,
  });
}
