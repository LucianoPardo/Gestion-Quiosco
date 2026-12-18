import type { NestExpressApplication } from '@nestjs/platform-express';
import request from 'supertest';
import { PrismaService } from '../src/prisma/prisma.service.js';
import { crearApp, PASSWORD_DEMO } from './app-de-prueba.js';
import { reiniciarBase } from './base-de-prueba.js';

interface Perfil {
  comercios: { id: string; funciones: Record<string, boolean> }[];
}

/** Lo que contesta al registrarse ("¿Qué vas a usar?"). */
const SOLO_PESO_Y_PEDIDOS = {
  usaFiado: false,
  usaWhatsapp: false,
  usaStock: false,
  usaCosto: false,
  vendePorPeso: true,
  recibePedidos: true,
};

/** El comercio arranca con lo que el dueño contestó al registrarse. */
describe('Registro con las funciones elegidas', () => {
  let app: NestExpressApplication;
  let n = 0;

  beforeAll(async () => {
    await reiniciarBase();
    app = await crearApp();
  });

  afterAll(() => app.close());

  const registrar = (extra: object) =>
    request(app.getHttpServer())
      .post('/api/auth/registro')
      .send({
        nombre: 'Dueña Nueva',
        email: `nueva-${++n}@ejemplo.test`,
        password: PASSWORD_DEMO,
        nombreComercio: 'Kiosco Nuevo',
        ...extra,
      });

  it('crea el comercio con lo que contestó, y lo anota en la auditoría', async () => {
    const { body } = await registrar({ funciones: SOLO_PESO_Y_PEDIDOS }).expect(
      201,
    );
    const [comercio] = (body as Perfil).comercios;
    expect(comercio.funciones).toEqual(SOLO_PESO_Y_PEDIDOS);

    const registro = await app.get(PrismaService).auditoria.findFirst({
      where: {
        accion: 'COMERCIO_REGISTRADO',
        comercio: { idPublico: comercio.id },
      },
      select: { datosDespues: true },
    });
    expect(registro?.datosDespues).toMatchObject(SOLO_PESO_Y_PEDIDOS);
  });

  it('sin contestar, arranca con todo prendido menos los pedidos', async () => {
    const { body } = await registrar({}).expect(201);
    expect((body as Perfil).comercios[0].funciones).toEqual({
      usaFiado: true,
      usaWhatsapp: true,
      usaStock: true,
      usaCosto: true,
      vendePorPeso: true,
      recibePedidos: false,
    });
  });

  it('no deja prender los avisos por WhatsApp sin el fiado (400)', async () => {
    const { body } = await registrar({
      funciones: { ...SOLO_PESO_Y_PEDIDOS, usaWhatsapp: true },
    }).expect(400);
    expect(JSON.stringify(body)).toContain('primero prendé el fiado');
  });

  it('si contesta, tiene que contestar todo', async () => {
    await registrar({ funciones: { usaFiado: true } }).expect(400);
  });
});
