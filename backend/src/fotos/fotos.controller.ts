import {
  Body,
  Controller,
  Delete,
  Get,
  Header,
  NotFoundException,
  Param,
  Put,
  StreamableFile,
} from '@nestjs/common';
import { CurrentUser } from '@nestjs/authentication';
import { Can } from '@nestjs/authorization';
import { Throttle } from '@nestjs/throttler';
import {
  ApiCookieAuth,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiParam,
  ApiTags,
} from '@nestjs/swagger';
import type { PerfilUsuario } from '../auth/auth.service.js';
import { COOKIE_SESION } from '../auth/sesion.constants.js';
import { idPublicoSchema } from '../comun/id-publico.js';
import { subirFotoSchema, type SubirFoto } from './fotos.schemas.js';
import { FotosService } from './fotos.service.js';

/**
 * Fotos de perfil. Cualquier usuario con sesión puede usar estas rutas
 * (@Can.Anyone): subir o quitar solo cambia la foto propia, y el servicio
 * decide qué fotos ajenas puede ver cada uno.
 */
@ApiTags('Fotos de perfil')
@ApiCookieAuth(COOKIE_SESION)
@Controller()
export class FotosController {
  constructor(private readonly fotos: FotosService) {}

  @ApiOperation({
    summary: 'Subir o cambiar mi foto',
    description:
      'La foto llega ya recortada por el navegador (256x256), en base64. Se acepta JPG, PNG o WebP de hasta 60 KB. Devuelve el perfil con la URL nueva de la foto.',
  })
  @Can.Anyone()
  @Put('auth/yo/foto')
  subir(
    @CurrentUser('id') usuarioId: number,
    @Body({ schema: subirFotoSchema }) datos: SubirFoto,
  ): Promise<PerfilUsuario> {
    return this.fotos.guardar(usuarioId, datos.imagen);
  }

  @ApiOperation({
    summary: 'Quitar mi foto',
    description: 'Vuelve a mostrar las iniciales. Devuelve el perfil.',
  })
  @Can.Anyone()
  @Delete('auth/yo/foto')
  quitar(@CurrentUser('id') usuarioId: number): Promise<PerfilUsuario> {
    return this.fotos.quitar(usuarioId);
  }

  @ApiOperation({
    summary: 'Ver la foto de un usuario',
    description:
      'La propia, o la de alguien con quien se comparte un comercio: el dueño y los empleados se ven entre ellos y ven a los clientes que vincularon su cuenta. Un cliente solo ve la suya. Las URLs llegan en los datos (campo "foto") y llevan ?v= con la versión, así el navegador guarda cada foto.',
  })
  @ApiOkResponse({ description: 'La imagen (JPG, PNG o WebP)' })
  @ApiNotFoundResponse({
    description: 'No tiene foto, o no corresponde que la veas',
  })
  @ApiParam({
    name: 'usuarioId',
    description: 'Código del usuario (12 letras y números).',
    schema: { type: 'string', example: '7f3a9c2e41b8' },
  })
  @Can.Anyone()
  // Una lista con muchos clientes pide muchas fotos juntas: límite propio,
  // más alto que el general.
  @Throttle({ default: { limit: 1000, ttl: 60_000 } })
  // La URL cambia con cada foto nueva (?v=...): cada versión se puede
  // guardar en el navegador sin volver a pedirla. "private": solo en el
  // navegador de quien la pidió, nunca en un caché compartido.
  @Header('Cache-Control', 'private, max-age=31536000, immutable')
  @Get('usuarios/:usuarioId/foto')
  async ver(
    @CurrentUser('id') quienPide: number,
    @Param('usuarioId', { schema: idPublicoSchema }) codigoUsuario: string,
  ): Promise<StreamableFile> {
    const foto = await this.fotos.obtener(quienPide, codigoUsuario);
    if (!foto) throw new NotFoundException('No hay foto');
    return new StreamableFile(foto.datos, {
      type: foto.tipo,
      length: foto.datos.length,
    });
  }
}
