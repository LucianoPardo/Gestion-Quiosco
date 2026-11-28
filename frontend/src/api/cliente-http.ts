/**
 * Lo "complicado" de hablar con la API, que la fachada (api.ts) esconde:
 * armar la dirección, mandar el cuerpo como JSON, incluir la cookie de
 * sesión y convertir las respuestas de error en mensajes para mostrar.
 */

/**
 * Error de la API, con los mensajes en castellano que manda el backend.
 * `porCampo` tiene los errores de validación de cada campo del formulario
 * (el backend los manda como "email: Ingresá un email válido").
 */
export class ErrorApi extends Error {
  readonly porCampo: Record<string, string>;

  constructor(
    readonly estado: number,
    readonly mensajes: string[],
  ) {
    const porCampo: Record<string, string> = {};
    const textos = mensajes.map((mensaje) => {
      const coincidencia = /^([\w.]+): (.+)$/.exec(mensaje);
      if (!coincidencia) return mensaje;
      porCampo[coincidencia[1]] ??= coincidencia[2];
      return coincidencia[2];
    });
    super(textos.join(' '));
    this.name = 'ErrorApi';
    this.porCampo = porCampo;
  }
}

type Metodo = 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';

const SIN_CONEXION =
  'No se pudo conectar con el servidor. Revisá que esté encendido.';

/**
 * Lo que responde quien está en el medio (el proxy de Vite, o el servidor
 * web en producción) cuando el backend no contesta: está apagado o caído.
 */
const BACKEND_NO_RESPONDE = new Set([502, 503, 504]);
export type Consulta = Record<string, string | number | boolean | undefined>;

export async function pedir<T>(
  metodo: Metodo,
  ruta: string,
  opciones: { cuerpo?: unknown; consulta?: Consulta } = {},
): Promise<T> {
  const url = new URL(`/api${ruta}`, window.location.origin);
  for (const [clave, valor] of Object.entries(opciones.consulta ?? {})) {
    if (valor !== undefined && valor !== '') {
      url.searchParams.set(clave, String(valor));
    }
  }

  const conCuerpo = opciones.cuerpo !== undefined;
  let respuesta: Response;
  try {
    respuesta = await fetch(url, {
      method: metodo,
      // La cookie de sesión viaja sola (el front y la API están en el
      // mismo sitio).
      credentials: 'same-origin',
      headers: conCuerpo ? { 'Content-Type': 'application/json' } : undefined,
      body: conCuerpo ? JSON.stringify(opciones.cuerpo) : undefined,
    });
  } catch {
    throw new ErrorApi(0, [SIN_CONEXION]);
  }

  if (respuesta.status === 204) return undefined as T;
  const datos: unknown = await respuesta.json().catch(() => null);
  if (!respuesta.ok) {
    throw new ErrorApi(respuesta.status, mensajesDe(datos, respuesta.status));
  }
  return datos as T;
}

/**
 * Los mensajes para mostrar de una respuesta de error: los que mandó el
 * backend, o uno general si no mandó ninguno.
 */
export function mensajesDe(datos: unknown, estado: number): string[] {
  const mensaje = (datos as { message?: unknown } | null)?.message;
  if (Array.isArray(mensaje)) return mensaje.map(String);
  if (typeof mensaje === 'string') return [mensaje];
  if (BACKEND_NO_RESPONDE.has(estado)) return [SIN_CONEXION];
  return [
    estado >= 500
      ? 'Ocurrió un error inesperado'
      : 'No se pudo completar la operación',
  ];
}

/** Mensaje para mostrar de cualquier error (de la API o no). */
export function mensajeDeError(error: unknown): string {
  if (error instanceof ErrorApi) return error.message;
  return 'Ocurrió un error inesperado';
}
