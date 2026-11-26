import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtModule } from '@nestjs/jwt';
import { AuthController } from './auth.controller.js';
import { AuthService } from './auth.service.js';
import { CookieSesionProvider } from './cookie-sesion.provider.js';
import { DURACION_SESION } from './sesion.constants.js';

@Module({
  imports: [
    JwtModule.registerAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService) => ({
        secret: config.getOrThrow<string>('JWT_SECRET'),
        signOptions: { expiresIn: DURACION_SESION },
      }),
    }),
  ],
  controllers: [AuthController],
  providers: [AuthService, CookieSesionProvider],
  exports: [AuthService],
})
export class AuthModule {}
