import type { NestExpressApplication } from '@nestjs/platform-express';
import {
  crearApp,
  DUENO,
  EMPLEADO,
  idDeCliente,
  idDeProducto,
  idInternoDeCliente,
  iniciarSesion,
  saldoDe,
  type Agente,
} from './app-de-prueba.js';
import { COMERCIO, reiniciarBase } from './base-de-prueba.js';
import { PrismaService } from '../src/prisma/prisma.service.js';
import { CANAL_WHATSAPP } from '../src/whatsapp/canal-whatsapp.js';
import { CanalSimulado } from '../src/whatsapp/canal-simulado.js';
import { WhatsappService } from '../src/whatsapp/whatsapp.service.js';
import { importeParaMensaje } from '../src/whatsapp/importe-para-mensaje.js';
import { Prisma } from '../src/generated/prisma/client.js';
import { Eventos } from '../src/comun/eventos.js';
import { diaParaMensaje, hoyEnArgentina } from '../src/comun/fechas.js';
import { RecordatoriosPlazo } from '../src/whatsapp/recordatorios-plazo.js';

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
    dueno.post(`/api/comercios/${COMERCIO}/clientes`).send(datos);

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
    const ruta = `/api/comercios/${COMERCIO}/clientes/${cliente.id}`;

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
      clienteId: await idInternoDeCliente(app, cliente.id),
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
      where: { cliente: { idPublico: cliente.id } },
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
      clienteId: await idInternoDeCliente(app, cliente.id),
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
      where: { cliente: { idPublico: cliente.id } },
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
        clienteId: await idInternoDeCliente(app, cliente.id),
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
  let carlos: string;

  beforeAll(async () => {
    await reiniciarBase();
    app = await crearApp();
    dueno = await iniciarSesion(app, DUENO);
    canal = app.get<CanalSimulado>(CANAL_WHATSAPP);
    carlos = await idDeCliente(dueno, 'Carlos Ruiz');
    // Carlos acepta avisos (su teléfono del ejemplo tiene código de área).
    await dueno
      .patch(`/api/comercios/${COMERCIO}/clientes/${carlos}`)
      .send({ aceptaWhatsapp: true })
      .expect(200);
  });

  afterAll(() => app.close());

  const avisar = (agente: Agente, clienteId: string) =>
    agente.post(
      `/api/comercios/${COMERCIO}/clientes/${clienteId}/whatsapp/aviso-deuda`,
    );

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
      .get(`/api/comercios/${COMERCIO}/clientes/${carlos}/whatsapp`)
      .expect(200);
    expect(historial[0]).toEqual(body.mensaje);
    // Sin id: el de la base es un contador y ninguna ruta lo pide.
    expect(body.mensaje).not.toHaveProperty('id');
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
      .post(`/api/comercios/${COMERCIO}/clientes`)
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
      .get(`/api/comercios/${COMERCIO}/clientes/${carlos}/whatsapp`)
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
  let carlos: string;
  let lucia: string;
  let alfajor: string;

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
      .patch(`/api/comercios/${COMERCIO}/clientes/${carlos}`)
      .send({ aceptaWhatsapp: true })
      .expect(200);
  });

  afterAll(() => app.close());

  const vender = (datos: object) =>
    dueno.post(`/api/comercios/${COMERCIO}/ventas`).send(datos);
  const cobrar = (clienteId: string, datos: object) =>
    dueno
      .post(`/api/comercios/${COMERCIO}/clientes/${clienteId}/pagos`)
      .send(datos);
  // La referencia del registro es interna (evita mandar dos veces el mismo
  // comprobante): lleva el id de la base, no el código de la API.
  const idInterno = async (tabla: 'venta' | 'pago', codigo: string) =>
    tabla === 'venta'
      ? (
          await app
            .get(PrismaService)
            .venta.findUniqueOrThrow({ where: { idPublico: codigo } })
        ).id
      : (
          await app
            .get(PrismaService)
            .pago.findUniqueOrThrow({ where: { idPublico: codigo } })
        ).id;
  const ultimoRegistro = (clienteId: string) =>
    app.get(PrismaService).mensajeWhatsapp.findFirst({
      where: { cliente: { idPublico: clienteId } },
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
      referencia: `venta:${await idInterno('venta', venta.id)}`,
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
      referencia: `pago:${await idInterno('pago', pago.id)}`,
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

    await dueno
      .get(`/api/comercios/${COMERCIO}/ventas/${venta.id}`)
      .expect(200);
  });
});

/** v2, fase 4: el recordatorio del plazo que la app manda sola. */
describe('WhatsApp: recordatorio del plazo', () => {
  let app: NestExpressApplication;
  let dueno: Agente;
  let canal: CanalSimulado;
  let recordatorios: RecordatoriosPlazo;
  let carlos: string;
  const manana = hoyEnArgentina(new Date(Date.now() + 24 * 60 * 60 * 1000));

  beforeAll(async () => {
    await reiniciarBase();
    app = await crearApp();
    dueno = await iniciarSesion(app, DUENO);
    canal = app.get<CanalSimulado>(CANAL_WHATSAPP);
    recordatorios = app.get(RecordatoriosPlazo);
    carlos = await idDeCliente(dueno, 'Carlos Ruiz');
    const lucia = await idDeCliente(dueno, 'Lucía Fernández');
    // Los dos aceptan avisos. Carlos tiene que pagar $5.000 hasta mañana;
    // Lucía tiene un plazo que ya venció (del ejemplo): a ella no.
    for (const cliente of [carlos, lucia]) {
      await dueno
        .patch(`/api/comercios/${COMERCIO}/clientes/${cliente}`)
        .send({ aceptaWhatsapp: true })
        .expect(200);
    }
    await dueno
      .put(`/api/comercios/${COMERCIO}/clientes/${carlos}/credito`)
      .send({
        habilitado: true,
        limiteMonto: '50000',
        plazo: { fecha: manana, monto: '5000' },
      })
      .expect(200);
  });

  afterAll(() => app.close());

  const NADA = { porRecordar: 0, enviados: 0, fallidos: 0 };

  it('antes de las 10 de la mañana no manda nada', async () => {
    const antes = canal.enviados.length;
    const nueve = new Date(`${hoyEnArgentina()}T09:00:00-03:00`);
    expect(await recordatorios.revisar({ ahora: nueve })).toEqual(NADA);
    expect(canal.enviados).toHaveLength(antes);
  });

  it('le recuerda al que tiene un plazo que vence mañana: la fecha y lo que le falta', async () => {
    const { body: credito } = await dueno
      .get(`/api/comercios/${COMERCIO}/clientes/${carlos}/credito`)
      .expect(200);

    const resumen = await recordatorios.revisar({ aunqueNoSeaLaHora: true });

    // Solo Carlos: el plazo de Lucía ya venció.
    expect(resumen).toEqual({ porRecordar: 1, enviados: 1, fallidos: 0 });
    expect(canal.enviados.at(-1)).toMatchObject({
      para: '541155550202',
      plantilla: 'recordatorio_plazo',
      parametros: [
        'Carlos Ruiz',
        'Almacén La Esquina',
        diaParaMensaje(manana),
        importeParaMensaje(new Prisma.Decimal(credito.plazo.falta)),
      ],
    });
  });

  it('no lo repite el mismo día', async () => {
    expect(await recordatorios.revisar({ aunqueNoSeaLaHora: true })).toEqual(
      NADA,
    );
  });

  it('el dueño los puede mandar a mano; un empleado no', async () => {
    const { body } = await dueno
      .post(`/api/comercios/${COMERCIO}/whatsapp/recordatorios`)
      .expect(200);
    expect(body).toEqual(NADA);

    const empleado = await iniciarSesion(app, EMPLEADO);
    await empleado
      .post(`/api/comercios/${COMERCIO}/whatsapp/recordatorios`)
      .expect(403);
  });
});
