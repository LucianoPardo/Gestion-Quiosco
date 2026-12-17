import type { NestExpressApplication } from '@nestjs/platform-express';
import {
  crearApp,
  DUENO,
  iniciarSesion,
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
  unidadesPorCaja: number | null;
}

interface Costos {
  costoUltimaCompra: string | null;
  costoPromedio: string | null;
  costoProximaSalida: string | null;
  tandas: Array<{ restante: number; costoUnitario: string | null }>;
}

/** El stock y las compras de lo que se pesa: todo en gramos. */
describe('Stock y compras por peso', () => {
  let app: NestExpressApplication;
  let dueno: Agente;

  beforeAll(async () => {
    await reiniciarBase();
    app = await crearApp();
    dueno = await iniciarSesion(app, DUENO);
  });

  afterAll(() => app.close());

  const crear = async (datos: object): Promise<Producto> =>
    (await dueno.post(`${A}/productos`).send(datos).expect(201)).body;
  /** Queso a $11.000 el kilo, que cuesta $7.000. */
  const crearQueso = (nombre: string, datos: object = {}) =>
    crear({
      nombre,
      medida: 'KILO',
      precio: '11000',
      costo: '7000',
      ...datos,
    });
  const modificar = (id: string, datos: object) =>
    dueno.patch(`${A}/productos/${id}`).send(datos);
  const productoDe = async (id: string): Promise<Producto> =>
    (
      (await dueno.get(`${A}/productos?incluirInactivos=true`).expect(200))
        .body as Producto[]
    ).find((p) => p.id === id)!;
  const ajustar = (id: string, datos: object) =>
    dueno.post(`${A}/productos/${id}/ajustes`).send(datos);
  const comprar = (items: object[]) =>
    dueno.post(`${A}/compras`).send({ items });
  const vender = async (productoId: string, gramos: number) =>
    (
      await dueno
        .post(`${A}/ventas`)
        .send({ tipo: 'CONTADO', items: [{ productoId, gramos }] })
        .expect(201)
    ).body as { id: string; total: string };
  const costos = async (id: string): Promise<Costos> =>
    (await dueno.get(`${A}/productos/${id}/costos`).expect(200)).body;
  const movimientos = async (id: string) =>
    (await dueno.get(`${A}/productos/${id}/movimientos`).expect(200)).body
      .resultados as Array<{
      tipo: string;
      medida: string;
      cantidad: number;
      stockResultante: number | null;
    }>;

  it('se carga con su stock y su mínimo en gramos, y las ventas lo bajan', async () => {
    const queso = await crearQueso('Queso con stock', {
      // Más de 99.999: son 120 kilos, y por peso está bien.
      stock: 120_000,
      stockMinimo: 3000,
    });
    expect(queso).toMatchObject({ stock: 120_000, stockMinimo: 3000 });

    const { id } = await vender(queso.id, 740);
    expect((await productoDe(queso.id)).stock).toBe(119_260);
    await dueno
      .post(`${A}/ventas/${id}/anular`)
      .send({ motivo: MOTIVO })
      .expect(200);
    expect((await productoDe(queso.id)).stock).toBe(120_000);
    expect(
      (await movimientos(queso.id)).map((m) => [m.tipo, m.medida, m.cantidad]),
    ).toEqual([
      ['ANULACION_VENTA', 'KILO', 740],
      ['VENTA', 'KILO', -740],
      ['PRIMER_CONTEO', 'KILO', 120_000],
    ]);
  });

  it('se pesa lo que hay, y se anota lo que se tiró', async () => {
    const queso = await crearQueso('Queso pesado');
    // Sin pesar todavía no se puede anotar que se tiró un pedazo.
    const { body } = await ajustar(queso.id, {
      motivo: 'VENCIDO',
      gramos: 100,
    }).expect(409);
    expect(body.message).toContain('primero cargá cuánto hay');

    await ajustar(queso.id, { motivo: 'CONTEO', gramos: 3400 }).expect(201);
    const vencido = await ajustar(queso.id, {
      motivo: 'VENCIDO',
      gramos: 250,
      nota: 'Se puso feo el borde',
    }).expect(201);
    expect(vencido.body).toMatchObject({ medida: 'KILO', stock: 3150 });
    // Al volver a pesar, había menos: el queso pierde agua.
    await ajustar(queso.id, { motivo: 'CONTEO', gramos: 3120 }).expect(201);
    expect((await movimientos(queso.id))[0]).toMatchObject({
      tipo: 'CONTEO',
      cantidad: -30,
      stockResultante: 3120,
    });
  });

  it('una cantidad en unidades no se anota como gramos, ni al revés', async () => {
    const queso = await crearQueso('Queso sin confundir', { stock: 1000 });
    const turron = await crear({
      nombre: 'Turrón sin confundir',
      precio: '500',
      costo: '300',
      stock: 10,
    });
    const conteo = (id: string, datos: object) =>
      ajustar(id, { motivo: 'CONTEO', ...datos });
    await conteo(queso.id, { cantidad: 5 }).expect(409);
    await conteo(turron.id, { gramos: 5000 }).expect(409);
    await conteo(turron.id, {}).expect(400);
    await conteo(turron.id, { cantidad: 5, gramos: 5000 }).expect(400);
    await ajustar(queso.id, { motivo: 'ROTURA', gramos: 0 }).expect(400);

    const suelto = { costo: '1000' };
    await comprar([{ productoId: queso.id, cantidad: 5, ...suelto }]).expect(
      409,
    );
    await comprar([{ productoId: turron.id, gramos: 5000, ...suelto }]).expect(
      409,
    );
    await comprar([
      { productoId: queso.id, cantidad: 5, gramos: 5000, ...suelto },
    ]).expect(400);
    await comprar([{ productoId: queso.id, ...suelto }]).expect(400);
    const enCaja = { presentacion: 'CAJA', cantidad: 2, ...suelto };
    await comprar([{ productoId: queso.id, ...enCaja }]).expect(400);
    await comprar([
      { productoId: queso.id, ...enCaja, unidadesPorCaja: 12 },
    ]).expect(409);
    await comprar([
      { productoId: queso.id, gramos: 5000, gramosPorCaja: 1000, ...suelto },
    ]).expect(400);
    expect((await productoDe(queso.id)).stock).toBe(1000);
    expect((await productoDe(turron.id)).stock).toBe(10);
  });

  it('los máximos: 99.999 unidades o 10.000 kilos', async () => {
    const datos = { precio: '500', costo: '300' };
    await dueno
      .post(`${A}/productos`)
      .send({ nombre: 'Muchas unidades', stock: 100_000, ...datos })
      .expect(400);
    await dueno
      .post(`${A}/productos`)
      .send({
        nombre: 'Muchos kilos',
        medida: 'KILO',
        stock: 10_000_001,
        ...datos,
      })
      .expect(400);
    const turron = await crear({ nombre: 'Turrón máximo', ...datos });
    await modificar(turron.id, { stockMinimo: 100_000 }).expect(400);
    const queso = await crearQueso('Queso máximo');
    await modificar(queso.id, { stockMinimo: 100_000 }).expect(200);
    // 1.000 bolsas de 100 kilos.
    await comprar([
      {
        productoId: queso.id,
        presentacion: 'CAJA',
        cantidad: 1000,
        gramosPorCaja: 100_000,
        costo: '1',
      },
    ]).expect(400);
    // Una horma de un gramo a diez millones: el kilo no entra en ningún lado.
    await comprar([
      {
        productoId: queso.id,
        presentacion: 'CAJA',
        cantidad: 1,
        gramosPorCaja: 1,
        costo: '10000000',
      },
    ]).expect(400);
  });

  it('una compra suelta y otra por horma: stock, costo por kilo y tandas', async () => {
    const queso = await crearQueso('Queso comprado');
    const { body: suelta } = await comprar([
      { productoId: queso.id, gramos: 1500, costo: '7200' },
    ]).expect(201);
    expect(suelta).toMatchObject({
      total: '10800.00',
      descripcion: 'Queso comprado 1,5 kg',
    });
    expect(suelta.items[0]).toMatchObject({
      medida: 'KILO',
      presentacion: 'UNIDAD',
      cantidad: 1500,
      unidadesPorCaja: null,
      costo: '7200.00',
      unidades: 1500,
      costoUnitario: '7200.00',
      subtotal: '10800.00',
      quedan: 1500,
    });

    const { body: hormas } = await comprar([
      {
        productoId: queso.id,
        presentacion: 'CAJA',
        cantidad: 2,
        gramosPorCaja: 4000,
        costo: '30400',
        nuevoPrecio: '12000',
      },
    ]).expect(201);
    expect(hormas.items[0]).toMatchObject({
      presentacion: 'CAJA',
      cantidad: 2,
      unidadesPorCaja: 4000,
      costo: '30400.00',
      unidades: 8000,
      costoUnitario: '7600.00',
      subtotal: '60800.00',
      precioAnterior: '11000.00',
      precioNuevo: '12000.00',
    });
    expect(await productoDe(queso.id)).toMatchObject({
      stock: 9500,
      precio: '12000.00',
      costo: '7600.00',
      // Para la próxima compra por horma.
      unidadesPorCaja: 4000,
    });
    // (1,5 × 7.200 + 8 × 7.600) / 9,5 = 7.536,84.
    expect(await costos(queso.id)).toMatchObject({
      costoUltimaCompra: '7600.00',
      costoPromedio: '7536.84',
      costoProximaSalida: '7200.00',
      tandas: [
        { restante: 1500, costoUnitario: '7200.00' },
        { restante: 8000, costoUnitario: '7600.00' },
      ],
    });

    // PEPS: 1,5 kilos de la primera tanda y 0,5 de la segunda.
    const { id } = await vender(queso.id, 2000);
    const detalle = (await dueno.get(`${A}/ventas/${id}`).expect(200)).body;
    expect(detalle.total).toBe('24000.00');
    expect((await costos(queso.id)).tandas).toEqual([
      expect.objectContaining({ restante: 7500 }),
    ]);

    // Anular la de las hormas: sale todo lo que trajo, aunque ya se haya
    // vendido medio kilo de ahí. El precio no vuelve solo; el costo, sí.
    await dueno
      .post(`${A}/compras/${hormas.id}/anular`)
      .send({ motivo: MOTIVO })
      .expect(200);
    expect(await productoDe(queso.id)).toMatchObject({
      stock: -500,
      costo: '7200.00',
    });
  });

  it('con compras, el costo a mano no cambia el promedio; sin ellas, sí', async () => {
    const queso = await crearQueso('Queso promedio');
    await modificar(queso.id, { costo: '7100' }).expect(200);
    expect((await costos(queso.id)).costoPromedio).toBe('7100.00');
    const { body: compra } = await comprar([
      { productoId: queso.id, gramos: 1000, costo: '7500' },
    ]).expect(201);
    await modificar(queso.id, { costo: '8000' }).expect(200);
    expect((await costos(queso.id)).costoPromedio).toBe('7500.00');
    await dueno
      .post(`${A}/compras/${compra.id}/anular`)
      .send({ motivo: MOTIVO })
      .expect(200);
    await modificar(queso.id, { costo: '8100' }).expect(200);
    expect((await costos(queso.id)).costoPromedio).toBe('8100.00');
  });

  it('si pasa a venderse por unidad, la compra vieja sigue en kilos', async () => {
    const queso = await crearQueso('Queso que cambia', { stockMinimo: 5 });
    const { body: compra } = await comprar([
      { productoId: queso.id, gramos: 3000, costo: '7000' },
    ]).expect(201);
    await modificar(queso.id, {
      medida: 'UNIDAD',
      precio: '900',
      costo: '600',
      // El mismo número que antes, pero ahora son unidades.
      stockMinimo: 5,
    }).expect(200);
    expect(await productoDe(queso.id)).toMatchObject({
      stock: null,
      stockMinimo: 5,
    });
    await ajustar(queso.id, { motivo: 'CONTEO', cantidad: 12 }).expect(201);

    const { body: detalle } = await dueno
      .get(`${A}/compras/${compra.id}`)
      .expect(200);
    expect(detalle.descripcion).toBe('Queso que cambia 3 kg');
    expect(detalle.items[0]).toMatchObject({ medida: 'KILO', quedan: 0 });
    // Anularla no saca 3.000 unidades.
    await dueno
      .post(`${A}/compras/${compra.id}/anular`)
      .send({ motivo: MOTIVO })
      .expect(200);
    expect(await productoDe(queso.id)).toMatchObject({
      stock: 12,
      costo: '600.00',
    });
  });

  it('en los Números: vale por kilo, y los gramos no se suman con las unidades', async () => {
    const leer = async () => ({
      hoy: (await dueno.get(`${A}/inventario`).expect(200)).body,
      mes: (await dueno.get(`${A}/inventario/mes`).expect(200)).body,
    });
    const antes = await leer();
    const queso = await crearQueso('Queso de los números');
    await comprar([
      { productoId: queso.id, gramos: 4000, costo: '7000' },
    ]).expect(201);
    await vender(queso.id, 500);
    await ajustar(queso.id, { motivo: 'VENCIDO', gramos: 200 }).expect(201);
    // Al pesar de nuevo aparecen 100 gramos.
    await ajustar(queso.id, { motivo: 'CONTEO', gramos: 3400 }).expect(201);
    const { hoy, mes } = await leer();

    const diferencia = (a: string, b: string) =>
      (Number(b) - Number(a)).toFixed(2);
    expect(diferencia(antes.hoy.valor, hoy.valor)).toBe('23800.00');
    expect(hoy.unidades).toBe(antes.hoy.unidades);
    expect(hoy.gramos - antes.hoy.gramos).toBe(3400);
    expect(hoy.sinContar).toBe(antes.hoy.sinContar);
    const deHoy = hoy.productos.find((p: Producto) => p.id === queso.id);
    expect(deHoy).toMatchObject({
      medida: 'KILO',
      stock: 3400,
      valor: '23800.00',
      vendidas: 500,
      // Medio kilo en 30 días: 3,4 kilos alcanzan para 204.
      alcanzaPara: 204,
    });

    const delMes = mes.productos.find((p: Producto) => p.id === queso.id);
    expect(delMes).toMatchObject({
      medida: 'KILO',
      compradas: 4000,
      comprado: '28000.00',
      vendidas: 500,
      vendido: '5500.00',
      ganancia: '2000.00',
      perdidas: 200,
      importePerdido: '1400.00',
    });
    const vencido = (numeros: typeof mes) =>
      numeros.perdidas.porMotivo.find(
        (p: { motivo: string }) => p.motivo === 'VENCIDO',
      ) ?? { unidades: 0, gramos: 0 };
    expect(vencido(mes).gramos - vencido(antes.mes).gramos).toBe(200);
    expect(vencido(mes).unidades).toBe(vencido(antes.mes).unidades);
    expect(mes.sobrante.gramos - antes.mes.sobrante.gramos).toBe(100);
    await dueno.get(`${A}/inventario/planilla`).expect(200);
  });

  it('Inicio avisa cuando queda poco, diciendo que son gramos', async () => {
    const queso = await crearQueso('Queso por reponer', {
      stock: 800,
      stockMinimo: 3000,
    });
    const { body } = await dueno.get(`${A}/resumen`).expect(200);
    expect(
      body.paraReponer.productos.find((p: Producto) => p.id === queso.id),
    ).toEqual({
      id: queso.id,
      nombre: 'Queso por reponer',
      medida: 'KILO',
      stock: 800,
      stockMinimo: 3000,
    });
  });
});
