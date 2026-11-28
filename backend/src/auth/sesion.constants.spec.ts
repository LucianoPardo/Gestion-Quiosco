import type { Request } from 'express';
import { llegoPorHttps, opcionesCookieSesion } from './sesion.constants.js';

/** Un pedido de mentira con lo único que mira `llegoPorHttps`. */
function pedido(encabezado?: string | string[], secure = false): Request {
  return {
    secure,
    headers:
      encabezado === undefined ? {} : { 'x-forwarded-proto': encabezado },
  } as unknown as Request;
}

describe('llegoPorHttps', () => {
  it('sin intermediario y sin HTTPS: no', () => {
    expect(llegoPorHttps(pedido())).toBe(false);
  });

  it('con el aviso de Cloudflare (X-Forwarded-Proto: https): sí', () => {
    expect(llegoPorHttps(pedido('https'))).toBe(true);
    expect(llegoPorHttps(pedido('HTTPS'))).toBe(true);
  });

  it('si pasó por varios intermediarios, manda el primero (el del navegador)', () => {
    expect(llegoPorHttps(pedido('https, http'))).toBe(true);
    expect(llegoPorHttps(pedido('http, https'))).toBe(false);
    expect(llegoPorHttps(pedido(['https', 'http']))).toBe(true);
  });

  it('con X-Forwarded-Proto: http, no', () => {
    expect(llegoPorHttps(pedido('http'))).toBe(false);
  });

  it('si el servidor mismo recibió HTTPS, sí', () => {
    expect(llegoPorHttps(pedido(undefined, true))).toBe(true);
  });
});

describe('opcionesCookieSesion', () => {
  it('siempre httpOnly, sameSite strict y solo para /api', () => {
    for (const secure of [true, false]) {
      expect(opcionesCookieSesion(secure)).toMatchObject({
        httpOnly: true,
        sameSite: 'strict',
        path: '/api',
        secure,
      });
    }
  });
});
