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

const FORMATO_CODIGO = /^[A-Z2-9]{4}-[A-Z2-9]{4}$/;
const CODIGO_INVALIDO = 'El código no es válido o ya se usó';

/** Panel del cliente: vinculación con código y lo que el cliente ve. */

describe('Panel del cliente', () => {
  let app: NestExpressApplication;
  let dueno: Agente;
  let empleado: Agente;
  let clienteCarlos: Agente;
  let carlos: string;
  let lucia: string;
  let marta: string;

  const generarCodigo = (clienteId: string) =>
    dueno.post(`/api/comercios/${COMERCIO}/clientes/${clienteId}/codigo`);
  const registrarCliente = (agente: Agente, datos: object) =>
    agente.post('/api/auth/registro-cliente').send({
      nombre: 'Cliente de Prueba',
      password: PASSWORD_DEMO,
      ...datos,
    });
  const vincular = (agente: Agente, codigo: string) =>
    agente.post('/api/mi-cuenta/vincular').send({ codigo });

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

  it('el cliente crea su cuenta sin código y empieza sin comercios', async () => {
    const { body: perfil } = await registrarCliente(clienteCarlos, {
      nombre: 'Carlos Ruiz',
      email: 'carlos@ejemplo.test',
    }).expect(201);
    expect(perfil).toMatchObject({
      nombre: 'Carlos Ruiz',
      email: 'carlos@ejemplo.test',
      comercios: [],
      cuentasCliente: [],
    });

    // Queda con la sesión iniciada.
    const { body: comercios } = await clienteCarlos
      .get('/api/mi-cuenta/comercios')
      .expect(200);
    expect(comercios).toEqual([]);
  });

  it('no se crea otra cuenta con un email que ya existe', async () => {
    const { body } = await registrarCliente(
      request.agent(app.getHttpServer()),
      { email: DUENO },
    ).expect(409);
    expect(body.message).toBe('Ya existe una cuenta con ese email');
  });

  it('suma el comercio con su código; uno nuevo invalida el anterior', async () => {
    const { body: primero } = await generarCodigo(carlos).expect(201);
    expect(primero.codigo).toMatch(FORMATO_CODIGO);

    const { body: segundo } = await generarCodigo(carlos).expect(201);
    expect(segundo.codigo).not.toBe(primero.codigo);

    const conElViejo = await vincular(clienteCarlos, primero.codigo).expect(
      400,
    );
    expect(conElViejo.body.message).toBe(CODIGO_INVALIDO);

    // En minúsculas y sin guion también vale.
    const { body: comercio } = await vincular(
      clienteCarlos,
      segundo.codigo.toLowerCase().replace('-', ''),
    ).expect(201);
    expect(comercio).toMatchObject({
      comercio: { id: COMERCIO, nombre: 'Almacén La Esquina' },
    });
    const { body: yo } = await clienteCarlos.get('/api/auth/yo').expect(200);
    expect(yo.cuentasCliente).toEqual([
      { comercioId: COMERCIO, nombre: 'Almacén La Esquina' },
    ]);

    // El código sirve una sola vez.
    const otraPersona = request.agent(app.getHttpServer());
    await registrarCliente(otraPersona, { email: 'otro@ejemplo.test' }).expect(
      201,
    );
    const otraVez = await vincular(otraPersona, segundo.codigo).expect(400);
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
        comercio: { id: COMERCIO, nombre: 'Almacén La Esquina' },
        saldo: '12400.00',
        puedeFiar: true,
        motivo: null,
        recibePedidos: false,
        usaFiado: true,
      },
    ]);
  });

  it('ve su cuenta corriente, sin las notas internas de los pagos', async () => {
    await empleado
      .post(`/api/comercios/${COMERCIO}/clientes/${carlos}/pagos`)
      .send({ monto: '400', nota: 'Nota interna del quiosco' })
      .expect(201);

    const { body } = await clienteCarlos
      .get(`/api/mi-cuenta/comercios/${COMERCIO}`)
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
      .get(`/api/comercios/${COMERCIO}/clientes/${carlos}/cuenta`)
      .expect(200);
    expect(vistaDelComercio.movimientos.at(-1).descripcion).toBe(
      'Pago en efectivo: Nota interna del quiosco',
    );
  });

  it('ve el detalle de sus compras, pero no las de otros clientes', async () => {
    const { body: cuenta } = await clienteCarlos
      .get(`/api/mi-cuenta/comercios/${COMERCIO}`)
      .expect(200);
    const compra = cuenta.movimientos.find(
      (m: { tipo: string }) => m.tipo === 'VENTA_FIADA',
    );

    const { body } = await clienteCarlos
      .get(`/api/mi-cuenta/comercios/${COMERCIO}/ventas/${compra.id}`)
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
      .get(`/api/comercios/${COMERCIO}/clientes/${lucia}/cuenta`)
      .expect(200);
    await clienteCarlos
      .get(
        `/api/mi-cuenta/comercios/${COMERCIO}/ventas/${deLucia.movimientos[0].id}`,
      )
      .expect(404);
  });

  it('de una compra anulada ve cuándo se anuló, pero no el motivo (es interno)', async () => {
    const motivo = 'La cargó mal Tomás, era de otro cliente';
    const { body: venta } = await dueno
      .post(`/api/comercios/${COMERCIO}/ventas`)
      .send({
        tipo: 'CONTADO',
        clienteId: carlos,
        items: [
          { descripcion: 'Varios', precioUnitario: '100.00', cantidad: 1 },
        ],
      })
      .expect(201);
    await dueno
      .post(`/api/comercios/${COMERCIO}/ventas/${venta.id}/anular`)
      .send({ motivo })
      .expect(200);

    const { body: compra } = await clienteCarlos
      .get(`/api/mi-cuenta/comercios/${COMERCIO}/ventas/${venta.id}`)
      .expect(200);
    expect(compra.anulacion).toEqual({ anuladaEn: expect.any(String) });
    const { body: cuenta } = await clienteCarlos
      .get(`/api/mi-cuenta/comercios/${COMERCIO}`)
      .expect(200);
    expect(JSON.stringify(compra) + JSON.stringify(cuenta)).not.toContain(
      'Tomás',
    );
  });

  it('no ve comercios donde no es cliente ni puede usar las rutas del comercio', async () => {
    const { body } = await clienteCarlos
      .get('/api/mi-cuenta/comercios/ffffffffffff')
      .expect(404);
    expect(body.message).toBe('No tenés una cuenta en ese comercio');
    await clienteCarlos.get(`/api/comercios/${COMERCIO}/ventas`).expect(403);
    await clienteCarlos
      .get(`/api/comercios/${COMERCIO}/clientes/${carlos}/cuenta`)
      .expect(403);
  });

  it('un usuario que ya tiene cuenta suma un comercio con su código', async () => {
    const { body: codigo } = await generarCodigo(lucia).expect(201);
    const { body } = await vincular(empleado, codigo.codigo).expect(201);
    expect(body).toMatchObject({
      comercio: { id: COMERCIO },
      saldo: '25000.00',
      puedeFiar: false,
    });

    // Tomás es empleado Y cliente del mismo comercio.
    const { body: yo } = await empleado.get('/api/auth/yo').expect(200);
    expect(yo.comercios).toEqual([
      expect.objectContaining({ id: COMERCIO, rol: 'EMPLEADO' }),
    ]);
    expect(yo.cuentasCliente).toEqual([
      { comercioId: COMERCIO, nombre: 'Almacén La Esquina' },
    ]);
  });

  it('si algo falla al vincular, el código sigue sirviendo', async () => {
    const { body: codigo } = await generarCodigo(marta).expect(201);

    // Tomás ya tiene una ficha en este comercio (la de Lucía).
    const yaVinculado = await vincular(empleado, codigo.codigo).expect(409);
    expect(yaVinculado.body.message).toBe(
      'Tu cuenta ya está vinculada a otra ficha de ese comercio',
    );

    // Después del intento fallido, el código sigue sirviendo.
    const cuentaDeMarta = request.agent(app.getHttpServer());
    await registrarCliente(cuentaDeMarta, {
      nombre: 'Marta Gómez',
      email: 'marta@ejemplo.test',
    }).expect(201);
    await vincular(cuentaDeMarta, codigo.codigo).expect(201);
  });

  it('un código con formato inválido se rechaza antes de buscarlo', async () => {
    const { body } = await vincular(empleado, 'ABC').expect(400);
    expect(body.message).toEqual([
      'codigo: El código tiene 8 caracteres (ej.: K7M2-QX9P)',
    ]);
  });

  it('el dueño desvincula una cuenta unida a la ficha equivocada', async () => {
    const ruta = `/api/comercios/${COMERCIO}/clientes/${carlos}/desvincular`;
    // Solo el dueño.
    await empleado.post(ruta).expect(403);

    const { body: ficha } = await dueno.post(ruta).expect(200);
    expect(ficha).toMatchObject({ id: carlos, tieneCuenta: false });

    // Esa cuenta ya no ve nada de la ficha...
    const { body: comercios } = await clienteCarlos
      .get('/api/mi-cuenta/comercios')
      .expect(200);
    expect(comercios).toEqual([]);
    await clienteCarlos.get(`/api/mi-cuenta/comercios/${COMERCIO}`).expect(404);
    // ...y la ficha conserva su deuda.
    expect(ficha.saldo).not.toBe('0.00');

    // Ya no tiene cuenta: no hay nada que desvincular.
    const { body } = await dueno.post(ruta).expect(409);
    expect(body.message).toBe('Esta ficha no tiene una cuenta unida');

    // Se le puede dar un código para unirla de nuevo.
    await generarCodigo(carlos).expect(201);
  });
});
