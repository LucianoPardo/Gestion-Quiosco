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

/** Anulaciones y correcciones (regla 8: nada se borra). */
describe('Anulaciones y correcciones', () => {
  let app: NestExpressApplication;
  let dueno: Agente;
  let empleado: Agente;
  let carlos: string;
  let lucia: string;
  let marta: string;
  let alfajor: string;

  const vender = (datos: object) =>
    empleado.post(`/api/comercios/${COMERCIO}/ventas`).send(datos);
  const anularVenta = (
    agente: Agente,
    ventaId: string,
    motivo = 'Se cargó mal',
  ) =>
    agente
      .post(`/api/comercios/${COMERCIO}/ventas/${ventaId}/anular`)
      .send({ motivo });

  /** Id del primer movimiento de un tipo en la cuenta del cliente. */
  async function idDeMovimiento(clienteId: string, tipo: string) {
    const { body } = await dueno
      .get(`/api/comercios/${COMERCIO}/clientes/${clienteId}/cuenta`)
      .expect(200);
    const movimiento = (
      body.movimientos as Array<{ tipo: string; id: string }>
    ).find((m) => m.tipo === tipo);
    if (!movimiento) throw new Error(`No hay ${tipo}`);
    return movimiento.id;
  }

  beforeAll(async () => {
    await reiniciarBase();
    app = await crearApp();
    dueno = await iniciarSesion(app, DUENO);
    empleado = await iniciarSesion(app, EMPLEADO);
    carlos = await idDeCliente(dueno, 'Carlos Ruiz');
    lucia = await idDeCliente(dueno, 'Lucía Fernández');
    marta = await idDeCliente(dueno, 'Marta Gómez');
    alfajor = await idDeProducto(dueno, 'Alfajor triple');
  });

  afterAll(() => app.close());

  it('un empleado sin el permiso "anular" recibe 403', async () => {
    const { body: venta } = await vender({
      tipo: 'CONTADO',
      items: [{ productoId: alfajor, cantidad: 1 }],
    }).expect(201);
    await anularVenta(empleado, venta.id).expect(403);
  });

  it('anular una venta: queda ANULADA con quién, cuándo y por qué', async () => {
    // El dueño le da a Tomás el permiso de anular.
    const { body: empleados } = await dueno
      .get(`/api/comercios/${COMERCIO}/empleados`)
      .expect(200);
    const tomas = (empleados as Array<{ id: string; email: string }>).find(
      (e) => e.email === EMPLEADO,
    )!;
    await dueno
      .patch(`/api/comercios/${COMERCIO}/empleados/${tomas.id}`)
      .send({ permisos: { anular: true } })
      .expect(200);

    const { body: venta } = await vender({
      tipo: 'CONTADO',
      items: [{ productoId: alfajor, cantidad: 1 }],
    }).expect(201);

    const { body } = await anularVenta(
      empleado,
      venta.id,
      'Se cobró dos veces',
    ).expect(200);
    expect(body).toMatchObject({
      id: venta.id,
      estado: 'ANULADA',
      anulacion: {
        anuladaPor: { nombre: 'Tomás Herrera' },
        motivo: 'Se cobró dos veces',
      },
    });
    expect(body.anulacion.anuladaEn).toBeDefined();

    const otraVez = await anularVenta(empleado, venta.id).expect(409);
    expect(otraVez.body.message).toBe('La venta ya está anulada');
  });

  it('el motivo es obligatorio', async () => {
    const { body } = await empleado
      .post(`/api/comercios/${COMERCIO}/ventas/ffffffffffff/anular`)
      .send({ motivo: ' ' })
      .expect(400);
    expect(body.message).toEqual([
      'motivo: Escribí el motivo (al menos 3 caracteres)',
    ]);
  });

  it('una venta fiada que ya se pagó no se anula hasta anular el pago', async () => {
    await dueno
      .put(`/api/comercios/${COMERCIO}/clientes/${marta}/credito`)
      .send({ habilitado: true })
      .expect(200);
    const { body: venta } = await vender({
      tipo: 'CREDITO',
      clienteId: marta,
      items: [{ descripcion: 'Varios', precioUnitario: '3000', cantidad: 1 }],
    }).expect(201);
    const { body: pago } = await empleado
      .post(`/api/comercios/${COMERCIO}/clientes/${marta}/pagos`)
      .send({ monto: '3000' })
      .expect(201);

    const bloqueada = await anularVenta(empleado, venta.id).expect(409);
    expect(bloqueada.body.message).toBe(
      'Con este cambio, Marta Gómez quedaría con $3.000,00 a favor, porque ya pagó esa parte. Primero anulá pagos por al menos esa cifra.',
    );
    // La venta sigue como estaba.
    const { body: sigue } = await empleado
      .get(`/api/comercios/${COMERCIO}/ventas/${venta.id}`)
      .expect(200);
    expect(sigue.estado).toBe('ACTIVA');

    const { body: pagoAnulado } = await empleado
      .post(`/api/comercios/${COMERCIO}/pagos/${pago.id}/anular`)
      .send({ motivo: 'El pago era de otra cuenta' })
      .expect(200);
    expect(pagoAnulado).toMatchObject({
      estado: 'ANULADA',
      saldoCliente: '3000.00',
    });

    await anularVenta(empleado, venta.id).expect(200);
    expect(await saldoDe(empleado, marta)).toBe('0.00');

    // En la cuenta aparecen las dos operaciones anuladas, sin mover el saldo.
    const { body: cuenta } = await empleado
      .get(`/api/comercios/${COMERCIO}/clientes/${marta}/cuenta`)
      .expect(200);
    const anuladas = (
      cuenta.movimientos as Array<{ estado: string; saldo: string | null }>
    ).filter((m) => m.estado === 'ANULADA');
    expect(anuladas).toHaveLength(2);
    expect(anuladas.every((m) => m.saldo === null)).toBe(true);
  });

  it('corregir una venta: la original queda anulada y enlazada con la nueva', async () => {
    const { body: original } = await vender({
      tipo: 'CREDITO',
      clienteId: carlos,
      items: [{ productoId: alfajor, cantidad: 2 }],
    }).expect(201);
    expect(await saldoDe(empleado, carlos)).toBe('14800.00');

    const { body: nueva } = await empleado
      .post(`/api/comercios/${COMERCIO}/ventas/${original.id}/corregir`)
      .send({
        tipo: 'CREDITO',
        clienteId: carlos,
        items: [{ productoId: alfajor, cantidad: 3 }],
        motivo: 'Eran 3 alfajores',
      })
      .expect(201);
    expect(nueva).toMatchObject({
      total: '3600.00',
      estado: 'ACTIVA',
      reemplazaAVentaId: original.id,
    });

    const { body: anulada } = await empleado
      .get(`/api/comercios/${COMERCIO}/ventas/${original.id}`)
      .expect(200);
    expect(anulada).toMatchObject({
      estado: 'ANULADA',
      reemplazadaPorVentaId: nueva.id,
      anulacion: { motivo: 'Eran 3 alfajores' },
    });
    expect(await saldoDe(empleado, carlos)).toBe('16000.00');
  });

  it('si la corrección no se puede registrar, la venta original queda como estaba', async () => {
    const { body: venta } = await vender({
      tipo: 'CREDITO',
      clienteId: carlos,
      items: [{ productoId: alfajor, cantidad: 1 }],
    }).expect(201);

    // Corregirla a algo que pasa el límite de Carlos.
    await empleado
      .post(`/api/comercios/${COMERCIO}/ventas/${venta.id}/corregir`)
      .send({
        tipo: 'CREDITO',
        clienteId: carlos,
        items: [
          { descripcion: 'Varios', precioUnitario: '60000', cantidad: 1 },
        ],
        motivo: 'Prueba',
      })
      .expect(409);

    const { body } = await empleado
      .get(`/api/comercios/${COMERCIO}/ventas/${venta.id}`)
      .expect(200);
    expect(body).toMatchObject({
      estado: 'ACTIVA',
      reemplazadaPorVentaId: null,
    });
  });

  it('el saldo inicial solo lo anula el dueño, y no se corrige como una venta', async () => {
    const saldoInicial = await idDeMovimiento(lucia, 'SALDO_INICIAL');
    await anularVenta(empleado, saldoInicial).expect(403);

    const { body } = await empleado
      .post(`/api/comercios/${COMERCIO}/ventas/${saldoInicial}/corregir`)
      .send({
        tipo: 'CREDITO',
        clienteId: lucia,
        items: [{ descripcion: 'Varios', precioUnitario: '100', cantidad: 1 }],
        motivo: 'Prueba',
      })
      .expect(409);
    expect(body.message).toContain(
      'El saldo inicial se corrige desde la ficha del cliente',
    );
  });

  it('el dueño corrige el saldo inicial, pero no por debajo de lo que ya pagó', async () => {
    const ruta = `/api/comercios/${COMERCIO}/clientes/${lucia}/saldo-inicial`;
    // Lucía: libreta $30.000, pagó $5.000 → debe $25.000.
    await empleado
      .put(ruta)
      .send({ monto: '28000', motivo: 'Eran 28 mil' })
      .expect(403);

    const { body } = await dueno
      .put(ruta)
      .send({ monto: '28000', motivo: 'Eran 28 mil' })
      .expect(200);
    expect(body.saldo).toBe('23000.00');

    const { body: cuenta } = await dueno
      .get(`/api/comercios/${COMERCIO}/clientes/${lucia}/cuenta`)
      .expect(200);
    const movimientos = cuenta.movimientos as Array<{
      tipo: string;
      estado: string;
      importe: string;
      fecha: string;
      saldo: string | null;
    }>;
    const saldosIniciales = movimientos
      .filter((m) => m.tipo === 'SALDO_INICIAL')
      .map((m) => [m.estado, m.importe]);
    expect(saldosIniciales).toEqual([
      ['ANULADA', '30000.00'],
      ['ACTIVA', '28000.00'],
    ]);
    // La corregida conserva la fecha de la original: la libreta sigue
    // siendo lo primero de la cuenta y el saldo nunca pasa por negativo.
    expect(movimientos[1]).toMatchObject({
      tipo: 'SALDO_INICIAL',
      estado: 'ACTIVA',
      fecha: movimientos[0].fecha,
      saldo: '28000.00',
    });
    expect(
      movimientos.every((m) => m.saldo === null || !m.saldo.startsWith('-')),
    ).toBe(true);

    const deMenos = await dueno
      .put(ruta)
      .send({ monto: '4000', motivo: 'Prueba' })
      .expect(409);
    expect(deMenos.body.message).toContain('quedaría con $1.000,00 a favor');
    expect(await saldoDe(dueno, lucia)).toBe('23000.00');
  });
});
