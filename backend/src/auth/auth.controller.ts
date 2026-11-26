import {
  Body,
  Controller,
  Get,
  HttpCode,
  Post,
  Res,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { CurrentUser, Public } from '@nestjs/authentication';
import { Can } from '@nestjs/authorization';
import { Throttle } from '@nestjs/throttler';
import {
  ApiCookieAuth,
  ApiNoContentResponse,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';
import type { Response } from 'express';
import { AuthService, type PerfilUsuario } from './auth.service.js';
import {
  loginSchema,
  registroSchema,
  type Login,
  type Registro,
} from './auth.schemas.js';
import { COOKIE_SESION, opcionesCookieSesion } from './sesion.constants.js';

/** Máximo 10 intentos por minuto desde la misma IP en registro y login. */
const LIMITE_INTENTOS = { default: { limit: 10, ttl: 60_000 } };

@ApiTags('Autenticación')
@Controller('auth')
export class AuthController {
  private readonly produccion: boolean;

  constructor(
    private readonly auth: AuthService,
    config: ConfigService,
  ) {
    this.produccion = config.get('NODE_ENV') === 'production';
  }

  @ApiOperation({
    summary: 'Registrar un dueño y su comercio',
    description:
      'Crea la cuenta del dueño, su comercio y lo deja con la sesión iniciada.',
  })
  @Public()
  @Throttle(LIMITE_INTENTOS)
  @Post('registro')
  async registro(
    @Body({ schema: registroSchema }) datos: Registro,
    @Res({ passthrough: true }) res: Response,
  ): Promise<PerfilUsuario> {
    const perfil = await this.auth.registrar(datos);
    await this.iniciarSesion(res, perfil.id);
    return perfil;
  }

  @ApiOperation({ summary: 'Iniciar sesión' })
  @Public()
  @Throttle(LIMITE_INTENTOS)
  @Post('login')
  @HttpCode(200)
  async login(
    @Body({ schema: loginSchema }) datos: Login,
    @Res({ passthrough: true }) res: Response,
  ): Promise<PerfilUsuario> {
    const usuarioId = await this.auth.verificarCredenciales(
      datos.email,
      datos.password,
    );
    if (usuarioId === null) {
      throw new UnauthorizedException('Email o contraseña incorrectos');
    }
    await this.iniciarSesion(res, usuarioId);
    return this.auth.perfil(usuarioId);
  }

  @ApiOperation({ summary: 'Cerrar sesión' })
  @ApiNoContentResponse({ description: 'Sesión cerrada' })
  @Public()
  @Post('logout')
  @HttpCode(204)
  logout(@Res({ passthrough: true }) res: Response): void {
    const { maxAge: _maxAge, ...opciones } = opcionesCookieSesion(
      this.produccion,
    );
    res.clearCookie(COOKIE_SESION, opciones);
  }

  @ApiOperation({
    summary: 'Usuario actual',
    description: 'Datos del usuario con sesión iniciada y sus comercios.',
  })
  @ApiCookieAuth(COOKIE_SESION)
  // Cualquier usuario con sesión puede ver sus propios datos.
  @Can.Anyone()
  @Get('yo')
  yo(@CurrentUser('id') usuarioId: number): Promise<PerfilUsuario> {
    return this.auth.perfil(usuarioId);
  }

  private async iniciarSesion(res: Response, usuarioId: number) {
    const token = await this.auth.firmarToken(usuarioId);
    res.cookie(COOKIE_SESION, token, opcionesCookieSesion(this.produccion));
  }
}
