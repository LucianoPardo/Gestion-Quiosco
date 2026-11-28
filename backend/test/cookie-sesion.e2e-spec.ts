import type { NestExpressApplication } from '@nestjs/platform-express';
import request from 'supertest';
import { crearApp, DUENO, PASSWORD_DEMO } from './app-de-prueba.js';
import { reiniciarBase } from './base-de-prueba.js';

/** La cookie de sesión tal como la manda la API (Set-Cookie). */
function cookieDeSesion(encabezados: Record<string, unknown>): string {
  const cookies = encabezados['set-cookie'] as string[] | undefined;
  const sesion = cookies?.find((c) => c.startsWith('gq_sesion='));
  if (!sesion) throw new Error('La respuesta no trae la cookie de sesión');
  return sesion;
}

describe('Cookie de sesión', () => {
  let app: NestExpressApplication;

  beforeAll(async () => {
    await reiniciarBase();
    app = await crearApp();
  });

  afterAll(() => app.close());

  const login = () =>
    request(app.getHttpServer())
      .post('/api/auth/login')
      .send({ email: DUENO, password: PASSWORD_DEMO });

  it('en la compu (http://localhost): protegida, pero sin "solo HTTPS"', async () => {
    const { headers } = await login().expect(200);
    const cookie = cookieDeSesion(headers);
    expect(cookie).toMatch(/HttpOnly/i);
    expect(cookie).toMatch(/SameSite=Strict/i);
    expect(cookie).toMatch(/Path=\/api/i);
    expect(cookie).not.toMatch(/Secure/i);
  });

  it('por el link del túnel (llegó por HTTPS): "solo HTTPS"', async () => {
    const { headers } = await login()
      .set('X-Forwarded-Proto', 'https')
      .expect(200);
    const cookie = cookieDeSesion(headers);
    expect(cookie).toMatch(/Secure/i);
    expect(cookie).toMatch(/HttpOnly/i);
  });

  it('al cerrar sesión por el túnel, la borra con las mismas opciones', async () => {
    const { headers } = await request(app.getHttpServer())
      .post('/api/auth/logout')
      .set('X-Forwarded-Proto', 'https')
      .expect(204);
    const cookie = cookieDeSesion(headers);
    expect(cookie).toMatch(/Expires=Thu, 01 Jan 1970/i);
    expect(cookie).toMatch(/Secure/i);
  });
});
