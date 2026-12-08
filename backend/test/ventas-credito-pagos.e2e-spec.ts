import type { NestExpressApplication } from '@nestjs/platform-express';
import {
  crearApp,
  DUENO,
  EMPLEADO,
  idDeCliente,
  idDeProducto,
  iniciarSesion,
  saldoDe,
  type Agente,
} from './app-de-prueba.js';
import { COMERCIO, reiniciarBase } from './base-de-prueba.js';

/**
 * La historia de los datos de ejemplo:
 * - Carlos debe $12.400 y tiene un límite de $50.000.
 * - Lucía debe $25.000 y tiene un plazo vencido: le faltan pagar $15.000.
 * - Marta no tiene crédito: solo compra al contado.
 */
describe('Ventas, crédito y pagos', () => {
  let app: NestExpressApplication;
  let dueno: Agente;
  let empleado: Agente;
  let carlos: string;
  let lucia: string;
  let marta: string;
  let alfajor: number;
  let primeraVentaDeCarlos: number;

  const vender = (datos: object) =>
    empleado.post(`/api/comercios/${COMERCIO}/ventas`).send(datos);
  const cobrar = (clienteId: string, datos: object) =>
    empleado
      .post(`/api/comercios/${COMERCIO}/clientes/${clienteId}/pagos`)
      .send(datos);

  beforeAll(async () => {
    await reiniciarBase();
    app = await crearApp();
    dueno = await iniciarSesion(app, DUENO);
    empleado = await iniciarSesion(app, EMPLEADO);
    carlos = await idDeCliente(empleado, 'Carlos Ruiz');
    lucia = await idDeCliente(empleado, 'Lucía Fernández');
    marta = await idDeCliente(empleado, 'Marta Gómez');
    alfajor = await idDeProducto(empleado, 'Alfajor triple');
  });

  afterAll(() => app.close());

  it('Carlos fía dentro de su límite, con el precio de la lista', async () => {
    const { body } = await vender({
      tipo: 'CREDITO',
      clienteId: carlos,
      items: [
        { productoId: alfajor, cantidad: 2 },
        { descripcion: 'Varios', precioUnitario: '2500', cantidad: 1 },
      ],
    }).expect(201);

    expect(body).toMatchObject({
      tipo: 'CREDITO',
      estado: 'ACTIVA',
      total: '4900.00',
      cliente: { id: carlos, nombre: 'Carlos Ruiz' },
      vendidoPor: { nombre: 'Tomás Herrera' },
    });
    expect(body.items[0]).toMatchObject({
      productoId: alfajor,
      descripcion: 'Alfajor triple',
      precioUnitario: '1200.00',
      subtotal: '2400.00',
    });
    expect(await saldoDe(empleado, carlos)).toBe('17300.00');
    primeraVentaDeCarlos = body.id;
  });

  it('si la venta lo pasa del límite, se rechaza y dice cuánto puede fiar', async () => {
    const { body } = await vender({
      tipo: 'CREDITO',
      clienteId: carlos,
      items: [{ descripcion: 'Varios', precioUnitario: '40000', cantidad: 1 }],
    }).expect(409);
    expect(body.message).toBe(
      'No se le puede fiar a Carlos Ruiz. La venta supera su límite de crédito: puede fiar hasta $32.700,00. Puede comprar al contado.',
    );
    expect(await saldoDe(empleado, carlos)).toBe('17300.00');
  });

  it('Lucía, con el plazo vencido, no puede fiar pero sí comprar al contado', async () => {
    const leche = {
      productoId: await idDeProducto(empleado, 'Leche 1 L'),
      cantidad: 1,
    };

    const fiado = await vender({
      tipo: 'CREDITO',
      clienteId: lucia,
      items: [leche],
    }).expect(409);
    expect(fiado.body.message).toMatch(
      /Venció el plazo del .* y le faltan pagar \$15\.000,00/,
    );

    await vender({ tipo: 'CONTADO', clienteId: lucia, items: [leche] }).expect(
      201,
    );
    expect(await saldoDe(empleado, lucia)).toBe('25000.00');
  });

  it('cuando Lucía completa el pago del plazo, vuelve a poder fiar sola', async () => {
    const pago = await cobrar(lucia, {
      monto: '15000',
      medio: 'TRANSFERENCIA',
    }).expect(201);
    expect(pago.body).toMatchObject({
      monto: '15000.00',
      saldoRestante: '10000.00',
    });

    const { body: credito } = await empleado
      .get(`/api/comercios/${COMERCIO}/clientes/${lucia}/credito`)
      .expect(200);
    expect(credito).toMatchObject({
      puedeFiar: true,
      motivo: null,
      plazo: { pagado: '20000.00', falta: '0.00', estado: 'CUMPLIDO' },
    });

    await vender({
      tipo: 'CREDITO',
      clienteId: lucia,
      items: [{ descripcion: 'Varios', precioUnitario: '1000', cantidad: 1 }],
    }).expect(201);
    expect(await saldoDe(empleado, lucia)).toBe('11000.00');
  });

  it('Marta, sin crédito autorizado, no puede fiar', async () => {
    const { body } = await vender({
      tipo: 'CREDITO',
      clienteId: marta,
      items: [{ productoId: alfajor, cantidad: 1 }],
    }).expect(409);
    expect(body.message).toContain('No tiene crédito autorizado.');
  });

  it('no se acepta un pago mayor a la deuda (no hay saldo a favor)', async () => {
    const deMas = await cobrar(lucia, { monto: '20000' }).expect(409);
    expect(deMas.body.message).toBe(
      'El pago supera la deuda: Lucía Fernández debe $11.000,00.',
    );
    const sinDeuda = await cobrar(marta, { monto: '100' }).expect(409);
    expect(sinDeuda.body.message).toBe(
      'Marta Gómez no tiene deuda en este comercio.',
    );
  });

  it('el crédito lo fija el dueño; un empleado no puede', async () => {
    const credito = { habilitado: true, limiteMonto: '10000' };
    await empleado
      .put(`/api/comercios/${COMERCIO}/clientes/${marta}/credito`)
      .send(credito)
      .expect(403);
    const { body } = await dueno
      .put(`/api/comercios/${COMERCIO}/clientes/${marta}/credito`)
      .send(credito)
      .expect(200);
    expect(body).toMatchObject({
      habilitado: true,
      limiteMonto: '10000.00',
      disponible: '10000.00',
      puedeFiar: true,
    });
  });

  it('dos cobros simultáneos que juntos superan la deuda: pasa uno solo', async () => {
    await vender({
      tipo: 'CREDITO',
      clienteId: marta,
      items: [{ descripcion: 'Varios', precioUnitario: '6000', cantidad: 1 }],
    }).expect(201);

    const respuestas = await Promise.all(
      [1, 2, 3].map(() => cobrar(marta, { monto: '4000' })),
    );
    const estados = respuestas.map((r) => r.status).sort((a, b) => a - b);
    expect(estados).toEqual([201, 409, 409]);
    expect(await saldoDe(empleado, marta)).toBe('2000.00');
  });

  it('cambiar el precio de un producto no cambia las ventas ya hechas', async () => {
    await dueno
      .patch(`/api/comercios/${COMERCIO}/productos/${alfajor}`)
      .send({ precio: '1350' })
      .expect(200);
    const { body } = await empleado
      .get(`/api/comercios/${COMERCIO}/ventas/${primeraVentaDeCarlos}`)
      .expect(200);
    expect(body.items[0].precioUnitario).toBe('1200.00');
  });

  it('la búsqueda de ventas va de la más reciente a la más vieja y no muestra saldos iniciales', async () => {
    const { body } = await empleado
      .get(`/api/comercios/${COMERCIO}/ventas`)
      .query({ clienteId: carlos, porPagina: 1 })
      .expect(200);
    // Carlos: la venta de la libreta (saldo inicial) no cuenta; sí la del
    // seed y la de esta prueba.
    expect(body).toMatchObject({
      pagina: 1,
      porPagina: 1,
      total: 2,
      totalPaginas: 2,
    });
    expect(body.resultados[0].id).toBe(primeraVentaDeCarlos);
  });

  it('la cuenta corriente muestra el saldo después de cada movimiento', async () => {
    const { body } = await empleado
      .get(`/api/comercios/${COMERCIO}/clientes/${carlos}/cuenta`)
      .expect(200);
    const movimientos = body.movimientos as Array<{
      tipo: string;
      saldo: string;
    }>;
    expect(movimientos.map((m) => [m.tipo, m.saldo])).toEqual([
      ['SALDO_INICIAL', '12500.00'],
      ['VENTA_FIADA', '17400.00'],
      ['PAGO', '12400.00'],
      ['VENTA_FIADA', '17300.00'],
    ]);
    expect(body.saldo).toBe('17300.00');
  });
});
