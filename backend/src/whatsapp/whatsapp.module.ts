import { Logger, Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { AvisosService } from './avisos.service.js';
import { CANAL_WHATSAPP } from './canal-whatsapp.js';
import { ComprobantesWhatsapp } from './comprobantes-whatsapp.js';
import { crearCanalWhatsapp } from './crear-canal.js';
import { RecordatoriosController } from './recordatorios.controller.js';
import { RecordatoriosPlazo } from './recordatorios-plazo.js';
import { WhatsappController } from './whatsapp.controller.js';
import { WhatsappService } from './whatsapp.service.js';

@Module({
  controllers: [WhatsappController, RecordatoriosController],
  providers: [
    {
      // El canal se elige una sola vez, al arrancar, según el .env.
      provide: CANAL_WHATSAPP,
      inject: [ConfigService],
      useFactory: (config: ConfigService) => {
        const canal = crearCanalWhatsapp({
          NODE_ENV: config.get<string>('NODE_ENV'),
          WHATSAPP_TOKEN: config.get<string>('WHATSAPP_TOKEN'),
          WHATSAPP_PHONE_NUMBER_ID: config.get<string>(
            'WHATSAPP_PHONE_NUMBER_ID',
          ),
          WHATSAPP_API_VERSION: config.get<string>('WHATSAPP_API_VERSION'),
        });
        new Logger('WhatsApp').log(`Envío de mensajes: ${canal.descripcion}`);
        return canal;
      },
    },
    WhatsappService,
    AvisosService,
    // Se suscribe a las ventas y los pagos para mandar los comprobantes.
    ComprobantesWhatsapp,
    // Revisa cada hora los plazos por vencer y manda los recordatorios.
    RecordatoriosPlazo,
  ],
  exports: [WhatsappService],
})
export class WhatsappModule {}
