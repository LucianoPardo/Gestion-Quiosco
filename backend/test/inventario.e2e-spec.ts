import type { NestExpressApplication } from '@nestjs/platform-express';
import type { Response } from 'superagent';
import { hoyEnArgentina } from '../src/comun/fechas.js';
import { diaMenos } from '../src/inventario/numeros-del-inventario.js';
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

interface ProductoDelInventario {
  id: string;
  nombre: string;
  stock: number | null;
  valor: string;
  vendidas: number;
  alcanzaPara: number | null;
  ultimaVenta: string | null;
  diasSinVender: number | null;
  parada: boolean;
  tandasTerminadas: Array<{
    entro: string;
    termino: string;
    dias: number;
    unidades: number;
    costoUnitario: string | null;
    compra: number | null;
  }>;
}

interface Inventario {
  fecha: string;
  metodo: 'PEPS' | 'PROMEDIO';
  valor: string;
  valorConOtroMetodo: string;
  unidades: number;
  sinContar: number;
  parada: { productos: number; valor: string };
  productos: ProductoDelInventario[];
}

interface DelMes {
  mes: string;
  compras: { total: string; cantidad: number };
  ventas: { total: string; cantidad: number };
  costoDeLoVendido: string;
  ganancia: string;
  perdidas: {
    total: string;
    porMotivo: Array<{
      motivo: string;
      unidades: number;
      gramos: number;
      importe: string;
    }>;
  };
  sobrante: { unidades: number; gramos: number; importe: string };
  productos: Array<{ nombre: string } & Record<string, unknown>>;
}

/** Lee la respuesta como bytes (la planilla no es JSON). */
function comoBytes(
  respuesta: Response,
  listo: (error: Error | null, cuerpo: Buffer) => void,
) {
  // En Node, la respuesta que recibe el lector es el flujo de bytes.
  const flujo = respuesta as unknown as NodeJS.ReadableStream;
  const partes: Buffer[] = [];
  flujo.on('data', (parte: Buffer) => partes.push(parte));
  flujo.on('end', () => listo(null, Buffer.concat(partes)));
}

/** Un momento de un día argentino, a las 23:30 (en UTC ya es el día siguiente). */
const tardeDe = (dia: string) => new Date(`${dia}T23:30:00-03:00`);

/**
 * v3, fase 3: los números del inventario para el contador (plata en
 * mercadería, rotación, mercadería parada, compras contra ventas del
 * mes y la planilla).
 */
describe('Números del inventario', () => {
  let app: NestExpressApplication;
  let prisma: PrismaService;
  let dueno: Agente;
  let empleado: Agente;
  const hoy = hoyEnArgentina();
  const mes = hoy.slice(0, 7);

  beforeAll(async () => {
    await reiniciarBase();
    app = await crearApp();
    prisma = app.get(PrismaService);
    dueno = await iniciarSesion(app, DUENO);
    empleado = await iniciarSesion(app, EMPLEADO);
  });

  afterAll(() => app.close());

  const crearProducto = async (nombre: string, precio: string, costo: string) =>
    (
      await dueno
        .post(`${BASE}/productos`)
        .send({ nombre, precio, costo })
        .expect(201)
    ).body as { id: string };
  const comprar = async (items: object[], fecha?: string) =>
    (
      await dueno
        .post(`${BASE}/compras`)
        .send({ items, ...(fecha ? { fecha } : {}) })
        .expect(201)
    ).body as { id: string; numero: number };
  const vender = async (productoId: string, cantidad: number) =>
    (
      await dueno
        .post(`${BASE}/ventas`)
        .send({ tipo: 'CONTADO', items: [{ productoId, cantidad }] })
        .expect(201)
    ).body as { id: string };
  const ajustar = (productoId: string, motivo: string, cantidad: number) =>
    dueno
      .post(`${BASE}/productos/${productoId}/ajustes`)
      .send({ motivo, cantidad })
      .expect(201);
  const inventario = async (): Promise<Inventario> =>
    (await dueno.get(`${BASE}/inventario`).expect(200)).body;
  const producto = async (nombre: string) =>
    (await inventario()).productos.find((p) => p.nombre === nombre)!;
  const delMes = async (elMes = mes): Promise<DelMes> =>
    (
      await dueno
        .get(`${BASE}/inventario/mes`)
        .query({ mes: elMes })
        .expect(200)
    ).body;
  const idInterno = async (idPublico: string) =>
    (
      await prisma.producto.findUniqueOrThrow({
        where: { idPublico },
        select: { id: true },
      })
    ).id;
  /** Las tandas del producto "entraron" hace unos días. */
  const tandasDeHace = async (productoId: string, dias: number) =>
    prisma.tanda.updateMany({
      where: { productoId: await idInterno(productoId) },
      data: { creadoEn: tardeDe(diaMenos(hoy, dias)) },
    });

  it('la plata en mercadería: con PEPS y con promedio', async () => {
    const alfajor = await crearProducto('Alfajor de prueba', '1200', '400');
    await comprar([{ productoId: alfajor.id, cantidad: 10, costo: '500' }]);
    await comprar([{ productoId: alfajor.id, cantidad: 10, costo: '700' }]);
    // PEPS: salen 6 de la tanda de $500; quedan 4 a $500 y 10 a $700.
    await vender(alfajor.id, 6);

    const conPeps = await inventario();
    expect(conPeps).toMatchObject({
      fecha: hoy,
      metodo: 'PEPS',
      valor: '9000.00',
      // Promedio: (10 × 500 + 10 × 700) / 20 = 600; 14 × 600 = 8.400.
      valorConOtroMetodo: '8400.00',
      unidades: 14,
    });
    expect(conPeps.productos.find((p) => p.id === alfajor.id)).toMatchObject({
      stock: 14,
      valor: '9000.00',
      vendidas: 6,
      // 6 en 30 días: una cada 5 días; 14 alcanzan para 70.
      alcanzaPara: 70,
      ultimaVenta: hoy,
      diasSinVender: 0,
      parada: false,
    });

    await dueno.patch(BASE).send({ metodoCosto: 'PROMEDIO' }).expect(200);
    expect(await inventario()).toMatchObject({
      metodo: 'PROMEDIO',
      valor: '8400.00',
      valorConOtroMetodo: '9000.00',
    });
    await dueno.patch(BASE).send({ metodoCosto: 'PEPS' }).expect(200);
  });

  it('un producto sin contar no suma, y avisa', async () => {
    // Los productos del seed tampoco están contados.
    const antes = (await inventario()).sinContar;
    await crearProducto('Caramelo sin contar', '50', '20');
    const numeros = await inventario();
    expect(numeros.sinContar).toBe(antes + 1);
    expect(numeros.valor).toBe('9000.00');
    expect(
      numeros.productos.find((p) => p.nombre === 'Caramelo sin contar'),
    ).toMatchObject({ stock: null, valor: '0.00', alcanzaPara: null });
  });

  it('mercadería parada: con stock y 30 días o más sin moverse', async () => {
    const yerba = await crearProducto('Yerba de prueba', '3000', '2000');
    await ajustar(yerba.id, 'CONTEO', 5);

    // Recién contada: todavía no está parada.
    expect(await producto('Yerba de prueba')).toMatchObject({
      diasSinVender: 0,
      parada: false,
    });

    // Lo que hay entró hace 40 días y nunca se vendió.
    await tandasDeHace(yerba.id, 40);
    expect(await producto('Yerba de prueba')).toMatchObject({
      ultimaVenta: null,
      diasSinVender: 40,
      parada: true,
      valor: '10000.00',
    });
    const numeros = await inventario();
    expect(numeros.parada).toEqual({ productos: 1, valor: '10000.00' });

    // Se vende una: ya no está parada.
    const venta = await vender(yerba.id, 1);
    expect(await producto('Yerba de prueba')).toMatchObject({
      ultimaVenta: hoy,
      diasSinVender: 0,
      parada: false,
    });

    // Esa venta fue hace 35 días, a las 23:30 (en UTC, ya el día
    // siguiente): cuenta el día argentino.
    await prisma.venta.update({
      where: { idPublico: venta.id },
      data: { creadoEn: tardeDe(diaMenos(hoy, 35)) },
    });
    expect(await producto('Yerba de prueba')).toMatchObject({
      vendidas: 0,
      ultimaVenta: diaMenos(hoy, 35),
      diasSinVender: 35,
      parada: true,
    });
  });

  it('las tandas terminadas: cuántos días tardó en venderse cada una', async () => {
    const gaseosa = await crearProducto('Gaseosa de prueba', '1500', '900');
    const compra = await comprar([
      { productoId: gaseosa.id, cantidad: 3, costo: '900' },
    ]);
    await tandasDeHace(gaseosa.id, 5);
    const venta = await vender(gaseosa.id, 3);
    // La última unidad salió ayer a las 23:30.
    await prisma.movimientoStock.updateMany({
      where: { venta: { idPublico: venta.id } },
      data: { creadoEn: tardeDe(diaMenos(hoy, 1)) },
    });

    expect((await producto('Gaseosa de prueba')).tandasTerminadas).toEqual([
      {
        entro: diaMenos(hoy, 5),
        termino: diaMenos(hoy, 1),
        dias: 4,
        unidades: 3,
        costoUnitario: '900.00',
        compra: compra.numero,
      },
    ]);
    // Sin stock: no alcanza para nada, y no cuenta como parada.
    expect(await producto('Gaseosa de prueba')).toMatchObject({
      stock: 0,
      alcanzaPara: 0,
      diasSinVender: null,
      parada: false,
    });
  });

  it('el mes: compras contra ventas, ganancia y pérdidas', async () => {
    const mesAnterior = diaMenos(`${mes}-01`, 1);
    const antes = await delMes();
    const galletitas = await crearProducto(
      'Galletitas de prueba',
      '800',
      '450',
    );

    // 2 cajas de 6 a $3.000: 12 unidades a $500.
    await comprar([
      {
        productoId: galletitas.id,
        presentacion: 'CAJA',
        cantidad: 2,
        unidadesPorCaja: 6,
        costo: '3000',
      },
    ]);
    // Una factura del mes pasado: no cuenta en este mes.
    await comprar(
      [{ productoId: galletitas.id, cantidad: 5, costo: '100' }],
      mesAnterior,
    );
    // Salen 4 de la tanda de $500: costo 2.000, ganancia 4 × 300 = 1.200.
    await vender(galletitas.id, 4);
    // Se rompen 2 (de la tanda de $500).
    await ajustar(galletitas.id, 'ROTURA', 2);
    // Hay 11; al contar había 10: falta 1 (de la tanda de $500).
    await ajustar(galletitas.id, 'CONTEO', 10);
    // Y después aparecen 2: a $100, el costo del producto (la última compra).
    await ajustar(galletitas.id, 'CONTEO', 12);
    // Que después suba el costo no cambia lo que ya se contó.
    await dueno
      .patch(`${BASE}/productos/${galletitas.id}`)
      .send({ costo: '900' })
      .expect(200);
    // Lo anulado no cuenta.
    const anulada = await vender(galletitas.id, 1);
    await dueno
      .post(`${BASE}/ventas/${anulada.id}/anular`)
      .send({ motivo: 'Se equivocó' })
      .expect(200);

    const despues = await delMes();
    const suma = (a: string, b: number) => (Number(a) + b).toFixed(2);
    expect(despues.compras).toEqual({
      total: suma(antes.compras.total, 6000),
      cantidad: antes.compras.cantidad + 1,
    });
    expect(despues.ventas).toEqual({
      total: suma(antes.ventas.total, 3200),
      cantidad: antes.ventas.cantidad + 1,
    });
    expect(despues.costoDeLoVendido).toBe(suma(antes.costoDeLoVendido, 2000));
    expect(despues.ganancia).toBe(suma(antes.ganancia, 1200));
    expect(despues.perdidas.porMotivo).toEqual([
      { motivo: 'ROTURA', unidades: 2, gramos: 0, importe: '1000.00' },
      { motivo: 'CONTEO', unidades: 1, gramos: 0, importe: '500.00' },
    ]);
    expect(despues.perdidas.total).toBe(suma(antes.perdidas.total, 1500));
    expect(despues.sobrante).toEqual({
      unidades: antes.sobrante.unidades + 2,
      gramos: 0,
      importe: suma(antes.sobrante.importe, 200),
    });
    expect(
      despues.productos.find((p) => p.nombre === 'Galletitas de prueba'),
    ).toEqual({
      id: galletitas.id,
      nombre: 'Galletitas de prueba',
      medida: 'UNIDAD',
      compradas: 12,
      comprado: '6000.00',
      vendidas: 4,
      vendido: '3200.00',
      costoDeLoVendido: '2000.00',
      ganancia: '1200.00',
      sinCosto: false,
      perdidas: 3,
      importePerdido: '1500.00',
    });

    // El mes pasado: la factura vieja, sin ventas.
    const pasado = await delMes(mesAnterior.slice(0, 7));
    expect(
      pasado.productos.find((p) => p.nombre === 'Galletitas de prueba'),
    ).toMatchObject({ compradas: 5, comprado: '500.00', vendidas: 0 });

    // Sin mes, el actual.
    const { body: actual } = await dueno
      .get(`${BASE}/inventario/mes`)
      .expect(200);
    expect(actual).toEqual(despues);
  });

  it('la planilla para el contador se descarga como Excel', async () => {
    const respuesta = await dueno
      .get(`${BASE}/inventario/planilla`)
      .buffer(true)
      .parse(comoBytes)
      .expect(200);
    expect(respuesta.headers['content-type']).toBe(
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    );
    expect(respuesta.headers['content-disposition']).toBe(
      `attachment; filename="numeros-${mes}.xlsx"`,
    );
    const archivo = respuesta.body as Buffer;
    // Un .xlsx es un .zip: empieza con "PK".
    expect(archivo.subarray(0, 2).toString()).toBe('PK');
    expect(archivo.length).toBeGreaterThan(1000);

    const deEnero = await dueno
      .get(`${BASE}/inventario/planilla`)
      .query({ mes: '2026-01' })
      .buffer(true)
      .parse(comoBytes)
      .expect(200);
    expect(deEnero.headers['content-disposition']).toBe(
      'attachment; filename="numeros-2026-01.xlsx"',
    );
  });

  it('un mes mal escrito: 400', async () => {
    for (const ruta of ['mes', 'planilla']) {
      for (const malo of ['2026-13', '12-2026', 'diciembre']) {
        await dueno
          .get(`${BASE}/inventario/${ruta}`)
          .query({ mes: malo })
          .expect(400);
      }
    }
  });

  it('muestra costos: solo con el permiso de manejar productos (403)', async () => {
    for (const ruta of ['', '/mes', '/planilla']) {
      await empleado.get(`${BASE}/inventario${ruta}`).expect(403);
    }
  });
});
