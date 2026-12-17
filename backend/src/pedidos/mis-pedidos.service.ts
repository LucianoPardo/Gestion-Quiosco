import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { registrarAuditoria } from '../comun/auditoria.js';
import { formatearImporte } from '../comun/dinero.js';
import { nuevoIdPublico } from '../comun/id-publico.js';
import { siguienteNumeroDePedido } from '../comun/numeracion.js';
import { TX_CON_BLOQUEO } from '../clientes/bloqueo-cliente.js';
import { leerCredito } from '../credito/estado-credito.js';
import { armarRenglones } from '../ventas/renglones.js';
import { bloquearComercio, cambiarEstado } from './estado-pedido.js';
import {
  ESTADOS_ABIERTOS,
  fiadoDisponible,
  MAXIMO_ABIERTOS,
  motivoParaNoPedirFiado,
  unidadesParaPedir,
} from './reglas-pedidos.js';
import { aMiPedido, CAMPOS_PEDIDO } from './respuesta-pedido.js';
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
          // Lo que va por peso, por ahora, se compra en el mostrador.
          where: { comercioId, activo: true, medida: 'UNIDAD' },
          orderBy: [{ nombre: 'asc' }, { id: 'asc' }],
          select: {
            id: true,
            idPublico: true,
            nombre: true,
            precio: true,
            stock: true,
          },
        }),
        unidadesEncargadas(this.prisma, comercioId),
        leerCredito(this.prisma, comercioId, ficha.id),
        totalFiadoEncargado(this.prisma, comercioId, ficha.id),
      ]);
    const fiado = fiadoDisponible(evaluacion, fiadoEncargado);
    return {
      productos: productos.map((producto) => ({
        id: producto.idPublico,
        nombre: producto.nombre,
        precio: formatearImporte(producto.precio),
        disponible:
          unidadesParaPedir(
            producto.stock,
            encargadas.get(producto.id) ?? 0,
          ) !== 0,
      })),
      fiado: {
        puede: fiado.puede,
        disponible:
          fiado.disponible === null ? null : formatearImporte(fiado.disponible),
      },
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
   * pueda.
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

      const { renglones, total } = await armarRenglones(
        tx,
        comercioId,
        datos.items,
      );
      await exigirQueHaya(tx, comercioId, renglones);
      if (!total.equals(datos.total)) {
        throw new ConflictException(
          'Cambió el precio de algún producto mientras armabas el pedido. Revisá el total y mandalo de nuevo.',
        );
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
          items: {
            create: renglones.map((renglon) => ({
              productoId: renglon.productoId!,
              descripcion: renglon.descripcion,
              precioUnitario: renglon.precioUnitario,
              cantidad: renglon.cantidad,
              subtotal: renglon.subtotal,
            })),
          },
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
        comercio: { select: { recibePedidos: true } },
      },
    });
    if (!ficha) {
      throw new NotFoundException('No tenés una cuenta en ese comercio');
    }
    return {
      id: ficha.id,
      recibePedidos: ficha.activo && ficha.comercio.recibePedidos,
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

/** Por producto (id de la base): cuántas unidades hay en pedidos abiertos. */
async function unidadesEncargadas(
  db: Prisma.TransactionClient,
  comercioId: number,
): Promise<Map<number, number>> {
  const filas = await db.pedidoItem.groupBy({
    by: ['productoId'],
    where: { pedido: { comercioId, estado: { in: ESTADOS_ABIERTOS } } },
    _sum: { cantidad: true },
  });
  return new Map(
    filas.map((fila) => [fila.productoId, fila._sum.cantidad ?? 0]),
  );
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
 * 409 si de algún producto no alcanza. No dice cuántas hay: el stock es un
 * dato del comercio.
 */
async function exigirQueHaya(
  tx: Prisma.TransactionClient,
  comercioId: number,
  renglones: Array<{
    productoId: number | null;
    descripcion: string;
    cantidad: number;
  }>,
): Promise<void> {
  const ids = renglones.flatMap((renglon) => renglon.productoId ?? []);
  const productos = await tx.producto.findMany({
    where: { id: { in: ids }, comercioId },
    select: { id: true, stock: true },
  });
  const stocks = new Map(productos.map((p) => [p.id, p.stock]));
  const encargadas = await unidadesEncargadas(tx, comercioId);

  for (const { productoId, descripcion, cantidad } of renglones) {
    if (productoId === null) continue;
    const quedan = unidadesParaPedir(
      stocks.get(productoId) ?? null,
      encargadas.get(productoId) ?? 0,
    );
    if (quedan === 0) {
      throw new ConflictException(
        `Ya no queda "${descripcion}". Sacalo del pedido para mandarlo.`,
      );
    }
    if (quedan !== null && cantidad > quedan) {
      throw new ConflictException(
        `No alcanza "${descripcion}" para ${cantidad} unidades. Probá con menos.`,
      );
    }
  }
}
