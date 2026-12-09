import type { NestExpressApplication } from '@nestjs/platform-express';
import request from 'supertest';
import {
  crearApp,
  DUENO,
  iniciarSesion,
  PASSWORD_DEMO,
  type Agente,
} from './app-de-prueba.js';
import { COMERCIO, reiniciarBase } from './base-de-prueba.js';

interface ConNumero {
  id: string;
  numero: number | null;
}

/**
 * Cada comercio numera sus ventas y sus pagos desde el 1, como un
 * talonario. Antes se mostraba el id de la base, que es uno solo para
 * todos los comercios: la primera venta de un comercio nuevo salía #37.
 */
describe('Numeración propia de cada comercio', () => {
  let app: NestExpressApplication;
  let duenoA: Agente;
  let duenoB: Agente;
  let comercioB: string;
  let productoB: string;

  const ventaContado = (
    agente: Agente,
    comercioId: string,
    productoId: string,
  ) =>
    agente
      .post(`/api/comercios/${comercioId}/ventas`)
      .send({ tipo: 'CONTADO', items: [{ productoId, cantidad: 1 }] });

  beforeAll(async () => {
    await reiniciarBase();
    app = await crearApp();
    duenoA = await iniciarSesion(app, DUENO);

    // Un comercio nuevo, de otra persona (como el de un amigo que prueba).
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
    comercioB = (perfil as { comercios: { id: string }[] }).comercios[0].id;
    const { body: producto } = await duenoB
      .post(`/api/comercios/${comercioB}/productos`)
      .send({ nombre: 'Alfajor', precio: '1000.00', costo: '700.00' })
      .expect(201);
    productoB = (producto as { id: string }).id;
  });

  afterAll(() => app.close());

  it('el comercio de ejemplo: ventas #1 a #3 y pagos #1 y #2, por fecha', async () => {
    const { body: ventas } = await duenoA
      .get(`/api/comercios/${COMERCIO}/ventas`)
      .expect(200);
    expect(
      (ventas as { resultados: ConNumero[] }).resultados.map((v) => v.numero),
    ).toEqual([3, 2, 1]);
    const { body: pagos } = await duenoA
      .get(`/api/comercios/${COMERCIO}/pagos`)
      .expect(200);
    expect(
      (pagos as { resultados: ConNumero[] }).resultados.map((p) => p.numero),
    ).toEqual([2, 1]);
  });

  it('un comercio nuevo arranca en la #1, y el otro sigue con su propia cuenta', async () => {
    const primera = await ventaContado(duenoB, comercioB, productoB).expect(
      201,
    );
    const segunda = await ventaContado(duenoB, comercioB, productoB).expect(
      201,
    );
    expect((primera.body as ConNumero).numero).toBe(1);
    expect((segunda.body as ConNumero).numero).toBe(2);

    // El comercio de ejemplo no se entera: sigue después de su #3.
    const { body: productosA } = await duenoA
      .get(`/api/comercios/${COMERCIO}/productos`)
      .expect(200);
    const productoA = (productosA as { id: string }[])[0].id;
    const deA = await ventaContado(duenoA, COMERCIO, productoA).expect(201);
    expect((deA.body as ConNumero).numero).toBe(4);
  });

  it('pagos: el primero del comercio nuevo es el #1; la deuda de la libreta no lleva número', async () => {
    const { body: cliente } = await duenoB
      .post(`/api/comercios/${comercioB}/clientes`)
      .send({ nombre: 'Clara Libreta', saldoInicial: '5000.00' })
      .expect(201);
    const clienteId = (cliente as { id: string }).id;

    const { body: pago } = await duenoB
      .post(`/api/comercios/${comercioB}/clientes/${clienteId}/pagos`)
      .send({ monto: '1000.00' })
      .expect(201);
    expect((pago as ConNumero).numero).toBe(1);

    // La deuda de la libreta es una venta sin número, y no gastó ninguno.
    const { body: cuenta } = await duenoB
      .get(`/api/comercios/${comercioB}/clientes/${clienteId}/cuenta`)
      .expect(200);
    const movimientos = (
      cuenta as { movimientos: { tipo: string; id: string }[] }
    ).movimientos;
    const ventaLibreta = movimientos.find(
      (m) => m.tipo === 'SALDO_INICIAL',
    )!.id;
    const { body: libreta } = await duenoB
      .get(`/api/comercios/${comercioB}/ventas/${ventaLibreta}`)
      .expect(200);
    expect(
      (libreta as ConNumero & { esSaldoInicial: boolean }).esSaldoInicial,
    ).toBe(true);
    expect((libreta as ConNumero).numero).toBeNull();

    const tercera = await ventaContado(duenoB, comercioB, productoB).expect(
      201,
    );
    expect((tercera.body as ConNumero).numero).toBe(3);
  });

  it('una venta que no se puede registrar no gasta número', async () => {
    const { body: cliente } = await duenoB
      .post(`/api/comercios/${comercioB}/clientes`)
      .send({ nombre: 'Sin Crédito' })
      .expect(201);
    // Sin crédito autorizado no se le puede fiar: 409, y no se guarda nada.
    await duenoB
      .post(`/api/comercios/${comercioB}/ventas`)
      .send({
        tipo: 'CREDITO',
        clienteId: (cliente as { id: string }).id,
        items: [{ productoId: productoB, cantidad: 1 }],
      })
      .expect(409);
    const siguiente = await ventaContado(duenoB, comercioB, productoB).expect(
      201,
    );
    expect((siguiente.body as ConNumero).numero).toBe(4);
  });

  it('corregir: la venta correcta lleva el número siguiente y dice a cuál reemplaza', async () => {
    const { body: ventas } = await duenoB
      .get(`/api/comercios/${comercioB}/ventas`)
      .expect(200);
    const primera = (ventas as { resultados: ConNumero[] }).resultados.find(
      (v) => v.numero === 1,
    )!;

    const { body: nueva } = await duenoB
      .post(`/api/comercios/${comercioB}/ventas/${primera.id}/corregir`)
      .send({
        tipo: 'CONTADO',
        items: [{ productoId: productoB, cantidad: 2 }],
        motivo: 'Eran dos alfajores',
      })
      .expect(201);
    expect(nueva).toMatchObject({ numero: 5, reemplazaANumero: 1 });

    const { body: original } = await duenoB
      .get(`/api/comercios/${comercioB}/ventas/${primera.id}`)
      .expect(200);
    expect(original).toMatchObject({
      numero: 1,
      estado: 'ANULADA',
      reemplazadaPorNumero: 5,
    });
  });

  it('ventas al mismo tiempo: cada una con su número, sin repetir ni saltear', async () => {
    const respuestas = await Promise.all(
      Array.from({ length: 6 }, () =>
        ventaContado(duenoB, comercioB, productoB),
      ),
    );
    for (const r of respuestas) expect(r.status).toBe(201);
    const numeros = respuestas
      .map((r) => (r.body as ConNumero).numero!)
      .sort((a, b) => a - b);
    expect(numeros).toEqual([6, 7, 8, 9, 10, 11]);
  });
});
