import type { TipoMensaje } from '../api/tipos';
import { pesos } from './formato';

/**
 * El texto del aviso de deuda, igual que la plantilla "aviso_deuda"
 * aprobada en Meta, para mostrar antes de mandarlo cómo le va a llegar.
 * Si se cambia la plantilla en Meta, hay que cambiarlo acá también.
 */
export function textoAvisoDeuda(
  cliente: string,
  comercio: string,
  saldo: string,
): string {
  return `Hola ${cliente}, te escribimos de ${comercio}. Tu saldo pendiente es de ${pesos(saldo)}. Si ya pagaste, ignorá este mensaje.`;
}

/** Cómo se llama cada tipo de mensaje en la pantalla. */
export const NOMBRE_MENSAJE: Record<TipoMensaje, string> = {
  AVISO_DEUDA: 'Aviso de deuda',
  COMPROBANTE_COMPRA: 'Comprobante de compra',
  COMPROBANTE_PAGO: 'Comprobante de pago',
  RECORDATORIO_PLAZO: 'Recordatorio del plazo',
};

/**
 * Por qué no se le puede mandar un aviso de deuda, o null si se puede.
 * (El servidor lo vuelve a revisar: esto es para avisar antes.)
 */
export function motivoParaNoAvisar(cliente: {
  aceptaWhatsapp: boolean;
  saldo: string;
}): string | null {
  if (!cliente.aceptaWhatsapp) {
    return 'No aceptó avisos por WhatsApp (se marca en "Editar datos").';
  }
  if (Number(cliente.saldo) <= 0) return 'No debe nada.';
  return null;
}

/**
 * Enlace que abre el chat con ese número en WhatsApp, con el mensaje ya
 * escrito (lo manda quien atiende, desde su propio WhatsApp).
 */
export function enlaceWhatsapp(numero: string, texto: string): string {
  return `https://wa.me/${numero}?text=${encodeURIComponent(texto)}`;
}
