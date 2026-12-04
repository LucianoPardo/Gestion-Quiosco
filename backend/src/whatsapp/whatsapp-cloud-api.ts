import { z } from 'zod';
import type {
  CanalWhatsapp,
  MensajePlantilla,
  ResultadoEnvio,
} from './canal-whatsapp.js';

/**
 * PATRÓN ADAPTER (estructural)
 *
 * La API de WhatsApp de Meta habla su propio idioma: una dirección con la
 * versión y el número, un token en la cabecera, un JSON con
 * "messaging_product", "template", "components"... y errores con códigos
 * como 131030. El resto de la app no quiere saber nada de eso: pide
 * "mandale esta plantilla a este número" (la interfaz CanalWhatsapp).
 * Esta clase traduce de un lado al otro, ida y vuelta.
 *
 * Como el adaptador de enchufe para viajar: el cargador no cambia, el
 * enchufe de la pared tampoco; el adaptador hace que encajen. Si mañana
 * se cambia de proveedor, se escribe otro adaptador y nada más cambia.
 */
export class WhatsappCloudApi implements CanalWhatsapp {
  readonly descripcion: string;

  constructor(
    private readonly config: ConfiguracionCloudApi,
    /** Se puede reemplazar en las pruebas, para no salir a internet. */
    private readonly pedir: typeof fetch = fetch,
  ) {
    this.descripcion = `API de WhatsApp de Meta (número ${config.idNumero}, ${config.version})`;
  }

  async enviarPlantilla(mensaje: MensajePlantilla): Promise<ResultadoEnvio> {
    const url = `https://graph.facebook.com/${this.config.version}/${this.config.idNumero}/messages`;
    const cuerpo = {
      messaging_product: 'whatsapp',
      to: mensaje.para,
      type: 'template',
      template: {
        name: mensaje.plantilla,
        language: { code: mensaje.idioma },
        ...(mensaje.parametros.length > 0 && {
          components: [
            {
              type: 'body',
              parameters: mensaje.parametros.map((text) => ({
                type: 'text',
                text,
              })),
            },
          ],
        }),
      },
    };

    let respuesta: Response;
    try {
      respuesta = await this.pedir(url, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${this.config.token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(cuerpo),
        signal: AbortSignal.timeout(TIEMPO_MAXIMO_MS),
      });
    } catch {
      return {
        ok: false,
        error:
          'No se pudo conectar con WhatsApp. Revisá la conexión a internet.',
      };
    }

    const datos: unknown = await respuesta.json().catch(() => null);
    if (respuesta.ok) {
      const leido = respuestaOkSchema.safeParse(datos);
      return {
        ok: true,
        idExterno: leido.success ? leido.data.messages[0].id : null,
      };
    }
    const error = respuestaErrorSchema.safeParse(datos);
    return {
      ok: false,
      error: traducirError(
        respuesta.status,
        error.success ? error.data.error : undefined,
      ),
    };
  }
}

export interface ConfiguracionCloudApi {
  /** Token de acceso (el permanente, de un usuario del sistema). */
  token: string;
  /** Identificador del número de teléfono, del panel de WhatsApp. */
  idNumero: string;
  /** Versión de la API de Meta, ej.: "v23.0". */
  version: string;
}

/** Si WhatsApp no contesta en este tiempo, se da por fallido. */
const TIEMPO_MAXIMO_MS = 10_000;

const respuestaOkSchema = z.object({
  messages: z.array(z.object({ id: z.string() })).min(1),
});

const respuestaErrorSchema = z.object({
  error: z.object({
    code: z.number().optional(),
    message: z.string().optional(),
    error_data: z.object({ details: z.string().optional() }).optional(),
  }),
});
type ErrorDeMeta = z.infer<typeof respuestaErrorSchema>['error'];

/** Los errores que más pueden aparecer, explicados para el comercio. */
const ERRORES_CONOCIDOS: Record<number, string> = {
  190: 'El token de WhatsApp venció o no es válido. Generá uno nuevo y ponelo en el archivo .env.',
  131026:
    'WhatsApp no pudo entregar el mensaje: puede que ese número no use WhatsApp.',
  131030:
    'Ese número no está en la lista de destinatarios de prueba. Agregalo en el panel de WhatsApp de Meta (Configuración de la API).',
  131056:
    'Se mandaron demasiados mensajes seguidos a ese número. Esperá un rato.',
  132000: 'La cantidad de datos no coincide con la plantilla de Meta.',
  132001: 'La plantilla no existe o todavía no la aprobó Meta.',
  132012: 'Los datos no tienen el formato que espera la plantilla de Meta.',
  133010: 'El número de WhatsApp de la app no está registrado en Meta.',
};

function traducirError(estado: number, error?: ErrorDeMeta): string {
  if (error?.code !== undefined && ERRORES_CONOCIDOS[error.code]) {
    return ERRORES_CONOCIDOS[error.code];
  }
  const detalle =
    error?.error_data?.details ?? error?.message ?? `respuesta ${estado}`;
  const codigo = error?.code !== undefined ? ` (código ${error.code})` : '';
  return `WhatsApp rechazó el mensaje${codigo}: ${detalle}`;
}
