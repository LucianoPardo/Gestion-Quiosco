import type { NestExpressApplication } from '@nestjs/platform-express';
import request from 'supertest';
import {
  crearApp,
  DUENO,
  EMPLEADO,
  idDeProducto,
  iniciarSesion,
  PASSWORD_DEMO,
  type Agente,
} from './app-de-prueba.js';
import { COMERCIO, reiniciarBase } from './base-de-prueba.js';

/** Lo que sumó el día 7: el detalle en el historial y las contraseñas. */
describe('Historial y contraseñas', () => {
  let app: NestExpressApplication;
  let dueno: Agente;
  let empleado: Agente;

  beforeAll(async () => {
    await reiniciarBase();
    app = await crearApp();
    dueno = await iniciarSesion(app, DUENO);
    empleado = await iniciarSesion(app, EMPLEADO);
  });

  afterAll(() => app.close());

  const ingresar = (email: string, password: string) =>
    request(app.getHttpServer())
      .post('/api/auth/login')
      .send({ email, password });

  it('el historial de ventas dice qué se vendió en cada una', async () => {
    const alfajor = await idDeProducto(dueno, 'Alfajor triple');
    await empleado
      .post(`/api/comercios/${COMERCIO}/ventas`)
      .send({
        tipo: 'CONTADO',
        items: [
          { productoId: alfajor, cantidad: 2 },
          { descripcion: 'Varios', precioUnitario: '500', cantidad: 1 },
        ],
      })
      .expect(201);

    const { body } = await dueno
      .get(`/api/comercios/${COMERCIO}/ventas?porPagina=1`)
      .expect(200);
    expect(body.resultados[0]).toMatchObject({
      descripcion: 'Alfajor triple x2, Varios',
      total: '2900.00',
    });
  });

  it('cada uno cambia su contraseña, confirmando la actual', async () => {
    const ruta = '/api/auth/cambiar-password';
    const mal = await empleado
      .post(ruta)
      .send({ actual: 'otra-cosa', nueva: 'Nueva2026!' })
      .expect(400);
    expect(mal.body.message).toEqual([
      'actual: La contraseña actual no es correcta',
    ]);

    const corta = await empleado
      .post(ruta)
      .send({ actual: PASSWORD_DEMO, nueva: '123' })
      .expect(400);
    expect(corta.body.message).toEqual([
      'nueva: La contraseña debe tener al menos 8 caracteres',
    ]);

    await empleado
      .post(ruta)
      .send({ actual: PASSWORD_DEMO, nueva: 'Nueva2026!' })
      .expect(204);
    await ingresar(EMPLEADO, PASSWORD_DEMO).expect(401);
    await ingresar(EMPLEADO, 'Nueva2026!').expect(200);

    // Sin sesión, no.
    await request(app.getHttpServer())
      .post(ruta)
      .send({ actual: PASSWORD_DEMO, nueva: 'Nueva2026!' })
      .expect(401);
  });

  it('cada uno cambia su nombre, pero no su email', async () => {
    const { body } = await empleado
      .patch('/api/auth/yo')
      .send({ nombre: '  Tomás H.  ' })
      .expect(200);
    expect(body).toMatchObject({ nombre: 'Tomás H.', email: EMPLEADO });

    await empleado.patch('/api/auth/yo').send({ nombre: 'T' }).expect(400);
    await empleado
      .patch('/api/auth/yo')
      .send({ nombre: 'Tomás', email: 'otro@ejemplo.test' })
      .expect(400);
    await request(app.getHttpServer())
      .patch('/api/auth/yo')
      .send({ nombre: 'Nadie' })
      .expect(401);

    // Se deja como estaba (las otras pruebas lo buscan por su nombre).
    await empleado
      .patch('/api/auth/yo')
      .send({ nombre: 'Tomás Herrera' })
      .expect(200);
  });

  it('el dueño le pone una contraseña nueva a un empleado', async () => {
    const { body: empleados } = await dueno
      .get(`/api/comercios/${COMERCIO}/empleados`)
      .expect(200);
    const tomas = empleados[0].id as string;
    const ruta = `/api/comercios/${COMERCIO}/empleados/${tomas}/password`;

    // Un empleado no puede, aunque sea para sí mismo.
    await empleado.put(ruta).send({ password: 'Robada2026!' }).expect(403);

    await dueno.put(ruta).send({ password: 'Olvido2026!' }).expect(204);
    await ingresar(EMPLEADO, 'Olvido2026!').expect(200);

    // La membresía del dueño no es la de un empleado: "no existe".
    const { body: yo } = await dueno.get('/api/auth/yo').expect(200);
    expect(yo.comercios[0].rol).toBe('DUENO');
    await dueno
      .put(`/api/comercios/${COMERCIO}/empleados/ffffffffffff/password`)
      .send({ password: 'Olvido2026!' })
      .expect(404);
  });

  it('no si la cuenta del empleado también se usa en otro comercio', async () => {
    // Otro comercio, donde Tomás es cliente.
    const otroDueno = request.agent(app.getHttpServer());
    const { body: perfil } = await otroDueno
      .post('/api/auth/registro')
      .send({
        nombre: 'Otra Dueña',
        email: 'otra@ejemplo.test',
        password: PASSWORD_DEMO,
        nombreComercio: 'Kiosco de Enfrente',
      })
      .expect(201);
    const otroComercio = perfil.comercios[0].id as string;
    const { body: ficha } = await otroDueno
      .post(`/api/comercios/${otroComercio}/clientes`)
      .send({ nombre: 'Tomás Herrera' })
      .expect(201);
    const { body: codigo } = await otroDueno
      .post(`/api/comercios/${otroComercio}/clientes/${ficha.id}/codigo`)
      .expect(201);
    const tomas = await iniciarSesion(app, EMPLEADO, 'Olvido2026!');
    // La contraseña se la eligió el dueño: hasta que elija la suya, no
    // puede unir su cuenta a otro comercio.
    await tomas
      .post('/api/mi-cuenta/vincular')
      .send({ codigo: codigo.codigo })
      .expect(403);
    await tomas
      .post('/api/auth/cambiar-password')
      .send({ actual: 'Olvido2026!', nueva: 'Propia2026!' })
      .expect(204);
    await tomas
      .post('/api/mi-cuenta/vincular')
      .send({ codigo: codigo.codigo })
      .expect(201);

    const { body: empleados } = await dueno
      .get(`/api/comercios/${COMERCIO}/empleados`)
      .expect(200);
    const { body } = await dueno
      .put(`/api/comercios/${COMERCIO}/empleados/${empleados[0].id}/password`)
      .send({ password: 'Tomada2026!' })
      .expect(409);
    expect(body.message).toBe(
      'La cuenta de Tomás Herrera también se usa en otro comercio: tiene que cambiar su contraseña desde su propia cuenta.',
    );
    await ingresar(EMPLEADO, 'Propia2026!').expect(200);
  });

  it('un empleado nuevo, hasta que elige su contraseña, solo puede cambiarla', async () => {
    const { body: creado } = await dueno
      .post(`/api/comercios/${COMERCIO}/empleados`)
      .send({
        nombre: 'Paula Nueva',
        email: 'paula.nueva@ejemplo.test',
        password: 'DelDueno2026!',
        permisos: { vender: true },
      })
      .expect(201);
    expect(creado.email).toBe('paula.nueva@ejemplo.test');

    const paula = await iniciarSesion(
      app,
      'paula.nueva@ejemplo.test',
      'DelDueno2026!',
    );
    const { body: yo } = await paula.get('/api/auth/yo').expect(200);
    expect(yo.debeCambiarPassword).toBe(true);

    // Nada más: ni el comercio, ni el panel de cliente, ni su nombre.
    const { body: error } = await paula
      .get(`/api/comercios/${COMERCIO}/ventas`)
      .expect(403);
    expect(error.message).toBe('Antes de seguir, elegí tu propia contraseña.');
    await paula.get('/api/mi-cuenta/comercios').expect(403);
    await paula.post('/api/mi-cuenta/codigo').expect(403);
    await paula.patch('/api/auth/yo').send({ nombre: 'Pau' }).expect(403);

    // Repetir la del dueño no sirve: tiene que ser otra.
    await paula
      .post('/api/auth/cambiar-password')
      .send({ actual: 'DelDueno2026!', nueva: 'DelDueno2026!' })
      .expect(400);
    await paula
      .post('/api/auth/cambiar-password')
      .send({ actual: 'DelDueno2026!', nueva: 'DePaula2026!' })
      .expect(204);

    const { body: despues } = await paula.get('/api/auth/yo').expect(200);
    expect(despues.debeCambiarPassword).toBe(false);
    await paula.get(`/api/comercios/${COMERCIO}/ventas`).expect(200);
  });
});
