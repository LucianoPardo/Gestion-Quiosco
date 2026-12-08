import type { NestExpressApplication } from '@nestjs/platform-express';
import request from 'supertest';
import {
  crearApp,
  DUENO,
  EMPLEADO,
  idDeCliente,
  iniciarSesion,
  type Agente,
} from './app-de-prueba.js';
import { COMERCIO, reiniciarBase } from './base-de-prueba.js';

describe('Mensajes de error en castellano', () => {
  let app: NestExpressApplication;
  let empleado: Agente;

  beforeAll(async () => {
    await reiniciarBase();
    app = await crearApp();
    empleado = await iniciarSesion(app, EMPLEADO);
  });

  afterAll(() => app.close());

  it('sin sesión: 401 "Tenés que iniciar sesión" (conserva el errorCode)', async () => {
    const respuesta = await request(app.getHttpServer())
      .get(`/api/comercios/${COMERCIO}/ventas`)
      .expect(401);
    expect(respuesta.body).toEqual({
      statusCode: 401,
      message: 'Tenés que iniciar sesión',
      errorCode: 'missing_credentials',
    });
  });

  it('sin permiso: 403 "No tenés permiso para hacer esto"', async () => {
    const carlos = await idDeCliente(empleado, 'Carlos Ruiz');
    const respuesta = await empleado
      .put(`/api/comercios/${COMERCIO}/clientes/${carlos}/credito`)
      .send({ habilitado: true })
      .expect(403);
    expect(respuesta.body).toEqual({
      statusCode: 403,
      message: 'No tenés permiso para hacer esto',
    });
  });

  it('ruta inexistente: 404 "No existe esa ruta"', async () => {
    const respuesta = await empleado.get('/api/no-existe').expect(404);
    expect(respuesta.body.message).toBe('No existe esa ruta');
  });

  it('JSON mal escrito: 400 en castellano', async () => {
    const respuesta = await empleado
      .post(`/api/comercios/${COMERCIO}/ventas`)
      .set('Content-Type', 'application/json')
      .send('{"tipo": "CONTADO",')
      .expect(400);
    expect(respuesta.body.message).toBe(
      'El cuerpo del pedido no es un JSON válido',
    );
  });

  it('los mensajes propios de la app no cambian', async () => {
    const respuesta = await request(app.getHttpServer())
      .post('/api/auth/login')
      .send({ email: DUENO, password: 'otra-clave' })
      .expect(401);
    expect(respuesta.body.message).toBe('Email o contraseña incorrectos');
  });
});
