import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { AuthorizationService } from '@nestjs/authorization';
import { PrismaService } from '../prisma/prisma.service.js';
import { nuevoIdPublico } from '../comun/id-publico.js';
import { Prisma } from '../generated/prisma/client.js';
import { diferencias, registrarAuditoria } from '../comun/auditoria.js';
import { formatearImporte, importeEnPesos } from '../comun/dinero.js';
import { esViolacionUnica } from '../comun/errores-prisma.js';
import { esPorPeso, seMidenIgual } from '../comun/medida.js';
import type { FiltroListado } from '../comun/esquemas.js';
import { ComercioPolicy } from '../comercios/comercio.policy.js';
import type { UsuarioAutenticado } from '../auth/usuario-autenticado.js';
import { marcarVentaAnulada } from '../ventas/anular-venta.js';
import { CAMPOS_FOTO, rutaFoto } from '../fotos/ruta-foto.js';
import { bloquearCliente, TX_CON_BLOQUEO } from './bloqueo-cliente.js';
import { generarCodigo, mostrarCodigo } from './codigo-vinculacion.js';
import {
  cuentaDelCodigo,
  exigirQueNoSeaCliente,
  gastarCodigo,
} from './codigo-personal.js';
import { idDeClientePorCodigo } from './codigo-cliente.js';
import { saldoDeCliente, saldosDeClientes } from './saldos.js';
import {
  aNumeroParaEnlace,
  aNumeroWhatsapp,
  MENSAJE_TELEFONO_INCOMPLETO,
} from '../whatsapp/telefono-whatsapp.js';
import type {
  AgregarConCodigo,
  ClienteRespuesta,
  CodigoVinculacionRespuesta,
  CrearCliente,
  CuentaPorCodigo,
  FijarSaldoInicial,
  ModificarCliente,
  ProductoFrecuente,
} from './clientes.schemas.js';
import { APAGADA, exigirFuncion } from '../comercios/funciones.js';

/** Cuántos productos frecuentes se muestran de cada cliente. */
const MAXIMO_FRECUENTES = 5;

function suma(numeros: number[]): number {
  return numeros.reduce((total, numero) => total + numero, 0);
}

/** Descripción del renglón con el que se registra la deuda de la libreta. */
export const DESCRIPCION_SALDO_INICIAL = 'Saldo inicial (deuda de la libreta)';

const CAMPOS_CLIENTE = {
  id: true,
  idPublico: true,
  nombre: true,
  telefono: true,
  direccion: true,
  notas: true,
  activo: true,
  aceptaWhatsapp: true,
  usuarioId: true,
  creadoEn: true,
  usuario: { select: { idPublico: true, foto: CAMPOS_FOTO } },
} as const;

type FilaCliente = Prisma.ClienteGetPayload<{ select: typeof CAMPOS_CLIENTE }>;

/**
 * Para aceptar avisos por WhatsApp hace falta un teléfono al que se pueda
 * mandar: con el código de área. El error va al campo del teléfono.
 */
function exigirTelefonoParaWhatsapp(
  aceptaWhatsapp: boolean,
  telefono: string | null | undefined,
): void {
  if (aceptaWhatsapp && aNumeroWhatsapp(telefono) === null) {
    throw new BadRequestException(`telefono: ${MENSAJE_TELEFONO_INCOMPLETO}`);
  }
}

function aRespuesta(
  fila: FilaCliente,
  saldo: Prisma.Decimal,
): ClienteRespuesta {
  return {
    id: fila.idPublico,
    nombre: fila.nombre,
    telefono: fila.telefono,
    direccion: fila.direccion,
    notas: fila.notas,
    activo: fila.activo,
    aceptaWhatsapp: fila.aceptaWhatsapp,
    whatsapp: aNumeroParaEnlace(fila.telefono),
    tieneCuenta: fila.usuarioId !== null,
    foto: rutaFoto(fila.usuario?.idPublico, fila.usuario?.foto),
    saldo: formatearImporte(saldo),
    creadoEn: fila.creadoEn,
  };
}

/**
 * Registra la deuda de la libreta como una venta a crédito marcada como
 * saldo inicial, con un solo renglón. No pasa por las reglas de crédito:
 * no es una venta nueva, es deuda que ya existía.
 */
function crearSaldoInicial(
  tx: Prisma.TransactionClient,
  datos: {
    comercioId: number;
    clienteId: number;
    usuarioId: number;
    monto: string;
    reemplazaAVentaId: number | null;
    /**
     * Fecha del movimiento. La deuda de la libreta es de ANTES de usar la
     * app: al corregirla se conserva la fecha de la original (o la del alta
     * del cliente), así sigue siendo lo primero de su cuenta corriente.
     */
    creadoEn?: Date;
  },
): Promise<{ id: number }> {
  return tx.venta.create({
    data: {
      idPublico: nuevoIdPublico(),
      comercioId: datos.comercioId,
      clienteId: datos.clienteId,
      tipo: 'CREDITO',
      esSaldoInicial: true,
      total: datos.monto,
      creadoPorId: datos.usuarioId,
      reemplazaAVentaId: datos.reemplazaAVentaId,
      creadoEn: datos.creadoEn,
      items: {
        create: {
          descripcion: DESCRIPCION_SALDO_INICIAL,
          precioUnitario: datos.monto,
          cantidad: 1,
          subtotal: datos.monto,
        },
      },
    },
    select: { id: true },
  });
}

/**
 * Carga la deuda de la libreta de un cliente recién agregado y lo deja
 * registrado en la auditoría.
 */
async function cargarDeudaDeLaLibreta(
  tx: Prisma.TransactionClient,
  datos: {
    comercioId: number;
    clienteId: number;
    usuarioId: number;
    monto: string;
  },
): Promise<void> {
  const venta = await crearSaldoInicial(tx, {
    ...datos,
    reemplazaAVentaId: null,
  });
  await registrarAuditoria(tx, {
    comercioId: datos.comercioId,
    usuarioId: datos.usuarioId,
    accion: 'SALDO_INICIAL_CARGADO',
    entidad: 'venta',
    entidadId: venta.id,
    despues: { clienteId: datos.clienteId, total: datos.monto },
  });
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
    exigirTelefonoParaWhatsapp(datos.aceptaWhatsapp ?? false, datos.telefono);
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
      // La deuda de la libreta es fiado: con el fiado apagado, no se carga.
      if (datos.saldoInicial) {
        await exigirFuncion(tx, comercioId, 'usaFiado', APAGADA.fiado);
      }
      const fila = await tx.cliente.create({
        data: {
          idPublico: nuevoIdPublico(),
          comercioId,
          nombre: datos.nombre,
          telefono: datos.telefono,
          direccion: datos.direccion,
          notas: datos.notas,
          aceptaWhatsapp: datos.aceptaWhatsapp ?? false,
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
          direccion: fila.direccion,
          notas: fila.notas,
          aceptaWhatsapp: fila.aceptaWhatsapp,
        },
      });

      if (!datos.saldoInicial) {
        return aRespuesta(fila, new Prisma.Decimal(0));
      }
      await cargarDeudaDeLaLibreta(tx, {
        comercioId,
        clienteId: fila.id,
        usuarioId: usuario.id,
        monto: datos.saldoInicial,
      });
      return aRespuesta(fila, new Prisma.Decimal(datos.saldoInicial));
    });
  }

  /**
   * De quién es el código que el cliente le pasó al comercio, para
   * confirmar que es la persona correcta antes de agregarla. No gasta el
   * código.
   */
  async consultarCodigo(
    comercioId: number,
    codigo: string,
  ): Promise<CuentaPorCodigo> {
    const cuenta = await cuentaDelCodigo(this.prisma, codigo);
    await exigirQueNoSeaCliente(this.prisma, comercioId, cuenta);
    return { nombre: cuenta.nombre };
  }

  /**
   * Agrega como cliente a alguien que ya tiene cuenta, con el código que
   * generó en su panel. Dos casos:
   *  - Es nuevo en el comercio: se crea su ficha con el nombre de su
   *    cuenta, ya vinculada. Si traía deuda de la libreta, se carga ahí
   *    mismo (solo el dueño, como al crear un cliente).
   *  - Ya lo tenían anotado (clienteId): su cuenta se une a esa ficha, que
   *    conserva lo que debe, sus compras, sus pagos y su crédito.
   * El código se gasta: sirve una sola vez.
   */
  async agregarConCodigo(
    comercioId: number,
    usuario: UsuarioAutenticado,
    datos: AgregarConCodigo,
  ): Promise<ClienteRespuesta> {
    if (datos.saldoInicial) {
      await this.authorization.authorize(
        ComercioPolicy,
        'administrar',
        usuario,
        comercioId,
      );
    }

    try {
      return await this.prisma.$transaction(async (tx) => {
        if (datos.saldoInicial) {
          await exigirFuncion(tx, comercioId, 'usaFiado', APAGADA.fiado);
        }
        const cuenta = await cuentaDelCodigo(tx, datos.codigo);
        await exigirQueNoSeaCliente(tx, comercioId, cuenta);

        if (datos.clienteId) {
          const ficha = await this.buscar(
            tx,
            comercioId,
            await idDeClientePorCodigo(tx, comercioId, datos.clienteId),
          );
          if (ficha.usuarioId !== null) {
            throw new ConflictException(
              'Esa ficha ya está unida a otra cuenta. Elegí otra, o agregalo como cliente nuevo.',
            );
          }
          await gastarCodigo(tx, cuenta.id, datos.codigo);
          const fila = await tx.cliente.update({
            where: { id: ficha.id },
            // Si tenía un código de vinculación pendiente, ya no hace falta.
            data: { usuarioId: cuenta.id, codigoVinculacion: null },
            select: CAMPOS_CLIENTE,
          });
          await registrarAuditoria(tx, {
            comercioId,
            usuarioId: usuario.id,
            accion: 'CLIENTE_VINCULADO',
            entidad: 'cliente',
            entidadId: fila.id,
            despues: { cuenta: cuenta.nombre, conCodigoDelCliente: true },
          });
          return aRespuesta(
            fila,
            await saldoDeCliente(tx, comercioId, fila.id),
          );
        }

        await gastarCodigo(tx, cuenta.id, datos.codigo);
        const fila = await tx.cliente.create({
          data: {
            idPublico: nuevoIdPublico(),
            comercioId,
            nombre: cuenta.nombre,
            usuarioId: cuenta.id,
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
          despues: { nombre: fila.nombre, conCodigoDelCliente: true },
        });
        if (!datos.saldoInicial) {
          return aRespuesta(fila, new Prisma.Decimal(0));
        }
        await cargarDeudaDeLaLibreta(tx, {
          comercioId,
          clienteId: fila.id,
          usuarioId: usuario.id,
          monto: datos.saldoInicial,
        });
        return aRespuesta(fila, new Prisma.Decimal(datos.saldoInicial));
      });
    } catch (error) {
      // Dos personas lo agregaron a la vez: la segunda choca con "una
      // ficha por cuenta en cada comercio".
      if (esViolacionUnica(error)) {
        throw new ConflictException(
          'Esa persona ya es cliente de este comercio',
        );
      }
      throw error;
    }
  }

  /**
   * Corrige la deuda de la libreta (o la carga, si al crear el cliente no
   * se cargó). Solo el dueño. El saldo inicial anterior queda ANULADO y
   * enlazado con el nuevo, que conserva su fecha (o toma la del alta del
   * cliente): así la cuenta corriente sigue empezando por la libreta. No
   * puede quedar por debajo de lo que el cliente ya pagó (no se admite
   * saldo a favor).
   */
  fijarSaldoInicial(
    comercioId: number,
    clienteId: number,
    usuarioId: number,
    datos: FijarSaldoInicial,
  ): Promise<ClienteRespuesta> {
    return this.prisma.$transaction(async (tx) => {
      await exigirFuncion(tx, comercioId, 'usaFiado', APAGADA.fiado);
      await bloquearCliente(tx, comercioId, clienteId);
      const fila = await this.buscar(tx, comercioId, clienteId);
      const actual = await tx.venta.findFirst({
        where: {
          comercioId,
          clienteId,
          esSaldoInicial: true,
          estado: 'ACTIVA',
        },
        orderBy: { id: 'desc' },
        select: { id: true, total: true, creadoEn: true },
      });
      if (actual?.total.equals(datos.monto)) {
        return aRespuesta(
          fila,
          await saldoDeCliente(tx, comercioId, clienteId),
        );
      }

      if (actual) {
        await marcarVentaAnulada(tx, actual.id, usuarioId, datos.motivo);
      }
      const venta = await crearSaldoInicial(tx, {
        comercioId,
        clienteId,
        usuarioId,
        monto: datos.monto,
        reemplazaAVentaId: actual?.id ?? null,
        creadoEn: actual?.creadoEn ?? fila.creadoEn,
      });
      const saldo = await saldoDeCliente(tx, comercioId, clienteId);
      if (saldo.isNegative()) {
        throw new ConflictException(
          `Con este saldo inicial, ${fila.nombre} quedaría con ${importeEnPesos(saldo.negated())} a favor, porque ya pagó más que eso. Primero anulá pagos por al menos esa cifra.`,
        );
      }

      await registrarAuditoria(tx, {
        comercioId,
        usuarioId,
        accion: actual ? 'SALDO_INICIAL_CORREGIDO' : 'SALDO_INICIAL_CARGADO',
        entidad: 'venta',
        entidadId: venta.id,
        antes: actual
          ? { ventaId: actual.id, total: formatearImporte(actual.total) }
          : undefined,
        despues: { clienteId, total: datos.monto, motivo: datos.motivo },
      });
      return aRespuesta(fila, saldo);
    }, TX_CON_BLOQUEO);
  }

  /**
   * Genera el código con el que el cliente vincula su cuenta (para ver su
   * panel). Generar uno nuevo invalida el anterior. Si la ficha ya está
   * vinculada a una cuenta, no se genera.
   */
  async generarCodigoVinculacion(
    comercioId: number,
    clienteId: number,
    usuarioId: number,
  ): Promise<CodigoVinculacionRespuesta> {
    await this.buscar(this.prisma, comercioId, clienteId);

    // El código es único en toda la base: si por casualidad sale uno que
    // ya existe, se prueba con otro.
    for (let intento = 0; intento < 5; intento++) {
      const codigo = generarCodigo();
      try {
        await this.prisma.$transaction(async (tx) => {
          const { count } = await tx.cliente.updateMany({
            where: { id: clienteId, comercioId, usuarioId: null },
            data: { codigoVinculacion: codigo },
          });
          if (count === 0) {
            throw new ConflictException(
              'Este cliente ya vinculó su cuenta: no necesita un código',
            );
          }
          // El código no se guarda en la auditoría: es como una contraseña.
          await registrarAuditoria(tx, {
            comercioId,
            usuarioId,
            accion: 'CODIGO_VINCULACION_GENERADO',
            entidad: 'cliente',
            entidadId: clienteId,
          });
        });
        return { codigo: mostrarCodigo(codigo) };
      } catch (error) {
        if (!esViolacionUnica(error)) throw error;
      }
    }
    throw new Error('No se pudo generar un código de vinculación único');
  }

  /**
   * Separa la cuenta de la persona de esta ficha (solo el dueño): por si
   * se unió a la ficha equivocada. Esa cuenta deja de ver esta ficha; la
   * ficha conserva su deuda y sus compras. Después se le puede dar un
   * código para unirla de nuevo, a esta o a otra ficha.
   */
  desvincularCuenta(
    comercioId: number,
    clienteId: number,
    usuarioId: number,
  ): Promise<ClienteRespuesta> {
    return this.prisma.$transaction(async (tx) => {
      const ficha = await this.buscar(tx, comercioId, clienteId);
      if (ficha.usuarioId === null) {
        throw new ConflictException('Esta ficha no tiene una cuenta unida');
      }
      // Con la condición, si dos personas lo hacen a la vez, la segunda
      // recibe el mismo aviso.
      const { count } = await tx.cliente.updateMany({
        where: { id: clienteId, comercioId, usuarioId: ficha.usuarioId },
        data: { usuarioId: null, codigoVinculacion: null },
      });
      if (count === 0) {
        throw new ConflictException('Esta ficha no tiene una cuenta unida');
      }
      await registrarAuditoria(tx, {
        comercioId,
        usuarioId,
        accion: 'CLIENTE_DESVINCULADO',
        entidad: 'cliente',
        entidadId: clienteId,
        antes: { usuarioId: ficha.usuarioId },
        despues: { usuarioId: null },
      });
      const fila = await this.buscar(tx, comercioId, clienteId);
      return aRespuesta(fila, await saldoDeCliente(tx, comercioId, clienteId));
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
          direccion: fila.direccion,
          notas: fila.notas,
          activo: fila.activo,
          aceptaWhatsapp: fila.aceptaWhatsapp,
        },
        datos,
      );
      // Con los datos como van a quedar: si se borra el teléfono, también
      // hay que desmarcar los avisos.
      exigirTelefonoParaWhatsapp(
        datos.aceptaWhatsapp ?? fila.aceptaWhatsapp,
        datos.telefono !== undefined ? datos.telefono : fila.telefono,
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

  /**
   * "Lista personal de compras": los productos que el cliente compra más
   * seguido, calculados de sus compras activas. Sirven para cargarle una
   * venta con un toque. Solo productos que siguen a la venta.
   */
  async frecuentes(
    comercioId: number,
    clienteId: number,
  ): Promise<ProductoFrecuente[]> {
    await this.buscar(this.prisma, comercioId, clienteId);
    const grupos = await this.prisma.ventaItem.groupBy({
      by: ['productoId', 'medida'],
      where: {
        productoId: { not: null },
        venta: { comercioId, clienteId, estado: 'ACTIVA' },
      },
      _sum: { cantidad: true },
      _count: true,
    });
    const productos = await this.prisma.producto.findMany({
      where: {
        id: { in: grupos.flatMap((g) => g.productoId ?? []) },
        comercioId,
        activo: true,
      },
      select: {
        id: true,
        idPublico: true,
        nombre: true,
        medida: true,
        precio: true,
      },
    });

    return (
      productos
        .map((producto) => {
          // Solo lo que se puede sumar con cómo se vende hoy: si antes iba
          // por unidad y ahora por peso, lo de antes no cuenta.
          const suyos = grupos.filter(
            (g) =>
              g.productoId === producto.id &&
              seMidenIgual(g.medida, producto.medida),
          );
          const cantidad = suma(suyos.map((g) => g._sum.cantidad ?? 0));
          return {
            producto,
            cantidad,
            // De lo que va por peso, cada vez que se pesó cuenta como una:
            // 740 gramos de pan no son más que 12 gaseosas.
            puntos: esPorPeso(producto.medida)
              ? suma(suyos.map((g) => g._count))
              : cantidad,
          };
        })
        .filter(({ puntos }) => puntos > 0)
        // Empatados, primero el que se cargó antes.
        .sort((a, b) => b.puntos - a.puntos || a.producto.id - b.producto.id)
        .slice(0, MAXIMO_FRECUENTES)
        .map(({ producto, cantidad }) => ({
          productoId: producto.idPublico,
          nombre: producto.nombre,
          medida: producto.medida,
          precio: formatearImporte(producto.precio),
          cantidadComprada: cantidad,
        }))
    );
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
