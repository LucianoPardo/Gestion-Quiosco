/**
 * Pasa un teléfono como lo anota el comercio ("11 5555-0101",
 * "011 15 5555-0101", "+54 9 11 5555-0101") al formato que pide WhatsApp:
 * solo dígitos, con el código del país adelante ("541155550101").
 *
 * Los celulares de Argentina son el código de área más el número, 10
 * dígitos en total, sin el 0 de larga distancia ni el 15. Para WhatsApp
 * van con 54 adelante y SIN el 9 de celular: así los manda el propio panel
 * de Meta. Con el 9, Meta los rechazó en las pruebas (como si fueran otro
 * número).
 *
 * Devuelve null si no se puede armar el número completo: por ejemplo, si
 * falta el código de área ("5555-0101" o "15 5555-0101").
 */
export function aNumeroWhatsapp(
  telefono: string | null | undefined,
): string | null {
  const texto = telefono?.trim() ?? '';
  let digitos = texto.replace(/\D/g, '');
  if (digitos === '') return null;

  // Un número de otro país, escrito con + y su código: va tal cual.
  if (texto.startsWith('+') && !digitos.startsWith('54')) {
    return digitos.length >= 8 && digitos.length <= 15 ? digitos : null;
  }

  if (digitos.startsWith('54')) {
    digitos = digitos.slice(2);
    // Los códigos de área no empiezan con 9: si está, es el de celular.
    if (digitos.startsWith('9')) digitos = digitos.slice(1);
  }
  if (digitos.startsWith('0')) digitos = digitos.slice(1);
  if (digitos.length === 12) digitos = sinEl15(digitos);

  // Los códigos de área de Argentina empiezan con 11, 2 o 3.
  if (digitos.length !== 10 || !/^(11|[23])/.test(digitos)) return null;
  return `54${digitos}`;
}

/**
 * Saca el 15 que va después del código de área. Buenos Aires tiene un
 * código de 2 dígitos (11); el resto del país, de 3 o 4.
 */
function sinEl15(digitos: string): string {
  const largos = digitos.startsWith('11') ? [2] : [3, 4];
  for (const largo of largos) {
    if (digitos.slice(largo, largo + 2) === '15') {
      return digitos.slice(0, largo) + digitos.slice(largo + 2);
    }
  }
  return digitos;
}

/** El aviso para cuando no se puede armar el número. */
export const MENSAJE_TELEFONO_INCOMPLETO =
  'Para mandarle avisos por WhatsApp, cargá el teléfono con el código de área (ej.: 11 5555-0101).';

/**
 * El número para abrir el chat desde un enlace (https://wa.me/...), o null
 * si no se puede armar. Para los celulares de Argentina va CON el 9
 * ("5491155550101"): es el formato de los enlaces de WhatsApp, distinto del
 * que pide la API de Meta (ver aNumeroWhatsapp).
 */
export function aNumeroParaEnlace(
  telefono: string | null | undefined,
): string | null {
  const numero = aNumeroWhatsapp(telefono);
  if (numero === null) return null;
  return numero.startsWith('54') ? `549${numero.slice(2)}` : numero;
}
