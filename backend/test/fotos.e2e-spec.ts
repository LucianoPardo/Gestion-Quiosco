import type { NestExpressApplication } from '@nestjs/platform-express';
import request from 'supertest';
import {
  crearApp,
  DUENO,
  EMPLEADO,
  idDeCliente,
  iniciarSesion,
  PASSWORD_DEMO,
  type Agente,
} from './app-de-prueba.js';
import { COMERCIO, reiniciarBase } from './base-de-prueba.js';

/** Un "JPG" mínimo: lo que importa para la API es que empiece con su firma. */
const JPG = Buffer.from([
  0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46, 0x00, 0x01,
]);
/** Un PNG mínimo (su firma de 8 bytes y algo más). */
const PNG = Buffer.from([
  0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d,
]);
// Va con el código del usuario (no con su id) y la versión de la foto.
const FORMATO_URL = /^\/api\/usuarios\/[0-9a-f]{12}\/foto\?v=\d+$/;

/** Fotos de perfil: subirlas, quitarlas y quién puede ver cuál. */
describe('Fotos de perfil', () => {
  let app: NestExpressApplication;
  let dueno: Agente;
  let empleado: Agente;
  let carlos: Agente;
  let lucia: Agente;
  let otroDueno: Agente;
  // URLs de las fotos de cada uno, a medida que las suben.
  let fotoEmpleado: string;
  let fotoDueno: string;
  let fotoCarlos: string;
  let fotoLucia: string;

  const subir = (agente: Agente, imagen: Buffer | string) =>
    agente.put('/api/auth/yo/foto').send({
      imagen: typeof imagen === 'string' ? imagen : imagen.toString('base64'),
    });

  /** Crea la cuenta de un cliente y la vincula con su ficha del comercio 1. */
  async function clienteConCuenta(nombre: string, email: string) {
    const clienteId = await idDeCliente(dueno, nombre);
    const { body } = await dueno
      .post(`/api/comercios/${COMERCIO}/clientes/${clienteId}/codigo`)
      .expect(201);
    const agente = request.agent(app.getHttpServer());
    await agente
      .post('/api/auth/registro-cliente')
      .send({ nombre, email, password: PASSWORD_DEMO })
      .expect(201);
    await agente
      .post('/api/mi-cuenta/vincular')
      .send({ codigo: body.codigo })
      .expect(201);
    return agente;
  }

  beforeAll(async () => {
    await reiniciarBase();
    app = await crearApp();
    dueno = await iniciarSesion(app, DUENO);
    empleado = await iniciarSesion(app, EMPLEADO);
    carlos = await clienteConCuenta('Carlos Ruiz', 'carlos@ejemplo.test');
    lucia = await clienteConCuenta('Lucía Fernández', 'lucia@ejemplo.test');
    // El dueño de otro comercio, que no tiene nada que ver con este.
    otroDueno = request.agent(app.getHttpServer());
    await otroDueno
      .post('/api/auth/registro')
      .send({
        nombre: 'Otro Dueño',
        email: 'otro@ejemplo.test',
        password: PASSWORD_DEMO,
        nombreComercio: 'Kiosco de Enfrente',
      })
      .expect(201);
  });

  afterAll(() => app.close());

  it('al principio nadie tiene foto', async () => {
    const { body } = await empleado.get('/api/auth/yo').expect(200);
    expect(body.foto).toBeNull();
  });

  it('cada uno sube su foto y el perfil trae la URL para verla', async () => {
    const { body: perfil } = await subir(empleado, JPG).expect(200);
    expect(perfil.foto).toMatch(FORMATO_URL);
    fotoEmpleado = perfil.foto;

    const foto = await empleado.get(fotoEmpleado).expect(200);
    expect(foto.headers['content-type']).toBe('image/jpeg');
    expect(foto.headers['cache-control']).toContain('immutable');
    expect(Buffer.compare(foto.body as Buffer, JPG)).toBe(0);

    const { body: yo } = await empleado.get('/api/auth/yo').expect(200);
    expect(yo.foto).toBe(fotoEmpleado);
  });

  it('al cambiar la foto cambia la URL, y se reconoce el formato por su contenido', async () => {
    // Espera un poco para que la fecha (la "versión") sea otra.
    await new Promise((listo) => setTimeout(listo, 20));
    const { body: perfil } = await subir(empleado, PNG).expect(200);
    expect(perfil.foto).toMatch(FORMATO_URL);
    expect(perfil.foto).not.toBe(fotoEmpleado);
    fotoEmpleado = perfil.foto;

    const foto = await empleado.get(fotoEmpleado).expect(200);
    expect(foto.headers['content-type']).toBe('image/png');
  });

  it('rechaza lo que no es una imagen y lo que pesa demasiado', async () => {
    const texto = await subir(
      empleado,
      Buffer.from('<script>alert(1)</script>'),
    ).expect(400);
    expect(texto.body.message).toEqual([
      'imagen: La foto tiene que ser una imagen JPG, PNG o WebP',
    ]);

    const roto = await subir(empleado, 'esto no es base64!').expect(400);
    expect(roto.body.message).toEqual([
      'imagen: La foto no llegó bien: probá de nuevo',
    ]);

    const pesada = await subir(
      empleado,
      Buffer.concat([JPG, Buffer.alloc(61 * 1024)]),
    ).expect(400);
    expect(pesada.body.message).toEqual([
      'imagen: La foto pesa demasiado: tiene que ser de 60 KB o menos',
    ]);

    await empleado
      .put('/api/auth/yo/foto')
      .send({ imagen: JPG.toString('base64'), usuarioId: 1 })
      .expect(400);

    // La foto que tenía sigue igual.
    const { body } = await empleado.get('/api/auth/yo').expect(200);
    expect(body.foto).toBe(fotoEmpleado);
  });

  it('sin sesión no se sube ni se ve ninguna foto', async () => {
    const anonimo = request(app.getHttpServer());
    await anonimo
      .put('/api/auth/yo/foto')
      .send({ imagen: JPG.toString('base64') })
      .expect(401);
    await anonimo.get(fotoEmpleado).expect(401);
  });

  it('el dueño y los empleados del comercio se ven entre ellos', async () => {
    const { body: empleados } = await dueno
      .get(`/api/comercios/${COMERCIO}/empleados`)
      .expect(200);
    const tomas = empleados.find(
      (e: { nombre: string }) => e.nombre === 'Tomás Herrera',
    );
    expect(tomas.foto).toBe(fotoEmpleado);
    await dueno.get(fotoEmpleado).expect(200);

    fotoDueno = (await subir(dueno, JPG).expect(200)).body.foto;
    await empleado.get(fotoDueno).expect(200);
  });

  it('ven las fotos de los clientes que vincularon su cuenta', async () => {
    fotoCarlos = (await subir(carlos, JPG).expect(200)).body.foto;
    fotoLucia = (await subir(lucia, JPG).expect(200)).body.foto;

    const { body: clientes } = await dueno
      .get(`/api/comercios/${COMERCIO}/clientes`)
      .expect(200);
    const fotoDe = (nombre: string) =>
      clientes.find((c: { nombre: string }) => c.nombre === nombre).foto;
    expect(fotoDe('Carlos Ruiz')).toBe(fotoCarlos);
    expect(fotoDe('Lucía Fernández')).toBe(fotoLucia);
    // Marta no tiene cuenta: no hay foto.
    expect(fotoDe('Marta Gómez')).toBeNull();

    await dueno.get(fotoCarlos).expect(200);
    await empleado.get(fotoCarlos).expect(200);
    await carlos.get(fotoCarlos).expect(200);
  });

  it('un cliente no ve las fotos de los empleados ni las de otros clientes', async () => {
    await carlos.get(fotoEmpleado).expect(404);
    await carlos.get(fotoDueno).expect(404);
    await carlos.get(fotoLucia).expect(404);
    await lucia.get(fotoCarlos).expect(404);
  });

  it('otro comercio no ve las fotos de este', async () => {
    await otroDueno.get(fotoDueno).expect(404);
    await otroDueno.get(fotoEmpleado).expect(404);
    await otroDueno.get(fotoCarlos).expect(404);
  });

  it('un empleado dado de baja ya no ve las fotos del comercio', async () => {
    const { body: empleados } = await dueno
      .get(`/api/comercios/${COMERCIO}/empleados`)
      .expect(200);
    const tomas = empleados.find(
      (e: { nombre: string }) => e.nombre === 'Tomás Herrera',
    );
    const ruta = `/api/comercios/${COMERCIO}/empleados/${tomas.id}`;

    await dueno.patch(ruta).send({ activo: false }).expect(200);
    await empleado.get(fotoDueno).expect(404);
    await empleado.get(fotoCarlos).expect(404);
    // La suya la sigue viendo.
    await empleado.get(fotoEmpleado).expect(200);

    await dueno.patch(ruta).send({ activo: true }).expect(200);
    await empleado.get(fotoDueno).expect(200);
  });

  it('quitar la foto vuelve a las iniciales', async () => {
    const { body: perfil } = await carlos
      .delete('/api/auth/yo/foto')
      .expect(200);
    expect(perfil.foto).toBeNull();
    await carlos.get(fotoCarlos).expect(404);
    await dueno.get(fotoCarlos).expect(404);

    // Quitarla de nuevo no es un error.
    await carlos.delete('/api/auth/yo/foto').expect(200);
  });

  it('una foto que no existe da 404', async () => {
    await dueno.get('/api/usuarios/ffffffffffff/foto').expect(404);
    // Un código mal escrito (o un id de los de antes) ni se busca.
    await dueno.get('/api/usuarios/9999/foto').expect(400);
    await dueno.get('/api/usuarios/abc/foto').expect(400);
  });
});
