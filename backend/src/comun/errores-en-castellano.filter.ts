import {
  Catch,
  HttpException,
  HttpStatus,
  Logger,
  type ArgumentsHost,
  type ExceptionFilter,
} from '@nestjs/common';
import { HttpAdapterHost } from '@nestjs/core';

/**
 * Traduce al castellano los mensajes que NestJS y las librerías mandan en
 * inglés ("Unauthorized", "Forbidden", ...). Los errores que arma la app
 * ya vienen en castellano y pasan sin cambios.
 *
 * Los errores inesperados (500) se registran completos en el log del
 * servidor, pero al usuario solo le llega un mensaje genérico: nunca
 * detalles internos.
 *
 * Es un "filtro de excepciones" de NestJS (un mecanismo del framework,
 * no un patrón de diseño). Se registra para toda la app en AppModule.
 */

const TRADUCCIONES: ReadonlyArray<{
  estado: number;
  ingles: RegExp;
  castellano: string;
}> = [
  {
    estado: HttpStatus.UNAUTHORIZED,
    ingles: /^Unauthorized$/,
    castellano: 'Tenés que iniciar sesión',
  },
  {
    estado: HttpStatus.FORBIDDEN,
    ingles: /^Forbidden( resource)?$/,
    castellano: 'No tenés permiso para hacer esto',
  },
  {
    estado: HttpStatus.NOT_FOUND,
    ingles: /^Cannot [A-Z]+ /,
    castellano: 'No existe esa ruta',
  },
  {
    estado: HttpStatus.TOO_MANY_REQUESTS,
    ingles: /Too Many Requests/,
    castellano: 'Demasiados intentos. Esperá un minuto y volvé a probar.',
  },
  {
    estado: HttpStatus.BAD_REQUEST,
    ingles: /JSON|Unexpected (token|end)/,
    castellano: 'El cuerpo del pedido no es un JSON válido',
  },
  {
    estado: HttpStatus.PAYLOAD_TOO_LARGE,
    ingles: /too large/i,
    castellano: 'El pedido es demasiado grande',
  },
];

/** Traduce el mensaje si es uno de los conocidos en inglés. */
export function traducirMensaje(estado: number, mensaje: string): string {
  const traduccion = TRADUCCIONES.find(
    (t) => t.estado === estado && t.ingles.test(mensaje),
  );
  return traduccion?.castellano ?? mensaje;
}

@Catch()
export class ErroresEnCastellanoFilter implements ExceptionFilter {
  private readonly logger = new Logger('Errores');

  constructor(private readonly adapterHost: HttpAdapterHost) {}

  catch(exception: unknown, host: ArgumentsHost): void {
    const { httpAdapter } = this.adapterHost;
    const respuesta: unknown = host.switchToHttp().getResponse();
    if (httpAdapter.isHeadersSent(respuesta)) return;

    if (exception instanceof HttpException) {
      const estado = exception.getStatus();
      httpAdapter.reply(
        respuesta,
        cuerpoTraducido(estado, exception.getResponse()),
        estado,
      );
      return;
    }

    this.logger.error(
      exception instanceof Error
        ? (exception.stack ?? exception.message)
        : exception,
    );
    httpAdapter.reply(
      respuesta,
      {
        statusCode: HttpStatus.INTERNAL_SERVER_ERROR,
        message: 'Ocurrió un error inesperado',
      },
      HttpStatus.INTERNAL_SERVER_ERROR,
    );
  }
}

/**
 * Mantiene la forma del cuerpo ({ statusCode, message, ... }) y solo
 * traduce el mensaje. Los mensajes en lista (validaciones) ya están en
 * castellano.
 */
function cuerpoTraducido(estado: number, cuerpo: string | object): object {
  if (typeof cuerpo === 'string') {
    return { statusCode: estado, message: traducirMensaje(estado, cuerpo) };
  }
  const { message } = cuerpo as { message?: unknown };
  if (typeof message === 'string') {
    return { ...cuerpo, message: traducirMensaje(estado, message) };
  }
  return cuerpo;
}
