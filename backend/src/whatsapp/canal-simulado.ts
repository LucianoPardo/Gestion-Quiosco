import { Logger } from '@nestjs/common';
import type {
  CanalWhatsapp,
  MensajePlantilla,
  ResultadoEnvio,
} from './canal-whatsapp.js';

/**
 * Canal de mentira: no manda nada, muestra el mensaje en la consola del
 * servidor. Se usa en las pruebas automáticas (para no mandar mensajes de
 * verdad) y cuando no se configuró WhatsApp en el .env.
 */
export class CanalSimulado implements CanalWhatsapp {
  readonly descripcion =
    'simulado: los mensajes se muestran en esta consola y no salen';
  /** Lo que se "mandó", para que las pruebas lo revisen. */
  readonly enviados: MensajePlantilla[] = [];
  private readonly logger = new Logger('WhatsApp');

  enviarPlantilla(mensaje: MensajePlantilla): Promise<ResultadoEnvio> {
    this.enviados.push(mensaje);
    this.logger.log(
      `(simulado) ${mensaje.plantilla} → ${mensaje.para}: ${mensaje.parametros.join(' | ')}`,
    );
    return Promise.resolve({
      ok: true,
      idExterno: `simulado-${this.enviados.length}`,
    });
  }
}
