import type { NestExpressApplication } from '@nestjs/platform-express';
import request from 'supertest';
import {
  crearApp,
  DUENO,
  EMPLEADO,
  iniciarSesion,
  PASSWORD_DEMO,
  type Agente,
} from './app-de-prueba.js';
import { COMERCIO, reiniciarBase } from './base-de-prueba.js';

type Metodo = 'get' | 'post' | 'put' | 'patch';
type Pedido = [Metodo, string, object?];

const MOTIVO = 'Prueba de aislamiento';

/**
 * Regla 3: un comercio no puede ver ni tocar los datos de otro. El dueño
 * de un comercio nuevo (B) intenta, una por una, todas las rutas con los
 * datos del comercio de ejemplo (A): tiene que rebotar siempre, y al final
 * nada de A tiene que haber cambiado.
 */
describe('Aislamiento entre comercios', () => {
  let app: NestExpressApplication;
  let duenoA: Agente;
  let duenoB: Agente;
  let comercioB: string;
  let productoB: string;
  let clienteB: string;
  // Datos del comercio de ejemplo (A).
  let clienteA: string;
  let productoA: string;
  let ventaA: string;
  let pagoA: string;
  let empleadoA: string;
  let proveedorA: string;
  let compraA: string;
  let pedidoA: string;
  let antesDeA: string;
  const nombresDeA: string[] = [];

  /** Todo lo de A que no tiene que cambiar, en un texto para comparar. */
  async function fotoDeA(): Promise<string> {
    const rutas = [
      `/api/comercios/${COMERCIO}`,
      `/api/comercios/${COMERCIO}/clientes?incluirInactivos=true`,
      `/api/comercios/${COMERCIO}/productos?incluirInactivos=true`,
      `/api/comercios/${COMERCIO}/ventas`,
      `/api/comercios/${COMERCIO}/pagos`,
      `/api/comercios/${COMERCIO}/empleados`,
      `/api/comercios/${COMERCIO}/clientes/${clienteA}/credito`,
      `/api/comercios/${COMERCIO}/productos/${productoA}/movimientos`,
      `/api/comercios/${COMERCIO}/productos/${productoA}/costos`,
      `/api/comercios/${COMERCIO}/proveedores?incluirInactivos=true`,
      `/api/comercios/${COMERCIO}/compras`,
      `/api/comercios/${COMERCIO}/compras/${compraA}`,
      `/api/comercios/${COMERCIO}/pedidos`,
    ];
    const partes = [];
    for (const ruta of rutas) {
      partes.push((await duenoA.get(ruta).expect(200)).body);
    }
    return JSON.stringify(partes);
  }

  async function probar(agente: Agente, pedidos: Pedido[], esperado: number) {
    for (const [metodo, ruta, cuerpo] of pedidos) {
      let pedido = agente[metodo](`/api${ruta}`);
      if (cuerpo) pedido = pedido.send(cuerpo);
      const { status } = await pedido;
      // El mensaje dice qué ruta falló, si alguna deja pasar.
      expect({ ruta: `${metodo.toUpperCase()} ${ruta}`, status }).toEqual({
        ruta: `${metodo.toUpperCase()} ${ruta}`,
        status: esperado,
      });
    }
  }

  beforeAll(async () => {
    await reiniciarBase();
    app = await crearApp();
    duenoA = await iniciarSesion(app, DUENO);

    duenoB = request.agent(app.getHttpServer());
    const { body: perfil } = await duenoB
      .post('/api/auth/registro')
      .send({
        nombre: 'Bruno Otro',
        email: 'bruno.otro@ejemplo.test',
        password: PASSWORD_DEMO,
        nombreComercio: 'Kiosco de Bruno',
      })
      .expect(201);
    comercioB = (perfil as { comercios: { id: string }[] }).comercios[0].id;
    const { body: producto } = await duenoB
      .post(`/api/comercios/${comercioB}/productos`)
      .send({ nombre: 'Alfajor', precio: '1000.00', costo: '700.00' })
      .expect(201);
    productoB = (producto as { id: string }).id;
    const { body: cliente } = await duenoB
      .post(`/api/comercios/${comercioB}/clientes`)
      .send({ nombre: 'Cliente de Bruno' })
      .expect(201);
    clienteB = (cliente as { id: string }).id;

    const lista = async <T>(ruta: string) =>
      (await duenoA.get(ruta).expect(200)).body as T;
    const clientes = await lista<{ id: string; nombre: string }[]>(
      `/api/comercios/${COMERCIO}/clientes?incluirInactivos=true`,
    );
    const productos = await lista<
      { id: string; nombre: string; precio: string }[]
    >(`/api/comercios/${COMERCIO}/productos`);
    const carlos = clientes.find((c) => c.nombre === 'Carlos Ruiz')!;
    clienteA = carlos.id;
    productoA = productos[0].id;
    ventaA = (
      await lista<{ resultados: { id: string }[] }>(
        `/api/comercios/${COMERCIO}/ventas`,
      )
    ).resultados[0].id;
    pagoA = (
      await lista<{ resultados: { id: string }[] }>(
        `/api/comercios/${COMERCIO}/pagos`,
      )
    ).resultados[0].id;
    empleadoA = (
      await lista<{ id: string }[]>(`/api/comercios/${COMERCIO}/empleados`)
    )[0].id;
    // Una compra de A, con su proveedor.
    proveedorA = (
      (
        await duenoA
          .post(`/api/comercios/${COMERCIO}/proveedores`)
          .send({ nombre: 'Distribuidora de Rosa' })
          .expect(201)
      ).body as { id: string }
    ).id;
    compraA = (
      (
        await duenoA
          .post(`/api/comercios/${COMERCIO}/compras`)
          .send({
            proveedorId: proveedorA,
            items: [{ productoId: productoA, cantidad: 6, costo: '500.00' }],
          })
          .expect(201)
      ).body as { id: string }
    ).id;
    // Un pedido de Carlos, desde su cuenta.
    await duenoA
      .patch(`/api/comercios/${COMERCIO}`)
      .send({ recibePedidos: true })
      .expect(200);
    const cuentaDeCarlos = request.agent(app.getHttpServer());
    await cuentaDeCarlos
      .post('/api/auth/registro-cliente')
      .send({
        nombre: 'Carlos Ruiz',
        email: 'carlos@ejemplo.test',
        password: PASSWORD_DEMO,
      })
      .expect(201);
    const { body: codigo } = await duenoA
      .post(`/api/comercios/${COMERCIO}/clientes/${clienteA}/codigo`)
      .expect(201);
    await cuentaDeCarlos
      .post('/api/mi-cuenta/vincular')
      .send({ codigo: (codigo as { codigo: string }).codigo })
      .expect(201);
    pedidoA = (
      (
        await cuentaDeCarlos
          .post(`/api/mi-cuenta/comercios/${COMERCIO}/pedidos`)
          .send({
            tipo: 'CONTADO',
            items: [{ productoId: productoA, cantidad: 1 }],
            total: Number(productos[0].precio).toFixed(2),
          })
          .expect(201)
      ).body as { id: string }
    ).id;
    nombresDeA.push('Distribuidora de Rosa');
    nombresDeA.push(...clientes.map((c) => c.nombre));
    nombresDeA.push(...productos.map((p) => p.nombre));
    antesDeA = await fotoDeA();
  });

  afterAll(() => app.close());

  it('B no puede entrar a ninguna ruta del comercio de A (403)', async () => {
    await probar(
      duenoB,
      [
        ['get', `/comercios/${COMERCIO}`],
        ['patch', `/comercios/${COMERCIO}`, { nombre: 'Intruso' }],
        ['get', `/comercios/${COMERCIO}/resumen`],
        ['get', `/comercios/${COMERCIO}/resumen/mes`],
        ['get', `/comercios/${COMERCIO}/clientes`],
        ['post', `/comercios/${COMERCIO}/clientes`, { nombre: 'Intruso' }],
        [
          'post',
          `/comercios/${COMERCIO}/clientes/consultar-codigo`,
          { codigo: 'ABCD-EFGH' },
        ],
        [
          'post',
          `/comercios/${COMERCIO}/clientes/con-codigo`,
          { codigo: 'ABCD-EFGH' },
        ],
        ['get', `/comercios/${COMERCIO}/clientes/${clienteA}`],
        [
          'patch',
          `/comercios/${COMERCIO}/clientes/${clienteA}`,
          { telefono: '000' },
        ],
        ['get', `/comercios/${COMERCIO}/clientes/${clienteA}/frecuentes`],
        ['get', `/comercios/${COMERCIO}/clientes/${clienteA}/cuenta`],
        [
          'put',
          `/comercios/${COMERCIO}/clientes/${clienteA}/saldo-inicial`,
          { monto: '1.00', motivo: MOTIVO },
        ],
        ['post', `/comercios/${COMERCIO}/clientes/${clienteA}/codigo`],
        ['get', `/comercios/${COMERCIO}/clientes/${clienteA}/credito`],
        [
          'put',
          `/comercios/${COMERCIO}/clientes/${clienteA}/credito`,
          { habilitado: false },
        ],
        [
          'post',
          `/comercios/${COMERCIO}/clientes/${clienteA}/pagos`,
          { monto: '1.00' },
        ],
        ['get', `/comercios/${COMERCIO}/clientes/${clienteA}/whatsapp`],
        [
          'post',
          `/comercios/${COMERCIO}/clientes/${clienteA}/whatsapp/aviso-deuda`,
        ],
        ['post', `/comercios/${COMERCIO}/whatsapp/recordatorios`],
        ['get', `/comercios/${COMERCIO}/productos`],
        [
          'post',
          `/comercios/${COMERCIO}/productos`,
          { nombre: 'Intruso', precio: '1.00' },
        ],
        [
          'patch',
          `/comercios/${COMERCIO}/productos/${productoA}`,
          { precio: '1.00' },
        ],
        ['get', `/comercios/${COMERCIO}/productos/${productoA}/movimientos`],
        ['get', `/comercios/${COMERCIO}/productos/${productoA}/costos`],
        [
          'post',
          `/comercios/${COMERCIO}/productos/${productoA}/ajustes`,
          { motivo: 'CONTEO', cantidad: 0 },
        ],
        ['get', `/comercios/${COMERCIO}/proveedores`],
        ['post', `/comercios/${COMERCIO}/proveedores`, { nombre: 'Intruso' }],
        [
          'patch',
          `/comercios/${COMERCIO}/proveedores/${proveedorA}`,
          { activo: false },
        ],
        ['get', `/comercios/${COMERCIO}/compras`],
        ['get', `/comercios/${COMERCIO}/compras/${compraA}`],
        ['get', `/comercios/${COMERCIO}/inventario`],
        ['get', `/comercios/${COMERCIO}/inventario/mes`],
        ['get', `/comercios/${COMERCIO}/inventario/planilla`],
        [
          'post',
          `/comercios/${COMERCIO}/compras`,
          { items: [{ productoId: productoA, cantidad: 1, costo: '1.00' }] },
        ],
        [
          'post',
          `/comercios/${COMERCIO}/compras/${compraA}/anular`,
          { motivo: MOTIVO },
        ],
        ['get', `/comercios/${COMERCIO}/ventas`],
        [
          'post',
          `/comercios/${COMERCIO}/ventas`,
          { tipo: 'CONTADO', items: [{ productoId: productoA, cantidad: 1 }] },
        ],
        ['get', `/comercios/${COMERCIO}/ventas/${ventaA}`],
        [
          'post',
          `/comercios/${COMERCIO}/ventas/${ventaA}/anular`,
          { motivo: MOTIVO },
        ],
        [
          'post',
          `/comercios/${COMERCIO}/ventas/${ventaA}/corregir`,
          {
            tipo: 'CONTADO',
            items: [{ productoId: productoA, cantidad: 1 }],
            motivo: MOTIVO,
          },
        ],
        ['get', `/comercios/${COMERCIO}/pedidos`],
        ['get', `/comercios/${COMERCIO}/pedidos/resumen`],
        ['get', `/comercios/${COMERCIO}/pedidos/${pedidoA}`],
        ['post', `/comercios/${COMERCIO}/pedidos/${pedidoA}/listo`],
        [
          'post',
          `/comercios/${COMERCIO}/pedidos/${pedidoA}/rechazar`,
          { motivo: MOTIVO },
        ],
        ['get', `/comercios/${COMERCIO}/pagos`],
        [
          'post',
          `/comercios/${COMERCIO}/pagos/${pagoA}/anular`,
          { motivo: MOTIVO },
        ],
        ['get', `/comercios/${COMERCIO}/empleados`],
        [
          'post',
          `/comercios/${COMERCIO}/empleados`,
          {
            nombre: 'Intruso',
            email: 'intruso@ejemplo.test',
            password: PASSWORD_DEMO,
          },
        ],
        [
          'patch',
          `/comercios/${COMERCIO}/empleados/${empleadoA}`,
          { activo: false },
        ],
        [
          'put',
          `/comercios/${COMERCIO}/empleados/${empleadoA}/password`,
          { password: 'Intruso123!' },
        ],
      ],
      403,
    );
  });

  it('en su propio comercio, con los datos de A: "no existe" (404)', async () => {
    const b = `/comercios/${comercioB}`;
    await probar(
      duenoB,
      [
        ['get', `${b}/clientes/${clienteA}`],
        ['patch', `${b}/clientes/${clienteA}`, { telefono: '000' }],
        ['get', `${b}/clientes/${clienteA}/frecuentes`],
        ['get', `${b}/clientes/${clienteA}/cuenta`],
        [
          'put',
          `${b}/clientes/${clienteA}/saldo-inicial`,
          { monto: '1.00', motivo: MOTIVO },
        ],
        ['post', `${b}/clientes/${clienteA}/codigo`],
        ['get', `${b}/clientes/${clienteA}/credito`],
        ['put', `${b}/clientes/${clienteA}/credito`, { habilitado: false }],
        ['post', `${b}/clientes/${clienteA}/pagos`, { monto: '1.00' }],
        ['get', `${b}/clientes/${clienteA}/whatsapp`],
        ['post', `${b}/clientes/${clienteA}/whatsapp/aviso-deuda`],
        ['patch', `${b}/productos/${productoA}`, { precio: '1.00' }],
        ['get', `${b}/productos/${productoA}/movimientos`],
        ['get', `${b}/productos/${productoA}/costos`],
        [
          'post',
          `${b}/productos/${productoA}/ajustes`,
          { motivo: 'CONTEO', cantidad: 0 },
        ],
        ['patch', `${b}/proveedores/${proveedorA}`, { activo: false }],
        ['get', `${b}/compras/${compraA}`],
        ['post', `${b}/compras/${compraA}/anular`, { motivo: MOTIVO }],
        // Cargar una compra con un producto o un proveedor de A.
        [
          'post',
          `${b}/compras`,
          { items: [{ productoId: productoA, cantidad: 1, costo: '1.00' }] },
        ],
        [
          'post',
          `${b}/compras`,
          {
            proveedorId: proveedorA,
            items: [{ productoId: productoB, cantidad: 1, costo: '1.00' }],
          },
        ],
        ['get', `${b}/ventas/${ventaA}`],
        ['post', `${b}/ventas/${ventaA}/anular`, { motivo: MOTIVO }],
        [
          'post',
          `${b}/ventas/${ventaA}/corregir`,
          {
            tipo: 'CONTADO',
            items: [{ productoId: productoB, cantidad: 1 }],
            motivo: MOTIVO,
          },
        ],
        ['get', `${b}/pedidos/${pedidoA}`],
        ['post', `${b}/pedidos/${pedidoA}/listo`],
        ['post', `${b}/pedidos/${pedidoA}/rechazar`, { motivo: MOTIVO }],
        // Entregar un pedido de A como una venta suya.
        [
          'post',
          `${b}/ventas`,
          {
            tipo: 'CONTADO',
            clienteId: clienteB,
            pedidoId: pedidoA,
            items: [{ productoId: productoB, cantidad: 1 }],
          },
        ],
        ['post', `${b}/pagos/${pagoA}/anular`, { motivo: MOTIVO }],
        ['patch', `${b}/empleados/${empleadoA}`, { activo: false }],
        [
          'put',
          `${b}/empleados/${empleadoA}/password`,
          { password: 'Intruso123!' },
        ],
        // Vender con un producto o un cliente de A, en su comercio.
        [
          'post',
          `${b}/ventas`,
          { tipo: 'CONTADO', items: [{ productoId: productoA, cantidad: 1 }] },
        ],
        [
          'post',
          `${b}/ventas`,
          {
            tipo: 'CONTADO',
            clienteId: clienteA,
            items: [{ productoId: productoB, cantidad: 1 }],
          },
        ],
        [
          'post',
          `${b}/ventas`,
          {
            tipo: 'CREDITO',
            clienteId: clienteA,
            items: [{ productoId: productoB, cantidad: 1 }],
          },
        ],
      ],
      404,
    );
  });

  it('sus listas, búsquedas y resumen no muestran nada de A', async () => {
    const b = `/api/comercios/${comercioB}`;
    for (const ruta of [
      `${b}/clientes?incluirInactivos=true`,
      `${b}/productos?incluirInactivos=true`,
      `${b}/ventas`,
      `${b}/pagos`,
      `${b}/ventas?clienteId=${clienteA}`,
      `${b}/pagos?clienteId=${clienteA}`,
      `${b}/empleados`,
      `${b}/resumen`,
      `${b}/proveedores?incluirInactivos=true`,
      `${b}/compras`,
      `${b}/compras?proveedorId=${proveedorA}`,
      `${b}/inventario`,
      `${b}/inventario/mes`,
      `${b}/pedidos`,
      `${b}/pedidos?estado=CERRADOS`,
      '/api/auth/yo',
      '/api/mi-cuenta/comercios',
    ]) {
      const { body } = await duenoB.get(ruta).expect(200);
      const texto = JSON.stringify(body);
      for (const nombre of nombresDeA) {
        expect({
          ruta,
          contiene: texto.includes(nombre) ? nombre : null,
        }).toEqual({ ruta, contiene: null });
      }
    }
    const { body: ventas } = await duenoB.get(`${b}/ventas`).expect(200);
    expect((ventas as { total: number }).total).toBe(0);
  });

  it('el panel de cliente de B no le muestra comercios ni compras de A', async () => {
    const { body } = await duenoB.get('/api/mi-cuenta/comercios').expect(200);
    expect(body).toEqual([]);
    await probar(
      duenoB,
      [
        ['get', `/mi-cuenta/comercios/${COMERCIO}`],
        ['get', `/mi-cuenta/comercios/${COMERCIO}/ventas/${ventaA}`],
        ['get', `/mi-cuenta/comercios/${COMERCIO}/productos`],
        ['get', `/mi-cuenta/comercios/${COMERCIO}/pedidos`],
        [
          'post',
          `/mi-cuenta/comercios/${COMERCIO}/pedidos`,
          {
            tipo: 'CONTADO',
            items: [{ productoId: productoA, cantidad: 1 }],
            total: '1.00',
          },
        ],
        [
          'post',
          `/mi-cuenta/comercios/${COMERCIO}/pedidos/${pedidoA}/cancelar`,
        ],
      ],
      404,
    );
  });

  it('un empleado de A no puede entrar al comercio de B', async () => {
    const empleado = await iniciarSesion(app, EMPLEADO);
    await probar(
      empleado,
      [
        ['get', `/comercios/${comercioB}`],
        ['get', `/comercios/${comercioB}/clientes`],
        ['get', `/comercios/${comercioB}/ventas`],
        [
          'post',
          `/comercios/${comercioB}/ventas`,
          { tipo: 'CONTADO', items: [{ productoId: productoB, cantidad: 1 }] },
        ],
      ],
      403,
    );
  });

  it('todo va por un código al azar que no deja contar', async () => {
    // Lo que muestra la API como id es el código, no el número de la base.
    for (const codigo of [
      comercioB,
      clienteA,
      productoA,
      ventaA,
      pagoA,
      empleadoA,
      proveedorA,
      compraA,
      pedidoA,
    ]) {
      expect(codigo).toMatch(/^[0-9a-f]{12}$/);
    }
    await duenoA.get(`/api/comercios/${COMERCIO}/ventas/123`).expect(400);
    await duenoA
      .get(`/api/comercios/${COMERCIO}/ventas/ffffffffffff`)
      .expect(404);
    const { body } = await duenoA
      .get(`/api/comercios/${COMERCIO}/clientes/${clienteA}`)
      .expect(200);
    expect(body.id).toBe(clienteA);
    expect(body).not.toHaveProperty('idPublico');
    // También las personas: el perfil y quién vendió.
    const { body: yo } = await duenoA.get('/api/auth/yo').expect(200);
    expect(yo.id).toMatch(/^[0-9a-f]{12}$/);
    const { body: venta } = await duenoA
      .get(`/api/comercios/${COMERCIO}/ventas/${ventaA}`)
      .expect(200);
    expect(venta.vendidoPor.id).toMatch(/^[0-9a-f]{12}$/);

    // Un código mal escrito se rechaza sin buscar nada.
    await duenoA.get(`/api/comercios/${COMERCIO}/clientes/123`).expect(400);
    await duenoA.get('/api/comercios/1/clientes').expect(400);
    // Uno bien escrito que no existe responde igual que uno ajeno: no
    // deja averiguar qué códigos existen.
    await duenoA.get('/api/comercios/ffffffffffff').expect(403);
    await duenoA
      .get(`/api/comercios/${COMERCIO}/clientes/ffffffffffff`)
      .expect(404);
    // El de un cliente nuevo no sigue al anterior: no hay orden que contar.
    const { body: nuevo } = await duenoB
      .post(`/api/comercios/${comercioB}/clientes`)
      .send({ nombre: 'Cliente Nuevo' })
      .expect(201);
    expect(nuevo.id).toMatch(/^[0-9a-f]{12}$/);
    expect(nuevo.id).not.toBe(clienteA);
  });

  it('después de todos los intentos, nada de A cambió', async () => {
    expect(await fotoDeA()).toBe(antesDeA);
  });
});
