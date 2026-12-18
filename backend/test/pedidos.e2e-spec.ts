import type { NestExpressApplication } from '@nestjs/platform-express';
import request from 'supertest';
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

const A = `/api/comercios/${COMERCIO}`;
const MIO = `/api/mi-cuenta/comercios/${COMERCIO}`;

interface Pedido {
  id: string;
  numero: number;
  estado: string;
  total: string;
  ventaId: string | null;
}

/** Los clientes piden desde su panel, en uno de sus comercios. */
describe('Pedidos de los clientes', () => {
  let app: NestExpressApplication;
  let dueno: Agente;
  let empleado: Agente;
  /** Cliente de A, con crédito de $50.000 y $12.400 de deuda. */
  let carlos: Agente;
  let carlosId: string;
  /** Cliente de A, sin crédito. */
  let marta: Agente;
  let martaId: string;

  beforeAll(async () => {
    await reiniciarBase();
    app = await crearApp();
    dueno = await iniciarSesion(app, DUENO);
    empleado = await iniciarSesion(app, EMPLEADO);
    carlosId = await idDeCliente(dueno, 'Carlos Ruiz');
    martaId = await idDeCliente(dueno, 'Marta Gómez');
    carlos = await cuentaDe('carlos@ejemplo.test', dueno, A, carlosId);
    marta = await cuentaDe('marta@ejemplo.test', dueno, A, martaId);
  });

  afterAll(() => app.close());

  /** Crea una cuenta de cliente y la une con su ficha en un comercio. */
  async function cuentaDe(
    email: string,
    duenoDelComercio: Agente,
    base: string,
    clienteId: string,
  ): Promise<Agente> {
    const agente = request.agent(app.getHttpServer());
    await agente
      .post('/api/auth/registro-cliente')
      .send({ nombre: 'Cliente de Prueba', email, password: PASSWORD_DEMO })
      .expect(201);
    await vincular(agente, duenoDelComercio, base, clienteId);
    return agente;
  }
  async function vincular(
    agente: Agente,
    duenoDelComercio: Agente,
    base: string,
    clienteId: string,
  ) {
    const { body } = await duenoDelComercio
      .post(`${base}/clientes/${clienteId}/codigo`)
      .expect(201);
    await agente
      .post('/api/mi-cuenta/vincular')
      .send({ codigo: (body as { codigo: string }).codigo })
      .expect(201);
  }

  const recibir = (recibePedidos: boolean) =>
    dueno.patch(A).send({ recibePedidos }).expect(200);
  const crearProducto = async (datos: object): Promise<string> =>
    (
      await dueno
        .post(`${A}/productos`)
        .send({ precio: '1000', costo: '600', ...datos })
        .expect(201)
    ).body.id;
  const stockDe = async (id: string): Promise<number | null> =>
    (
      (await dueno.get(`${A}/productos`).expect(200)).body as {
        id: string;
        stock: number | null;
      }[]
    ).find((p) => p.id === id)!.stock;
  const pedir = (agente: Agente, datos: object) =>
    agente.post(`${MIO}/pedidos`).send({ tipo: 'CONTADO', ...datos });
  const pedido = async (agente: Agente, datos: object): Promise<Pedido> =>
    (await pedir(agente, datos).expect(201)).body;
  const entregar = (
    { id }: Pedido,
    clienteId: string,
    datos: object,
    agente = dueno,
  ) =>
    agente
      .post(`${A}/ventas`)
      .send({ tipo: 'CONTADO', clienteId, pedidoId: id, ...datos });
  const rechazar = ({ id }: Pedido) =>
    dueno
      .post(`${A}/pedidos/${id}/rechazar`)
      .send({ motivo: 'Fin de la prueba' })
      .expect(200);

  /** Los códigos de respuesta, de menor a mayor: no importa quién llegó antes. */
  const estados = (respuestas: { status: number }[]) =>
    respuestas.map((r) => r.status).sort((a, b) => a - b);

  it('arranca apagado, y solo el dueño lo activa', async () => {
    expect((await dueno.get(A).expect(200)).body.recibePedidos).toBe(false);
    await carlos.get(`${MIO}/productos`).expect(409);
    expect((await carlos.get(`${MIO}/pedidos`).expect(200)).body).toEqual({
      recibePedidos: false,
      maximoAbiertos: 3,
      pedidos: [],
    });

    await empleado.patch(A).send({ recibePedidos: true }).expect(403);
    await recibir(true);
    const { body } = await carlos.get('/api/mi-cuenta/comercios').expect(200);
    expect(body[0]).toMatchObject({
      comercio: { id: COMERCIO },
      recibePedidos: true,
    });
  });

  it('el catálogo no muestra costos, ganancia ni cuántas unidades hay', async () => {
    await crearProducto({ nombre: 'Ped Con', stock: 5 });
    await crearProducto({ nombre: 'Ped Cero', stock: 0 });
    await crearProducto({ nombre: 'Ped Sin Contar' });
    const { body } = await carlos.get(`${MIO}/productos`).expect(200);
    const deLaPrueba = body.productos.filter((p: { nombre: string }) =>
      p.nombre.startsWith('Ped '),
    );
    // toEqual con todas las claves: si se filtra una de más, falla.
    expect(deLaPrueba).toEqual([
      {
        id: expect.any(String),
        nombre: 'Ped Cero',
        medida: 'UNIDAD',
        precio: '1000.00',
        disponible: false,
      },
      {
        id: expect.any(String),
        nombre: 'Ped Con',
        medida: 'UNIDAD',
        precio: '1000.00',
        disponible: true,
      },
      {
        id: expect.any(String),
        nombre: 'Ped Sin Contar',
        medida: 'UNIDAD',
        precio: '1000.00',
        disponible: true,
      },
    ]);
    expect(body.fiado).toEqual({ puede: true, disponible: '37600.00' });
    expect(
      (await marta.get(`${MIO}/productos`).expect(200)).body.fiado,
    ).toEqual({ puede: false, disponible: '0.00' });
  });

  it('pedir no mueve el stock ni la deuda; entregar sí', async () => {
    const p = await crearProducto({ nombre: 'Recorrido', stock: 10 });
    const antes = await saldoDe(dueno, carlosId);
    const nuevo = await pedido(carlos, {
      tipo: 'CREDITO',
      items: [{ productoId: p, cantidad: 3 }],
      total: '3000.00',
      nota: 'Paso a las 18',
    });
    expect(nuevo).toMatchObject({ numero: 1, estado: 'PENDIENTE' });
    expect(await stockDe(p)).toBe(10);
    expect(await saldoDe(dueno, carlosId)).toBe(antes);

    // El empleado que puede vender lo ve y lo prepara.
    const { body: lista } = await empleado.get(`${A}/pedidos`).expect(200);
    expect(lista.resultados).toHaveLength(1);
    expect(lista.resultados[0]).toMatchObject({
      id: nuevo.id,
      nota: 'Paso a las 18',
      cliente: { id: carlosId, nombre: 'Carlos Ruiz' },
      items: [{ descripcion: 'Recorrido', cantidad: 3, quedan: 10 }],
    });
    expect((await dueno.get(`${A}/pedidos/resumen`).expect(200)).body).toEqual({
      recibePedidos: true,
      pendientes: 1,
      listos: 0,
    });
    await empleado.post(`${A}/pedidos/${nuevo.id}/listo`).expect(200);
    // Ya preparado, el cliente no lo puede cancelar.
    const tarde = await carlos
      .post(`${MIO}/pedidos/${nuevo.id}/cancelar`)
      .expect(409);
    expect(tarde.body.message).toContain('ya está listo');

    const { body: venta } = await entregar(nuevo, carlosId, {
      tipo: 'CREDITO',
      items: [{ productoId: p, cantidad: 3 }],
    }).expect(201);
    expect(venta.total).toBe('3000.00');
    expect(await stockDe(p)).toBe(7);
    expect(await saldoDe(dueno, carlosId)).toBe(
      (Number(antes) + 3000).toFixed(2),
    );
    const { body: mios } = await carlos.get(`${MIO}/pedidos`).expect(200);
    expect(mios.pedidos[0]).toMatchObject({
      id: nuevo.id,
      estado: 'ENTREGADO',
      ventaId: venta.id,
    });
    // Con ese código, el cliente abre su compra.
    await carlos.get(`${MIO}/ventas/${venta.id}`).expect(200);
  });

  it('vale el precio que vio al pedir, aunque después cambie', async () => {
    const p = await crearProducto({ nombre: 'Precio', stock: 10 });
    const items = [{ productoId: p, cantidad: 2 }];
    const nuevo = await pedido(marta, { items, total: '2000.00' });
    await dueno
      .patch(`${A}/productos/${p}`)
      .send({ precio: '1500', activo: false })
      .expect(200);
    const { body: venta } = await entregar(nuevo, martaId, { items }).expect(
      201,
    );
    expect(venta.total).toBe('2000.00');

    // Sin el pedido, ese producto dado de baja no se vende.
    await dueno
      .post(`${A}/ventas`)
      .send({ tipo: 'CONTADO', items })
      .expect(409);
  });

  it('si el precio cambió mientras lo armaba, avisa y no lo toma', async () => {
    const p = await crearProducto({ nombre: 'Cambio', stock: 10 });
    await dueno
      .patch(`${A}/productos/${p}`)
      .send({ precio: '1300' })
      .expect(200);
    const { body } = await pedir(marta, {
      items: [{ productoId: p, cantidad: 1 }],
      total: '1000.00',
    }).expect(409);
    expect(body.message).toContain('Cambió el precio');
  });

  it('no se pide lo que no hay, ni lo que ya encargó otro', async () => {
    const cero = await crearProducto({ nombre: 'Vacío', stock: 0 });
    const { body } = await pedir(marta, {
      items: [{ productoId: cero, cantidad: 1 }],
      total: '1000.00',
    }).expect(409);
    expect(body.message).toContain('Ya no queda "Vacío"');

    const p = await crearProducto({ nombre: 'Último', stock: 3 });
    const deCarlos = await pedido(carlos, {
      items: [{ productoId: p, cantidad: 2 }],
      total: '2000.00',
    });
    const sinLugar = await pedir(marta, {
      items: [{ productoId: p, cantidad: 2 }],
      total: '2000.00',
    }).expect(409);
    // No dice cuántas quedan: es un dato del comercio.
    expect(sinLugar.body.message).toBe(
      'No alcanza "Último" para 2 unidades. Probá con menos.',
    );
    // Si Carlos se arrepiente, vuelve a haber para Marta.
    await carlos.post(`${MIO}/pedidos/${deCarlos.id}/cancelar`).expect(200);
    await rechazar(
      await pedido(marta, {
        items: [{ productoId: p, cantidad: 3 }],
        total: '3000.00',
      }),
    );
  });

  it('dos clientes a la vez por la última unidad: la consigue uno', async () => {
    const p = await crearProducto({ nombre: 'Disputado', stock: 1 });
    const datos = {
      items: [{ productoId: p, cantidad: 1 }],
      total: '1000.00',
    };
    const respuestas = await Promise.all([
      pedir(carlos, datos),
      pedir(marta, datos),
    ]);
    expect(estados(respuestas)).toEqual([201, 409]);
    await rechazar(respuestas.find((r) => r.status === 201)!.body);
  });

  it('fiado solo si puede, contando lo que ya encargó', async () => {
    const p = await crearProducto({
      nombre: 'Caro',
      precio: '20000',
      stock: 9,
    });
    const datos = {
      tipo: 'CREDITO',
      items: [{ productoId: p, cantidad: 1 }],
      total: '20000.00',
    };
    const sinCredito = await pedir(marta, datos).expect(409);
    expect(sinCredito.body.message).toContain('no podés pedir fiado');

    const primero = await pedido(carlos, datos);
    const segundo = await pedir(carlos, datos).expect(409);
    expect(segundo.body.message).toContain('Podés pedir fiado hasta $');

    // Se revisa otra vez al entregar: si mientras tanto le sacaron el
    // crédito, no hay venta y el pedido sigue como estaba.
    await dueno
      .put(`${A}/clientes/${carlosId}/credito`)
      .send({ habilitado: false })
      .expect(200);
    await entregar(primero, carlosId, {
      tipo: 'CREDITO',
      items: datos.items,
    }).expect(409);
    expect(
      (await dueno.get(`${A}/pedidos/${primero.id}`).expect(200)).body.estado,
    ).toBe('PENDIENTE');
    // Al contado sí: cómo paga se decide al retirar.
    await entregar(primero, carlosId, { items: datos.items }).expect(201);
    await dueno
      .put(`${A}/clientes/${carlosId}/credito`)
      .send({ habilitado: true, limiteMonto: '50000' })
      .expect(200);
  });

  it('hasta 3 pedidos sin retirar por comercio', async () => {
    const p = await crearProducto({ nombre: 'Varios pedidos' });
    const datos = { items: [{ productoId: p, cantidad: 1 }], total: '1000.00' };
    const tres = [
      await pedido(marta, datos),
      await pedido(marta, datos),
      await pedido(marta, datos),
    ];
    const { body } = await pedir(marta, datos).expect(409);
    expect(body.message).toContain('Ya tenés 3 pedidos sin retirar');
    for (const uno of tres) await rechazar(uno);
    // El motivo lo ve el cliente.
    const { body: mios } = await marta.get(`${MIO}/pedidos`).expect(200);
    expect(mios.pedidos[0]).toMatchObject({
      estado: 'RECHAZADO',
      motivo: 'Fin de la prueba',
    });
  });

  it('entregado dos veces a la vez: una sola venta', async () => {
    const p = await crearProducto({ nombre: 'Doble', stock: 10 });
    const items = [{ productoId: p, cantidad: 4 }];
    const nuevo = await pedido(marta, { items, total: '4000.00' });
    const respuestas = await Promise.all([
      entregar(nuevo, martaId, { items }),
      entregar(nuevo, martaId, { items }, empleado),
    ]);
    expect(estados(respuestas)).toEqual([201, 409]);
    expect(await stockDe(p)).toBe(6);
  });

  it('entregar y rechazar a la vez no se traban: gana uno', async () => {
    const p = await crearProducto({ nombre: 'Cruce', stock: 10 });
    const items = [{ productoId: p, cantidad: 1 }];
    const nuevo = await pedido(marta, { items, total: '1000.00' });
    const [venta, rechazo] = await Promise.all([
      entregar(nuevo, martaId, { items }),
      dueno
        .post(`${A}/pedidos/${nuevo.id}/rechazar`)
        .send({ motivo: 'A la vez' }),
    ]);
    expect(estados([venta, rechazo])).toEqual(
      venta.status === 201 ? [201, 409] : [200, 409],
    );
  });

  it('la venta tiene que quedar a nombre de quien pidió', async () => {
    const p = await crearProducto({ nombre: 'Nombre', stock: 10 });
    const items = [{ productoId: p, cantidad: 1 }];
    const nuevo = await pedido(marta, { items, total: '1000.00' });
    const { body } = await entregar(nuevo, carlosId, { items }).expect(409);
    expect(body.message).toContain('es de Marta Gómez');
    await rechazar(nuevo);
  });

  it('al corregir la venta, el pedido pasa a la correcta', async () => {
    const p = await crearProducto({ nombre: 'Corregida', stock: 10 });
    const items = [{ productoId: p, cantidad: 2 }];
    const nuevo = await pedido(marta, { items, total: '2000.00' });
    const { body: venta } = await entregar(nuevo, martaId, { items }).expect(
      201,
    );
    const { body: correcta } = await dueno
      .post(`${A}/ventas/${venta.id}/corregir`)
      .send({
        tipo: 'CONTADO',
        clienteId: martaId,
        items: [{ productoId: p, cantidad: 1 }],
        motivo: 'Llevó uno solo',
      })
      .expect(201);
    expect(
      (await dueno.get(`${A}/pedidos/${nuevo.id}`).expect(200)).body.venta.id,
    ).toBe(correcta.id);
  });

  it('un empleado sin permiso de vender no ve los pedidos', async () => {
    const { body: empleados } = await dueno.get(`${A}/empleados`).expect(200);
    const permiso = (vender: boolean) =>
      dueno
        .patch(`${A}/empleados/${empleados[0].id}`)
        .send({ permisos: { vender } })
        .expect(200);
    await permiso(false);
    await empleado.get(`${A}/pedidos`).expect(403);
    await empleado.get(`${A}/pedidos/resumen`).expect(403);
    await permiso(true);
    await empleado.get(`${A}/pedidos`).expect(200);
  });

  it('apagarlos: no entran nuevos, los que están se terminan', async () => {
    const p = await crearProducto({ nombre: 'Apagado', stock: 10 });
    const items = [{ productoId: p, cantidad: 1 }];
    const nuevo = await pedido(marta, { items, total: '1000.00' });
    await recibir(false);
    await pedir(marta, { items, total: '1000.00' }).expect(409);
    await marta.get(`${MIO}/productos`).expect(409);
    await entregar(nuevo, martaId, { items }).expect(201);
    await recibir(true);
  });

  it('a un cliente dado de baja no le toma pedidos', async () => {
    const baja = (activo: boolean) =>
      dueno.patch(`${A}/clientes/${martaId}`).send({ activo }).expect(200);
    await baja(false);
    await marta.get(`${MIO}/productos`).expect(409);
    expect(
      (await marta.get(`${MIO}/pedidos`).expect(200)).body.recibePedidos,
    ).toBe(false);
    await baja(true);
  });

  it('rechaza un pedido mal armado (400)', async () => {
    const p = await crearProducto({ nombre: 'Mal armado' });
    const renglon = { productoId: p, cantidad: 1 };
    await pedir(marta, { items: [], total: '1000.00' }).expect(400);
    await pedir(marta, { items: [renglon, renglon], total: '2000.00' }).expect(
      400,
    );
    await pedir(marta, {
      items: [{ productoId: p, cantidad: 0 }],
      total: '1000.00',
    }).expect(400);
    // El cliente no puede mandar un precio ni un renglón inventado.
    await pedir(marta, {
      items: [{ ...renglon, precioUnitario: '1.00' }],
      total: '1.00',
    }).expect(400);
  });

  describe('con otro quiosco (B)', () => {
    let duenoB: Agente;
    let comercioB: string;
    let productoB: string;
    let mioB: string;

    beforeAll(async () => {
      duenoB = request.agent(app.getHttpServer());
      const { body: perfil } = await duenoB
        .post('/api/auth/registro')
        .send({
          nombre: 'Bruno Otro',
          email: 'bruno.otro@ejemplo.test',
          password: PASSWORD_DEMO,
          nombreComercio: 'Kiosco de Bruno',
        })
        .expect(201);
      comercioB = perfil.comercios[0].id;
      mioB = `/api/mi-cuenta/comercios/${comercioB}`;
      await duenoB
        .patch(`/api/comercios/${comercioB}`)
        .send({ recibePedidos: true })
        .expect(200);
      productoB = (
        await duenoB
          .post(`/api/comercios/${comercioB}/productos`)
          .send({ nombre: 'Secreto de Bruno', precio: '777', costo: '333' })
          .expect(201)
      ).body.id;
    });

    it('quien no es cliente de B no ve sus productos ni le pide', async () => {
      await carlos.get(`${mioB}/productos`).expect(404);
      await carlos.get(`${mioB}/pedidos`).expect(404);
      await carlos
        .post(`${mioB}/pedidos`)
        .send({
          tipo: 'CONTADO',
          items: [{ productoId: productoB, cantidad: 1 }],
          total: '777.00',
        })
        .expect(404);
      // Tampoco alcanza con ser dueño de otro comercio.
      await duenoB.get(`${MIO}/productos`).expect(404);
    });

    it('un producto de B no se puede pedir en A, ni dice su precio', async () => {
      const { body } = await pedir(carlos, {
        items: [{ productoId: productoB, cantidad: 1 }],
        total: '777.00',
      }).expect(404);
      expect(JSON.stringify(body)).not.toMatch(/Bruno|777/);
    });

    it('quien es cliente de los dos ve en cada uno solo lo suyo', async () => {
      const { body: ficha } = await duenoB
        .post(`/api/comercios/${comercioB}/clientes`)
        .send({ nombre: 'Carlos de Bruno' })
        .expect(201);
      await vincular(carlos, duenoB, `/api/comercios/${comercioB}`, ficha.id);
      const nombres = async (base: string) =>
        (await carlos.get(`${base}/productos`).expect(200)).body.productos.map(
          (p: { nombre: string }) => p.nombre,
        ) as string[];
      expect(await nombres(mioB)).toEqual(['Secreto de Bruno']);
      expect(await nombres(MIO)).not.toContain('Secreto de Bruno');

      // Y cada pedido queda en su comercio.
      const { body: enB } = await carlos
        .post(`${mioB}/pedidos`)
        .send({
          tipo: 'CONTADO',
          items: [{ productoId: productoB, cantidad: 1 }],
          total: '777.00',
        })
        .expect(201);
      expect(enB.numero).toBe(1);
      const { body: deA } = await carlos.get(`${MIO}/pedidos`).expect(200);
      expect(JSON.stringify(deA)).not.toContain(enB.id);
      await carlos.post(`${MIO}/pedidos/${enB.id}/cancelar`).expect(404);
      await dueno.get(`${A}/pedidos/${enB.id}`).expect(404);
      await dueno
        .get(`/api/comercios/${comercioB}/pedidos/${enB.id}`)
        .expect(403);
    });

    it('un cliente no ve ni cancela el pedido de otro', async () => {
      const p = await crearProducto({ nombre: 'Ajeno' });
      const deCarlos = await pedido(carlos, {
        items: [{ productoId: p, cantidad: 1 }],
        total: '1000.00',
      });
      const { body } = await marta.get(`${MIO}/pedidos`).expect(200);
      expect(JSON.stringify(body)).not.toContain(deCarlos.id);
      await marta.post(`${MIO}/pedidos/${deCarlos.id}/cancelar`).expect(404);
    });
  });
});
