import { Injectable, NotFoundException } from '@nestjs/common';
import { formatearImporte } from '../comun/dinero.js';
import type { Prisma } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { registrarAuditoria } from '../comun/auditoria.js';
import {
  armarPagina,
  limitesDePagina,
  type Pagina,
} from '../comun/paginacion.js';
import { TX_CON_BLOQUEO } from '../clientes/bloqueo-cliente.js';
import { bloquearComercio } from '../comun/bloqueo-comercio.js';
import { cambiarEstado } from './estado-pedido.js';
import { ESTADOS_ABIERTOS } from './reglas-pedidos.js';
import { pesarRenglones } from './renglones-pedido.js';
import { aPedidoDelComercio, CAMPOS_PEDIDO } from './respuesta-pedido.js';
import type {
  FiltroPedidos,
  PedidoDelComercio,
  PedidoListo,
  ResumenPedidos,
} from './pedidos.schemas.js';

/**
 * Los pedidos del lado del comercio: verlos, prepararlos y rechazarlos.
 * Entregarlos es registrar la venta (POST /ventas con pedidoId): ver
 * VentasService.registrar.
 */
@Injectable()
export class PedidosService {
  constructor(private readonly prisma: PrismaService) {}

  async resumen(comercioId: number): Promise<ResumenPedidos> {
    const [comercio, porEstado] = await Promise.all([
      this.prisma.comercio.findUniqueOrThrow({
        where: { id: comercioId },
        select: { recibePedidos: true },
      }),
      this.prisma.pedido.groupBy({
        by: ['estado'],
        where: { comercioId, estado: { in: ESTADOS_ABIERTOS } },
        _count: { _all: true },
      }),
    ]);
    const cuantos = (estado: string) =>
      porEstado.find((fila) => fila.estado === estado)?._count._all ?? 0;
    return {
      recibePedidos: comercio.recibePedidos,
      pendientes: cuantos('PENDIENTE'),
      listos: cuantos('LISTO'),
    };
  }

  /** Los abiertos, por orden de llegada; los cerrados, del último al primero. */
  async listar(
    comercioId: number,
    filtro: FiltroPedidos,
  ): Promise<Pagina<PedidoDelComercio>> {
    const abiertos = filtro.estado === 'ABIERTOS';
    const where: Prisma.PedidoWhereInput = {
      comercioId,
      estado: abiertos ? { in: ESTADOS_ABIERTOS } : { notIn: ESTADOS_ABIERTOS },
    };
    const [total, filas] = await this.prisma.$transaction([
      this.prisma.pedido.count({ where }),
      this.prisma.pedido.findMany({
        where,
        orderBy: abiertos
          ? [{ id: 'asc' }]
          : [{ cerradoEn: 'desc' }, { id: 'desc' }],
        select: CAMPOS_PEDIDO,
        ...limitesDePagina(filtro),
      }),
    ]);
    return armarPagina(filas.map(aPedidoDelComercio), total, filtro);
  }

  /** 404 si no es de este comercio. */
  async obtener(
    comercioId: number,
    pedidoId: number,
  ): Promise<PedidoDelComercio> {
    return this.leer(this.prisma, comercioId, pedidoId);
  }

  /**
   * Ya está preparado: el cliente ve que lo puede pasar a buscar. Si lleva
   * algo por peso, llega lo que marcó la balanza y el total deja de ser
   * aproximado: el cliente sabe cuánto va a pagar antes de salir.
   */
  marcarListo(
    comercioId: number,
    pedidoId: number,
    usuarioId: number,
    { pesadas }: PedidoListo,
  ): Promise<PedidoDelComercio> {
    return this.cambiar(comercioId, pedidoId, usuarioId, {
      accion: 'PEDIDO_LISTO',
      desde: ['PENDIENTE'],
      datos: { estado: 'LISTO', listoEn: new Date() },
      alCambiar: async (tx) => {
        const total = await pesarPedido(tx, pedidoId, pesadas);
        return total && { total: formatearImporte(total) };
      },
    });
  }

  /** No se va a entregar: no hay, no vino a buscarlo... Lo ve el cliente. */
  rechazar(
    comercioId: number,
    pedidoId: number,
    usuarioId: number,
    motivo: string,
  ): Promise<PedidoDelComercio> {
    return this.cambiar(comercioId, pedidoId, usuarioId, {
      accion: 'PEDIDO_RECHAZADO',
      desde: ESTADOS_ABIERTOS,
      datos: {
        estado: 'RECHAZADO',
        motivo,
        cerradoEn: new Date(),
        cerradoPorId: usuarioId,
      },
      detalle: { motivo },
    });
  }

  private cambiar(
    comercioId: number,
    pedidoId: number,
    usuarioId: number,
    cambio: {
      accion: string;
      desde: Parameters<typeof cambiarEstado>[2];
      datos: Parameters<typeof cambiarEstado>[3];
      detalle?: Record<string, string>;
      /** Algo más, con el pedido ya tomado. Devuelve más detalle, o null. */
      alCambiar?: (
        tx: Prisma.TransactionClient,
      ) => Promise<Record<string, string> | null>;
    },
  ): Promise<PedidoDelComercio> {
    return this.prisma.$transaction(async (tx) => {
      await bloquearComercio(tx, comercioId);
      await cambiarEstado(
        tx,
        { comercioId, pedidoId },
        cambio.desde,
        cambio.datos,
      );
      const detalle = (await cambio.alCambiar?.(tx)) ?? cambio.detalle;
      await registrarAuditoria(tx, {
        comercioId,
        usuarioId,
        accion: cambio.accion,
        entidad: 'pedido',
        entidadId: pedidoId,
        despues: detalle,
      });
      return this.leer(tx, comercioId, pedidoId);
    }, TX_CON_BLOQUEO);
  }

  private async leer(
    db: Prisma.TransactionClient,
    comercioId: number,
    pedidoId: number,
  ): Promise<PedidoDelComercio> {
    const fila = await db.pedido.findFirst({
      where: { id: pedidoId, comercioId },
      select: CAMPOS_PEDIDO,
    });
    if (!fila) throw new NotFoundException('No existe ese pedido');
    return aPedidoDelComercio(fila);
  }
}

/**
 * Guarda lo que pesó cada cosa de un pedido y su total nuevo, o null si no
 * lleva nada por peso (y entonces no cambia nada).
 */
async function pesarPedido(
  tx: Prisma.TransactionClient,
  pedidoId: number,
  pesadas: PedidoListo['pesadas'],
): Promise<Prisma.Decimal | null> {
  const items = await tx.pedidoItem.findMany({
    where: { pedidoId },
    select: {
      id: true,
      producto: { select: { idPublico: true } },
      descripcion: true,
      medida: true,
      precioUnitario: true,
      subtotal: true,
    },
  });
  const { pesados, total } = pesarRenglones(
    items.map(({ producto, ...item }) => ({
      ...item,
      codigo: producto.idPublico,
    })),
    pesadas,
  );
  if (pesados.length === 0) return null;
  for (const { id, ...datos } of pesados) {
    await tx.pedidoItem.update({ where: { id }, data: datos });
  }
  await tx.pedido.update({ where: { id: pedidoId }, data: { total } });
  return total;
}
