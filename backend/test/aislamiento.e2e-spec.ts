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
import { reiniciarBase } from './base-de-prueba.js';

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
  let comercioB: number;
  let productoB: number;
  // Datos del comercio de ejemplo (A = comercio 1).
  let clienteA: number;
  let refClienteA: string;
  let productoA: number;
  let ventaA: number;
  let pagoA: number;
  let empleadoA: number;
  let antesDeA: string;
  const nombresDeA: string[] = [];

  /** Todo lo de A que no tiene que cambiar, en un texto para comparar. */
  async function fotoDeA(): Promise<string> {
    const rutas = [
      '/api/comercios/1',
      '/api/comercios/1/clientes?incluirInactivos=true',
      '/api/comercios/1/productos?incluirInactivos=true',
      '/api/comercios/1/ventas',
      '/api/comercios/1/pagos',
      '/api/comercios/1/empleados',
      `/api/comercios/1/clientes/${clienteA}/credito`,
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
    comercioB = (perfil as { comercios: { id: number }[] }).comercios[0].id;
    const { body: producto } = await duenoB
      .post(`/api/comercios/${comercioB}/productos`)
      .send({ nombre: 'Alfajor', precio: '1000.00', costo: '700.00' })
      .expect(201);
    productoB = (producto as { id: number }).id;

    const lista = async <T>(ruta: string) =>
      (await duenoA.get(ruta).expect(200)).body as T;
    const clientes = await lista<
      { id: number; idPublico: string; nombre: string }[]
    >('/api/comercios/1/clientes?incluirInactivos=true');
    const productos = await lista<{ id: number; nombre: string }[]>(
      '/api/comercios/1/productos',
    );
    const carlos = clientes.find((c) => c.nombre === 'Carlos Ruiz')!;
    clienteA = carlos.id;
    refClienteA = carlos.idPublico;
    productoA = productos[0].id;
    ventaA = (
      await lista<{ resultados: { id: number }[] }>('/api/comercios/1/ventas')
    ).resultados[0].id;
    pagoA = (
      await lista<{ resultados: { id: number }[] }>('/api/comercios/1/pagos')
    ).resultados[0].id;
    empleadoA = (await lista<{ id: number }[]>('/api/comercios/1/empleados'))[0]
      .id;
    nombresDeA.push(...clientes.map((c) => c.nombre));
    nombresDeA.push(...productos.map((p) => p.nombre));
    antesDeA = await fotoDeA();
  });

  afterAll(() => app.close());

  it('B no puede entrar a ninguna ruta del comercio de A (403)', async () => {
    await probar(
      duenoB,
      [
        ['get', '/comercios/1'],
        ['patch', '/comercios/1', { nombre: 'Intruso' }],
        ['get', '/comercios/1/resumen'],
        ['get', '/comercios/1/resumen/mes'],
        ['get', '/comercios/1/clientes'],
        ['get', `/comercios/1/clientes/ref/${refClienteA}`],
        ['post', '/comercios/1/clientes', { nombre: 'Intruso' }],
        [
          'post',
          '/comercios/1/clientes/consultar-codigo',
          { codigo: 'ABCD-EFGH' },
        ],
        ['post', '/comercios/1/clientes/con-codigo', { codigo: 'ABCD-EFGH' }],
        ['get', `/comercios/1/clientes/${clienteA}`],
        ['patch', `/comercios/1/clientes/${clienteA}`, { telefono: '000' }],
        ['get', `/comercios/1/clientes/${clienteA}/frecuentes`],
        ['get', `/comercios/1/clientes/${clienteA}/cuenta`],
        [
          'put',
          `/comercios/1/clientes/${clienteA}/saldo-inicial`,
          { monto: '1.00', motivo: MOTIVO },
        ],
        ['post', `/comercios/1/clientes/${clienteA}/codigo`],
        ['get', `/comercios/1/clientes/${clienteA}/credito`],
        [
          'put',
          `/comercios/1/clientes/${clienteA}/credito`,
          { habilitado: false },
        ],
        ['post', `/comercios/1/clientes/${clienteA}/pagos`, { monto: '1.00' }],
        ['get', `/comercios/1/clientes/${clienteA}/whatsapp`],
        ['post', `/comercios/1/clientes/${clienteA}/whatsapp/aviso-deuda`],
        ['post', '/comercios/1/whatsapp/recordatorios'],
        ['get', '/comercios/1/productos'],
        [
          'post',
          '/comercios/1/productos',
          { nombre: 'Intruso', precio: '1.00' },
        ],
        ['patch', `/comercios/1/productos/${productoA}`, { precio: '1.00' }],
        ['get', '/comercios/1/ventas'],
        [
          'post',
          '/comercios/1/ventas',
          { tipo: 'CONTADO', items: [{ productoId: productoA, cantidad: 1 }] },
        ],
        ['get', `/comercios/1/ventas/${ventaA}`],
        ['post', `/comercios/1/ventas/${ventaA}/anular`, { motivo: MOTIVO }],
        [
          'post',
          `/comercios/1/ventas/${ventaA}/corregir`,
          {
            tipo: 'CONTADO',
            items: [{ productoId: productoA, cantidad: 1 }],
            motivo: MOTIVO,
          },
        ],
        ['get', '/comercios/1/pagos'],
        ['post', `/comercios/1/pagos/${pagoA}/anular`, { motivo: MOTIVO }],
        ['get', '/comercios/1/empleados'],
        [
          'post',
          '/comercios/1/empleados',
          {
            nombre: 'Intruso',
            email: 'intruso@ejemplo.test',
            password: PASSWORD_DEMO,
          },
        ],
        ['patch', `/comercios/1/empleados/${empleadoA}`, { activo: false }],
        [
          'put',
          `/comercios/1/empleados/${empleadoA}/password`,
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
        ['get', `${b}/clientes/ref/${refClienteA}`],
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
        ['get', '/mi-cuenta/comercios/1'],
        ['get', `/mi-cuenta/comercios/1/ventas/${ventaA}`],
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

  it('las direcciones usan un código al azar que no deja contar clientes', async () => {
    // El dueño de A llega a su cliente con el código de la dirección.
    const { body } = await duenoA
      .get(`/api/comercios/1/clientes/ref/${refClienteA}`)
      .expect(200);
    expect(body).toMatchObject({ id: clienteA, idPublico: refClienteA });
    expect(refClienteA).toMatch(/^[0-9a-f]{12}$/);

    // Un código mal escrito se rechaza sin buscar nada.
    await duenoA.get('/api/comercios/1/clientes/ref/123').expect(400);
    // El de un cliente nuevo no sigue al anterior: no hay orden que contar.
    const { body: nuevo } = await duenoB
      .post(`/api/comercios/${comercioB}/clientes`)
      .send({ nombre: 'Cliente Nuevo' })
      .expect(201);
    expect(nuevo.idPublico).toMatch(/^[0-9a-f]{12}$/);
    expect(nuevo.idPublico).not.toBe(refClienteA);
  });

  it('después de todos los intentos, nada de A cambió', async () => {
    expect(await fotoDeA()).toBe(antesDeA);
  });
});
