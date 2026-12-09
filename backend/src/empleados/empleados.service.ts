import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PasswordHasher } from '@nestjs/authentication';
import { PrismaService } from '../prisma/prisma.service.js';
import type { Prisma } from '../generated/prisma/client.js';
import { esViolacionUnica } from '../comun/errores-prisma.js';
import { bloquearUsuario } from '../comun/bloqueo-usuario.js';
import { TX_CON_BLOQUEO } from '../clientes/bloqueo-cliente.js';
import { cuentaDelCodigo, gastarCodigo } from '../clientes/codigo-personal.js';
import { diferencias, registrarAuditoria } from '../comun/auditoria.js';
import { columnasDePermisos, permisosDe } from '../comun/permisos.js';
import { CAMPOS_FOTO, rutaFoto } from '../fotos/ruta-foto.js';
import type {
  AgregarEmpleadoConCodigo,
  CrearEmpleado,
  EmpleadoRespuesta,
  ModificarEmpleado,
} from './empleados.schemas.js';
import { nuevoIdPublico } from '../comun/id-publico.js';

/**
 * 409 si esa cuenta ya es del comercio: el dueño, o un empleado (activo o
 * dado de baja, que se reactiva desde la lista).
 */
async function exigirQueNoTrabajeAca(
  tx: Prisma.TransactionClient,
  comercioId: number,
  cuenta: { id: number; nombre: string },
): Promise<void> {
  const membresia = await tx.miembroComercio.findFirst({
    where: { comercioId, usuarioId: cuenta.id },
    select: { rol: true, activo: true },
  });
  if (!membresia) return;
  if (membresia.rol === 'DUENO') {
    throw new ConflictException(
      `${cuenta.nombre} es el dueño de este comercio`,
    );
  }
  throw new ConflictException(
    membresia.activo
      ? `${cuenta.nombre} ya trabaja en este comercio`
      : `${cuenta.nombre} ya trabajó acá y está dado de baja: reactivalo desde la lista de empleados`,
  );
}

/** Columnas que se leen de una membresía para armar la respuesta. */
const CAMPOS_EMPLEADO = {
  id: true,
  idPublico: true,
  rol: true,
  activo: true,
  creadoEn: true,
  puedeVender: true,
  puedeCobrar: true,
  puedeAnular: true,
  puedeGestionarProductos: true,
  puedeGestionarClientes: true,
  usuario: {
    select: { idPublico: true, nombre: true, email: true, foto: CAMPOS_FOTO },
  },
} as const;

type FilaEmpleado = Prisma.MiembroComercioGetPayload<{
  select: typeof CAMPOS_EMPLEADO;
}>;

function aRespuesta(fila: FilaEmpleado): EmpleadoRespuesta {
  return {
    id: fila.idPublico,
    nombre: fila.usuario.nombre,
    email: fila.usuario.email,
    foto: rutaFoto(fila.usuario.idPublico, fila.usuario.foto),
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
          data: {
            idPublico: nuevoIdPublico(),
            email: datos.email,
            nombre: datos.nombre,
            passwordHash,
            // La eligió el dueño: el empleado la cambia al entrar.
            debeCambiarPassword: true,
          },
        });
        const fila = await tx.miembroComercio.create({
          data: {
            idPublico: nuevoIdPublico(),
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
          entidadId: fila.id,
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

  /**
   * Muestra de quién es un código personal, para confirmar que es la
   * persona correcta antes de agregarla (no gasta el código).
   */
  consultarCodigo(
    comercioId: number,
    codigo: string,
  ): Promise<{ nombre: string }> {
    return this.prisma.$transaction(async (tx) => {
      const cuenta = await cuentaDelCodigo(tx, codigo);
      await exigirQueNoTrabajeAca(tx, comercioId, cuenta);
      return { nombre: cuenta.nombre };
    });
  }

  /**
   * Agrega como empleado a alguien que ya tiene cuenta, con el código que
   * genera en "Mis compras". A diferencia de crear la cuenta, el dueño
   * nunca conoce su contraseña: la persona entra con la suya.
   */
  async agregarConCodigo(
    comercioId: number,
    duenoId: number,
    datos: AgregarEmpleadoConCodigo,
  ): Promise<EmpleadoRespuesta> {
    try {
      return await this.prisma.$transaction(async (tx) => {
        const cuenta = await cuentaDelCodigo(tx, datos.codigo);
        await exigirQueNoTrabajeAca(tx, comercioId, cuenta);
        await gastarCodigo(tx, cuenta.id, datos.codigo);
        const fila = await tx.miembroComercio.create({
          data: {
            idPublico: nuevoIdPublico(),
            usuarioId: cuenta.id,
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
          accion: 'EMPLEADO_AGREGADO_CON_CODIGO',
          entidad: 'miembro_comercio',
          entidadId: fila.id,
          despues: {
            nombre: empleado.nombre,
            email: empleado.email,
            ...empleado.permisos,
          },
        });
        return empleado;
      });
    } catch (error) {
      // Si dos lo agregan a la vez, la base rechaza la segunda membresía.
      if (esViolacionUnica(error)) {
        throw new ConflictException('Esa persona ya trabaja en este comercio');
      }
      throw error;
    }
  }

  /**
   * Le pone una contraseña nueva a un empleado que se olvidó la suya (el
   * dueño se la comunica). Solo si esa cuenta no se usa en otro comercio
   * (como cliente, por ejemplo): si no, un dueño podría quedarse con una
   * cuenta que también es de otro lado. En ese caso, el empleado la
   * cambia desde su propia cuenta.
   */
  async restablecerPassword(
    comercioId: number,
    empleadoId: number,
    duenoId: number,
    password: string,
  ): Promise<void> {
    const fila = await this.prisma.miembroComercio.findFirst({
      where: { id: empleadoId, comercioId, rol: 'EMPLEADO' },
      select: { usuarioId: true, usuario: { select: { nombre: true } } },
    });
    if (!fila) {
      throw new NotFoundException('No existe ese empleado en este comercio');
    }

    const passwordHash = await this.passwordHasher.hash(password);
    await this.prisma.$transaction(async (tx) => {
      // Con la cuenta bloqueada, nadie la puede unir a otro comercio entre
      // la revisión de abajo y el cambio de contraseña.
      await bloquearUsuario(tx, fila.usuarioId);
      const otroComercio = { not: comercioId };
      const membresias = await tx.miembroComercio.count({
        where: { usuarioId: fila.usuarioId, comercioId: otroComercio },
      });
      const fichas = await tx.cliente.count({
        where: { usuarioId: fila.usuarioId, comercioId: otroComercio },
      });
      if (membresias + fichas > 0) {
        throw new ConflictException(
          `La cuenta de ${fila.usuario.nombre} también se usa en otro comercio: tiene que cambiar su contraseña desde su propia cuenta.`,
        );
      }

      await tx.usuario.update({
        where: { id: fila.usuarioId },
        // La eligió el dueño: el empleado la cambia al entrar.
        data: { passwordHash, debeCambiarPassword: true },
      });
      await registrarAuditoria(tx, {
        comercioId,
        usuarioId: duenoId,
        accion: 'EMPLEADO_PASSWORD_RESTABLECIDA',
        entidad: 'miembro_comercio',
        entidadId: empleadoId,
      });
    }, TX_CON_BLOQUEO);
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
