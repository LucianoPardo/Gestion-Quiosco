import type { NestExpressApplication } from '@nestjs/platform-express';
import { JwtService } from '@nestjs/jwt';
import request from 'supertest';
import { COOKIE_SESION } from '../src/auth/sesion.constants.js';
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

  it('el token guarda el código del usuario, no su id', async () => {
    const { headers, body } = await login().expect(200);
    const token = cookieDeSesion(headers).split(';')[0].split('=')[1];
    // El token está firmado, no cifrado: cualquiera puede leer lo que guarda.
    const datos = JSON.parse(
      Buffer.from(token.split('.')[1], 'base64url').toString(),
    );
    expect(datos.sub).toMatch(/^[0-9a-f]{12}$/);
    expect(datos.sub).toBe(body.id);
  });

  it('un token sin un código válido no abre ninguna sesión', async () => {
    // Tokens bien firmados (con la clave de la app), pero con otro contenido.
    const jwt = app.get(JwtService);
    const yoCon = (token: string) =>
      request(app.getHttpServer())
        .get('/api/auth/yo')
        .set('Cookie', `${COOKIE_SESION}=${token}`);

    // Uno de antes (guardaba el id): pide entrar de nuevo.
    await yoCon(await jwt.signAsync({ sub: '1' })).expect(401);
    // Sin código: no tiene que tomar a cualquier usuario.
    await yoCon(await jwt.signAsync({})).expect(401);
    await yoCon(await jwt.signAsync({ sub: '' })).expect(401);
    // Bien escrito pero de nadie.
    await yoCon(await jwt.signAsync({ sub: 'ffffffffffff' })).expect(401);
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
