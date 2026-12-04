import { Logger, Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { CANAL_WHATSAPP } from './canal-whatsapp.js';
import { crearCanalWhatsapp } from './crear-canal.js';
import { WhatsappService } from './whatsapp.service.js';

@Module({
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
  ],
  exports: [WhatsappService],
})
export class WhatsappModule {}
