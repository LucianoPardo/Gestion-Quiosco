import type { NestExpressApplication } from '@nestjs/platform-express';
import request from 'supertest';
import {
  crearApp,
  DUENO,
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
  estado: string;
  total: string;
  totalConfirmado: boolean;
  items: Array<{ productoId: string }>;
}

/**
 * El cliente pide "medio kilo" o "5 bollitos" de algo que se pesa, y el
 * total se confirma cuando el comercio lo pasa por la balanza.
 */
describe('Pedidos por peso', () => {
  let app: NestExpressApplication;
  let dueno: Agente;
  /** Cliente con crédito de $50.000 y $12.400 de deuda. */
  let carlos: Agente;
  let carlosId: string;

  beforeAll(async () => {
    await reiniciarBase();
    app = await crearApp();
    dueno = await iniciarSesion(app, DUENO);
    await dueno.patch(A).send({ recibePedidos: true }).expect(200);
    carlosId = await idDeCliente(dueno, 'Carlos Ruiz');
    carlos = request.agent(app.getHttpServer());
    await carlos
      .post('/api/auth/registro-cliente')
      .send({
        nombre: 'Cliente de Prueba',
        email: 'carlos@ejemplo.test',
        password: PASSWORD_DEMO,
      })
      .expect(201);
    const { body } = await dueno
      .post(`${A}/clientes/${carlosId}/codigo`)
      .expect(201);
    await carlos
      .post('/api/mi-cuenta/vincular')
      .send({ codigo: body.codigo })
      .expect(201);
  });

  afterAll(() => app.close());

  const crear = async (datos: object): Promise<string> =>
    (await dueno.post(`${A}/productos`).send(datos).expect(201)).body.id;
  /** Pan a $2.800 el kilo. */
  const crearPan = (nombre: string, datos: object = {}) =>
    crear({ nombre, medida: 'KILO', precio: '2800', costo: '1500', ...datos });
  /** Queso a $11.000 el kilo, con el precio cada 100 g. */
  const crearQueso = (nombre: string, datos: object = {}) =>
    crear({
      nombre,
      medida: 'CIEN_GRAMOS',
      precio: '11000',
      costo: '7000',
      ...datos,
    });
  const stockDe = async (id: string): Promise<number | null> =>
    (
      (await dueno.get(`${A}/productos`).expect(200)).body as {
        id: string;
        stock: number | null;
      }[]
    ).find((p) => p.id === id)!.stock;

  const pedir = (datos: object) =>
    carlos.post(`${MIO}/pedidos`).send({ tipo: 'CONTADO', ...datos });
  const pedido = async (datos: object): Promise<Pedido> =>
    (await pedir(datos).expect(201)).body;
  const listo = ({ id }: Pedido, pesadas?: object[]) =>
    dueno
      .post(`${A}/pedidos/${id}/listo`)
      .send(pesadas === undefined ? undefined : { pesadas });
  const entregar = ({ id }: Pedido, items: object[], datos: object = {}) =>
    dueno.post(`${A}/ventas`).send({
      tipo: 'CONTADO',
      clienteId: carlosId,
      pedidoId: id,
      items,
      ...datos,
    });
  const rechazar = ({ id }: Pedido) =>
    dueno
      .post(`${A}/pedidos/${id}/rechazar`)
      .send({ motivo: 'Fin de la prueba' })
      .expect(200);
  const verMio = async ({ id }: Pedido): Promise<Pedido> =>
    (await carlos.get(`${MIO}/pedidos`).expect(200)).body.pedidos.find(
      (p: Pedido) => p.id === id,
    );

  it('el catálogo dice cómo se vende y el precio del kilo, sin los gramos que hay', async () => {
    await crearPan('Cat Con', { stock: 3000 });
    await crearQueso('Cat Cero', { stock: 0 });
    const { body } = await carlos.get(`${MIO}/productos`).expect(200);
    // toEqual con todas las claves: si se filtra una de más, falla.
    expect(
      body.productos.filter((p: { nombre: string }) =>
        p.nombre.startsWith('Cat '),
      ),
    ).toEqual([
      {
        id: expect.any(String),
        nombre: 'Cat Cero',
        medida: 'CIEN_GRAMOS',
        precio: '11000.00',
        disponible: false,
      },
      {
        id: expect.any(String),
        nombre: 'Cat Con',
        medida: 'KILO',
        precio: '2800.00',
        disponible: true,
      },
    ]);
  });

  it('medio kilo y 5 bollitos: se pesa al prepararlo y recién ahí hay total', async () => {
    const pan = await crearPan('Pan francés', { stock: 5000 });
    const queso = await crearQueso('Queso', { stock: 4000 });
    const gaseosa = await crear({
      nombre: 'Gaseosa',
      precio: '2500',
      costo: '1600',
    });
    const nuevo = await pedido({
      items: [
        { productoId: pan, piezas: 5, precioVisto: '2800.00' },
        { productoId: gaseosa, cantidad: 2 },
        { productoId: queso, gramos: 500 },
      ],
      // Las 2 gaseosas y el medio kilo: los bollitos no tienen importe.
      total: '10500.00',
    });
    const deGaseosa = {
      productoId: gaseosa,
      descripcion: 'Gaseosa',
      medida: 'UNIDAD',
      precioUnitario: '2500.00',
      cantidad: 2,
      piezas: null,
      pesado: null,
      subtotal: '5000.00',
    };
    const dePan = {
      productoId: pan,
      descripcion: 'Pan francés',
      medida: 'KILO',
      precioUnitario: '2800.00',
      cantidad: null,
      piezas: 5,
    };
    const deQueso = {
      productoId: queso,
      descripcion: 'Queso',
      medida: 'CIEN_GRAMOS',
      precioUnitario: '11000.00',
      cantidad: 500,
      piezas: null,
    };
    // En el orden en que los eligió, y sin datos del comercio.
    expect(nuevo).toMatchObject({ total: '10500.00', totalConfirmado: false });
    expect(nuevo.items).toEqual([
      { ...dePan, pesado: null, subtotal: null },
      deGaseosa,
      { ...deQueso, pesado: null, subtotal: '5500.00' },
    ]);
    expect(await stockDe(queso)).toBe(4000);

    // Sin pesar (todo) no está listo, y el pedido queda como estaba.
    expect((await listo(nuevo).expect(400)).body.message).toContain(
      'Falta pesar "Pan francés"',
    );
    await listo(nuevo, [{ productoId: pan, importe: '1150' }]).expect(400);
    expect(await verMio(nuevo)).toMatchObject({ estado: 'PENDIENTE' });

    const { body: preparado } = await listo(nuevo, [
      { productoId: pan, importe: '1150' },
      { productoId: queso, gramos: 520 },
    ]).expect(200);
    // 5.000 + 1.150 + 520 g a $11.000.
    const confirmado = {
      estado: 'LISTO',
      total: '11870.00',
      totalConfirmado: true,
    };
    expect(preparado).toMatchObject(confirmado);
    expect(preparado.items[2]).toEqual({
      ...deQueso,
      pesado: 520,
      subtotal: '5720.00',
      quedan: 4000,
      precioDeHoy: '11000.00',
    });
    const visto = await verMio(nuevo);
    expect(visto).toMatchObject(confirmado);
    expect(visto.items).toEqual([
      { ...dePan, pesado: 411, subtotal: '1150.00' },
      deGaseosa,
      { ...deQueso, pesado: 520, subtotal: '5720.00' },
    ]);

    // Al retirarlo, se cobra lo que ya se pesó.
    const { body: venta } = await entregar(nuevo, [
      { productoId: pan, importe: '1150.00', gramos: 411 },
      { productoId: gaseosa, cantidad: 2 },
      { productoId: queso, importe: '5720.00', gramos: 520 },
    ]).expect(201);
    expect(venta.total).toBe('11870.00');
    expect(await stockDe(pan)).toBe(5000 - 411);
    expect(await stockDe(queso)).toBe(4000 - 520);
    expect(await verMio(nuevo)).toMatchObject({
      estado: 'ENTREGADO',
      total: '11870.00',
      totalConfirmado: true,
    });
  });

  it('se puede entregar sin marcarlo listo: se pesa al venderlo', async () => {
    const pan = await crearPan('Pan directo', { stock: 2000 });
    const nuevo = await pedido({
      items: [{ productoId: pan, piezas: 3, precioVisto: '2800' }],
      total: '0',
    });
    expect(nuevo).toMatchObject({ total: '0.00', totalConfirmado: false });
    await entregar(nuevo, [{ productoId: pan, importe: '700' }]).expect(201);
    expect(await verMio(nuevo)).toMatchObject({
      estado: 'ENTREGADO',
      total: '700.00',
      totalConfirmado: true,
    });
    expect(await stockDe(pan)).toBe(1750);
  });

  it('vale el precio por kilo que vio, aunque después suba', async () => {
    const pan = await crearPan('Pan que sube', { stock: 9000 });
    const subir = (precio: string) =>
      dueno.patch(`${A}/productos/${pan}`).send({ precio }).expect(200);
    const datos = {
      items: [{ productoId: pan, gramos: 1000 }],
      total: '2800.00',
    };
    const preparado = await pedido(datos);
    const directo = await pedido(datos);
    await subir('3500');

    const { body } = await listo(preparado, [
      { productoId: pan, gramos: 1100 },
    ]).expect(200);
    expect(body).toMatchObject({ total: '3080.00' });
    expect(body.items[0]).toMatchObject({
      precioUnitario: '2800.00',
      precioDeHoy: '3500.00',
    });
    await rechazar(preparado);

    const { body: venta } = await entregar(directo, [
      { productoId: pan, gramos: 900 },
    ]).expect(201);
    expect(venta.total).toBe('2520.00');

    // Y mientras lo arma, si cambió, le avisa: por gramos y por piezas.
    for (const viejo of [
      datos,
      {
        items: [{ productoId: pan, piezas: 2, precioVisto: '2800' }],
        total: '0',
      },
    ]) {
      expect((await pedir(viejo).expect(409)).body.message).toContain(
        'Cambió el precio',
      );
    }
  });

  it('lo encargado se aparta en gramos; lo pedido por piezas, al pesarlo', async () => {
    const pan = await crearPan('Pan justo', { stock: 1000 });
    const bollitos = { productoId: pan, piezas: 4, precioVisto: '2800' };
    const porGramos = (gramos: number, total: string) => ({
      items: [{ productoId: pan, gramos }],
      total,
    });
    const primero = await pedido(porGramos(600, '1680'));
    expect(
      (await pedir(porGramos(500, '1400')).expect(409)).body.message.replaceAll(
        '\u00a0',
        ' ',
      ),
    ).toBe('No alcanza "Pan justo" para 500 g. Probá con menos.');

    // Pesó más de lo que pidió: aparta lo que pesó.
    await listo(primero, [{ productoId: pan, gramos: 700 }]).expect(200);
    await pedir(porGramos(400, '1120')).expect(409);

    // No se sabe cuánto pesan: alcanza con que quede algo.
    const segundo = await pedido({ items: [bollitos], total: '0' });
    await listo(segundo, [{ productoId: pan, gramos: 300 }]).expect(200);
    expect(
      (await pedir({ items: [bollitos], total: '0' }).expect(409)).body.message,
    ).toContain('Ya no queda "Pan justo"');
    await rechazar(primero);
    await rechazar(segundo);
  });

  it('fiado: cuenta lo aproximado, y al retirarlo lo que se cobró', async () => {
    const queso = await crearQueso('Queso fiado');
    const antes = Number(await saldoDe(dueno, carlosId));
    const nuevo = await pedido({
      tipo: 'CREDITO',
      items: [{ productoId: queso, gramos: 1000 }],
      total: '11000',
    });
    await listo(nuevo, [{ productoId: queso, importe: '11550' }]).expect(200);
    // Lo que le queda para fiar ya cuenta lo que pesó, no lo que pidió.
    const { body } = await carlos.get(`${MIO}/productos`).expect(200);
    expect(body.fiado.disponible).toBe((50_000 - antes - 11_550).toFixed(2));

    await entregar(
      nuevo,
      [{ productoId: queso, importe: '11550', gramos: 1050 }],
      { tipo: 'CREDITO' },
    ).expect(201);
    expect(Number(await saldoDe(dueno, carlosId))).toBe(antes + 11_550);
  });

  it('cada producto se pide como se vende', async () => {
    const pan = await crearPan('Pan raro');
    const gaseosa = await crear({
      nombre: 'Gaseosa rara',
      precio: '2500',
      costo: '1600',
    });
    // Cambiaron en la lista mientras lo armaba: avisa.
    for (const [item, total] of [
      [{ productoId: pan, cantidad: 1 }, '2800'],
      [{ productoId: gaseosa, gramos: 500 }, '1250'],
      [{ productoId: gaseosa, piezas: 2, precioVisto: '2500' }, '0'],
    ]) {
      expect(
        (await pedir({ items: [item], total }).expect(409)).body.message,
      ).toContain('Cambió cómo se vende');
    }
  });

  it('rechaza lo mal armado (400)', async () => {
    const pan = await crearPan('Pan mal');
    const renglon = { productoId: pan };
    for (const item of [
      renglon,
      { ...renglon, gramos: 20 },
      { ...renglon, gramos: 20_001 },
      { ...renglon, gramos: 250.5 },
      { ...renglon, gramos: 500, piezas: 5, precioVisto: '2800' },
      { ...renglon, piezas: 0, precioVisto: '2800' },
      { ...renglon, piezas: 100, precioVisto: '2800' },
      // Las piezas van con el precio que vio; los gramos, no.
      { ...renglon, piezas: 5 },
      { ...renglon, gramos: 500, precioVisto: '2800' },
      // El importe lo pone el comercio, al pesar.
      { ...renglon, importe: '100' },
    ]) {
      await pedir({ items: [item], total: '1400' }).expect(400);
    }

    const gaseosa = await crear({
      nombre: 'Gaseosa mal',
      precio: '2500',
      costo: '1600',
    });
    const nuevo = await pedido({
      items: [
        { ...renglon, gramos: 500 },
        { productoId: gaseosa, cantidad: 1 },
      ],
      total: '3900',
    });
    const bien = { ...renglon, gramos: 510 };
    for (const pesadas of [
      [renglon],
      [{ ...renglon, gramos: 0 }],
      [{ ...renglon, importe: '0' }],
      [bien, bien],
      // La gaseosa no se pesa.
      [bien, { productoId: gaseosa, gramos: 500 }],
      [bien, { productoId: 'ffffffffffff', gramos: 500 }],
    ]) {
      await listo(nuevo, pesadas).expect(400);
    }
    expect(await verMio(nuevo)).toMatchObject({
      estado: 'PENDIENTE',
      total: '3900.00',
    });
    await listo(nuevo, [bien]).expect(200);
    await rechazar(nuevo);
  });
});
