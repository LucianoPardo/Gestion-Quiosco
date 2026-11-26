import type { CookieOptions } from 'express';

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
 * - secure: solo viaja por HTTPS (en producción).
 * - path '/api': solo se envía a la API.
 */
export function opcionesCookieSesion(produccion: boolean): CookieOptions {
  return {
    httpOnly: true,
    sameSite: 'strict',
    secure: produccion,
    path: '/api',
    maxAge: DURACION_SESION_MS,
  };
}
