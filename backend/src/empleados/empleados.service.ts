import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PasswordHasher } from '@nestjs/authentication';
import { PrismaService } from '../prisma/prisma.service.js';
import type { Prisma } from '../generated/prisma/client.js';
import { esViolacionUnica } from '../comun/errores-prisma.js';
import { diferencias, registrarAuditoria } from '../comun/auditoria.js';
import { columnasDePermisos, permisosDe } from '../comun/permisos.js';
import type {
  CrearEmpleado,
  EmpleadoRespuesta,
  ModificarEmpleado,
} from './empleados.schemas.js';

/** Columnas que se leen de una membresía para armar la respuesta. */
const CAMPOS_EMPLEADO = {
  id: true,
  usuarioId: true,
  rol: true,
  activo: true,
  creadoEn: true,
  puedeVender: true,
  puedeCobrar: true,
  puedeAnular: true,
  puedeGestionarProductos: true,
  puedeGestionarClientes: true,
  usuario: { select: { nombre: true, email: true } },
} as const;

type FilaEmpleado = Prisma.MiembroComercioGetPayload<{
  select: typeof CAMPOS_EMPLEADO;
}>;

function aRespuesta(fila: FilaEmpleado): EmpleadoRespuesta {
  return {
    id: fila.id,
    usuarioId: fila.usuarioId,
    nombre: fila.usuario.nombre,
    email: fila.usuario.email,
    activo: fila.activo,
    permisos: permisosDe(fila),
    creadoEn: fila.creadoEn,
  };
}

/**
 * Empleados de un comercio. Todo esto lo hace solo el dueño (el permiso
 * se verifica en la ruta). Los empleados nunca se borran: se dan de baja
 * con activo = false y conservan su historial.
 */
@Injectable()
export class EmpleadosService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly passwordHasher: PasswordHasher,
  ) {}

  async listar(comercioId: number): Promise<EmpleadoRespuesta[]> {
    const filas = await this.prisma.miembroComercio.findMany({
      where: { comercioId, rol: 'EMPLEADO' },
      orderBy: { usuario: { nombre: 'asc' } },
      select: CAMPOS_EMPLEADO,
    });
    return filas.map(aRespuesta);
  }

  /**
   * Crea la cuenta del empleado y lo suma al comercio. El email no puede
   * estar registrado (decisión del MVP: vincular cuentas existentes queda
   * para una versión futura).
   */
  async crear(
    comercioId: number,
    duenoId: number,
    datos: CrearEmpleado,
  ): Promise<EmpleadoRespuesta> {
    const passwordHash = await this.passwordHasher.hash(datos.password);

    try {
      return await this.prisma.$transaction(async (tx) => {
        const usuario = await tx.usuario.create({
          data: { email: datos.email, nombre: datos.nombre, passwordHash },
        });
        const fila = await tx.miembroComercio.create({
          data: {
            usuarioId: usuario.id,
            comercioId,
            rol: 'EMPLEADO',
            ...columnasDePermisos(datos.permisos),
            creadoPorId: duenoId,
          },
          select: CAMPOS_EMPLEADO,
        });
        const empleado = aRespuesta(fila);
        await registrarAuditoria(tx, {
          comercioId,
          usuarioId: duenoId,
          accion: 'EMPLEADO_CREADO',
          entidad: 'miembro_comercio',
          entidadId: empleado.id,
          // Nunca se guarda la contraseña, ni siquiera en la auditoría.
          despues: {
            nombre: empleado.nombre,
            email: empleado.email,
            ...empleado.permisos,
          },
        });
        return empleado;
      });
    } catch (error) {
      if (esViolacionUnica(error)) {
        throw new ConflictException('Ya existe una cuenta con ese email');
      }
      throw error;
    }
  }

  /** Cambia permisos, da de baja o reactiva a un empleado. */
  modificar(
    comercioId: number,
    empleadoId: number,
    duenoId: number,
    datos: ModificarEmpleado,
  ): Promise<EmpleadoRespuesta> {
    return this.prisma.$transaction(async (tx) => {
      // Solo membresías de EMPLEADO de este comercio: el dueño no se
      // modifica desde acá, y un id de otro comercio "no existe".
      const fila = await tx.miembroComercio.findFirst({
        where: { id: empleadoId, comercioId, rol: 'EMPLEADO' },
        select: CAMPOS_EMPLEADO,
      });
      if (!fila) {
        throw new NotFoundException('No existe ese empleado en este comercio');
      }

      const cambios = diferencias(
        { activo: fila.activo, ...permisosDe(fila) },
        { activo: datos.activo, ...datos.permisos },
      );
      if (!cambios) return aRespuesta(fila);

      const { activo, ...permisos } = cambios.despues;
      const actualizada = await tx.miembroComercio.update({
        where: { id: empleadoId },
        data: { activo, ...columnasDePermisos(permisos) },
        select: CAMPOS_EMPLEADO,
      });
      await registrarAuditoria(tx, {
        comercioId,
        usuarioId: duenoId,
        accion: 'EMPLEADO_MODIFICADO',
        entidad: 'miembro_comercio',
        entidadId: empleadoId,
        ...cambios,
      });
      return aRespuesta(actualizada);
    });
  }
}
