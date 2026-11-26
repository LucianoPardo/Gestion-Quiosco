import { Policy } from '@nestjs/authorization';
import { PrismaService } from '../prisma/prisma.service.js';
import { permisosDe, type Permiso } from '../comun/permisos.js';
import type { UsuarioAutenticado } from '../auth/usuario-autenticado.js';

/**
 * Política de permisos dentro de un comercio: responde preguntas del tipo
 * "¿este usuario puede gestionar clientes en el comercio 3?".
 *
 * Cada ruta declara qué pregunta hacer con @PermisoComercio('...'). Si una
 * ruta no declara ninguna, @nestjs/authorization la bloquea (seguro por
 * defecto: olvidarse de proteger una ruta la cierra en vez de abrirla).
 *
 * La membresía se lee de la base en cada pedido: si el dueño le quita un
 * permiso a un empleado o lo da de baja, el cambio corre al instante.
 *
 * Un usuario que no es miembro activo del comercio recibe "no" a todo:
 * así un comercio nunca ve datos de otro (regla 3).
 */
@Policy()
export class ComercioPolicy {
  constructor(private readonly prisma: PrismaService) {}

  /** Consultar datos del comercio: cualquier miembro activo. */
  async ver(
    usuario: UsuarioAutenticado | null,
    comercioId: number,
  ): Promise<boolean> {
    return (await this.membresia(usuario, comercioId)) !== null;
  }

  /**
   * Acciones exclusivas del dueño (regla 4 y 10): datos del comercio,
   * empleados y sus permisos, condiciones de crédito y saldos iniciales.
   */
  async administrar(
    usuario: UsuarioAutenticado | null,
    comercioId: number,
  ): Promise<boolean> {
    return (await this.membresia(usuario, comercioId))?.rol === 'DUENO';
  }

  // Permisos que el dueño puede delegar en cada empleado.

  vender(usuario: UsuarioAutenticado | null, comercioId: number) {
    return this.tienePermiso(usuario, comercioId, 'vender');
  }

  cobrar(usuario: UsuarioAutenticado | null, comercioId: number) {
    return this.tienePermiso(usuario, comercioId, 'cobrar');
  }

  anular(usuario: UsuarioAutenticado | null, comercioId: number) {
    return this.tienePermiso(usuario, comercioId, 'anular');
  }

  /** Corregir una venta es anularla y registrar otra: hacen falta los dos. */
  async corregir(
    usuario: UsuarioAutenticado | null,
    comercioId: number,
  ): Promise<boolean> {
    const membresia = await this.membresia(usuario, comercioId);
    if (membresia === null) return false;
    const permisos = permisosDe(membresia);
    return permisos.vender && permisos.anular;
  }

  gestionarProductos(usuario: UsuarioAutenticado | null, comercioId: number) {
    return this.tienePermiso(usuario, comercioId, 'gestionarProductos');
  }

  gestionarClientes(usuario: UsuarioAutenticado | null, comercioId: number) {
    return this.tienePermiso(usuario, comercioId, 'gestionarClientes');
  }

  private async tienePermiso(
    usuario: UsuarioAutenticado | null,
    comercioId: number,
    permiso: Permiso,
  ): Promise<boolean> {
    const membresia = await this.membresia(usuario, comercioId);
    return membresia !== null && permisosDe(membresia)[permiso];
  }

  /** Membresía activa del usuario en un comercio activo, o null. */
  private async membresia(
    usuario: UsuarioAutenticado | null,
    comercioId: number,
  ) {
    if (usuario === null) return null;
    return this.prisma.miembroComercio.findFirst({
      where: {
        usuarioId: usuario.id,
        comercioId,
        activo: true,
        comercio: { activo: true },
      },
      select: {
        rol: true,
        puedeVender: true,
        puedeCobrar: true,
        puedeAnular: true,
        puedeGestionarProductos: true,
        puedeGestionarClientes: true,
      },
    });
  }
}
