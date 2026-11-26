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
import { reiniciarBase } from './base-de-prueba.js';

const FORMATO_CODIGO = /^[A-Z2-9]{4}-[A-Z2-9]{4}$/;
const CODIGO_INVALIDO = 'El código no es válido o ya se usó';

/** Panel del cliente: vinculación con código y lo que el cliente ve. */
describe('Panel del cliente', () => {
  let app: NestExpressApplication;
  let dueno: Agente;
  let empleado: Agente;
  let clienteCarlos: Agente;
  let carlos: number;
  let lucia: number;
  let marta: number;

  const generarCodigo = (clienteId: number) =>
    dueno.post(`/api/comercios/1/clientes/${clienteId}/codigo`);
  const registrarCliente = (agente: Agente, datos: object) =>
    agente.post('/api/auth/registro-cliente').send({
      nombre: 'Cliente de Prueba',
      password: PASSWORD_DEMO,
      ...datos,
    });

  beforeAll(async () => {
    await reiniciarBase();
    app = await crearApp();
    dueno = await iniciarSesion(app, DUENO);
    empleado = await iniciarSesion(app, EMPLEADO);
    carlos = await idDeCliente(dueno, 'Carlos Ruiz');
    lucia = await idDeCliente(dueno, 'Lucía Fernández');
    marta = await idDeCliente(dueno, 'Marta Gómez');
    clienteCarlos = request.agent(app.getHttpServer());
  });

  afterAll(() => app.close());

  it('el comercio genera un código; uno nuevo invalida el anterior', async () => {
    const { body: primero } = await generarCodigo(carlos).expect(201);
    expect(primero.codigo).toMatch(FORMATO_CODIGO);

    const { body: segundo } = await generarCodigo(carlos).expect(201);
    expect(segundo.codigo).not.toBe(primero.codigo);

    const conElViejo = await registrarCliente(clienteCarlos, {
      email: 'carlos@ejemplo.test',
      codigo: primero.codigo,
    }).expect(400);
    expect(conElViejo.body.message).toBe(CODIGO_INVALIDO);

    // En minúsculas y sin guion también vale.
    const { body: perfil } = await registrarCliente(clienteCarlos, {
      nombre: 'Carlos Ruiz',
      email: 'carlos@ejemplo.test',
      codigo: segundo.codigo.toLowerCase().replace('-', ''),
    }).expect(201);
    expect(perfil).toMatchObject({
      email: 'carlos@ejemplo.test',
      comercios: [],
      cuentasCliente: [{ comercioId: 1, nombre: 'Almacén La Esquina' }],
    });

    // El código sirve una sola vez.
    const otraVez = await registrarCliente(request.agent(app.getHttpServer()), {
      email: 'otro@ejemplo.test',
      codigo: segundo.codigo,
    }).expect(400);
    expect(otraVez.body.message).toBe(CODIGO_INVALIDO);
  });

  it('si la ficha ya está vinculada, no se genera otro código', async () => {
    const { body } = await generarCodigo(carlos).expect(409);
    expect(body.message).toContain('ya vinculó su cuenta');
  });

  it('el cliente ve sus comercios con cuánto debe', async () => {
    const { body } = await clienteCarlos
      .get('/api/mi-cuenta/comercios')
      .expect(200);
    expect(body).toEqual([
      {
        comercio: { id: 1, nombre: 'Almacén La Esquina' },
        saldo: '12400.00',
        puedeFiar: true,
        motivo: null,
      },
    ]);
  });

  it('ve su cuenta corriente, sin las notas internas de los pagos', async () => {
    await empleado
      .post(`/api/comercios/1/clientes/${carlos}/pagos`)
      .send({ monto: '400', nota: 'Nota interna del quiosco' })
      .expect(201);

    const { body } = await clienteCarlos
      .get('/api/mi-cuenta/comercios/1')
      .expect(200);
    const ultimo = body.movimientos.at(-1);
    expect(ultimo).toMatchObject({
      tipo: 'PAGO',
      descripcion: 'Pago en efectivo',
      saldo: '12000.00',
    });
    expect(body.credito).toMatchObject({
      limiteMonto: '50000.00',
      puedeFiar: true,
    });

    // El comercio sí ve la nota.
    const { body: vistaDelComercio } = await dueno
      .get(`/api/comercios/1/clientes/${carlos}/cuenta`)
      .expect(200);
    expect(vistaDelComercio.movimientos.at(-1).descripcion).toBe(
      'Pago en efectivo: Nota interna del quiosco',
    );
  });

  it('ve el detalle de sus compras, pero no las de otros clientes', async () => {
    const { body: cuenta } = await clienteCarlos
      .get('/api/mi-cuenta/comercios/1')
      .expect(200);
    const compra = cuenta.movimientos.find(
      (m: { tipo: string }) => m.tipo === 'VENTA_FIADA',
    );

    const { body } = await clienteCarlos
      .get(`/api/mi-cuenta/comercios/1/ventas/${compra.id}`)
      .expect(200);
    expect(body).toMatchObject({
      id: compra.id,
      total: '4900.00',
      anulacion: null,
    });
    expect(body.items).toHaveLength(2);
    expect(body).not.toHaveProperty('vendidoPor');

    // Una venta de Lucía "no existe" para Carlos.
    const { body: deLucia } = await dueno
      .get(`/api/comercios/1/clientes/${lucia}/cuenta`)
      .expect(200);
    await clienteCarlos
      .get(`/api/mi-cuenta/comercios/1/ventas/${deLucia.movimientos[0].id}`)
      .expect(404);
  });

  it('no ve comercios donde no es cliente ni puede usar las rutas del comercio', async () => {
    const { body } = await clienteCarlos
      .get('/api/mi-cuenta/comercios/99')
      .expect(404);
    expect(body.message).toBe('No tenés una cuenta en ese comercio');
    await clienteCarlos.get('/api/comercios/1/ventas').expect(403);
    await clienteCarlos
      .get(`/api/comercios/1/clientes/${carlos}/cuenta`)
      .expect(403);
  });

  it('un usuario que ya tiene cuenta suma un comercio con su código', async () => {
    const { body: codigo } = await generarCodigo(lucia).expect(201);
    const { body } = await empleado
      .post('/api/mi-cuenta/vincular')
      .send({ codigo: codigo.codigo })
      .expect(201);
    expect(body).toMatchObject({
      comercio: { id: 1 },
      saldo: '25000.00',
      puedeFiar: false,
    });

    // Tomás es empleado Y cliente del mismo comercio.
    const { body: yo } = await empleado.get('/api/auth/yo').expect(200);
    expect(yo.comercios).toEqual([
      expect.objectContaining({ id: 1, rol: 'EMPLEADO' }),
    ]);
    expect(yo.cuentasCliente).toEqual([
      { comercioId: 1, nombre: 'Almacén La Esquina' },
    ]);
  });

  it('si algo falla al vincular, el código sigue sirviendo', async () => {
    const { body: codigo } = await generarCodigo(marta).expect(201);

    // Tomás ya tiene una ficha en este comercio (la de Lucía).
    const yaVinculado = await empleado
      .post('/api/mi-cuenta/vincular')
      .send({ codigo: codigo.codigo })
      .expect(409);
    expect(yaVinculado.body.message).toBe(
      'Tu cuenta ya está vinculada a otra ficha de ese comercio',
    );

    // Email ya registrado: no se crea la cuenta.
    const emailRepetido = await registrarCliente(
      request.agent(app.getHttpServer()),
      {
        email: DUENO,
        codigo: codigo.codigo,
      },
    ).expect(409);
    expect(emailRepetido.body.message).toContain(
      'Ya existe una cuenta con ese email',
    );

    // Después de los dos intentos fallidos, el código sigue sirviendo.
    await registrarCliente(request.agent(app.getHttpServer()), {
      nombre: 'Marta Gómez',
      email: 'marta@ejemplo.test',
      codigo: codigo.codigo,
    }).expect(201);
  });

  it('un código con formato inválido se rechaza antes de buscarlo', async () => {
    const { body } = await empleado
      .post('/api/mi-cuenta/vincular')
      .send({ codigo: 'ABC' })
      .expect(400);
    expect(body.message).toEqual([
      'codigo: El código tiene 8 caracteres (ej.: K7M2-QX9P)',
    ]);
  });
});
