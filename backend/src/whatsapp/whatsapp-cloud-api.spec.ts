import { WhatsappCloudApi } from './whatsapp-cloud-api.js';
import { crearCanalWhatsapp } from './crear-canal.js';
import { CanalSimulado } from './canal-simulado.js';

const CONFIG = {
  token: 'token-de-prueba',
  idNumero: '1234567890',
  version: 'v23.0',
};

const MENSAJE = {
  para: '541155550101',
  plantilla: 'aviso_deuda',
  idioma: 'es_AR',
  parametros: ['Carlos', 'Almacén La Esquina', '$12.400'],
};

/** Un fetch de mentira que responde lo que se le diga. */
function fetchQueResponde(estado: number, cuerpo: unknown) {
  return vi.fn<typeof fetch>(() =>
    Promise.resolve(
      new Response(JSON.stringify(cuerpo), {
        status: estado,
        headers: { 'Content-Type': 'application/json' },
      }),
    ),
  );
}

describe('WhatsappCloudApi (adaptador de la API de Meta)', () => {
  it('arma el pedido como lo pide Meta: dirección, token y plantilla con sus datos', async () => {
    const pedir = fetchQueResponde(200, { messages: [{ id: 'wamid.ABC' }] });
    const canal = new WhatsappCloudApi(CONFIG, pedir);

    const resultado = await canal.enviarPlantilla(MENSAJE);

    expect(resultado).toEqual({ ok: true, idExterno: 'wamid.ABC' });
    const [url, opciones] = pedir.mock.calls[0];
    expect(url).toBe('https://graph.facebook.com/v23.0/1234567890/messages');
    expect(opciones?.method).toBe('POST');
    expect(opciones?.headers).toMatchObject({
      Authorization: 'Bearer token-de-prueba',
    });
    expect(JSON.parse(opciones?.body as string)).toEqual({
      messaging_product: 'whatsapp',
      to: '541155550101',
      type: 'template',
      template: {
        name: 'aviso_deuda',
        language: { code: 'es_AR' },
        components: [
          {
            type: 'body',
            parameters: [
              { type: 'text', text: 'Carlos' },
              { type: 'text', text: 'Almacén La Esquina' },
              { type: 'text', text: '$12.400' },
            ],
          },
        ],
      },
    });
  });

  it('una plantilla sin datos (como hello_world) va sin "components"', async () => {
    const pedir = fetchQueResponde(200, { messages: [{ id: 'wamid.X' }] });
    await new WhatsappCloudApi(CONFIG, pedir).enviarPlantilla({
      ...MENSAJE,
      plantilla: 'hello_world',
      idioma: 'en_US',
      parametros: [],
    });
    const cuerpo = JSON.parse(pedir.mock.calls[0][1]?.body as string);
    expect(cuerpo.template).toEqual({
      name: 'hello_world',
      language: { code: 'en_US' },
    });
  });

  it('traduce los errores conocidos de Meta', async () => {
    const pedir = fetchQueResponde(400, {
      error: {
        code: 131030,
        message: 'Recipient phone number not in allowed list',
      },
    });
    const resultado = await new WhatsappCloudApi(CONFIG, pedir).enviarPlantilla(
      MENSAJE,
    );
    expect(resultado).toEqual({
      ok: false,
      error: expect.stringContaining('lista de destinatarios de prueba'),
    });
  });

  it('un error desconocido muestra el código y el detalle de Meta', async () => {
    const pedir = fetchQueResponde(400, {
      error: {
        code: 100,
        message: 'Invalid parameter',
        error_data: { details: 'Parameter value is not valid' },
      },
    });
    const resultado = await new WhatsappCloudApi(CONFIG, pedir).enviarPlantilla(
      MENSAJE,
    );
    expect(resultado).toEqual({
      ok: false,
      error:
        'WhatsApp rechazó el mensaje (código 100): Parameter value is not valid',
    });
  });

  it('sin conexión, no se cae: devuelve el motivo', async () => {
    const pedir = vi.fn<typeof fetch>(() =>
      Promise.reject(new TypeError('fetch failed')),
    );
    const resultado = await new WhatsappCloudApi(CONFIG, pedir).enviarPlantilla(
      MENSAJE,
    );
    expect(resultado).toEqual({
      ok: false,
      error: expect.stringContaining('No se pudo conectar con WhatsApp'),
    });
  });
});

describe('crearCanalWhatsapp', () => {
  it('sin token ni número, simula', () => {
    expect(crearCanalWhatsapp({})).toBeInstanceOf(CanalSimulado);
  });

  it('con token y número, usa la API de Meta', () => {
    const canal = crearCanalWhatsapp({
      WHATSAPP_TOKEN: 'abc',
      WHATSAPP_PHONE_NUMBER_ID: '123',
    });
    expect(canal).toBeInstanceOf(WhatsappCloudApi);
  });

  it('en las pruebas automáticas simula siempre, aunque haya token', () => {
    const canal = crearCanalWhatsapp({
      NODE_ENV: 'test',
      WHATSAPP_TOKEN: 'abc',
      WHATSAPP_PHONE_NUMBER_ID: '123',
    });
    expect(canal).toBeInstanceOf(CanalSimulado);
  });

  it('con solo uno de los dos, avisa al arrancar', () => {
    expect(() => crearCanalWhatsapp({ WHATSAPP_TOKEN: 'abc' })).toThrow(
      /WHATSAPP_PHONE_NUMBER_ID/,
    );
  });
});
