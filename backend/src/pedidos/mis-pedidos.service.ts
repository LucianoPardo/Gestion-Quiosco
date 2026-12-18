import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { registrarAuditoria } from '../comun/auditoria.js';
import { formatearImporte } from '../comun/dinero.js';
import { textoCantidad } from '../comun/medida.js';
import { nuevoIdPublico } from '../comun/id-publico.js';
import { siguienteNumeroDePedido } from '../comun/numeracion.js';
import { TX_CON_BLOQUEO } from '../clientes/bloqueo-cliente.js';
import { leerCredito } from '../credito/estado-credito.js';
import { bloquearComercio } from '../comun/bloqueo-comercio.js';
import { cambiarEstado } from './estado-pedido.js';
import {
  cantidadParaPedir,
  cuantoOcupa,
  ESTADOS_ABIERTOS,
  fiadoDisponible,
  MAXIMO_ABIERTOS,
  motivoParaNoPedirFiado,
} from './reglas-pedidos.js';
import {
  armarRenglonesDePedido,
  cambioElPrecio,
  type RenglonDePedido,
} from './renglones-pedido.js';
import { aMiPedido, CAMPOS_PEDIDO } from './respuesta-pedido.js';
import { APAGADA } from '../comercios/funciones.js';
import type {
  CatalogoParaPedir,
  CrearPedido,
  MiPedido,
  MisPedidos,
} from './pedidos.schemas.js';

/** Cuántos pedidos ya cerrados ve el cliente. */
const CERRADOS_VISIBLES = 10;

/** La ficha del usuario en el comercio de la dirección. */
interface Ficha {
  id: number;
  /** El comercio los recibe y el cliente no está dado de baja. */
  recibePedidos: boolean;
  /** Si el comercio fía: si no, solo se paga al retirar. */
  usaFiado: boolean;
  /** Si lleva el stock: si no, no se sabe si hay y no se revisa. */
  usaStock: boolean;
}

/**
 * Los pedidos del lado del cliente. Siempre son EN UN COMERCIO, el de la
 * dirección, y tiene que ser uno de los suyos: la lista de productos y los
 * precios de otro comercio "no existen" (404), igual que su cuenta.
 */
@Injectable()
export class MisPedidosService {
  constructor(private readonly prisma: PrismaService) {}

  /** Los productos de ese comercio, con su precio y si hay. */
  async catalogo(
    usuarioId: number,
    comercioId: number,
  ): Promise<CatalogoParaPedir> {
    const ficha = await this.fichaQuePuedePedir(
      this.prisma,
      usuarioId,
      comercioId,
    );
    const [productos, encargadas, { evaluacion }, fiadoEncargado] =
      await Promise.all([
        this.prisma.producto.findMany({
          where: { comercioId, activo: true },
          orderBy: [{ nombre: 'asc' }, { id: 'asc' }],
          select: {
            id: true,
            idPublico: true,
            nombre: true,
            medida: true,
            precio: true,
            stock: true,
          },
        }),
        cantidadesEncargadas(this.prisma, comercioId),
        leerCredito(this.prisma, comercioId, ficha.id),
        totalFiadoEncargado(this.prisma, comercioId, ficha.id),
      ]);
    const fiado = fiadoDisponible(evaluacion, fiadoEncargado);
    return {
      productos: productos.map((producto) => ({
        id: producto.idPublico,
        nombre: producto.nombre,
        medida: producto.medida,
        precio: formatearImporte(producto.precio),
        // Sin el stock a la vista, no se sabe si hay: se puede pedir.
        disponible:
          !ficha.usaStock ||
          cantidadParaPedir(
            producto.stock,
            encargadas.get(producto.id) ?? 0,
          ) !== 0,
      })),
      fiado: ficha.usaFiado
        ? {
            puede: fiado.puede,
            disponible:
              fiado.disponible === null
                ? null
                : formatearImporte(fiado.disponible),
          }
        : null,
    };
  }

  async listar(usuarioId: number, comercioId: number): Promise<MisPedidos> {
    const ficha = await this.fichaEn(this.prisma, usuarioId, comercioId);
    const suyos = { comercioId, clienteId: ficha.id };
    const [abiertos, cerrados] = await Promise.all([
      this.prisma.pedido.findMany({
        where: { ...suyos, estado: { in: ESTADOS_ABIERTOS } },
        orderBy: { id: 'desc' },
        select: CAMPOS_PEDIDO,
      }),
      this.prisma.pedido.findMany({
        where: { ...suyos, estado: { notIn: ESTADOS_ABIERTOS } },
        orderBy: { id: 'desc' },
        take: CERRADOS_VISIBLES,
        select: CAMPOS_PEDIDO,
      }),
    ]);
    return {
      recibePedidos: ficha.recibePedidos,
      maximoAbiertos: MAXIMO_ABIERTOS,
      pedidos: [...abiertos, ...cerrados].map(aMiPedido),
    };
  }

  /**
   * Hace el pedido. No mueve el stock ni la deuda: eso pasa al retirarlo.
   * Pero revisa que haya, que el precio sea el que vio y, si es fiado, que
   * pueda. Con algo por peso el total es aproximado: se confirma al pesarlo
   * (ver PedidosService.marcarListo).
   */
  crear(
    usuarioId: number,
    comercioId: number,
    datos: CrearPedido,
  ): Promise<MiPedido> {
    return this.prisma.$transaction(async (tx) => {
      // El número primero: el comercio queda tomado hasta el final, así dos
      // pedidos a la vez no se llevan los dos la última unidad.
      const numero = await siguienteNumeroDePedido(tx, comercioId);
      const ficha = await this.fichaQuePuedePedir(tx, usuarioId, comercioId);

      const abiertos = await tx.pedido.count({
        where: {
          comercioId,
          clienteId: ficha.id,
          estado: { in: ESTADOS_ABIERTOS },
        },
      });
      if (abiertos >= MAXIMO_ABIERTOS) {
        throw new ConflictException(
          `Ya tenés ${abiertos} pedidos sin retirar en este comercio. Retirá o cancelá alguno para hacer otro.`,
        );
      }

      const { renglones, total } = await armarRenglonesDePedido(
        tx,
        comercioId,
        datos.items,
      );
      if (ficha.usaStock) await exigirQueHaya(tx, comercioId, renglones);
      if (!total.equals(datos.total)) throw cambioElPrecio();
      if (datos.tipo === 'CREDITO' && !ficha.usaFiado) {
        throw new ConflictException(APAGADA.fiadoEnPedido);
      }
      if (datos.tipo === 'CREDITO') {
        const { evaluacion } = await leerCredito(tx, comercioId, ficha.id);
        const motivo = motivoParaNoPedirFiado(
          evaluacion,
          await totalFiadoEncargado(tx, comercioId, ficha.id),
          total,
        );
        if (motivo) throw new ConflictException(motivo);
      }

      const pedido = await tx.pedido.create({
        data: {
          idPublico: nuevoIdPublico(),
          comercioId,
          numero,
          clienteId: ficha.id,
          tipo: datos.tipo,
          nota: datos.nota,
          total,
          creadoPorId: usuarioId,
          items: { create: renglones },
        },
        select: { id: true, ...CAMPOS_PEDIDO },
      });
      await registrarAuditoria(tx, {
        comercioId,
        usuarioId,
        accion: 'PEDIDO_CREADO',
        entidad: 'pedido',
        entidadId: pedido.id,
        despues: { numero, tipo: datos.tipo, total: formatearImporte(total) },
      });
      return aMiPedido(pedido);
    }, TX_CON_BLOQUEO);
  }

  /** El cliente se arrepiente: solo mientras no esté preparado. */
  cancelar(
    usuarioId: number,
    comercioId: number,
    pedidoId: number,
  ): Promise<MiPedido> {
    return this.prisma.$transaction(async (tx) => {
      await bloquearComercio(tx, comercioId);
      const ficha = await this.fichaEn(tx, usuarioId, comercioId);
      await cambiarEstado(
        tx,
        { comercioId, pedidoId, clienteId: ficha.id },
        ['PENDIENTE'],
        {
          estado: 'CANCELADO',
          cerradoEn: new Date(),
          cerradoPorId: usuarioId,
        },
      );
      await registrarAuditoria(tx, {
        comercioId,
        usuarioId,
        accion: 'PEDIDO_CANCELADO',
        entidad: 'pedido',
        entidadId: pedidoId,
      });
      return aMiPedido(
        await tx.pedido.findUniqueOrThrow({
          where: { id: pedidoId },
          select: CAMPOS_PEDIDO,
        }),
      );
    }, TX_CON_BLOQUEO);
  }

  /** 404 si no es cliente de ese comercio. */
  private async fichaEn(
    db: Prisma.TransactionClient,
    usuarioId: number,
    comercioId: number,
  ): Promise<Ficha> {
    const ficha = await db.cliente.findFirst({
      where: { usuarioId, comercioId, comercio: { activo: true } },
      select: {
        id: true,
        activo: true,
        comercio: {
          select: { recibePedidos: true, usaFiado: true, usaStock: true },
        },
      },
    });
    if (!ficha) {
      throw new NotFoundException('No tenés una cuenta en ese comercio');
    }
    return {
      id: ficha.id,
      recibePedidos: ficha.activo && ficha.comercio.recibePedidos,
      usaFiado: ficha.comercio.usaFiado,
      usaStock: ficha.comercio.usaStock,
    };
  }

  private async fichaQuePuedePedir(
    db: Prisma.TransactionClient,
    usuarioId: number,
    comercioId: number,
  ): Promise<Ficha> {
    const ficha = await this.fichaEn(db, usuarioId, comercioId);
    if (!ficha.recibePedidos) {
      throw new ConflictException(
        'Este comercio no está recibiendo pedidos por ahora.',
      );
    }
    return ficha;
  }
}

/**
 * Por producto (id de la base): cuánto hay en pedidos abiertos, en unidades
 * o en gramos. Un producto con pedidos abiertos no cambia de medida, así que
 * todo lo suyo se puede sumar.
 */
async function cantidadesEncargadas(
  db: Prisma.TransactionClient,
  comercioId: number,
): Promise<Map<number, number>> {
  const items = await db.pedidoItem.findMany({
    where: { pedido: { comercioId, estado: { in: ESTADOS_ABIERTOS } } },
    select: {
      productoId: true,
      medida: true,
      cantidad: true,
      gramosPesados: true,
    },
  });
  const encargadas = new Map<number, number>();
  for (const item of items) {
    encargadas.set(
      item.productoId,
      (encargadas.get(item.productoId) ?? 0) + cuantoOcupa(item),
    );
  }
  return encargadas;
}

/** Lo que el cliente ya encargó fiado y todavía no retiró. */
async function totalFiadoEncargado(
  db: Prisma.TransactionClient,
  comercioId: number,
  clienteId: number,
): Promise<Prisma.Decimal> {
  const { _sum } = await db.pedido.aggregate({
    where: {
      comercioId,
      clienteId,
      tipo: 'CREDITO',
      estado: { in: ESTADOS_ABIERTOS },
    },
    _sum: { total: true },
  });
  return _sum.total ?? new Prisma.Decimal(0);
}

/**
 * 409 si de algún producto no alcanza. No dice cuánto hay: el stock es un
 * dato del comercio. De "5 bollitos" no se sabe cuánto pesan: solo se revisa
 * que quede algo.
 */
async function exigirQueHaya(
  tx: Prisma.TransactionClient,
  comercioId: number,
  renglones: RenglonDePedido[],
): Promise<void> {
  const ids = renglones.map((renglon) => renglon.productoId);
  const productos = await tx.producto.findMany({
    where: { id: { in: ids }, comercioId },
    select: { id: true, stock: true },
  });
  const stocks = new Map(productos.map((p) => [p.id, p.stock]));
  const encargadas = await cantidadesEncargadas(tx, comercioId);

  for (const { productoId, descripcion, medida, cantidad } of renglones) {
    const quedan = cantidadParaPedir(
      stocks.get(productoId) ?? null,
      encargadas.get(productoId) ?? 0,
    );
    if (quedan === 0) {
      throw new ConflictException(
        `Ya no queda "${descripcion}". Sacalo del pedido para mandarlo.`,
      );
    }
    if (quedan !== null && cantidad !== null && cantidad > quedan) {
      throw new ConflictException(
        `No alcanza "${descripcion}" para ${textoCantidad(cantidad, medida)}. Probá con menos.`,
      );
    }
  }
}
