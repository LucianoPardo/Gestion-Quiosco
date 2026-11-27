import { BadRequestException, Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';
import { AuthService, type PerfilUsuario } from '../auth/auth.service.js';
import { detectarTipoImagen } from './formato-imagen.js';
import { PESO_MAXIMO_FOTO } from './fotos.schemas.js';

/**
 * Fotos de perfil. Cada uno sube o quita la suya; para ver la de otro
 * tienen que compartir un comercio (ver `obtener`).
 */
@Injectable()
export class FotosService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auth: AuthService,
  ) {}

  /**
   * Guarda (o reemplaza) la foto del usuario y devuelve su perfil, que ya
   * trae la URL nueva. Se fija en los primeros bytes que de verdad sea un
   * JPG, PNG o WebP: no alcanza con que el archivo diga ".jpg".
   */
  async guardar(
    usuarioId: number,
    imagenBase64: string,
  ): Promise<PerfilUsuario> {
    const datos = new Uint8Array(Buffer.from(imagenBase64, 'base64'));
    const tipo = detectarTipoImagen(datos);
    if (!tipo) {
      throw new BadRequestException([
        'imagen: La foto tiene que ser una imagen JPG, PNG o WebP',
      ]);
    }
    if (datos.length > PESO_MAXIMO_FOTO) {
      throw new BadRequestException([
        'imagen: La foto pesa demasiado: tiene que ser de 60 KB o menos',
      ]);
    }
    await this.prisma.fotoUsuario.upsert({
      where: { usuarioId },
      create: { usuarioId, datos, tipo },
      update: { datos, tipo },
    });
    return this.auth.perfil(usuarioId);
  }

  /** Quita la foto del usuario (vuelve a las iniciales) y devuelve su perfil. */
  async quitar(usuarioId: number): Promise<PerfilUsuario> {
    await this.prisma.fotoUsuario.deleteMany({ where: { usuarioId } });
    return this.auth.perfil(usuarioId);
  }

  /**
   * La foto de un usuario, si quien la pide puede verla:
   *  - la propia, siempre;
   *  - si quien la pide trabaja (activo) en un comercio, las del dueño y
   *    los empleados de ese comercio y las de sus clientes que vincularon
   *    su cuenta.
   * Un cliente no ve las fotos de los empleados ni las de otros clientes.
   * Si no puede verla, devuelve null, igual que si no hubiera foto: así no
   * se puede averiguar nada de una cuenta ajena.
   */
  obtener(
    quienPide: number,
    usuarioId: number,
  ): Promise<{ datos: Uint8Array; tipo: string } | null> {
    // Un comercio activo donde quien pide trabaja.
    const dondeTrabaja = {
      activo: true,
      miembros: { some: { usuarioId: quienPide, activo: true } },
    };
    return this.prisma.fotoUsuario.findFirst({
      where: {
        usuarioId,
        ...(quienPide === usuarioId
          ? {}
          : {
              usuario: {
                OR: [
                  { membresias: { some: { comercio: dondeTrabaja } } },
                  { fichasCliente: { some: { comercio: dondeTrabaja } } },
                ],
              },
            }),
      },
      select: { datos: true, tipo: true },
    });
  }
}
