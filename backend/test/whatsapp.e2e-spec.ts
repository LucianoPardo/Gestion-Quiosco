import type { NestExpressApplication } from '@nestjs/platform-express';
import {
  crearApp,
  DUENO,
  iniciarSesion,
  type Agente,
} from './app-de-prueba.js';
import { reiniciarBase } from './base-de-prueba.js';
import { PrismaService } from '../src/prisma/prisma.service.js';
import { CANAL_WHATSAPP } from '../src/whatsapp/canal-whatsapp.js';
import { CanalSimulado } from '../src/whatsapp/canal-simulado.js';
import { WhatsappService } from '../src/whatsapp/whatsapp.service.js';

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
