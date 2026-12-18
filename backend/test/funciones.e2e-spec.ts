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
import { PrismaService } from '../src/prisma/prisma.service.js';

const A = `/api/comercios/${COMERCIO}`;

interface Funciones {
  usaFiado: boolean;
  usaStock: boolean;
  usaCosto: boolean;
  usaWhatsapp: boolean;
  recibePedidos: boolean;
  vendePorPeso: boolean;
}

/**
 * "Qué usás en tu comercio": el dueño prende o apaga cada función. Apagar
 * no borra nada; el fiado no se apaga mientras alguien deba, ni la venta
 * por peso mientras haya productos por kilo.
 */
describe('Funciones del comercio', () => {
  let app: NestExpressApplication;
  let dueno: Agente;
  let empleado: Agente;
  /** Carlos debe $12.400 y Lucía $25.000. */
  let carlosId: string;
  let luciaId: string;

  beforeAll(async () => {
    await reiniciarBase();
    app = await crearApp();
    dueno = await iniciarSesion(app, DUENO);
    empleado = await iniciarSesion(app, EMPLEADO);
    carlosId = await idDeCliente(dueno, 'Carlos Ruiz');
    luciaId = await idDeCliente(dueno, 'Lucía Fernández');
  });

  afterAll(() => app.close());

  const cambiar = (datos: Partial<Funciones>) => dueno.patch(A).send(datos);
  const funciones = async (): Promise<Funciones> =>
    (await dueno.get(A).expect(200)).body as Funciones;
  const impedimentos = async () =>
    (await dueno.get(`${A}/impedimentos`).expect(200)).body as {
      usaFiado: string | null;
      vendePorPeso: string | null;
    };
  const cobrar = (clienteId: string, monto: string) =>
    dueno
      .post(`${A}/clientes/${clienteId}/pagos`)
      .send({ monto, medio: 'EFECTIVO' })
      .expect(201);

  it('el comercio que ya existía tiene todo prendido, menos los pedidos', async () => {
    expect(await funciones()).toMatchObject({
      usaFiado: true,
      usaStock: true,
      usaCosto: true,
      usaWhatsapp: true,
      recibePedidos: false,
      vendePorPeso: true,
    });
  });

  it('solo el dueño las cambia y ve lo que impide apagarlas', async () => {
    await empleado.patch(A).send({ usaStock: false }).expect(403);
    await empleado.get(`${A}/impedimentos`).expect(403);
    expect((await funciones()).usaStock).toBe(true);
  });

  it('stock, costo y avisos se apagan y se prenden sin más', async () => {
    const apagado = await cambiar({
      usaStock: false,
      usaCosto: false,
      usaWhatsapp: false,
    }).expect(200);
    expect(apagado.body).toMatchObject({
      usaStock: false,
      usaCosto: false,
      usaWhatsapp: false,
      usaFiado: true,
    });
    await cambiar({
      usaStock: true,
      usaCosto: true,
      usaWhatsapp: true,
    }).expect(200);
    expect(await funciones()).toMatchObject({
      usaStock: true,
      usaCosto: true,
      usaWhatsapp: true,
    });
  });

  it('el fiado no se apaga mientras alguien deba plata', async () => {
    const { usaFiado } = await impedimentos();
    expect(usaFiado).toBe(
      'No podés apagar el fiado: 2 clientes te deben $37.400,00. Cuando cobres todo, lo vas a poder apagar.',
    );
    const respuesta = await cambiar({ usaFiado: false }).expect(409);
    expect((respuesta.body as { message: string }).message).toBe(usaFiado);
    expect(await funciones()).toMatchObject({
      usaFiado: true,
      usaWhatsapp: true,
    });

    // Con uno que todavía debe, tampoco.
    await cobrar(carlosId, '12400');
    expect((await impedimentos()).usaFiado).toContain('1 cliente te debe');
    await cambiar({ usaFiado: false }).expect(409);
  });

  it('tampoco con pedidos para fiar sin entregar', async () => {
    await cobrar(luciaId, '25000');
    expect((await impedimentos()).usaFiado).toBeNull();

    // Carlos (que tiene crédito) pide fiado desde su cuenta.
    await cambiar({ recibePedidos: true }).expect(200);
    const carlos = request.agent(app.getHttpServer());
    await carlos
      .post('/api/auth/registro-cliente')
      .send({
        nombre: 'Carlos',
        email: 'carlos-funciones@ejemplo.test',
        password: PASSWORD_DEMO,
      })
      .expect(201);
    const { body: codigo } = await dueno
      .post(`${A}/clientes/${carlosId}/codigo`)
      .expect(201);
    await carlos
      .post('/api/mi-cuenta/vincular')
      .send({ codigo: (codigo as { codigo: string }).codigo })
      .expect(201);
    const producto = (
      await dueno
        .post(`${A}/productos`)
        .send({ nombre: 'Para fiar', precio: '1000', costo: '600' })
        .expect(201)
    ).body as { id: string };
    const pedido = (
      await carlos
        .post(`/api/mi-cuenta/comercios/${COMERCIO}/pedidos`)
        .send({
          tipo: 'CREDITO',
          items: [{ productoId: producto.id, cantidad: 2 }],
          total: '2000.00',
        })
        .expect(201)
    ).body as { id: string };

    expect((await impedimentos()).usaFiado).toBe(
      'No podés apagar el fiado: tenés 1 pedido para fiar sin entregar. Cuando los entregues o los rechaces, lo vas a poder apagar.',
    );
    await cambiar({ usaFiado: false }).expect(409);

    await dueno
      .post(`${A}/pedidos/${pedido.id}/rechazar`)
      .send({ motivo: 'Fin de la prueba' })
      .expect(200);
    expect((await impedimentos()).usaFiado).toBeNull();
  });

  it('cobrado todo, el fiado se apaga y se llevan los avisos por WhatsApp', async () => {
    const { body } = await cambiar({ usaFiado: false }).expect(200);
    expect(body).toMatchObject({ usaFiado: false, usaWhatsapp: false });

    // Sin el fiado, los avisos no se prenden.
    const sinFiado = await cambiar({ usaWhatsapp: true }).expect(409);
    expect((sinFiado.body as { message: string }).message).toContain(
      'primero prendé el fiado',
    );

    // Prender el fiado no prende solos los avisos: se eligen aparte.
    expect((await cambiar({ usaFiado: true }).expect(200)).body).toMatchObject({
      usaFiado: true,
      usaWhatsapp: false,
    });
    await cambiar({ usaWhatsapp: true }).expect(200);
  });

  it('la venta por peso no se apaga con productos por kilo activos', async () => {
    expect((await impedimentos()).vendePorPeso).toBeNull();
    const pan = (
      await dueno
        .post(`${A}/productos`)
        .send({
          nombre: 'Pan de prueba',
          medida: 'KILO',
          precio: '2800',
          costo: '1500',
        })
        .expect(201)
    ).body as { id: string };

    expect((await impedimentos()).vendePorPeso).toBe(
      'No podés apagar la venta por peso: tenés 1 producto que se vende por kilo. Pasalo a unidad o dalo de baja, y después la vas a poder apagar.',
    );
    await cambiar({ vendePorPeso: false }).expect(409);

    // Dado de baja, ya no cuenta.
    await dueno
      .patch(`${A}/productos/${pan.id}`)
      .send({ activo: false })
      .expect(200);
    expect(
      (await cambiar({ vendePorPeso: false }).expect(200)).body,
    ).toMatchObject({ vendePorPeso: false });
    await cambiar({ vendePorPeso: true }).expect(200);
  });

  it('cada cambio queda en la auditoría, con quién lo hizo', async () => {
    const prisma = app.get(PrismaService);
    const antes = await prisma.auditoria.count({
      where: { accion: 'COMERCIO_MODIFICADO' },
    });
    // Lo que ya estaba así no cuenta como cambio.
    await cambiar({ usaStock: true }).expect(200);
    await cambiar({ usaCosto: false }).expect(200);
    const filas = await prisma.auditoria.findMany({
      where: { accion: 'COMERCIO_MODIFICADO' },
      orderBy: { id: 'desc' },
      include: { usuario: { select: { email: true } } },
    });
    expect(filas).toHaveLength(antes + 1);
    expect(filas[0]).toMatchObject({
      datosAntes: { usaCosto: true },
      datosDespues: { usaCosto: false },
      usuario: { email: DUENO },
    });
    await cambiar({ usaCosto: true }).expect(200);
  });
});
