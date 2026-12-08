import type { NestExpressApplication } from '@nestjs/platform-express';
import {
  crearApp,
  DUENO,
  iniciarSesion,
  type Agente,
} from './app-de-prueba.js';
import { COMERCIO, reiniciarBase } from './base-de-prueba.js';

/** v2: costo de los productos y ganancia (precio de venta − costo). */
describe('Costo y ganancia', () => {
  let app: NestExpressApplication;
  let dueno: Agente;

  beforeAll(async () => {
    await reiniciarBase();
    app = await crearApp();
    dueno = await iniciarSesion(app, DUENO);
  });

  afterAll(() => app.close());

  const crearProducto = (datos: object) =>
    dueno.post(`/api/comercios/${COMERCIO}/productos`).send(datos).expect(201);
  const cambiarProducto = (id: number, datos: object) =>
    dueno
      .patch(`/api/comercios/${COMERCIO}/productos/${id}`)
      .send(datos)
      .expect(200);
  const vender = (items: object[]) =>
    dueno
      .post(`/api/comercios/${COMERCIO}/ventas`)
      .send({ tipo: 'CONTADO', items })
      .expect(201);
  /** La ganancia de hoy del Inicio, como número, y los renglones sin costo. */
  const gananciaHoy = async () => {
    const { body } = await dueno
      .get(`/api/comercios/${COMERCIO}/resumen`)
      .expect(200);
    return {
      total: Number(body.gananciaHoy.total),
      sinCosto: body.gananciaHoy.renglonesSinCosto as number,
    };
  };

  it('el costo es obligatorio: se puede cambiar, pero no quitar', async () => {
    const { body: conCosto } = await crearProducto({
      nombre: 'Con Costo',
      precio: '1000',
      costo: '600',
    });
    expect(conCosto).toMatchObject({ precio: '1000.00', costo: '600.00' });

    // Sin costo, no se crea.
    const { body: sinCosto } = await dueno
      .post(`/api/comercios/${COMERCIO}/productos`)
      .send({ nombre: 'Sin Costo', precio: '500' })
      .expect(400);
    expect(JSON.stringify(sinCosto.message)).toContain('costo');

    const { body: cambiado } = await cambiarProducto(conCosto.id, {
      costo: '650',
    });
    expect(cambiado.costo).toBe('650.00');
    await dueno
      .patch(`/api/comercios/${COMERCIO}/productos/${conCosto.id}`)
      .send({ costo: null })
      .expect(400);
  });

  it('un producto viejo sin costo se puede dar de baja igual', async () => {
    // Los productos del ejemplo no tienen costo (se cargaron antes).
    const { body: lista } = await dueno
      .get(`/api/comercios/${COMERCIO}/productos`)
      .expect(200);
    const sinCosto = (
      lista as Array<{ id: number; costo: string | null }>
    ).find((p) => p.costo === null)!;
    const { body } = await cambiarProducto(sinCosto.id, { activo: false });
    expect(body).toMatchObject({ activo: false, costo: null });
  });

  it('el Inicio suma la ganancia de hoy con el costo del momento de cada venta', async () => {
    const { body: producto } = await crearProducto({
      nombre: 'Gaseosa Para Ganancia',
      precio: '1000',
      costo: '600',
    });
    const antes = await gananciaHoy();

    // 2 × (1000 − 600) = 800 de ganancia.
    const { body: venta } = await vender([
      { productoId: producto.id, cantidad: 2 },
    ]);
    expect((await gananciaHoy()).total).toBe(antes.total + 800);

    // Si después cambia el costo, la venta ya hecha no cambia (regla 6).
    await cambiarProducto(producto.id, { costo: '900' });
    expect((await gananciaHoy()).total).toBe(antes.total + 800);

    // Un renglón libre no tiene costo: no suma y se cuenta aparte.
    await vender([
      { descripcion: 'Varios', precioUnitario: '500', cantidad: 1 },
    ]);
    const conLibre = await gananciaHoy();
    expect(conLibre.total).toBe(antes.total + 800);
    expect(conLibre.sinCosto).toBe(antes.sinCosto + 1);

    // Una venta anulada deja de contar.
    await dueno
      .post(`/api/comercios/${COMERCIO}/ventas/${venta.id}/anular`)
      .send({ motivo: 'Se cargó dos veces' })
      .expect(200);
    expect((await gananciaHoy()).total).toBe(antes.total);
  });
});
