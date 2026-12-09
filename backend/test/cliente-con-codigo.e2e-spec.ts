import type { NestExpressApplication } from '@nestjs/platform-express';
import request from 'supertest';
import { PrismaService } from '../src/prisma/prisma.service.js';
import {
  crearApp,
  DUENO,
  EMPLEADO,
  idDeCliente,
  iniciarSesion,
  PASSWORD_DEMO,
  saldoDe,
  type Agente,
} from './app-de-prueba.js';
import { COMERCIO, reiniciarBase } from './base-de-prueba.js';

const FORMATO_CODIGO = /^[A-Z2-9]{4}-[A-Z2-9]{4}$/;
const CODIGO_INVALIDO = [
  'codigo: El código no es válido, ya se usó o se venció. Pedile a la persona que genere otro.',
];
const HORA = 60 * 60 * 1000;

/**
 * El camino inverso al código de vinculación: el cliente genera SU código
 * y el comercio lo agrega con eso, sin llenar sus datos.
 */
describe('Agregar un cliente con el código de su cuenta', () => {
  let app: NestExpressApplication;
  let dueno: Agente;
  let empleado: Agente;
  let sofia: Agente;
  let lucia: Agente;

  const consultar = (agente: Agente, codigo: string) =>
    agente
      .post(`/api/comercios/${COMERCIO}/clientes/consultar-codigo`)
      .send({ codigo });
  const agregar = (agente: Agente, datos: object) =>
    agente.post(`/api/comercios/${COMERCIO}/clientes/con-codigo`).send(datos);
  const generarCodigo = async (agente: Agente): Promise<string> =>
    (await agente.post('/api/mi-cuenta/codigo').expect(201)).body.codigo;

  async function crearCuenta(nombre: string, email: string) {
    const agente = request.agent(app.getHttpServer());
    await agente
      .post('/api/auth/registro-cliente')
      .send({ nombre, email, password: PASSWORD_DEMO })
      .expect(201);
    return agente;
  }

  beforeAll(async () => {
    await reiniciarBase();
    app = await crearApp();
    dueno = await iniciarSesion(app, DUENO);
    empleado = await iniciarSesion(app, EMPLEADO);
    sofia = await crearCuenta('Sofía Paz', 'sofia@ejemplo.test');
    lucia = await crearCuenta('Lucía F.', 'lucia@ejemplo.test');
  });

  afterAll(() => app.close());

  it('el cliente genera su código, que vence en 24 horas', async () => {
    const { body: sinCodigo } = await sofia
      .get('/api/mi-cuenta/codigo')
      .expect(200);
    expect(sinCodigo).toEqual({ codigo: null, venceEn: null });

    const { body: nuevo } = await sofia
      .post('/api/mi-cuenta/codigo')
      .expect(201);
    expect(nuevo.codigo).toMatch(FORMATO_CODIGO);
    const faltan = new Date(nuevo.venceEn).getTime() - Date.now();
    expect(faltan).toBeGreaterThan(23.9 * HORA);
    expect(faltan).toBeLessThanOrEqual(24 * HORA);

    // Lo sigue viendo mientras está vigente.
    const { body: vigente } = await sofia
      .get('/api/mi-cuenta/codigo')
      .expect(200);
    expect(vigente).toEqual(nuevo);
  });

  it('generar otro invalida el anterior', async () => {
    const anterior = await generarCodigo(sofia);
    const nuevo = await generarCodigo(sofia);
    expect(nuevo).not.toBe(anterior);
    const viejo = await consultar(dueno, anterior).expect(400);
    expect(viejo.body.message).toEqual(CODIGO_INVALIDO);
    await consultar(dueno, nuevo).expect(200);
  });

  it('el comercio ve de quién es el código antes de agregarlo, sin gastarlo', async () => {
    const codigo = await generarCodigo(sofia);
    // Acepta minúsculas y espacios, como lo dicte el cliente.
    const { body } = await consultar(
      dueno,
      ` ${codigo.toLowerCase().replace('-', ' ')} `,
    ).expect(200);
    expect(body).toEqual({ nombre: 'Sofía Paz' });
    // No se gastó.
    await consultar(dueno, codigo).expect(200);

    const inventado = await consultar(dueno, 'ZZZZ-ZZZZ').expect(400);
    expect(inventado.body.message).toEqual(CODIGO_INVALIDO);
  });

  it('hace falta el permiso "Clientes"; la deuda de la libreta, solo el dueño', async () => {
    const codigo = await generarCodigo(sofia);
    await consultar(empleado, codigo).expect(403);
    await agregar(empleado, { codigo }).expect(403);

    // El dueño le da el permiso a Tomás.
    const { body: empleados } = await dueno
      .get(`/api/comercios/${COMERCIO}/empleados`)
      .expect(200);
    const tomas = empleados.find(
      (e: { nombre: string }) => e.nombre === 'Tomás Herrera',
    );
    await dueno
      .patch(`/api/comercios/${COMERCIO}/empleados/${tomas.id}`)
      .send({ permisos: { gestionarClientes: true } })
      .expect(200);

    await consultar(empleado, codigo).expect(200);
    await agregar(empleado, { codigo, saldoInicial: '3500' }).expect(403);
    // El código no se gastó en el intento fallido.
    await consultar(empleado, codigo).expect(200);
  });

  it('lo agrega como cliente nuevo, ya vinculado y con la deuda de la libreta', async () => {
    const codigo = await generarCodigo(sofia);
    const { body: ficha } = await agregar(dueno, {
      codigo,
      saldoInicial: '3500',
    }).expect(201);
    expect(ficha).toMatchObject({
      nombre: 'Sofía Paz',
      tieneCuenta: true,
      saldo: '3500.00',
      telefono: null,
    });

    // El código se gastó.
    await consultar(dueno, codigo).expect(400);
    const { body: suCodigo } = await sofia
      .get('/api/mi-cuenta/codigo')
      .expect(200);
    expect(suCodigo.codigo).toBeNull();

    // La clienta ya ve el comercio en su panel, con lo que debe.
    const { body: comercios } = await sofia
      .get('/api/mi-cuenta/comercios')
      .expect(200);
    expect(comercios).toHaveLength(1);
    expect(comercios[0]).toMatchObject({
      comercio: { id: COMERCIO },
      saldo: '3500.00',
    });
    const { body: cuenta } = await sofia
      .get(`/api/mi-cuenta/comercios/${COMERCIO}`)
      .expect(200);
    expect(cuenta.movimientos[0]).toMatchObject({
      descripcion: 'Saldo inicial (deuda de la libreta)',
    });
  });

  it('si ya es cliente del comercio, avisa y no crea otra ficha (ni gasta el código)', async () => {
    const codigo = await generarCodigo(sofia);
    const consulta = await consultar(dueno, codigo).expect(409);
    expect(consulta.body.message).toBe(
      'Sofía Paz ya es cliente de este comercio',
    );
    await agregar(dueno, { codigo }).expect(409);

    // Si el comercio le cambió el nombre en la ficha, también lo dice.
    const sofiaId = await idDeCliente(dueno, 'Sofía Paz');
    await dueno
      .patch(`/api/comercios/${COMERCIO}/clientes/${sofiaId}`)
      .send({ nombre: 'Sofi del kiosco' })
      .expect(200);
    const otraVez = await consultar(dueno, codigo).expect(409);
    expect(otraVez.body.message).toBe(
      'Sofía Paz ya es cliente de este comercio (figura como «Sofi del kiosco»)',
    );

    const { body } = await sofia.get('/api/mi-cuenta/codigo').expect(200);
    expect(body.codigo).toBe(codigo);
  });

  it('lo une a la ficha que ya tenían anotada, que conserva su deuda', async () => {
    const luciaId = await idDeCliente(dueno, 'Lucía Fernández');
    const deuda = await saldoDe(dueno, luciaId);
    const codigo = await generarCodigo(lucia);

    // La deuda ya está en la ficha: no se carga otra.
    const conDeuda = await agregar(dueno, {
      codigo,
      clienteId: luciaId,
      saldoInicial: '1000',
    }).expect(400);
    expect(conDeuda.body.message).toEqual([
      'saldoInicial: Si lo unís a una ficha que ya tenías, su deuda ya está cargada ahí',
    ]);
    await agregar(dueno, { codigo, clienteId: 'ffffffffffff' }).expect(404);

    const { body: ficha } = await agregar(dueno, {
      codigo,
      clienteId: luciaId,
    }).expect(201);
    // La ficha conserva su nombre y su deuda: no se crea otra.
    expect(ficha).toMatchObject({
      id: luciaId,
      nombre: 'Lucía Fernández',
      tieneCuenta: true,
      saldo: deuda,
    });
    const { body: clientes } = await dueno
      .get(`/api/comercios/${COMERCIO}/clientes`)
      .query({ buscar: 'Lucía', incluirInactivos: true })
      .expect(200);
    expect(clientes).toHaveLength(1);

    // Ella ve lo que debe y sus compras de antes.
    const { body: cuenta } = await lucia
      .get(`/api/mi-cuenta/comercios/${COMERCIO}`)
      .expect(200);
    expect(cuenta.saldo).toBe(deuda);
    expect(cuenta.movimientos.length).toBeGreaterThan(0);
  });

  it('no une una cuenta a una ficha que ya tiene otra', async () => {
    const luciaId = await idDeCliente(dueno, 'Lucía Fernández');
    const otra = await crearCuenta('Otra Persona', 'otra@ejemplo.test');
    const codigo = await generarCodigo(otra);
    const { body } = await agregar(dueno, {
      codigo,
      clienteId: luciaId,
    }).expect(409);
    expect(body.message).toBe(
      'Esa ficha ya está unida a otra cuenta. Elegí otra, o agregalo como cliente nuevo.',
    );
    // El código sigue sirviendo para agregarla como cliente nueva.
    await agregar(dueno, { codigo }).expect(201);
  });

  it('un código vencido no sirve', async () => {
    const codigo = await generarCodigo(lucia);
    await app.get(PrismaService).usuario.updateMany({
      where: { email: 'lucia@ejemplo.test' },
      data: { codigoPersonalVenceEn: new Date(Date.now() - 1000) },
    });
    const { body } = await consultar(dueno, codigo).expect(400);
    expect(body.message).toEqual(CODIGO_INVALIDO);
    const { body: suCodigo } = await lucia
      .get('/api/mi-cuenta/codigo')
      .expect(200);
    expect(suCodigo).toEqual({ codigo: null, venceEn: null });
  });

  it('sin sesión no se genera ni se usa ningún código', async () => {
    const anonimo = request(app.getHttpServer());
    await anonimo.post('/api/mi-cuenta/codigo').expect(401);
    await anonimo
      .post(`/api/comercios/${COMERCIO}/clientes/consultar-codigo`)
      .send({ codigo: 'ABCD-EFGH' })
      .expect(401);
  });
});
