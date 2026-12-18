import type { NestExpressApplication } from '@nestjs/platform-express';
import request from 'supertest';
import { crearApp, PASSWORD_DEMO, type Agente } from './app-de-prueba.js';
import { reiniciarBase } from './base-de-prueba.js';

const FIADO_EN_VENTA =
  'El fiado está apagado en este comercio: la venta tiene que ser al contado. El dueño lo puede prender en Configuración.';
const FIADO =
  'El fiado está apagado en este comercio. El dueño lo puede prender en Configuración.';
const PESO =
  'La venta por peso está apagada en este comercio. El dueño la puede prender en Configuración.';
const WHATSAPP =
  'Los avisos por WhatsApp están apagados en este comercio. El dueño los puede prender en Configuración.';

interface Producto {
  id: string;
  costo: string | null;
  medida: string;
}

/**
 * Lo que está apagado no se usa, tampoco pidiéndoselo a la API a mano. Con
 * un comercio recién creado: sin deudas, todo se puede apagar.
 */
describe('Funciones apagadas', () => {
  let app: NestExpressApplication;
  let dueno: Agente;
  let A: string;
  let clienteId: string;
  /** La cuenta del cliente, unida a su ficha. */
  let cliente: Agente;
  let MIO: string;

  beforeAll(async () => {
    await reiniciarBase();
    app = await crearApp();
    dueno = request.agent(app.getHttpServer());
    const { body: perfil } = await dueno
      .post('/api/auth/registro')
      .send({
        nombre: 'Dueña Simple',
        email: 'simple@ejemplo.test',
        password: PASSWORD_DEMO,
        nombreComercio: 'Kiosco Simple',
      })
      .expect(201);
    const comercioId = (perfil as { comercios: { id: string }[] }).comercios[0]
      .id;
    A = `/api/comercios/${comercioId}`;
    MIO = `/api/mi-cuenta/comercios/${comercioId}`;

    clienteId = (
      (await dueno.post(`${A}/clientes`).send({ nombre: 'Ana' }).expect(201))
        .body as { id: string }
    ).id;
    cliente = request.agent(app.getHttpServer());
    await cliente
      .post('/api/auth/registro-cliente')
      .send({
        nombre: 'Ana',
        email: 'ana-simple@ejemplo.test',
        password: PASSWORD_DEMO,
      })
      .expect(201);
    const { body: codigo } = await dueno
      .post(`${A}/clientes/${clienteId}/codigo`)
      .expect(201);
    await cliente
      .post('/api/mi-cuenta/vincular')
      .send({ codigo: (codigo as { codigo: string }).codigo })
      .expect(201);
  });

  afterAll(() => app.close());

  const cambiar = (datos: object) => dueno.patch(A).send(datos).expect(200);
  const crearProducto = (datos: object) =>
    dueno.post(`${A}/productos`).send({ precio: '1000', ...datos });

  it('el perfil trae las funciones de cada comercio', async () => {
    const { body } = await dueno.get('/api/auth/yo').expect(200);
    expect(
      (body as { comercios: { funciones: object }[] }).comercios[0].funciones,
    ).toEqual({
      usaFiado: true,
      usaStock: true,
      usaCosto: true,
      usaWhatsapp: true,
      recibePedidos: false,
      vendePorPeso: true,
    });
  });

  describe('con el fiado apagado', () => {
    let producto: Producto;

    beforeAll(async () => {
      await cambiar({ usaFiado: false, recibePedidos: true });
      producto = (
        await crearProducto({ nombre: 'Alfajor', costo: '500' }).expect(201)
      ).body as Producto;
    });

    it('no se vende fiado, pero al contado sí', async () => {
      const venta = (tipo: string) =>
        dueno.post(`${A}/ventas`).send({
          tipo,
          clienteId,
          items: [{ productoId: producto.id, cantidad: 1 }],
        });
      const fiada = await venta('CREDITO').expect(409);
      expect((fiada.body as { message: string }).message).toBe(FIADO_EN_VENTA);
      await venta('CONTADO').expect(201);
    });

    it('no se carga deuda de la libreta ni se da crédito', async () => {
      const conSaldo = await dueno
        .post(`${A}/clientes`)
        .send({ nombre: 'Beto', saldoInicial: '1000' })
        .expect(409);
      expect((conSaldo.body as { message: string }).message).toBe(FIADO);
      await dueno
        .put(`${A}/clientes/${clienteId}/saldo-inicial`)
        .send({ monto: '1000', motivo: 'Libreta vieja' })
        .expect(409);
      await dueno
        .put(`${A}/clientes/${clienteId}/credito`)
        .send({ habilitado: true, limiteMonto: '10000' })
        .expect(409);
      // Un cliente sin deuda se sigue agregando (para los pedidos).
      await dueno.post(`${A}/clientes`).send({ nombre: 'Beto' }).expect(201);
    });

    it('el cliente no ve el fiado ni lo puede pedir', async () => {
      const { body: comercios } = await cliente
        .get('/api/mi-cuenta/comercios')
        .expect(200);
      expect((comercios as object[])[0]).toMatchObject({
        usaFiado: false,
        puedeFiar: false,
        motivo: null,
      });
      const { body: catalogo } = await cliente
        .get(`${MIO}/productos`)
        .expect(200);
      expect((catalogo as { fiado: unknown }).fiado).toBeNull();

      const pedir = (tipo: string) =>
        cliente.post(`${MIO}/pedidos`).send({
          tipo,
          items: [{ productoId: producto.id, cantidad: 1 }],
          total: '1000.00',
        });
      const fiado = await pedir('CREDITO').expect(409);
      expect((fiado.body as { message: string }).message).toBe(
        'Este comercio no fía por ahora: elegí pagar al retirar.',
      );
      const { body: pedido } = await pedir('CONTADO').expect(201);
      await dueno
        .post(`${A}/pedidos/${(pedido as { id: string }).id}/rechazar`)
        .send({ motivo: 'Fin de la prueba' })
        .expect(200);
    });

    afterAll(() => cambiar({ usaFiado: true }));
  });

  describe('con los avisos por WhatsApp apagados', () => {
    beforeAll(() => cambiar({ usaWhatsapp: false }));

    it('no se mandan, ni a mano', async () => {
      const aviso = await dueno
        .post(`${A}/clientes/${clienteId}/whatsapp/aviso-deuda`)
        .expect(409);
      expect((aviso.body as { message: string }).message).toBe(WHATSAPP);
      await dueno.post(`${A}/whatsapp/recordatorios`).expect(409);
    });

    afterAll(() => cambiar({ usaWhatsapp: true }));
  });

  describe('con el stock apagado', () => {
    it('el cliente puede pedir aunque figure sin stock', async () => {
      const agotado = (
        await crearProducto({
          nombre: 'Agotado',
          costo: '500',
          stock: 0,
        }).expect(201)
      ).body as Producto;
      const disponible = async () =>
        (
          (await cliente.get(`${MIO}/productos`).expect(200)).body as {
            productos: { id: string; disponible: boolean }[];
          }
        ).productos.find((p) => p.id === agotado.id)!.disponible;
      expect(await disponible()).toBe(false);

      await cambiar({ usaStock: false });
      expect(await disponible()).toBe(true);
      const { body: pedido } = await cliente
        .post(`${MIO}/pedidos`)
        .send({
          tipo: 'CONTADO',
          items: [{ productoId: agotado.id, cantidad: 2 }],
          total: '2000.00',
        })
        .expect(201);
      await dueno
        .post(`${A}/pedidos/${(pedido as { id: string }).id}/rechazar`)
        .send({ motivo: 'Fin de la prueba' })
        .expect(200);
      await cambiar({ usaStock: true });
    });
  });

  describe('el costo', () => {
    it('es obligatorio para quien usa costos', async () => {
      const { body } = await crearProducto({ nombre: 'Sin costo' }).expect(400);
      expect((body as { message: string }).message).toBe(
        'Falta el costo: cargá cuánto te cuesta, así la app calcula la ganancia.',
      );
    });

    it('con "Costo y ganancia" apagado, es opcional', async () => {
      await cambiar({ usaCosto: false });
      const producto = (
        await crearProducto({ nombre: 'Sin costo' }).expect(201)
      ).body as Producto;
      expect(producto.costo).toBeNull();

      // Pasarlo a kilo pide solo el precio, y el costo de antes no queda.
      const conCosto = (
        await crearProducto({ nombre: 'Queso', costo: '700' }).expect(201)
      ).body as Producto;
      const { body } = await dueno
        .patch(`${A}/productos/${conCosto.id}`)
        .send({ medida: 'KILO', precio: '9000' })
        .expect(200);
      expect(body).toMatchObject({ medida: 'KILO', costo: null });
      await dueno
        .patch(`${A}/productos/${conCosto.id}`)
        .send({ activo: false })
        .expect(200);
      await cambiar({ usaCosto: true });
    });
  });

  describe('con la venta por peso apagada', () => {
    let pan: Producto;

    beforeAll(async () => {
      pan = (
        await crearProducto({
          nombre: 'Pan',
          medida: 'KILO',
          costo: '1500',
        }).expect(201)
      ).body as Producto;
      await dueno
        .patch(`${A}/productos/${pan.id}`)
        .send({ activo: false })
        .expect(200);
      await cambiar({ vendePorPeso: false });
    });

    it('no se carga nada por kilo', async () => {
      const { body } = await crearProducto({
        nombre: 'Fiambre',
        medida: 'CIEN_GRAMOS',
        costo: '9000',
      }).expect(409);
      expect((body as { message: string }).message).toBe(PESO);
    });

    it('ni se pasa a kilo, ni vuelve a la venta lo que iba por kilo', async () => {
      const alfajor = (
        await crearProducto({ nombre: 'Turrón', costo: '300' }).expect(201)
      ).body as Producto;
      await dueno
        .patch(`${A}/productos/${alfajor.id}`)
        .send({ medida: 'KILO', precio: '5000', costo: '3000' })
        .expect(409);
      await dueno
        .patch(`${A}/productos/${pan.id}`)
        .send({ activo: true })
        .expect(409);
      // Dado de baja, se le puede cambiar el nombre igual.
      await dueno
        .patch(`${A}/productos/${pan.id}`)
        .send({ nombre: 'Pan viejo' })
        .expect(200);
    });

    it('prendida otra vez, vuelve todo', async () => {
      await cambiar({ vendePorPeso: true });
      await dueno
        .patch(`${A}/productos/${pan.id}`)
        .send({ activo: true })
        .expect(200);
    });
  });
});
