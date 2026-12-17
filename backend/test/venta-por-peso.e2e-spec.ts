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
const MOTIVO = 'Fin de la prueba';

interface Producto {
  id: string;
  medida: string;
  precio: string;
  costo: string | null;
  stock: number | null;
  stockMinimo: number | null;
}

interface Venta {
  id: string;
  total: string;
  descripcion: string;
  items: Array<{
    medida: string;
    precioUnitario: string;
    cantidad: number;
    subtotal: string;
  }>;
}

/** Productos que se pesan: la balanza hace la cuenta y la app la anota. */
describe('Venta por peso', () => {
  let app: NestExpressApplication;
  let dueno: Agente;
  let empleado: Agente;
  let carlosId: string;

  beforeAll(async () => {
    await reiniciarBase();
    app = await crearApp();
    dueno = await iniciarSesion(app, DUENO);
    empleado = await iniciarSesion(app, EMPLEADO);
    carlosId = await idDeCliente(dueno, 'Carlos Ruiz');
  });

  afterAll(() => app.close());

  const crear = async (datos: object): Promise<Producto> =>
    (await dueno.post(`${A}/productos`).send(datos).expect(201)).body;
  /** Pan a $2.500 el kilo, que cuesta $1.500. */
  const crearPan = (nombre: string, datos: object = {}) =>
    crear({ nombre, medida: 'KILO', precio: '2500', costo: '1500', ...datos });
  const modificar = (id: string, datos: object) =>
    dueno.patch(`${A}/productos/${id}`).send(datos);
  const productoDe = async (id: string): Promise<Producto> =>
    (
      (await dueno.get(`${A}/productos?incluirInactivos=true`).expect(200))
        .body as Producto[]
    ).find((p) => p.id === id)!;
  const vender = (items: object[], datos: object = {}, agente = dueno) =>
    agente.post(`${A}/ventas`).send({ tipo: 'CONTADO', items, ...datos });
  const venta = async (items: object[], datos: object = {}): Promise<Venta> =>
    (await vender(items, datos).expect(201)).body;
  const gananciaDeHoy = async (): Promise<number> =>
    Number(
      (await dueno.get(`${A}/resumen`).expect(200)).body.gananciaHoy.total,
    );

  it('el producto se carga por kilo o cada 100 g, con precio y costo por kilo', async () => {
    const pan = await crearPan('Pan carga');
    expect(pan).toMatchObject({
      medida: 'KILO',
      precio: '2500.00',
      costo: '1500.00',
      stock: null,
    });
    const jamon = await crear({
      nombre: 'Jamón carga',
      medida: 'CIEN_GRAMOS',
      precio: '12000',
      costo: '8000',
    });
    expect(jamon).toMatchObject({ medida: 'CIEN_GRAMOS', precio: '12000.00' });
    // Sin decir nada, por unidad: como siempre.
    expect(
      await crear({ nombre: 'Turrón', precio: '500', costo: '300' }),
    ).toMatchObject({ medida: 'UNIDAD' });
  });

  it('por ahora, lo que va por peso no lleva stock ni compras', async () => {
    await dueno
      .post(`${A}/productos`)
      .send({
        nombre: 'Pan con stock',
        medida: 'KILO',
        precio: '2500',
        costo: '1500',
        stock: 10,
      })
      .expect(400);
    const pan = await crearPan('Pan sin stock');
    await modificar(pan.id, { stockMinimo: 5 }).expect(400);
    await dueno
      .post(`${A}/productos/${pan.id}/ajustes`)
      .send({ motivo: 'CONTEO', cantidad: 5 })
      .expect(409);
    await dueno
      .post(`${A}/compras`)
      .send({
        items: [
          {
            productoId: pan.id,
            presentacion: 'UNIDAD',
            cantidad: 1,
            costo: '1500',
          },
        ],
      })
      .expect(409);
  });

  it('se cobra lo que marcó la balanza, y de ahí salen los gramos', async () => {
    const pan = await crearPan('Pan balanza');
    const antes = await gananciaDeHoy();
    const { total, items, descripcion } = await venta([
      { productoId: pan.id, importe: '1850' },
    ]);
    expect(total).toBe('1850.00');
    expect(descripcion).toBe('Pan balanza 740 g');
    expect(items).toEqual([
      {
        productoId: pan.id,
        descripcion: 'Pan balanza',
        medida: 'KILO',
        precioUnitario: '2500.00',
        cantidad: 740,
        subtotal: '1850.00',
      },
    ]);
    // $1.850 cobrados − 740 g a $1.500 el kilo ($1.110).
    expect((await gananciaDeHoy()) - antes).toBeCloseTo(740, 2);
  });

  it('también se puede mandar el peso, y la app calcula el importe', async () => {
    const queso = await crear({
      nombre: 'Queso peso',
      medida: 'CIEN_GRAMOS',
      precio: '12000',
      costo: '8000',
    });
    const { total, items } = await venta([
      { productoId: queso.id, gramos: 155 },
    ]);
    expect(total).toBe('1860.00');
    expect(items[0]).toMatchObject({
      medida: 'CIEN_GRAMOS',
      precioUnitario: '12000.00',
      cantidad: 155,
      subtotal: '1860.00',
    });
  });

  it('en la misma venta: dos pesadas del mismo pan, una gaseosa y un renglón libre', async () => {
    const pan = await crearPan('Pan mezcla');
    const gaseosa = await crear({
      nombre: 'Gaseosa mezcla',
      precio: '1500',
      costo: '1000',
      stock: 10,
    });
    const nueva = await venta([
      { productoId: pan.id, importe: '1137.50' },
      { productoId: pan.id, importe: '500' },
      { productoId: gaseosa.id, cantidad: 2 },
      { descripcion: 'Varios', precioUnitario: '300', cantidad: 1 },
    ]);
    expect(nueva.total).toBe('4937.50');
    expect(nueva.items.map((i) => i.cantidad)).toEqual([455, 200, 2, 1]);
    // El stock de lo que va por unidad baja como siempre.
    expect((await productoDe(gaseosa.id)).stock).toBe(8);
    expect((await productoDe(pan.id)).stock).toBeNull();
  });

  it('fiado: suma a la deuda lo que marcó la balanza', async () => {
    const pan = await crearPan('Pan fiado');
    const antes = Number(await saldoDe(dueno, carlosId));
    await venta([{ productoId: pan.id, importe: '1850' }], {
      tipo: 'CREDITO',
      clienteId: carlosId,
    });
    expect(Number(await saldoDe(dueno, carlosId)) - antes).toBe(1850);
  });

  it('un empleado que vende también puede vender por peso', async () => {
    const pan = await crearPan('Pan empleado');
    await vender([{ productoId: pan.id, importe: '900' }], {}, empleado).expect(
      201,
    );
  });

  it('rechaza lo que no cierra (400 o 409), sin registrar nada', async () => {
    const pan = await crearPan('Pan errores');
    const turron = await crear({
      nombre: 'Turrón errores',
      precio: '500',
      costo: '300',
    });
    // Nada, las dos formas juntas, o importes y pesos imposibles.
    for (const item of [
      { productoId: pan.id },
      { productoId: pan.id, importe: '0' },
      { productoId: pan.id, importe: '-5' },
      { productoId: pan.id, gramos: 0 },
      { productoId: pan.id, gramos: 0.5 },
      { productoId: pan.id, gramos: 100_001 },
      { productoId: pan.id, cantidad: 1, importe: '1850' },
      { productoId: pan.id, importe: '1850', precioUnitario: '1' },
      { descripcion: 'Varios', precioUnitario: '300', importe: '300' },
      { descripcion: 'Varios', precioUnitario: '300' },
      // $1.850.000 de pan serían 740 kilos: se escaparon los ceros.
      { productoId: pan.id, importe: '1850000' },
    ]) {
      await vender([item]).expect(400);
    }
    // Una cantidad de algo que va por peso, o un importe de algo que no.
    await vender([{ productoId: pan.id, cantidad: 1 }]).expect(409);
    await vender([{ productoId: turron.id, importe: '500' }]).expect(409);

    const { body } = await dueno
      .get(`${A}/productos/${pan.id}/movimientos`)
      .expect(200);
    expect(body.total).toBe(0);
  });

  it('si después cambia el precio, la venta no cambia; y al corregirla se conserva el peso', async () => {
    const pan = await crearPan('Pan corrección');
    const original = await venta([{ productoId: pan.id, importe: '1850' }]);
    await modificar(pan.id, { precio: '3000' }).expect(200);
    const { body: leida } = await dueno
      .get(`${A}/ventas/${original.id}`)
      .expect(200);
    expect(leida.items[0]).toMatchObject({
      precioUnitario: '2500.00',
      cantidad: 740,
      subtotal: '1850.00',
    });

    // Se corrige otra cosa de la venta: el pan sigue siendo el mismo.
    const { body: corregida } = await dueno
      .post(`${A}/ventas/${original.id}/corregir`)
      .send({
        tipo: 'CONTADO',
        items: [
          { productoId: pan.id, importe: '1850', gramos: 740 },
          { descripcion: 'Bolsa', precioUnitario: '50', cantidad: 1 },
        ],
        motivo: 'Faltó cobrar la bolsa',
      })
      .expect(201);
    expect(corregida.total).toBe('1900.00');
    expect(corregida.items[0]).toMatchObject({
      cantidad: 740,
      subtotal: '1850.00',
    });
  });

  it('pasar de unidad a peso: pide precio y costo, y el stock queda sin contar', async () => {
    const pan = await crear({
      nombre: 'Pan que cambia',
      precio: '500',
      costo: '300',
      stock: 20,
      stockMinimo: 5,
    });
    const vieja = await venta([{ productoId: pan.id, cantidad: 3 }]);

    await modificar(pan.id, { medida: 'KILO' }).expect(400);
    await modificar(pan.id, { medida: 'KILO', precio: '2500' }).expect(400);
    expect(await productoDe(pan.id)).toMatchObject({
      medida: 'UNIDAD',
      stock: 17,
    });

    const { body } = await modificar(pan.id, {
      medida: 'KILO',
      precio: '2500',
      costo: '1500',
    }).expect(200);
    expect(body).toMatchObject({
      medida: 'KILO',
      precio: '2500.00',
      costo: '1500.00',
      stock: null,
      stockMinimo: null,
      unidadesPorCaja: null,
    });
    // El cambio queda anotado en el libro, con lo que había.
    const { body: libro } = await dueno
      .get(`${A}/productos/${pan.id}/movimientos`)
      .expect(200);
    expect(libro.resultados[0]).toMatchObject({
      tipo: 'CAMBIO_DE_MEDIDA',
      medida: 'UNIDAD',
      cantidad: -17,
      stockResultante: null,
    });
    expect(
      (await dueno.get(`${A}/productos/${pan.id}/costos`).expect(200)).body,
    ).toMatchObject({ costoPromedio: '1500.00', tandas: [] });

    // La venta vieja sigue diciendo 3 unidades, y anularla no mete 3
    // "gramos" en el stock.
    const { body: antes } = await dueno
      .get(`${A}/ventas/${vieja.id}`)
      .expect(200);
    expect(antes.items[0]).toMatchObject({ medida: 'UNIDAD', cantidad: 3 });
    await dueno
      .post(`${A}/ventas/${vieja.id}/anular`)
      .send({ motivo: MOTIVO })
      .expect(200);
    expect((await productoDe(pan.id)).stock).toBeNull();

    // De kilo a "los 100 g" cambia solo cómo se muestra: no pide nada.
    await modificar(pan.id, { medida: 'CIEN_GRAMOS' }).expect(200);
    expect(await productoDe(pan.id)).toMatchObject({ precio: '2500.00' });

    // Y puede volver a ser por unidad, con su aviso de "queda poco".
    await modificar(pan.id, {
      medida: 'UNIDAD',
      precio: '600',
      costo: '350',
      stockMinimo: 4,
    }).expect(200);
    expect(await productoDe(pan.id)).toMatchObject({
      medida: 'UNIDAD',
      stock: null,
      stockMinimo: 4,
    });
    await venta([{ productoId: pan.id, cantidad: 1 }]);
  });

  it('anular una compra de cuando iba por unidad no toca el stock', async () => {
    const pan = await crear({
      nombre: 'Pan comprado',
      precio: '500',
      costo: '300',
    });
    const { body: compra } = await dueno
      .post(`${A}/compras`)
      .send({
        items: [
          {
            productoId: pan.id,
            presentacion: 'UNIDAD',
            cantidad: 10,
            costo: '320',
          },
        ],
      })
      .expect(201);
    await modificar(pan.id, {
      medida: 'KILO',
      precio: '2500',
      costo: '1500',
    }).expect(200);
    await dueno
      .post(`${A}/compras/${compra.id}/anular`)
      .send({ motivo: MOTIVO })
      .expect(200);
    expect(await productoDe(pan.id)).toMatchObject({
      stock: null,
      costo: '1500.00',
    });

    // Vuelve a ir por unidad, y sigue sin contar: no queda en −10.
    await modificar(pan.id, {
      medida: 'UNIDAD',
      precio: '500',
      costo: '300',
    }).expect(200);
    expect((await productoDe(pan.id)).stock).toBeNull();
  });

  it('un empleado sin permiso de productos no puede cambiar cómo se vende', async () => {
    const pan = await crearPan('Pan permisos');
    await empleado
      .patch(`${A}/productos/${pan.id}`)
      .send({ medida: 'CIEN_GRAMOS' })
      .expect(403);
  });

  it('en los más comprados y en el resumen del mes, 740 gramos no son 740 unidades', async () => {
    const nuevo = (
      await dueno
        .post(`${A}/clientes`)
        .send({ nombre: 'Cliente del Pan' })
        .expect(201)
    ).body as { id: string };
    const pan = await crearPan('Pan frecuente');
    const turron = await crear({
      nombre: 'Turrón frecuente',
      precio: '500',
      costo: '300',
    });
    const conCliente = { clienteId: nuevo.id };
    await venta([{ productoId: pan.id, importe: '1850' }], conCliente);
    await venta([{ productoId: pan.id, importe: '1000' }], conCliente);
    await venta([{ productoId: turron.id, cantidad: 12 }], conCliente);

    const { body } = await dueno
      .get(`${A}/clientes/${nuevo.id}/frecuentes`)
      .expect(200);
    expect(body).toEqual([
      {
        productoId: turron.id,
        nombre: 'Turrón frecuente',
        medida: 'UNIDAD',
        precio: '500.00',
        cantidadComprada: 12,
      },
      {
        productoId: pan.id,
        nombre: 'Pan frecuente',
        medida: 'KILO',
        precio: '2500.00',
        // 740 + 400 gramos.
        cantidadComprada: 1140,
      },
    ]);

    const { body: numeros } = await dueno.get(`${A}/inventario`).expect(200);
    expect(
      numeros.productos.find((p: { id: string }) => p.id === pan.id),
    ).toMatchObject({ medida: 'KILO', vendidas: 1140, stock: null });
    const { body: mes } = await dueno.get(`${A}/inventario/mes`).expect(200);
    expect(
      mes.productos.find((p: { id: string }) => p.id === pan.id),
    ).toMatchObject({
      medida: 'KILO',
      vendidas: 1140,
      vendido: '2850.00',
      costoDeLoVendido: '1710.00',
      ganancia: '1140.00',
    });
    // El total de unidades en stock no mezcla gramos.
    await dueno.get(`${A}/inventario/planilla`).expect(200);
  });

  it('con un pedido sin retirar no se cambia; y por peso todavía no se pide', async () => {
    const cliente = request.agent(app.getHttpServer());
    await cliente
      .post('/api/auth/registro-cliente')
      .send({
        nombre: 'Cliente de Prueba',
        email: 'carlos-peso@ejemplo.test',
        password: PASSWORD_DEMO,
      })
      .expect(201);
    const { body: codigo } = await dueno
      .post(`${A}/clientes/${carlosId}/codigo`)
      .expect(201);
    await cliente
      .post('/api/mi-cuenta/vincular')
      .send({ codigo: codigo.codigo })
      .expect(201);
    await dueno.patch(A).send({ recibePedidos: true }).expect(200);

    const MIO = `/api/mi-cuenta/comercios/${COMERCIO}`;
    const pan = await crearPan('Pan pedido');
    const bolsa = await crear({
      nombre: 'Bolsa de pan',
      precio: '1200',
      costo: '800',
    });
    const { body: catalogo } = await cliente
      .get(`${MIO}/productos`)
      .expect(200);
    const ids = catalogo.productos.map((p: { id: string }) => p.id);
    expect(ids).toContain(bolsa.id);
    expect(ids).not.toContain(pan.id);

    const pedir = (productoId: string, total: string) =>
      cliente.post(`${MIO}/pedidos`).send({
        tipo: 'CONTADO',
        items: [{ productoId, cantidad: 1 }],
        total,
      });
    await pedir(pan.id, '2500').expect(409);
    const { body: pedido } = await pedir(bolsa.id, '1200').expect(201);

    const aPeso = { medida: 'KILO', precio: '2500', costo: '1500' };
    await modificar(bolsa.id, aPeso).expect(409);
    await dueno
      .post(`${A}/pedidos/${pedido.id}/rechazar`)
      .send({ motivo: MOTIVO })
      .expect(200);
    await modificar(bolsa.id, aPeso).expect(200);

    // El cliente ve sus compras por peso, sin el costo.
    const suya = await venta([{ productoId: pan.id, importe: '1850' }], {
      clienteId: carlosId,
    });
    const { body: compra } = await cliente
      .get(`${MIO}/ventas/${suya.id}`)
      .expect(200);
    expect(compra.items).toEqual([
      {
        productoId: pan.id,
        descripcion: 'Pan pedido',
        medida: 'KILO',
        precioUnitario: '2500.00',
        cantidad: 740,
        subtotal: '1850.00',
      },
    ]);
  });
});
