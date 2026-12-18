import {
  BadRequestException,
  ConflictException,
  Injectable,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { PasswordHasher } from '@nestjs/authentication';
import { PrismaService } from '../prisma/prisma.service.js';
import { nuevoIdPublico } from '../comun/id-publico.js';
import { esViolacionUnica } from '../comun/errores-prisma.js';
import { permisosDe, type MapaPermisos } from '../comun/permisos.js';
import type { RolMiembro } from '../generated/prisma/client.js';
import { CAMPOS_FOTO, rutaFoto } from '../fotos/ruta-foto.js';
import type {
  CambiarPassword,
  ModificarPerfil,
  Registro,
  RegistroCliente,
} from './auth.schemas.js';
import {
  CAMPOS_FUNCIONES,
  soloFunciones,
  type Funciones,
} from '../comercios/funciones.js';

export interface ComercioDelUsuario {
  /** El código del comercio (lo que va en las direcciones). */
  id: string;
  nombre: string;
  rol: RolMiembro;
  permisos: MapaPermisos;
  /** Qué funciones usa: la app muestra solo esas (ver funciones.ts). */
  funciones: Funciones;
}

export interface PerfilUsuario {
  /** El código del usuario (no el id de la base). */
  id: string;
  nombre: string;
  email: string;
  /**
   * La contraseña la eligió el dueño: hasta que elija la suya, la app solo
   * le muestra la pantalla para cambiarla.
   */
  debeCambiarPassword: boolean;
  /** URL de su foto de perfil, o null si no subió ninguna. */
  foto: string | null;
  /** Comercios donde trabaja (como dueño o empleado) y qué puede hacer en cada uno. */
  comercios: ComercioDelUsuario[];
  /** Comercios donde es cliente (vinculó su cuenta con su ficha). */
  cuentasCliente: CuentaClienteDelUsuario[];
}

export interface CuentaClienteDelUsuario {
  /** El código del comercio (lo que va en las direcciones). */
  comercioId: string;
  nombre: string;
}

@Injectable()
export class AuthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly passwordHasher: PasswordHasher,
    private readonly jwt: JwtService,
  ) {}

  /**
   * Registra a un dueño junto con su comercio, con las funciones que eligió
   * usar (si no contestó, las de siempre). Todo ocurre en una transacción:
   * si algo falla, no queda nada a medio crear.
   */
  async registrar(datos: Registro): Promise<PerfilUsuario> {
    const passwordHash = await this.passwordHasher.hash(datos.password);

    try {
      const usuarioId = await this.prisma.$transaction(async (tx) => {
        const usuario = await tx.usuario.create({
          data: {
            idPublico: nuevoIdPublico(),
            email: datos.email,
            nombre: datos.nombre,
            passwordHash,
          },
        });
        const comercio = await tx.comercio.create({
          data: {
            idPublico: nuevoIdPublico(),
            nombre: datos.nombreComercio,
            creadoPorId: usuario.id,
            ...datos.funciones,
          },
        });
        await tx.miembroComercio.create({
          data: {
            idPublico: nuevoIdPublico(),
            usuarioId: usuario.id,
            comercioId: comercio.id,
            rol: 'DUENO',
            creadoPorId: usuario.id,
          },
        });
        await tx.auditoria.create({
          data: {
            comercioId: comercio.id,
            usuarioId: usuario.id,
            accion: 'COMERCIO_REGISTRADO',
            entidad: 'comercio',
            entidadId: comercio.id,
            datosDespues: {
              nombre: comercio.nombre,
              dueno: usuario.email,
              ...soloFunciones(comercio),
            },
          },
        });
        return usuario.id;
      });
      return this.perfil(usuarioId);
    } catch (error) {
      if (esViolacionUnica(error)) {
        throw new ConflictException('Ya existe una cuenta con ese email');
      }
      throw error;
    }
  }

  /**
   * Registra a un cliente: crea solo la cuenta, sin ningún comercio. Los
   * comercios los suma después con POST /mi-cuenta/vincular.
   */
  async registrarCliente(datos: RegistroCliente): Promise<PerfilUsuario> {
    const passwordHash = await this.passwordHasher.hash(datos.password);
    try {
      const usuario = await this.prisma.usuario.create({
        data: {
          idPublico: nuevoIdPublico(),
          email: datos.email,
          nombre: datos.nombre,
          passwordHash,
        },
        select: { id: true },
      });
      return this.perfil(usuario.id);
    } catch (error) {
      if (esViolacionUnica(error)) {
        throw new ConflictException('Ya existe una cuenta con ese email');
      }
      throw error;
    }
  }

  /**
   * Devuelve el id del usuario si el email y la contraseña son correctos,
   * o null si no. Responde igual (y tarda lo mismo) si el email no existe
   * o si la contraseña es incorrecta, para no revelar qué emails están
   * registrados.
   */
  async verificarCredenciales(
    email: string,
    password: string,
  ): Promise<number | null> {
    const encontrado = await this.prisma.usuario.findUnique({
      where: { email },
      select: { id: true, passwordHash: true, activo: true },
    });

    // Sin usuario, verify() compara contra un hash ficticio: mismo tiempo.
    const valida = await this.passwordHasher.verify(
      password,
      encontrado?.passwordHash,
    );
    if (!valida || !encontrado || !encontrado.activo) return null;

    // Si en el futuro se aumenta el costo del hash, se actualiza acá.
    if (this.passwordHasher.needsRehash(encontrado.passwordHash)) {
      await this.prisma.usuario.update({
        where: { id: encontrado.id },
        data: { passwordHash: await this.passwordHasher.hash(password) },
      });
    }
    return encontrado.id;
  }

  /**
   * Cambia la contraseña del usuario con sesión, después de confirmar la
   * actual. (Las sesiones abiertas en otros dispositivos siguen hasta que
   * venzan: el token no guarda la contraseña.)
   */
  async cambiarPassword(
    usuarioId: number,
    datos: CambiarPassword,
  ): Promise<void> {
    const usuario = await this.prisma.usuario.findUniqueOrThrow({
      where: { id: usuarioId },
      select: { passwordHash: true },
    });
    const valida = await this.passwordHasher.verify(
      datos.actual,
      usuario.passwordHash,
    );
    if (!valida) {
      // Con el nombre del campo, como los errores de validación.
      throw new BadRequestException([
        'actual: La contraseña actual no es correcta',
      ]);
    }
    if (datos.nueva === datos.actual) {
      // Si la eligió el dueño, repetirla no la haría propia.
      throw new BadRequestException([
        'nueva: Elegí una contraseña distinta de la actual',
      ]);
    }
    await this.prisma.usuario.update({
      where: { id: usuarioId },
      data: {
        passwordHash: await this.passwordHasher.hash(datos.nueva),
        // Ya es suya: deja de estar obligado a cambiarla.
        debeCambiarPassword: false,
      },
    });
  }

  /** Cambia el nombre del usuario con sesión y devuelve su perfil. */
  async modificarPerfil(
    usuarioId: number,
    datos: ModificarPerfil,
  ): Promise<PerfilUsuario> {
    await this.prisma.usuario.update({
      where: { id: usuarioId },
      data: { nombre: datos.nombre },
    });
    return this.perfil(usuarioId);
  }

  /**
   * Firma el token de sesión. Solo guarda el código del usuario: el resto se
   * lee de la base. El código y no el id porque el token se puede leer
   * (está firmado, no cifrado) y el id es un contador.
   */
  firmarToken(codigoUsuario: string): Promise<string> {
    return this.jwt.signAsync({ sub: codigoUsuario });
  }

  async perfil(usuarioId: number): Promise<PerfilUsuario> {
    const usuario = await this.prisma.usuario.findUniqueOrThrow({
      where: { id: usuarioId },
      select: {
        idPublico: true,
        nombre: true,
        email: true,
        debeCambiarPassword: true,
        foto: CAMPOS_FOTO,
        membresias: {
          where: { activo: true, comercio: { activo: true } },
          orderBy: { comercioId: 'asc' },
          select: {
            rol: true,
            puedeVender: true,
            puedeCobrar: true,
            puedeAnular: true,
            puedeGestionarProductos: true,
            puedeGestionarClientes: true,
            comercio: {
              select: { idPublico: true, nombre: true, ...CAMPOS_FUNCIONES },
            },
          },
        },
        fichasCliente: {
          where: { comercio: { activo: true } },
          orderBy: { comercioId: 'asc' },
          select: {
            comercio: { select: { idPublico: true, nombre: true } },
          },
        },
      },
    });

    return {
      id: usuario.idPublico,
      nombre: usuario.nombre,
      email: usuario.email,
      debeCambiarPassword: usuario.debeCambiarPassword,
      foto: rutaFoto(usuario.idPublico, usuario.foto),
      comercios: usuario.membresias.map((m) => {
        const { idPublico, nombre, ...funciones } = m.comercio;
        return {
          id: idPublico,
          nombre,
          rol: m.rol,
          permisos: permisosDe(m),
          funciones,
        };
      }),
      cuentasCliente: usuario.fichasCliente.map((f) => ({
        comercioId: f.comercio.idPublico,
        nombre: f.comercio.nombre,
      })),
    };
  }
}
