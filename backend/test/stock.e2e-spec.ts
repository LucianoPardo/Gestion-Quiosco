import type { NestExpressApplication } from '@nestjs/platform-express';
import {
  crearApp,
  DUENO,
  EMPLEADO,
  iniciarSesion,
  type Agente,
} from './app-de-prueba.js';
import { COMERCIO, reiniciarBase } from './base-de-prueba.js';

const BASE = `/api/comercios/${COMERCIO}`;

interface Producto {
  id: string;
  nombre: string;
  stock: number | null;
  stockMinimo: number | null;
}

interface Movimiento {
  tipo: string;
  cantidad: number;
  stockResultante: number | null;
  nota: string | null;
  creadoPor: { id: string; nombre: string };
  venta: { id: string; numero: number | null } | null;
}

/** v3, fase 1: el stock de cada producto y su libro de movimientos. */
describe('Stock', () => {
  let app: NestExpressApplication;
  let dueno: Agente;
  let empleado: Agente;

  beforeAll(async () => {
    await reiniciarBase();
    app = await crearApp();
    dueno = await iniciarSesion(app, DUENO);
    empleado = await iniciarSesion(app, EMPLEADO);
  });

  afterAll(() => app.close());

  const crear = async (datos: object): Promise<Producto> =>
    (
      await dueno
        .post(`${BASE}/productos`)
        .send({ precio: '1000', costo: '600', ...datos })
        .expect(201)
    ).body;
  const vender = async (items: object[], agente = dueno) =>
    (
      await agente
        .post(`${BASE}/ventas`)
        .send({ tipo: 'CONTADO', items })
        .expect(201)
    ).body as { id: string; numero: number };
  const stockDe = async (id: string) => {
    const { body } = await dueno
      .get(`${BASE}/productos`)
      .query({ incluirInactivos: true })
      .expect(200);
    return (body as Producto[]).find((p) => p.id === id)!.stock;
  };
  const movimientos = async (id: string) =>
    (await dueno.get(`${BASE}/productos/${id}/movimientos`).expect(200))
      .body as { resultados: Movimiento[]; total: number };
  const ajustar = (id: string, datos: object, agente = dueno) =>
    agente.post(`${BASE}/productos/${id}/ajustes`).send(datos);

  // Va primero: los productos de ejemplo están "sin contar", así que la
  // lista de Inicio solo tiene los de esta prueba.
  it('Inicio avisa qué reponer: sin stock o en su mínimo, no los sin contar', async () => {
    await crear({ nombre: 'Repo Justo', stock: 3, stockMinimo: 3 });
    await crear({ nombre: 'Repo Bien', stock: 10, stockMinimo: 3 });
    await crear({ nombre: 'Repo Cero', stock: 0 });
    await crear({ nombre: 'Repo Sin Contar', stockMinimo: 5 });
    const baja = await crear({ nombre: 'Repo Baja', stock: 0 });
    await dueno
      .patch(`${BASE}/productos/${baja.id}`)
      .send({ activo: false })
      .expect(200);

    const { body } = await dueno.get(`${BASE}/resumen`).expect(200);
    expect(body.paraReponer.total).toBe(2);
    expect(
      body.paraReponer.productos.map((p: Producto) => [p.nombre, p.stock]),
    ).toEqual([
      ['Repo Cero', 0],
      ['Repo Justo', 3],
    ]);
  });

  it('un producto nuevo arranca con su stock, o "sin contar"', async () => {
    const con = await crear({ nombre: 'Gaseosa', stock: 24, stockMinimo: 6 });
    expect(con).toMatchObject({ stock: 24, stockMinimo: 6 });
    const sin = await crear({ nombre: 'Caramelos' });
    expect(sin).toMatchObject({ stock: null, stockMinimo: null });

    const libro = await movimientos(con.id);
    expect(libro.resultados).toEqual([
      expect.objectContaining({
        tipo: 'PRIMER_CONTEO',
        cantidad: 24,
        stockResultante: 24,
        venta: null,
        creadoPor: expect.objectContaining({ nombre: 'Rosa Medina' }),
      }),
    ]);
    expect((await movimientos(sin.id)).total).toBe(0);
  });

  it('vender descuenta, anular devuelve y corregir hace las dos cosas', async () => {
    const p = await crear({ nombre: 'Alfajor de prueba', stock: 10 });

    // El mismo producto en dos renglones: una sola salida de 4.
    const venta = await vender([
      { productoId: p.id, cantidad: 3 },
      { productoId: p.id, cantidad: 1 },
      { descripcion: 'Varios', precioUnitario: '500', cantidad: 1 },
    ]);
    expect(await stockDe(p.id)).toBe(6);
    expect((await movimientos(p.id)).resultados[0]).toMatchObject({
      tipo: 'VENTA',
      cantidad: -4,
      stockResultante: 6,
      venta: { id: venta.id, numero: venta.numero },
    });

    await dueno
      .post(`${BASE}/ventas/${venta.id}/anular`)
      .send({ motivo: 'Se cargó dos veces' })
      .expect(200);
    expect(await stockDe(p.id)).toBe(10);
    expect((await movimientos(p.id)).resultados[0]).toMatchObject({
      tipo: 'ANULACION_VENTA',
      cantidad: 4,
      stockResultante: 10,
      venta: { id: venta.id },
    });

    // Corregir: la original (5) vuelve y la correcta (2) sale.
    const otra = await vender([{ productoId: p.id, cantidad: 5 }]);
    expect(await stockDe(p.id)).toBe(5);
    const { body: corregida } = await dueno
      .post(`${BASE}/ventas/${otra.id}/corregir`)
      .send({
        tipo: 'CONTADO',
        items: [{ productoId: p.id, cantidad: 2 }],
        motivo: 'Eran 2',
      })
      .expect(201);
    expect(await stockDe(p.id)).toBe(8);
    const [ultimo, anteultimo] = (await movimientos(p.id)).resultados;
    expect([anteultimo, ultimo]).toMatchObject([
      { tipo: 'ANULACION_VENTA', cantidad: 5, venta: { id: otra.id } },
      { tipo: 'VENTA', cantidad: -2, venta: { id: corregida.id } },
    ]);
  });

  it('se puede vender aunque figure sin stock: queda en negativo', async () => {
    const p = await crear({ nombre: 'Último que queda', stock: 1 });
    await vender([{ productoId: p.id, cantidad: 3 }]);
    expect(await stockDe(p.id)).toBe(-2);
  });

  it('un producto sin contar se vende igual, y el primer conteo lo pone en marcha', async () => {
    const p = await crear({ nombre: 'Chicles' });
    await vender([{ productoId: p.id, cantidad: 2 }]);
    expect(await stockDe(p.id)).toBeNull();
    expect((await movimientos(p.id)).resultados[0]).toMatchObject({
      tipo: 'VENTA',
      cantidad: -2,
      stockResultante: null,
    });

    // Sin contar, no se puede sacar: no se sabe de cuánto.
    const { body: error } = await ajustar(p.id, {
      motivo: 'ROTURA',
      cantidad: 1,
    }).expect(409);
    expect(error.message).toContain('todavía no está contado');

    const { body } = await ajustar(p.id, {
      motivo: 'CONTEO',
      cantidad: 7,
    }).expect(201);
    expect(body).toMatchObject({ id: p.id, stock: 7 });
    expect((await movimientos(p.id)).resultados[0]).toMatchObject({
      tipo: 'PRIMER_CONTEO',
      cantidad: 7,
      stockResultante: 7,
    });
  });

  it('ajustes a mano: conteo, rotura, vencido y faltante, con nota', async () => {
    const p = await crear({ nombre: 'Yogur', stock: 10 });

    await ajustar(p.id, {
      motivo: 'CONTEO',
      cantidad: 8,
      nota: 'Conteo del lunes',
    }).expect(201);
    await ajustar(p.id, { motivo: 'ROTURA', cantidad: 1 }).expect(201);
    await ajustar(p.id, { motivo: 'VENCIDO', cantidad: 2 }).expect(201);
    await ajustar(p.id, { motivo: 'FALTANTE', cantidad: 1 }).expect(201);
    expect(await stockDe(p.id)).toBe(4);

    const libro = await movimientos(p.id);
    expect(
      libro.resultados.map((m) => [m.tipo, m.cantidad, m.stockResultante]),
    ).toEqual([
      ['FALTANTE', -1, 4],
      ['VENCIDO', -2, 5],
      ['ROTURA', -1, 7],
      ['CONTEO', -2, 8],
      ['PRIMER_CONTEO', 10, 10],
    ]);
    expect(libro.resultados[3].nota).toBe('Conteo del lunes');

    // Datos que no valen.
    for (const datos of [
      { motivo: 'ROTURA', cantidad: 0 },
      { motivo: 'CONTEO', cantidad: -1 },
      { motivo: 'CONTEO', cantidad: 1.5 },
      { motivo: 'REGALO', cantidad: 1 },
    ]) {
      await ajustar(p.id, datos).expect(400);
    }

    // El stock no se cambia editando el producto: solo con un ajuste.
    await dueno
      .patch(`${BASE}/productos/${p.id}`)
      .send({ stock: 99 })
      .expect(400);
    // El mínimo sí, y se puede quitar.
    const { body: conMinimo } = await dueno
      .patch(`${BASE}/productos/${p.id}`)
      .send({ stockMinimo: 3 })
      .expect(200);
    expect(conMinimo.stockMinimo).toBe(3);
    const { body: sinMinimo } = await dueno
      .patch(`${BASE}/productos/${p.id}`)
      .send({ stockMinimo: null })
      .expect(200);
    expect(sinMinimo.stockMinimo).toBeNull();
  });

  it('ajustar pide el permiso de productos; ver el libro, no', async () => {
    const p = await crear({ nombre: 'Pilas', stock: 5 });
    await ajustar(p.id, { motivo: 'CONTEO', cantidad: 1 }, empleado).expect(
      403,
    );
    await empleado.get(`${BASE}/productos/${p.id}/movimientos`).expect(200);
    expect(await stockDe(p.id)).toBe(5);

    await dueno.get(`${BASE}/productos/ffffffffffff/movimientos`).expect(404);
    await ajustar('ffffffffffff', { motivo: 'CONTEO', cantidad: 1 }).expect(
      404,
    );
  });

  it('varias ventas al mismo tiempo descuentan todas', async () => {
    const p = await crear({ nombre: 'Agua', stock: 20 });
    await Promise.all(
      Array.from({ length: 5 }, () =>
        vender([{ productoId: p.id, cantidad: 2 }]),
      ),
    );
    expect(await stockDe(p.id)).toBe(10);
    const libro = await movimientos(p.id);
    expect(libro.resultados.filter((m) => m.tipo === 'VENTA')).toHaveLength(5);
    // Cada salida dejó anotado un stock distinto: ninguna se pisó.
    expect(
      libro.resultados
        .filter((m) => m.tipo === 'VENTA')
        .map((m) => m.stockResultante)
        .sort((a, b) => a! - b!),
    ).toEqual([10, 12, 14, 16, 18]);
  });
});
