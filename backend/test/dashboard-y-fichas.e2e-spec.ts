import type { NestExpressApplication } from '@nestjs/platform-express';
import {
  crearApp,
  DUENO,
  EMPLEADO,
  idDeCliente,
  idDeProducto,
  iniciarSesion,
  type Agente,
} from './app-de-prueba.js';
import { COMERCIO, reiniciarBase } from './base-de-prueba.js';

/** Lo que agregó el frontend: resumen del dashboard, dirección y frecuentes. */
describe('Dashboard, dirección y productos frecuentes', () => {
  let app: NestExpressApplication;
  let dueno: Agente;
  let empleado: Agente;
  let carlos: string;
  let lucia: string;
  let alfajor: string;

  beforeAll(async () => {
    await reiniciarBase();
    app = await crearApp();
    dueno = await iniciarSesion(app, DUENO);
    empleado = await iniciarSesion(app, EMPLEADO);
    carlos = await idDeCliente(dueno, 'Carlos Ruiz');
    lucia = await idDeCliente(dueno, 'Lucía Fernández');
    alfajor = await idDeProducto(dueno, 'Alfajor triple');
  });

  afterAll(() => app.close());

  it('el resumen arranca con la deuda de los datos de ejemplo', async () => {
    const { body } = await empleado
      .get(`/api/comercios/${COMERCIO}/resumen`)
      .expect(200);
    expect(body).toMatchObject({
      ventasHoy: { total: '0.00', cantidad: 0 },
      pagosHoy: { total: '0.00', cantidad: 0 },
      // Carlos $12.400 + Lucía $25.000
      deudaPendiente: { total: '37400.00', ayer: '37400.00', variacion: 0 },
      clientesConDeuda: { cantidad: 2, ayer: 2, diferencia: 0 },
    });
    expect(body.fecha).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  });

  it('las ventas y los pagos del día se reflejan al instante', async () => {
    await empleado
      .post(`/api/comercios/${COMERCIO}/ventas`)
      .send({
        tipo: 'CREDITO',
        clienteId: carlos,
        items: [{ productoId: alfajor, cantidad: 2 }],
      })
      .expect(201);
    await empleado
      .post(`/api/comercios/${COMERCIO}/ventas`)
      .send({ tipo: 'CONTADO', items: [{ productoId: alfajor, cantidad: 1 }] })
      .expect(201);
    await empleado
      .post(`/api/comercios/${COMERCIO}/clientes/${lucia}/pagos`)
      .send({ monto: '5000' })
      .expect(201);

    const { body } = await empleado
      .get(`/api/comercios/${COMERCIO}/resumen`)
      .expect(200);
    expect(body).toMatchObject({
      ventasHoy: { total: '3600.00', cantidad: 2 },
      pagosHoy: { total: '5000.00', cantidad: 1 },
      // 37.400 + 2.400 fiado - 5.000 pagado
      deudaPendiente: { total: '34800.00', ayer: '37400.00', variacion: -7 },
      clientesConDeuda: { cantidad: 2, diferencia: 0 },
    });
    expect(body.movimientosRecientes[0]).toMatchObject({
      tipo: 'PAGO',
      cliente: 'Lucía Fernández',
      importe: '5000.00',
      medio: 'EFECTIVO',
    });
    expect(body.movimientosRecientes[1]).toMatchObject({
      tipo: 'VENTA',
      cliente: null,
      modalidad: 'CONTADO',
    });
  });

  it('un cliente puede tener dirección (y se puede borrar)', async () => {
    const { body: creado } = await empleado
      .post(`/api/comercios/${COMERCIO}/clientes`)
      .send({ nombre: 'Juan Pérez', direccion: 'Av. San Martín 123' })
      .expect(403); // Tomás no tiene "gestionar clientes"
    expect(creado.message).toBe('No tenés permiso para hacer esto');

    const { body: juan } = await dueno
      .post(`/api/comercios/${COMERCIO}/clientes`)
      .send({
        nombre: 'Juan Pérez',
        telefono: '261 123 4567',
        direccion: 'Av. San Martín 123',
      })
      .expect(201);
    expect(juan).toMatchObject({
      direccion: 'Av. San Martín 123',
      saldo: '0.00',
    });

    const { body: sinDireccion } = await dueno
      .patch(`/api/comercios/${COMERCIO}/clientes/${juan.id}`)
      .send({ direccion: '' })
      .expect(200);
    expect(sinDireccion.direccion).toBeNull();
  });

  it('la lista personal de compras sale de lo que más compra', async () => {
    // Carlos: en los datos de ejemplo compró 2 alfajores y 1 gaseosa; hoy, 2 alfajores más.
    const { body } = await empleado
      .get(`/api/comercios/${COMERCIO}/clientes/${carlos}/frecuentes`)
      .expect(200);
    expect(body).toEqual([
      {
        productoId: alfajor,
        nombre: 'Alfajor triple',
        medida: 'UNIDAD',
        precio: '1200.00',
        cantidadComprada: 4,
      },
      expect.objectContaining({
        nombre: 'Gaseosa 500 ml',
        cantidadComprada: 1,
      }),
    ]);

    // Un producto dado de baja ya no aparece.
    await dueno
      .patch(`/api/comercios/${COMERCIO}/productos/${body[1].productoId}`)
      .send({ activo: false })
      .expect(200);
    const { body: despues } = await empleado
      .get(`/api/comercios/${COMERCIO}/clientes/${carlos}/frecuentes`)
      .expect(200);
    expect(despues.map((p: { nombre: string }) => p.nombre)).toEqual([
      'Alfajor triple',
    ]);
  });
});
