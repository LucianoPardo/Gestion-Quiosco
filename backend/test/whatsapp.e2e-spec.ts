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
import { reiniciarBase } from './base-de-prueba.js';
import { PrismaService } from '../src/prisma/prisma.service.js';
import { CANAL_WHATSAPP } from '../src/whatsapp/canal-whatsapp.js';
import { CanalSimulado } from '../src/whatsapp/canal-simulado.js';
import { WhatsappService } from '../src/whatsapp/whatsapp.service.js';
import { importeParaMensaje } from '../src/whatsapp/importe-para-mensaje.js';
import { Prisma } from '../src/generated/prisma/client.js';
import { Eventos } from '../src/comun/eventos.js';

/** v2: avisos por WhatsApp. En las pruebas, el canal es siempre simulado. */
describe('WhatsApp: aceptación del cliente y envío', () => {
  let app: NestExpressApplication;
  let dueno: Agente;
  let canal: CanalSimulado;
  let whatsapp: WhatsappService;

  beforeAll(async () => {
    await reiniciarBase();
    app = await crearApp();
    dueno = await iniciarSesion(app, DUENO);
    canal = app.get<CanalSimulado>(CANAL_WHATSAPP);
    whatsapp = app.get(WhatsappService);
  });

  afterAll(() => app.close());

  const crearCliente = (datos: Record<string, unknown>) =>
    dueno.post('/api/comercios/1/clientes').send(datos);

  it('las pruebas nunca mandan mensajes de verdad', () => {
    expect(canal).toBeInstanceOf(CanalSimulado);
  });

  it('un cliente nuevo no acepta avisos, salvo que se marque', async () => {
    const { body: sinMarcar } = await crearCliente({
      nombre: 'Sin Avisos',
      telefono: '11 4000-0001',
    }).expect(201);
    expect(sinMarcar.aceptaWhatsapp).toBe(false);

    const { body: marcado } = await crearCliente({
      nombre: 'Con Avisos',
      telefono: '11 4000-0002',
      aceptaWhatsapp: true,
    }).expect(201);
    expect(marcado.aceptaWhatsapp).toBe(true);
  });

  it('para aceptar avisos hace falta el teléfono con código de área', async () => {
    const { body } = await crearCliente({
      nombre: 'Sin Código',
      telefono: '4000-0003',
      aceptaWhatsapp: true,
    }).expect(400);
    expect(JSON.stringify(body.message)).toContain('telefono:');

    await crearCliente({ nombre: 'Sin Teléfono', aceptaWhatsapp: true }).expect(
      400,
    );
  });

  it('al editar: no se puede borrar el teléfono si acepta avisos', async () => {
    const { body: cliente } = await crearCliente({
      nombre: 'Editar Avisos',
      telefono: '11 4000-0004',
      aceptaWhatsapp: true,
    }).expect(201);
    const ruta = `/api/comercios/1/clientes/${cliente.id}`;

    await dueno.patch(ruta).send({ telefono: '' }).expect(400);
    // Desmarcando los avisos a la vez, sí.
    const { body } = await dueno
      .patch(ruta)
      .send({ telefono: '', aceptaWhatsapp: false })
      .expect(200);
    expect(body).toMatchObject({ telefono: null, aceptaWhatsapp: false });
  });

  it('manda el mensaje al número en formato WhatsApp y lo registra', async () => {
    const { body: cliente } = await crearCliente({
      nombre: 'Recibe Avisos',
      telefono: '011 15 4000-0005',
      aceptaWhatsapp: true,
    }).expect(201);

    const resultado = await whatsapp.enviarACliente({
      comercioId: 1,
      clienteId: cliente.id,
      tipo: 'AVISO_DEUDA',
      parametros: ['Recibe Avisos', 'Almacén La Esquina', '$1.000'],
      enviadoPorId: null,
    });

    expect(resultado.estado).toBe('ENVIADO');
    expect(canal.enviados.at(-1)).toEqual({
      para: '541140000005',
      plantilla: 'aviso_deuda',
      idioma: 'es_AR',
      parametros: ['Recibe Avisos', 'Almacén La Esquina', '$1.000'],
    });
    const registro = await app.get(PrismaService).mensajeWhatsapp.findFirst({
      where: { clienteId: cliente.id },
    });
    expect(registro).toMatchObject({
      tipo: 'AVISO_DEUDA',
      estado: 'ENVIADO',
      telefono: '541140000005',
      enviadoPorId: null,
    });
  });

  it('si el cliente no aceptó, no se manda ni se registra nada', async () => {
    const { body: cliente } = await crearCliente({
      nombre: 'No Quiere Avisos',
      telefono: '11 4000-0006',
    }).expect(201);
    const enviadosAntes = canal.enviados.length;

    const resultado = await whatsapp.enviarACliente({
      comercioId: 1,
      clienteId: cliente.id,
      tipo: 'AVISO_DEUDA',
      parametros: ['No Quiere Avisos', 'Almacén La Esquina', '$1.000'],
      enviadoPorId: null,
    });

    expect(resultado).toEqual({
      estado: 'OMITIDO',
      motivo: 'No Quiere Avisos no aceptó recibir avisos por WhatsApp.',
    });
    expect(canal.enviados).toHaveLength(enviadosAntes);
    const registros = await app.get(PrismaService).mensajeWhatsapp.count({
      where: { clienteId: cliente.id },
    });
    expect(registros).toBe(0);
  });

  it('un cliente de otro comercio no existe para este', async () => {
    const { body: cliente } = await crearCliente({
      nombre: 'De Este Comercio',
      telefono: '11 4000-0007',
      aceptaWhatsapp: true,
    }).expect(201);

    await expect(
      whatsapp.enviarACliente({
        comercioId: 999,
        clienteId: cliente.id,
        tipo: 'AVISO_DEUDA',
        parametros: [],
        enviadoPorId: null,
      }),
    ).rejects.toThrow('Cliente no encontrado');
  });
});

/** v2, fase 2: el aviso de deuda que manda el comercio. */
describe('WhatsApp: aviso de deuda', () => {
  let app: NestExpressApplication;
  let dueno: Agente;
  let canal: CanalSimulado;
  let carlos: number;

  beforeAll(async () => {
    await reiniciarBase();
    app = await crearApp();
    dueno = await iniciarSesion(app, DUENO);
    canal = app.get<CanalSimulado>(CANAL_WHATSAPP);
    carlos = await idDeCliente(dueno, 'Carlos Ruiz');
    // Carlos acepta avisos (su teléfono del ejemplo tiene código de área).
    await dueno
      .patch(`/api/comercios/1/clientes/${carlos}`)
      .send({ aceptaWhatsapp: true })
      .expect(200);
  });

  afterAll(() => app.close());

  const avisar = (agente: Agente, clienteId: number) =>
    agente.post(`/api/comercios/1/clientes/${clienteId}/whatsapp/aviso-deuda`);

  it('el dueño le avisa: sale con el nombre, el comercio y lo que debe', async () => {
    const saldo = await saldoDe(dueno, carlos);
    const { body } = await avisar(dueno, carlos).expect(201);

    expect(body).toMatchObject({
      estado: 'ENVIADO',
      motivo: null,
      mensaje: {
        tipo: 'AVISO_DEUDA',
        estado: 'ENVIADO',
        enviadoPor: 'Rosa Medina',
      },
    });
    expect(canal.enviados.at(-1)).toMatchObject({
      para: '541155550202',
      plantilla: 'aviso_deuda',
      parametros: [
        'Carlos Ruiz',
        'Almacén La Esquina',
        importeParaMensaje(new Prisma.Decimal(saldo)),
      ],
    });

    // Y queda en el historial del cliente, primero.
    const { body: historial } = await dueno
      .get(`/api/comercios/1/clientes/${carlos}/whatsapp`)
      .expect(200);
    expect(historial[0]).toMatchObject({
      id: body.mensaje.id,
      estado: 'ENVIADO',
    });
  });

  it('el empleado con permiso de cobrar también puede', async () => {
    const empleado = await iniciarSesion(app, EMPLEADO);
    const { body } = await avisar(empleado, carlos).expect(201);
    expect(body.mensaje.enviadoPor).toBe('Tomás Herrera');
  });

  it('si el cliente no aceptó avisos: 409 con el motivo, y no sale nada', async () => {
    const lucia = await idDeCliente(dueno, 'Lucía Fernández');
    const enviadosAntes = canal.enviados.length;
    const { body } = await avisar(dueno, lucia).expect(409);
    expect(body.message).toContain('no aceptó recibir avisos');
    expect(canal.enviados).toHaveLength(enviadosAntes);
  });

  it('si no debe nada: 409', async () => {
    const { body: nuevo } = await dueno
      .post('/api/comercios/1/clientes')
      .send({
        nombre: 'Al Día',
        telefono: '11 4000-0010',
        aceptaWhatsapp: true,
      })
      .expect(201);
    const { body } = await avisar(dueno, nuevo.id).expect(409);
    expect(body.message).toContain('no debe nada');
  });

  it('si WhatsApp lo rechaza: 201 con FALLIDO y el motivo, y queda registrado', async () => {
    const rechazo = 'La plantilla no existe o todavía no la aprobó Meta.';
    vi.spyOn(canal, 'enviarPlantilla').mockResolvedValueOnce({
      ok: false,
      error: rechazo,
    });

    const { body } = await avisar(dueno, carlos).expect(201);

    expect(body).toMatchObject({
      estado: 'FALLIDO',
      motivo: rechazo,
      mensaje: { estado: 'FALLIDO', error: rechazo },
    });
    const { body: historial } = await dueno
      .get(`/api/comercios/1/clientes/${carlos}/whatsapp`)
      .expect(200);
    expect(historial[0]).toMatchObject({ estado: 'FALLIDO', error: rechazo });
  });
});

/** v2, fase 3: los comprobantes que la app manda sola (patrón Observer). */
describe('WhatsApp: comprobantes automáticos', () => {
  let app: NestExpressApplication;
  let dueno: Agente;
  let canal: CanalSimulado;
  let eventos: Eventos;
  let carlos: number;
  let lucia: number;
  let alfajor: number;

  beforeAll(async () => {
    await reiniciarBase();
    app = await crearApp();
    dueno = await iniciarSesion(app, DUENO);
    canal = app.get<CanalSimulado>(CANAL_WHATSAPP);
    eventos = app.get(Eventos);
    carlos = await idDeCliente(dueno, 'Carlos Ruiz');
    lucia = await idDeCliente(dueno, 'Lucía Fernández');
    alfajor = await idDeProducto(dueno, 'Alfajor triple');
    await dueno
      .patch(`/api/comercios/1/clientes/${carlos}`)
      .send({ aceptaWhatsapp: true })
      .expect(200);
  });

  afterAll(() => app.close());

  const vender = (datos: object) =>
    dueno.post('/api/comercios/1/ventas').send(datos);
  const cobrar = (clienteId: number, datos: object) =>
    dueno.post(`/api/comercios/1/clientes/${clienteId}/pagos`).send(datos);
  const ultimoRegistro = (clienteId: number) =>
    app.get(PrismaService).mensajeWhatsapp.findFirst({
      where: { clienteId },
      orderBy: { id: 'desc' },
    });
  const pesos = (importe: string) =>
    importeParaMensaje(new Prisma.Decimal(importe));

  it('una venta fiada le manda el comprobante, con el total y lo que debe ahora', async () => {
    const { body: venta } = await vender({
      tipo: 'CREDITO',
      clienteId: carlos,
      items: [{ productoId: alfajor, cantidad: 2 }],
    }).expect(201);
    // El comprobante sale aparte, sin demorar la venta: se espera acá.
    await eventos.terminarPendientes();

    const saldo = await saldoDe(dueno, carlos);
    expect(canal.enviados.at(-1)).toMatchObject({
      para: '541155550202',
      plantilla: 'comprobante_compra',
      parametros: [
        'Carlos Ruiz',
        'Almacén La Esquina',
        pesos(venta.total),
        pesos(saldo),
      ],
    });
    expect(await ultimoRegistro(carlos)).toMatchObject({
      tipo: 'COMPROBANTE_COMPRA',
      estado: 'ENVIADO',
      referencia: `venta:${venta.id}`,
      enviadoPorId: null,
    });
  });

  it('una venta al contado no manda nada (no cambia la deuda)', async () => {
    const antes = canal.enviados.length;
    await vender({
      tipo: 'CONTADO',
      clienteId: carlos,
      items: [{ productoId: alfajor, cantidad: 1 }],
    }).expect(201);
    await eventos.terminarPendientes();
    expect(canal.enviados).toHaveLength(antes);
  });

  it('un pago le manda el comprobante, con lo que pagó y lo que sigue debiendo', async () => {
    const { body: pago } = await cobrar(carlos, {
      monto: '1000',
      medio: 'EFECTIVO',
    }).expect(201);
    await eventos.terminarPendientes();

    expect(canal.enviados.at(-1)).toMatchObject({
      plantilla: 'comprobante_pago',
      parametros: [
        'Carlos Ruiz',
        'Almacén La Esquina',
        '$1.000',
        pesos(pago.saldoRestante),
      ],
    });
    expect(await ultimoRegistro(carlos)).toMatchObject({
      tipo: 'COMPROBANTE_PAGO',
      referencia: `pago:${pago.id}`,
    });
  });

  it('a un cliente que no aceptó avisos no le manda nada', async () => {
    const antes = canal.enviados.length;
    await cobrar(lucia, { monto: '1000', medio: 'EFECTIVO' }).expect(201);
    await eventos.terminarPendientes();
    expect(canal.enviados).toHaveLength(antes);
    expect(await ultimoRegistro(lucia)).toBeNull();
  });

  it('si WhatsApp se cae, la venta se registra igual', async () => {
    vi.spyOn(canal, 'enviarPlantilla').mockRejectedValueOnce(
      new Error('se cayó WhatsApp'),
    );
    const { body: venta } = await vender({
      tipo: 'CREDITO',
      clienteId: carlos,
      items: [{ productoId: alfajor, cantidad: 1 }],
    }).expect(201);
    await eventos.terminarPendientes();

    await dueno.get(`/api/comercios/1/ventas/${venta.id}`).expect(200);
  });
});
