import type { NestExpressApplication } from '@nestjs/platform-express';
import { hoyEnArgentina } from '../src/comun/fechas.js';
import { PrismaService } from '../src/prisma/prisma.service.js';
import {
  crearApp,
  DUENO,
  EMPLEADO,
  iniciarSesion,
  type Agente,
} from './app-de-prueba.js';
import { COMERCIO, reiniciarBase } from './base-de-prueba.js';

const BASE = `/api/comercios/${COMERCIO}`;
const NO_EXISTE = 'ffffffffffff';

interface Producto {
  id: string;
  nombre: string;
  precio: string;
  costo: string | null;
  stock: number | null;
  unidadesPorCaja: number | null;
}

interface Proveedor {
  id: string;
  nombre: string;
  telefono: string | null;
  nota: string | null;
  activo: boolean;
}

interface Renglon {
  productoId: string;
  descripcion: string;
  presentacion: 'UNIDAD' | 'CAJA';
  cantidad: number;
  unidadesPorCaja: number | null;
  costo: string;
  unidades: number;
  costoUnitario: string;
  subtotal: string;
  precioAnterior: string | null;
  precioNuevo: string | null;
  quedan: number;
}

interface Compra {
  id: string;
  numero: number;
  fecha: string;
  proveedor: { id: string; nombre: string } | null;
  numeroFactura: string | null;
  total: string;
  estado: 'ACTIVA' | 'ANULADA';
  descripcion: string;
  nota: string | null;
  items: Renglon[];
  anulacion: { motivo: string } | null;
}

interface Costos {
  metodo: 'PEPS' | 'PROMEDIO';
  costoUltimaCompra: string | null;
  costoPromedio: string | null;
  costoProximaSalida: string | null;
  tandas: Array<{
    origen: string;
    cantidad: number;
    restante: number;
    costoUnitario: string | null;
    compra: { id: string; numero: number; proveedor: string | null } | null;
  }>;
}

/**
 * v3, fase 2: compras, proveedores, tandas y los dos métodos de costo
 * (PEPS y promedio ponderado).
 */
describe('Compras y proveedores', () => {
  let app: NestExpressApplication;
  let prisma: PrismaService;
  let dueno: Agente;
  let empleado: Agente;

  beforeAll(async () => {
    await reiniciarBase();
    app = await crearApp();
    prisma = app.get(PrismaService);
    dueno = await iniciarSesion(app, DUENO);
    empleado = await iniciarSesion(app, EMPLEADO);
  });

  afterAll(() => app.close());

  const crearProducto = async (datos: object): Promise<Producto> =>
    (
      await dueno
        .post(`${BASE}/productos`)
        .send({ precio: '1000', ...datos })
        .expect(201)
    ).body;
  const productoDe = async (id: string): Promise<Producto> => {
    const { body } = await dueno
      .get(`${BASE}/productos`)
      .query({ incluirInactivos: true })
      .expect(200);
    return (body as Producto[]).find((p) => p.id === id)!;
  };
  const comprar = async (datos: object): Promise<Compra> =>
    (await dueno.post(`${BASE}/compras`).send(datos).expect(201)).body;
  const anularCompra = (id: string, motivo = 'Cargada con error') =>
    dueno.post(`${BASE}/compras/${id}/anular`).send({ motivo });
  const vender = async (productoId: string, cantidad: number) =>
    (
      await dueno
        .post(`${BASE}/ventas`)
        .send({ tipo: 'CONTADO', items: [{ productoId, cantidad }] })
        .expect(201)
    ).body as { id: string };
  const anularVenta = (id: string) =>
    dueno
      .post(`${BASE}/ventas/${id}/anular`)
      .send({ motivo: 'Se equivocó' })
      .expect(200);
  const costos = async (id: string): Promise<Costos> =>
    (await dueno.get(`${BASE}/productos/${id}/costos`).expect(200)).body;
  const usarMetodo = (metodoCosto: 'PEPS' | 'PROMEDIO', agente = dueno) =>
    agente.patch(BASE).send({ metodoCosto });

  /** El costo que quedó guardado en la venta (la API no lo muestra). */
  const costoDeLaVenta = async (ventaId: string) => {
    const [item] = await prisma.ventaItem.findMany({
      where: { venta: { idPublico: ventaId } },
      select: { costoUnitario: true },
    });
    return item.costoUnitario?.toFixed(2) ?? null;
  };

  /** Lo que queda en las tandas suma el stock (o 0 si es negativo). */
  const tandasCuadran = async (id: string) => {
    const producto = await prisma.producto.findUniqueOrThrow({
      where: { idPublico: id },
      select: { id: true, stock: true },
    });
    const { _sum } = await prisma.tanda.aggregate({
      where: { productoId: producto.id, anulada: false },
      _sum: { restante: true },
    });
    expect(_sum.restante ?? 0).toBe(Math.max(producto.stock ?? 0, 0));
  };

  it('proveedores: agregar, modificar, dar de baja y validar', async () => {
    const { body: nuevo } = await dueno
      .post(`${BASE}/proveedores`)
      .send({ nombre: '  Distribuidora Norte ', telefono: '+54 261 555-0101' })
      .expect(201);
    expect(nuevo).toEqual({
      id: expect.stringMatching(/^[0-9a-f]{12}$/),
      nombre: 'Distribuidora Norte',
      telefono: '+54 261 555-0101',
      nota: null,
      activo: true,
    });

    const { body: cambiado } = await dueno
      .patch(`${BASE}/proveedores/${nuevo.id}`)
      .send({ nota: 'Viene los martes' })
      .expect(200);
    expect(cambiado.nota).toBe('Viene los martes');

    await dueno
      .patch(`${BASE}/proveedores/${nuevo.id}`)
      .send({ activo: false })
      .expect(200);
    const activos = (await dueno.get(`${BASE}/proveedores`).expect(200))
      .body as Proveedor[];
    expect(activos.map((p) => p.id)).not.toContain(nuevo.id);
    const todos = (
      await dueno
        .get(`${BASE}/proveedores`)
        .query({ incluirInactivos: true })
        .expect(200)
    ).body as Proveedor[];
    expect(todos.find((p) => p.id === nuevo.id)?.activo).toBe(false);

    // Datos que no valen.
    for (const datos of [
      {},
      { nombre: 'A' },
      { nombre: 'Con letras', telefono: 'llamar a la tarde' },
      { nombre: 'Con campo de más', cuit: '20-1' },
    ]) {
      await dueno.post(`${BASE}/proveedores`).send(datos).expect(400);
    }
    await dueno.patch(`${BASE}/proveedores/${nuevo.id}`).send({}).expect(400);
    await dueno
      .patch(`${BASE}/proveedores/${NO_EXISTE}`)
      .send({ activo: true })
      .expect(404);
  });

  it('una compra en cajas: stock, costos, tandas y el libro', async () => {
    const p = await crearProducto({
      nombre: 'Alfajor PEPS',
      costo: '500',
      stock: 10,
    });
    const { body: proveedor } = await dueno
      .post(`${BASE}/proveedores`)
      .send({ nombre: 'Golosinas del Sur' })
      .expect(201);

    // 2 cajas de 5 a $3.500: 10 unidades a $700.
    const compra = await comprar({
      proveedorId: proveedor.id,
      numeroFactura: '0003-00012345',
      items: [
        {
          productoId: p.id,
          presentacion: 'CAJA',
          cantidad: 2,
          unidadesPorCaja: 5,
          costo: '3500',
        },
      ],
    });
    expect(compra).toMatchObject({
      numero: expect.any(Number),
      fecha: hoyEnArgentina(),
      proveedor: { id: proveedor.id, nombre: 'Golosinas del Sur' },
      numeroFactura: '0003-00012345',
      total: '7000.00',
      estado: 'ACTIVA',
      anulacion: null,
    });
    expect(compra.items).toEqual([
      expect.objectContaining({
        productoId: p.id,
        descripcion: 'Alfajor PEPS',
        presentacion: 'CAJA',
        cantidad: 2,
        unidadesPorCaja: 5,
        costo: '3500.00',
        unidades: 10,
        costoUnitario: '700.00',
        subtotal: '7000.00',
        precioAnterior: null,
        precioNuevo: null,
        quedan: 10,
      }),
    ]);

    // El producto: 20 en stock, cuesta lo de la última compra y recuerda
    // cuántas trae la caja.
    expect(await productoDe(p.id)).toMatchObject({
      stock: 20,
      costo: '700.00',
      unidadesPorCaja: 5,
    });
    expect(await costos(p.id)).toMatchObject({
      metodo: 'PEPS',
      costoUltimaCompra: '700.00',
      costoPromedio: '600.00',
      costoProximaSalida: '500.00',
      tandas: [
        {
          origen: 'INICIAL',
          cantidad: 10,
          restante: 10,
          costoUnitario: '500.00',
          compra: null,
        },
        {
          origen: 'COMPRA',
          cantidad: 10,
          restante: 10,
          costoUnitario: '700.00',
          compra: {
            id: compra.id,
            numero: compra.numero,
            proveedor: 'Golosinas del Sur',
          },
        },
      ],
    });

    const { body: libro } = await dueno
      .get(`${BASE}/productos/${p.id}/movimientos`)
      .expect(200);
    expect(libro.resultados[0]).toMatchObject({
      tipo: 'COMPRA',
      cantidad: 10,
      stockResultante: 20,
      venta: null,
      compra: { id: compra.id, numero: compra.numero },
    });
    await tandasCuadran(p.id);
  });

  it('PEPS y promedio: lo que cuesta cada venta según el método', async () => {
    const p = await crearProducto({
      nombre: 'Alfajor Metodos',
      costo: '500',
      stock: 10,
    });
    await comprar({
      items: [{ productoId: p.id, cantidad: 10, costo: '700' }],
    });

    // PEPS: 12 salen de las tandas más viejas, 10 a $500 y 2 a $700.
    const venta = await vender(p.id, 12);
    expect(await costoDeLaVenta(venta.id)).toBe('533.33');
    expect((await costos(p.id)).tandas).toMatchObject([
      { origen: 'COMPRA', restante: 8, costoUnitario: '700.00' },
    ]);
    await tandasCuadran(p.id);

    // Al anularla, cada unidad vuelve a su tanda.
    await anularVenta(venta.id);
    expect((await costos(p.id)).tandas).toMatchObject([
      { origen: 'INICIAL', restante: 10 },
      { origen: 'COMPRA', restante: 10 },
    ]);
    await tandasCuadran(p.id);

    // Cambiar de método es del dueño.
    await usarMetodo('PROMEDIO', empleado).expect(403);
    const { body: comercio } = await usarMetodo('PROMEDIO').expect(200);
    expect(comercio.metodoCosto).toBe('PROMEDIO');

    // Promedio: cada una a $600, aunque salgan de las mismas tandas.
    const otra = await vender(p.id, 12);
    expect(await costoDeLaVenta(otra.id)).toBe('600.00');
    expect(await costos(p.id)).toMatchObject({
      metodo: 'PROMEDIO',
      costoPromedio: '600.00',
      tandas: [{ origen: 'COMPRA', restante: 8 }],
    });
    // La venta de antes conserva su costo (regla 6).
    expect(await costoDeLaVenta(venta.id)).toBe('533.33');

    await usarMetodo('PEPS').expect(200);
    const tercera = await vender(p.id, 1);
    expect(await costoDeLaVenta(tercera.id)).toBe('700.00');
    await tandasCuadran(p.id);
  });

  it('subir el precio al cargar la compra', async () => {
    const p = await crearProducto({
      nombre: 'Chocolate',
      precio: '800',
      costo: '500',
      stock: 5,
    });
    const compra = await comprar({
      items: [
        { productoId: p.id, cantidad: 10, costo: '700', nuevoPrecio: '1120' },
      ],
    });
    expect(compra.items[0]).toMatchObject({
      precioAnterior: '800.00',
      precioNuevo: '1120.00',
    });
    expect((await productoDe(p.id)).precio).toBe('1120.00');

    // El mismo precio que ya tenía no cuenta como cambio.
    const igual = await comprar({
      items: [
        { productoId: p.id, cantidad: 1, costo: '700', nuevoPrecio: '1120' },
      ],
    });
    expect(igual.items[0]).toMatchObject({
      precioAnterior: null,
      precioNuevo: null,
    });
  });

  it('anular una compra de la que ya se vendió: el stock puede quedar en negativo', async () => {
    const p = await crearProducto({ nombre: 'Turrón', costo: '300' });
    const compra = await comprar({
      items: [{ productoId: p.id, cantidad: 5, costo: '400' }],
    });
    // Estaba sin contar: desde ahora figura con lo que trajo la compra.
    expect(await productoDe(p.id)).toMatchObject({ stock: 5, costo: '400.00' });

    const venta = await vender(p.id, 3);
    expect(await costoDeLaVenta(venta.id)).toBe('400.00');

    const { body: anulada } = await anularCompra(compra.id).expect(200);
    expect(anulada).toMatchObject({
      estado: 'ANULADA',
      anulacion: expect.objectContaining({ motivo: 'Cargada con error' }),
    });
    expect(anulada.items[0].quedan).toBe(0);
    // Baja todo lo que entró, y el costo vuelve al de antes de la compra.
    expect(await productoDe(p.id)).toMatchObject({
      stock: -3,
      costo: '300.00',
    });
    // La venta conserva su costo.
    expect(await costoDeLaVenta(venta.id)).toBe('400.00');

    const { body: libro } = await dueno
      .get(`${BASE}/productos/${p.id}/movimientos`)
      .expect(200);
    expect(libro.resultados[0]).toMatchObject({
      tipo: 'ANULACION_COMPRA',
      cantidad: -5,
      stockResultante: -3,
      compra: { id: compra.id },
    });
    await tandasCuadran(p.id);

    // Dos veces no.
    await anularCompra(compra.id).expect(409);
    await anularCompra(NO_EXISTE).expect(404);
    await dueno
      .post(`${BASE}/compras/${compra.id}/anular`)
      .send({})
      .expect(400);

    // Anular la venta después: las unidades vuelven, pero no a la tanda
    // de la compra anulada.
    await anularVenta(venta.id);
    expect((await productoDe(p.id)).stock).toBe(0);
    await tandasCuadran(p.id);
  });

  it('con el stock en negativo, la compra primero tapa lo vendido de más', async () => {
    const p = await crearProducto({
      nombre: 'Encendedor',
      costo: '100',
      stock: 2,
    });
    const venta = await vender(p.id, 5);
    // 2 de la tanda y 3 sin tanda, al costo del producto.
    expect(await costoDeLaVenta(venta.id)).toBe('100.00');
    expect((await productoDe(p.id)).stock).toBe(-3);

    await comprar({
      items: [{ productoId: p.id, cantidad: 10, costo: '150' }],
    });
    expect((await productoDe(p.id)).stock).toBe(7);
    expect(await costos(p.id)).toMatchObject({
      costoPromedio: '150.00',
      costoProximaSalida: '150.00',
      tandas: [{ origen: 'COMPRA', cantidad: 10, restante: 7 }],
    });
    await tandasCuadran(p.id);
  });

  it('datos que no valen', async () => {
    const p = await crearProducto({ nombre: 'Validado', costo: '10' });
    const renglon = { productoId: p.id, cantidad: 1, costo: '10' };
    const manana = new Date(Date.now() + 2 * 24 * 60 * 60 * 1000)
      .toISOString()
      .slice(0, 10);

    for (const datos of [
      {},
      { items: [] },
      { items: [{ ...renglon, cantidad: 0 }] },
      { items: [{ ...renglon, cantidad: 1.5 }] },
      { items: [{ ...renglon, costo: '0' }] },
      { items: [{ ...renglon, presentacion: 'CAJA' }] },
      { items: [{ ...renglon, unidadesPorCaja: 12 }] },
      {
        items: [
          {
            ...renglon,
            presentacion: 'CAJA',
            cantidad: 100,
            unidadesPorCaja: 1000,
          },
        ],
      },
      { items: [{ ...renglon, productoId: '37' }] },
      { items: [renglon], fecha: manana },
      { items: [renglon], descuento: '10' },
    ]) {
      await dueno.post(`${BASE}/compras`).send(datos).expect(400);
    }

    // Un producto o un proveedor que no existen.
    await dueno
      .post(`${BASE}/compras`)
      .send({ items: [{ ...renglon, productoId: NO_EXISTE }] })
      .expect(404);
    await dueno
      .post(`${BASE}/compras`)
      .send({ proveedorId: NO_EXISTE, items: [renglon] })
      .expect(404);

    // Dados de baja: no se les compra.
    const { body: proveedor } = await dueno
      .post(`${BASE}/proveedores`)
      .send({ nombre: 'Cerrado' })
      .expect(201);
    await dueno
      .patch(`${BASE}/proveedores/${proveedor.id}`)
      .send({ activo: false })
      .expect(200);
    await dueno
      .post(`${BASE}/compras`)
      .send({ proveedorId: proveedor.id, items: [renglon] })
      .expect(409);
    await dueno
      .patch(`${BASE}/productos/${p.id}`)
      .send({ activo: false })
      .expect(200);
    await dueno
      .post(`${BASE}/compras`)
      .send({ items: [renglon] })
      .expect(409);

    // Nada de esto cambió el stock.
    expect((await productoDe(p.id)).stock).toBeNull();
  });

  it('sin el permiso de productos no se ven compras, proveedores ni costos', async () => {
    const p = await crearProducto({ nombre: 'Secreto', costo: '10', stock: 1 });
    for (const [metodo, ruta, datos] of [
      ['get', `${BASE}/compras`],
      [
        'post',
        `${BASE}/compras`,
        { items: [{ productoId: p.id, cantidad: 1, costo: '1' }] },
      ],
      ['get', `${BASE}/proveedores`],
      ['post', `${BASE}/proveedores`, { nombre: 'Del empleado' }],
      ['get', `${BASE}/productos/${p.id}/costos`],
    ] as const) {
      const pedido =
        metodo === 'get' ? empleado.get(ruta) : empleado.post(ruta).send(datos);
      await pedido.expect(403);
    }
    expect((await productoDe(p.id)).stock).toBe(1);
  });

  it('el listado se filtra por proveedor, estado y fecha', async () => {
    const p = await crearProducto({ nombre: 'Listado', costo: '10' });
    const { body: proveedor } = await dueno
      .post(`${BASE}/proveedores`)
      .send({ nombre: 'Solo para el listado' })
      .expect(201);
    const renglon = { productoId: p.id, cantidad: 1, costo: '10' };
    const suya = await comprar({ proveedorId: proveedor.id, items: [renglon] });
    const vieja = await comprar({ fecha: '2026-01-15', items: [renglon] });
    await anularCompra(vieja.id).expect(200);

    const listar = async (query: object) =>
      (await dueno.get(`${BASE}/compras`).query(query).expect(200)).body as {
        resultados: Compra[];
        total: number;
      };

    const delProveedor = await listar({ proveedorId: proveedor.id });
    expect(delProveedor.resultados.map((c) => c.id)).toEqual([suya.id]);
    expect(delProveedor.resultados[0].descripcion).toBe('Listado');

    const anuladas = await listar({ estado: 'ANULADA' });
    expect(anuladas.resultados.map((c) => c.id)).toContain(vieja.id);
    expect(anuladas.resultados.every((c) => c.estado === 'ANULADA')).toBe(true);

    const deEnero = await listar({ desde: '2026-01-01', hasta: '2026-01-31' });
    expect(deEnero.resultados.map((c) => c.id)).toEqual([vieja.id]);

    // La más nueva primero.
    const todas = await listar({});
    expect(todas.resultados.at(-1)?.id).toBe(vieja.id);

    const { body: detalle } = await dueno
      .get(`${BASE}/compras/${suya.id}`)
      .expect(200);
    expect(detalle).toMatchObject({ id: suya.id, items: [{ unidades: 1 }] });
    await dueno.get(`${BASE}/compras/${NO_EXISTE}`).expect(404);
    await dueno.get(`${BASE}/compras/37`).expect(400);
  });

  it('compras y ventas al mismo tiempo no se pisan', async () => {
    const p = await crearProducto({
      nombre: 'Agua Concurrente',
      costo: '50',
      stock: 20,
    });
    await Promise.all([
      ...Array.from({ length: 5 }, () => vender(p.id, 3)),
      comprar({ items: [{ productoId: p.id, cantidad: 10, costo: '60' }] }),
      comprar({ items: [{ productoId: p.id, cantidad: 4, costo: '70' }] }),
    ]);
    expect((await productoDe(p.id)).stock).toBe(20 - 15 + 14);
    await tandasCuadran(p.id);
  });
});
