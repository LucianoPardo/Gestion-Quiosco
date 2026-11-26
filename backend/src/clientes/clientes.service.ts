import { Injectable, NotFoundException } from '@nestjs/common';
import { AuthorizationService } from '@nestjs/authorization';
import { PrismaService } from '../prisma/prisma.service.js';
import { Prisma } from '../generated/prisma/client.js';
import { diferencias, registrarAuditoria } from '../comun/auditoria.js';
import { formatearImporte } from '../comun/dinero.js';
import type { FiltroListado } from '../comun/esquemas.js';
import { ComercioPolicy } from '../comercios/comercio.policy.js';
import type { UsuarioAutenticado } from '../auth/usuario-autenticado.js';
import { saldoDeCliente, saldosDeClientes } from './saldos.js';
import type {
  ClienteRespuesta,
  CrearCliente,
  ModificarCliente,
} from './clientes.schemas.js';

/** Descripción del renglón con el que se registra la deuda de la libreta. */
export const DESCRIPCION_SALDO_INICIAL = 'Saldo inicial (deuda de la libreta)';

const CAMPOS_CLIENTE = {
  id: true,
  nombre: true,
  telefono: true,
  notas: true,
  activo: true,
  usuarioId: true,
  creadoEn: true,
} as const;

type FilaCliente = Prisma.ClienteGetPayload<{ select: typeof CAMPOS_CLIENTE }>;

function aRespuesta(
  fila: FilaCliente,
  saldo: Prisma.Decimal,
): ClienteRespuesta {
  return {
    id: fila.id,
    nombre: fila.nombre,
    telefono: fila.telefono,
    notas: fila.notas,
    activo: fila.activo,
    tieneCuenta: fila.usuarioId !== null,
    saldo: formatearImporte(saldo),
    creadoEn: fila.creadoEn,
  };
}

/**
 * Fichas de clientes de un comercio. Todas las consultas filtran por
 * comercioId: un cliente de otro comercio simplemente "no existe" (404).
 */
@Injectable()
export class ClientesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly authorization: AuthorizationService,
  ) {}

  async listar(
    comercioId: number,
    filtro: FiltroListado,
  ): Promise<ClienteRespuesta[]> {
    const filas = await this.prisma.cliente.findMany({
      where: {
        comercioId,
        ...(filtro.incluirInactivos ? {} : { activo: true }),
        // La intercalación de la base (utf8mb4_0900_ai_ci) ya ignora
        // mayúsculas y tildes: "maria" encuentra a "María".
        ...(filtro.buscar ? { nombre: { contains: filtro.buscar } } : {}),
      },
      orderBy: [{ nombre: 'asc' }, { id: 'asc' }],
      select: CAMPOS_CLIENTE,
    });
    const saldos = await saldosDeClientes(
      this.prisma,
      comercioId,
      filas.map((fila) => fila.id),
    );
    return filas.map((fila) => aRespuesta(fila, saldos.get(fila.id)!));
  }

  async obtener(
    comercioId: number,
    clienteId: number,
  ): Promise<ClienteRespuesta> {
    const fila = await this.buscar(this.prisma, comercioId, clienteId);
    const saldo = await saldoDeCliente(this.prisma, comercioId, clienteId);
    return aRespuesta(fila, saldo);
  }

  /**
   * Crea la ficha del cliente. Si trae saldo inicial (la deuda de la
   * libreta), se registra como una venta a crédito marcada como saldo
   * inicial, en la misma transacción. Cargar deuda es exclusivo del dueño.
   */
  async crear(
    comercioId: number,
    usuario: UsuarioAutenticado,
    datos: CrearCliente,
  ): Promise<ClienteRespuesta> {
    if (datos.saldoInicial) {
      // 403 si no es el dueño: cargar deuda se parece a autorizar crédito.
      await this.authorization.authorize(
        ComercioPolicy,
        'administrar',
        usuario,
        comercioId,
      );
    }

    return this.prisma.$transaction(async (tx) => {
      const fila = await tx.cliente.create({
        data: {
          comercioId,
          nombre: datos.nombre,
          telefono: datos.telefono,
          notas: datos.notas,
          creadoPorId: usuario.id,
        },
        select: CAMPOS_CLIENTE,
      });
      await registrarAuditoria(tx, {
        comercioId,
        usuarioId: usuario.id,
        accion: 'CLIENTE_CREADO',
        entidad: 'cliente',
        entidadId: fila.id,
        despues: {
          nombre: fila.nombre,
          telefono: fila.telefono,
          notas: fila.notas,
        },
      });

      if (!datos.saldoInicial) {
        return aRespuesta(fila, new Prisma.Decimal(0));
      }

      const venta = await tx.venta.create({
        data: {
          comercioId,
          clienteId: fila.id,
          tipo: 'CREDITO',
          esSaldoInicial: true,
          total: datos.saldoInicial,
          creadoPorId: usuario.id,
          items: {
            create: {
              descripcion: DESCRIPCION_SALDO_INICIAL,
              precioUnitario: datos.saldoInicial,
              cantidad: 1,
              subtotal: datos.saldoInicial,
            },
          },
        },
        select: { id: true },
      });
      await registrarAuditoria(tx, {
        comercioId,
        usuarioId: usuario.id,
        accion: 'SALDO_INICIAL_CARGADO',
        entidad: 'venta',
        entidadId: venta.id,
        despues: { clienteId: fila.id, total: datos.saldoInicial },
      });
      return aRespuesta(fila, new Prisma.Decimal(datos.saldoInicial));
    });
  }

  /** Modifica datos del cliente, o lo da de baja / reactiva. */
  modificar(
    comercioId: number,
    clienteId: number,
    usuarioId: number,
    datos: ModificarCliente,
  ): Promise<ClienteRespuesta> {
    return this.prisma.$transaction(async (tx) => {
      const fila = await this.buscar(tx, comercioId, clienteId);
      const cambios = diferencias(
        {
          nombre: fila.nombre,
          telefono: fila.telefono,
          notas: fila.notas,
          activo: fila.activo,
        },
        datos,
      );

      let resultado = fila;
      if (cambios) {
        resultado = await tx.cliente.update({
          where: { id: clienteId },
          data: cambios.despues,
          select: CAMPOS_CLIENTE,
        });
        await registrarAuditoria(tx, {
          comercioId,
          usuarioId,
          accion: 'CLIENTE_MODIFICADO',
          entidad: 'cliente',
          entidadId: clienteId,
          ...cambios,
        });
      }
      const saldo = await saldoDeCliente(tx, comercioId, clienteId);
      return aRespuesta(resultado, saldo);
    });
  }

  /** Busca un cliente DENTRO del comercio; si es de otro, responde 404. */
  private async buscar(
    db: Prisma.TransactionClient,
    comercioId: number,
    clienteId: number,
  ): Promise<FilaCliente> {
    const fila = await db.cliente.findFirst({
      where: { id: clienteId, comercioId },
      select: CAMPOS_CLIENTE,
    });
    if (!fila) {
      throw new NotFoundException('No existe ese cliente en este comercio');
    }
    return fila;
  }
}
