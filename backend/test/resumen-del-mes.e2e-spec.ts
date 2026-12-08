import type { NestExpressApplication } from '@nestjs/platform-express';
import {
  crearApp,
  DUENO,
  idDeCliente,
  iniciarSesion,
  type Agente,
} from './app-de-prueba.js';
import { COMERCIO, reiniciarBase } from './base-de-prueba.js';
import { hoyEnArgentina } from '../src/comun/fechas.js';

/** v2: el resumen del mes (Historial → Resumen del mes). */
describe('Resumen del mes', () => {
  let app: NestExpressApplication;
  let dueno: Agente;

  beforeAll(async () => {
    await reiniciarBase();
    app = await crearApp();
    dueno = await iniciarSesion(app, DUENO);
  });

  afterAll(() => app.close());

  const resumen = (mes?: string) =>
    dueno
      .get(`/api/comercios/${COMERCIO}/resumen/mes`)
      .query(mes ? { mes } : {});

  it('sin mes, trae el actual, con un día por cada día hasta hoy', async () => {
    const hoy = hoyEnArgentina();
    const { body } = await resumen().expect(200);
    expect(body.mes).toBe(hoy.slice(0, 7));
    expect(body.porDia.at(-1).dia).toBe(hoy);
    expect(body.porDia).toHaveLength(Number(hoy.slice(8, 10)));
  });

  it('una venta fiada de hoy suma a lo vendido, al día de hoy y al cliente', async () => {
    const carlos = await idDeCliente(dueno, 'Carlos Ruiz');
    const { body: antes } = await resumen().expect(200);
    await dueno
      .post(`/api/comercios/${COMERCIO}/ventas`)
      .send({
        tipo: 'CREDITO',
        clienteId: carlos,
        items: [{ descripcion: 'Varios', precioUnitario: '1000', cantidad: 1 }],
      })
      .expect(201);

    const { body } = await resumen().expect(200);
    expect(Number(body.vendido)).toBe(Number(antes.vendido) + 1000);
    expect(Number(body.fiado)).toBe(Number(antes.fiado) + 1000);
    expect(Number(body.porDia.at(-1).total)).toBe(
      Number(antes.porDia.at(-1).total) + 1000,
    );
    expect(body.clientes.map((c: { nombre: string }) => c.nombre)).toContain(
      'Carlos Ruiz',
    );
  });

  it('un mes mal escrito: 400', async () => {
    await resumen('2026-13').expect(400);
    await resumen('diciembre').expect(400);
  });
});
