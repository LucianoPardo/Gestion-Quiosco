import type { NestExpressApplication } from '@nestjs/platform-express';
import request from 'supertest';
import {
  crearApp,
  DUENO,
  EMPLEADO,
  iniciarSesion,
  PASSWORD_DEMO,
  type Agente,
} from './app-de-prueba.js';
import { COMERCIO, reiniciarBase } from './base-de-prueba.js';

/**
 * Agregar como empleado a alguien que ya tiene cuenta (por ejemplo, se
 * registró como cliente), con el código que genera en "Mis compras". Antes
 * no se podía: "Ya existe una cuenta con ese email".
 */
describe('Agregar un empleado con el código de su cuenta', () => {
  let app: NestExpressApplication;
  let dueno: Agente;
  let sofia: Agente;

  const generarCodigo = async (agente: Agente) =>
    (
      (await agente.post('/api/mi-cuenta/codigo').expect(201)).body as {
        codigo: string;
      }
    ).codigo;

  beforeAll(async () => {
    await reiniciarBase();
    app = await crearApp();
    dueno = await iniciarSesion(app, DUENO);
    // Sofía ya tenía cuenta: se registró como cliente.
    sofia = request.agent(app.getHttpServer());
    await sofia
      .post('/api/auth/registro-cliente')
      .send({
        nombre: 'Sofía Prieto',
        email: 'sofia@ejemplo.test',
        password: PASSWORD_DEMO,
      })
      .expect(201);
  });

  afterAll(() => app.close());

  it('con su código, el dueño ve su nombre y la agrega con sus permisos', async () => {
    const codigo = await generarCodigo(sofia);

    const { body: cuenta } = await dueno
      .post(`/api/comercios/${COMERCIO}/empleados/consultar-codigo`)
      .send({ codigo })
      .expect(200);
    expect(cuenta).toEqual({ nombre: 'Sofía Prieto' });

    const { body: empleada } = await dueno
      .post(`/api/comercios/${COMERCIO}/empleados/con-codigo`)
      .send({ codigo, permisos: { vender: true } })
      .expect(201);
    expect(empleada).toMatchObject({
      nombre: 'Sofía Prieto',
      email: 'sofia@ejemplo.test',
      permisos: { vender: true, cobrar: false },
    });

    // Entra con SU contraseña (el dueño no la conoce) y ya trabaja ahí.
    const { body: yo } = await sofia.get('/api/auth/yo').expect(200);
    expect(yo.debeCambiarPassword).toBe(false);
    expect(yo.comercios).toEqual([
      expect.objectContaining({ id: COMERCIO, rol: 'EMPLEADO' }),
    ]);
    await sofia.get(`/api/comercios/${COMERCIO}/ventas`).expect(200);

    // El código ya se usó.
    await dueno
      .post(`/api/comercios/${COMERCIO}/empleados/con-codigo`)
      .send({ codigo })
      .expect(400);
  });

  it('si ya trabaja ahí (o es el dueño), avisa', async () => {
    const { body: yaTrabaja } = await dueno
      .post(`/api/comercios/${COMERCIO}/empleados/consultar-codigo`)
      .send({ codigo: await generarCodigo(sofia) })
      .expect(409);
    expect(yaTrabaja.message).toBe('Sofía Prieto ya trabaja en este comercio');

    const { body: esElDueno } = await dueno
      .post(`/api/comercios/${COMERCIO}/empleados/con-codigo`)
      .send({ codigo: await generarCodigo(dueno) })
      .expect(409);
    expect(esElDueno.message).toBe('Rosa Medina es el dueño de este comercio');
  });

  it('solo el dueño puede agregar empleados', async () => {
    const empleado = await iniciarSesion(app, EMPLEADO);
    const otra = request.agent(app.getHttpServer());
    await otra
      .post('/api/auth/registro-cliente')
      .send({
        nombre: 'Otra Persona',
        email: 'otra.persona@ejemplo.test',
        password: PASSWORD_DEMO,
      })
      .expect(201);
    await empleado
      .post(`/api/comercios/${COMERCIO}/empleados/con-codigo`)
      .send({ codigo: await generarCodigo(otra) })
      .expect(403);
  });
});
