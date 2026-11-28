import type { CookieOptions, Request } from 'express';

/** Nombre de la cookie que guarda el token de sesión. */
export const COOKIE_SESION = 'gq_sesion';

/** Una sesión dura una jornada de trabajo. */
export const DURACION_SESION = '12h';
const DURACION_SESION_MS = 12 * 60 * 60 * 1000;

/**
 * Opciones de la cookie de sesión:
 * - httpOnly: el JavaScript de la página no puede leerla (protege de XSS).
 * - sameSite 'strict': el navegador no la envía en pedidos que vienen de
 *   otros sitios (protege de CSRF).
 * - secure: solo viaja por HTTPS. Se pide en producción y cuando el pedido
 *   llegó por HTTPS (ver `llegoPorHttps`).
 * - path '/api': solo se envía a la API.
 */
export function opcionesCookieSesion(secure: boolean): CookieOptions {
  return {
    httpOnly: true,
    sameSite: 'strict',
    secure,
    path: '/api',
    maxAge: DURACION_SESION_MS,
  };
}

/**
 * Si el navegador se conectó por HTTPS. Cuando la app se comparte con el
 * túnel de Cloudflare (compartir.mjs), el navegador habla HTTPS con
 * Cloudflare, y Cloudflare le pasa el pedido a esta compu avisando cómo
 * llegó, en el encabezado X-Forwarded-Proto.
 *
 * No hace falta comprobar quién manda ese encabezado: lo peor que puede
 * lograr alguien que lo invente es que su propia cookie quede marcada como
 * "solo HTTPS", es decir, más protegida.
 */
export function llegoPorHttps(req: Request): boolean {
  const encabezado = req.headers['x-forwarded-proto'];
  const valor = Array.isArray(encabezado) ? encabezado[0] : encabezado;
  // Si pasó por varios intermediarios, el primero es el del navegador.
  const primero = valor?.split(',')[0]?.trim().toLowerCase();
  return req.secure || primero === 'https';
}
