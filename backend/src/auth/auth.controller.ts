import {
  Body,
  Controller,
  Get,
  HttpCode,
  Patch,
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
import { LIMITE_INTENTOS } from '../comun/limite-solicitudes.module.js';
import { AuthService, type PerfilUsuario } from './auth.service.js';
import { PermitidoSinCambiarPassword } from './cambio-de-password.guard.js';
import {
  cambiarPasswordSchema,
  loginSchema,
  modificarPerfilSchema,
  registroClienteSchema,
  registroSchema,
  type CambiarPassword,
  type Login,
  type ModificarPerfil,
  type Registro,
  type RegistroCliente,
} from './auth.schemas.js';
import {
  COOKIE_SESION,
  llegoPorHttps,
  opcionesCookieSesion,
} from './sesion.constants.js';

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
      'Crea la cuenta del dueño, su comercio (con las funciones que eligió usar) y lo deja con la sesión iniciada. 400 si prende los avisos por WhatsApp sin el fiado.',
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

  @ApiOperation({
    summary: 'Registrar un cliente',
    description:
      'Crea la cuenta del cliente, sin ningún comercio, y lo deja con la sesión iniciada. Después suma cada comercio con el código que le dieron ahí (POST /mi-cuenta/vincular).',
  })
  @Public()
  @Throttle(LIMITE_INTENTOS)
  @Post('registro-cliente')
  async registroCliente(
    @Body({ schema: registroClienteSchema }) datos: RegistroCliente,
    @Res({ passthrough: true }) res: Response,
  ): Promise<PerfilUsuario> {
    const perfil = await this.auth.registrarCliente(datos);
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
    const perfil = await this.auth.perfil(usuarioId);
    await this.iniciarSesion(res, perfil.id);
    return perfil;
  }

  @ApiOperation({ summary: 'Cerrar sesión' })
  @ApiNoContentResponse({ description: 'Sesión cerrada' })
  @Public()
  @Post('logout')
  @HttpCode(204)
  logout(@Res({ passthrough: true }) res: Response): void {
    const { maxAge: _maxAge, ...opciones } = opcionesCookieSesion(
      this.cookieSegura(res),
    );
    res.clearCookie(COOKIE_SESION, opciones);
  }

  @ApiOperation({
    summary: 'Usuario actual',
    description:
      'Datos del usuario con sesión iniciada: los comercios donde trabaja y los comercios donde es cliente.',
  })
  @ApiCookieAuth(COOKIE_SESION)
  // Cualquier usuario con sesión puede ver sus propios datos (también si
  // todavía tiene que elegir su contraseña: así la app sabe mostrárselo).
  @Can.Anyone()
  @PermitidoSinCambiarPassword()
  @Get('yo')
  yo(@CurrentUser('id') usuarioId: number): Promise<PerfilUsuario> {
    return this.auth.perfil(usuarioId);
  }

  @ApiOperation({
    summary: 'Cambiar mi nombre',
    description:
      'Cualquier usuario con sesión. El email no se cambia: es con lo que inicia sesión.',
  })
  @ApiCookieAuth(COOKIE_SESION)
  @Can.Anyone()
  @Patch('yo')
  modificarPerfil(
    @CurrentUser('id') usuarioId: number,
    @Body({ schema: modificarPerfilSchema }) datos: ModificarPerfil,
  ): Promise<PerfilUsuario> {
    return this.auth.modificarPerfil(usuarioId, datos);
  }

  @ApiOperation({
    summary: 'Cambiar mi contraseña',
    description:
      'Cualquier usuario con sesión. Pide la contraseña actual para confirmar que es la persona dueña de la cuenta.',
  })
  @ApiNoContentResponse({ description: 'Contraseña cambiada' })
  @ApiCookieAuth(COOKIE_SESION)
  @Can.Anyone()
  // Limitado: con una sesión robada no se puede probar contraseñas sin fin.
  @Throttle(LIMITE_INTENTOS)
  @PermitidoSinCambiarPassword()
  @Post('cambiar-password')
  @HttpCode(204)
  cambiarPassword(
    @CurrentUser('id') usuarioId: number,
    @Body({ schema: cambiarPasswordSchema }) datos: CambiarPassword,
  ): Promise<void> {
    return this.auth.cambiarPassword(usuarioId, datos);
  }

  /** Deja la cookie de sesión; `codigoUsuario` es el id del perfil. */
  private async iniciarSesion(res: Response, codigoUsuario: string) {
    const token = await this.auth.firmarToken(codigoUsuario);
    res.cookie(
      COOKIE_SESION,
      token,
      opcionesCookieSesion(this.cookieSegura(res)),
    );
  }

  /** Cookie "solo HTTPS": en producción, o si el navegador llegó por HTTPS. */
  private cookieSegura(res: Response): boolean {
    return this.produccion || llegoPorHttps(res.req);
  }
}
