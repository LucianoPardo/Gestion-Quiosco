import { Injectable, NotFoundException } from '@nestjs/common';
import type { Prisma } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { registrarAuditoria } from '../comun/auditoria.js';
import { formatearImporte } from '../comun/dinero.js';
import {
  armarPagina,
  limitesDePagina,
  type Pagina,
} from '../comun/paginacion.js';
import { aPersona, CAMPOS_PERSONA } from '../comun/respuestas.js';
import { TX_CON_BLOQUEO } from '../clientes/bloqueo-cliente.js';
import {
  aRespuestaProducto,
  CAMPOS_PRODUCTO,
} from '../productos/respuesta-producto.js';
import type { ProductoRespuesta } from '../productos/productos.schemas.js';
import { registrarAjuste } from './movimientos-stock.js';
import type {
  AjusteStock,
  CostosDeProducto,
  FiltroMovimientos,
  MovimientoStockRespuesta,
} from './stock.schemas.js';

/**
 * El stock de cada producto: su libro de movimientos y los ajustes a
 * mano (conteos, roturas, vencidos, faltantes). Lo que mueven las ventas
 * se anota en ventas (ver movimientos-stock.ts).
 */
@Injectable()
export class StockService {
  constructor(private readonly prisma: PrismaService) {}

  /** Los movimientos de un producto, del más nuevo al más viejo. */
  async movimientos(
    comercioId: number,
    productoId: number,
    filtro: FiltroMovimientos,
  ): Promise<Pagina<MovimientoStockRespuesta>> {
    await this.exigirProducto(comercioId, productoId);
    const donde = { comercioId, productoId };
    const [filas, total] = await this.prisma.$transaction([
      this.prisma.movimientoStock.findMany({
        where: donde,
        orderBy: [{ creadoEn: 'desc' }, { id: 'desc' }],
        ...limitesDePagina(filtro),
        select: {
          tipo: true,
          medida: true,
          cantidad: true,
          stockResultante: true,
          nota: true,
          creadoEn: true,
          creadoPor: CAMPOS_PERSONA,
          venta: { select: { idPublico: true, numero: true } },
          compra: { select: { idPublico: true, numero: true } },
        },
      }),
      this.prisma.movimientoStock.count({ where: donde }),
    ]);
    return armarPagina(
      filas.map((fila) => ({
        tipo: fila.tipo,
        medida: fila.medida,
        cantidad: fila.cantidad,
        stockResultante: fila.stockResultante,
        nota: fila.nota,
        creadoEn: fila.creadoEn,
        creadoPor: aPersona(fila.creadoPor),
        venta: fila.venta
          ? { id: fila.venta.idPublico, numero: fila.venta.numero }
          : null,
        compra: fila.compra
          ? { id: fila.compra.idPublico, numero: fila.compra.numero }
          : null,
      })),
      total,
      filtro,
    );
  }

  /**
   * Los costos del producto (última compra, promedio y lo próximo que sale
   * por PEPS) y sus tandas con algo adentro.
   */
  async costos(
    comercioId: number,
    productoId: number,
  ): Promise<CostosDeProducto> {
    const producto = await this.prisma.producto.findFirst({
      where: { id: productoId, comercioId },
      select: {
        costo: true,
        costoPromedio: true,
        comercio: { select: { metodoCosto: true } },
        tandas: {
          where: { anulada: false, restante: { gt: 0 } },
          orderBy: [{ creadoEn: 'asc' }, { id: 'asc' }],
          select: {
            origen: true,
            cantidad: true,
            restante: true,
            costoUnitario: true,
            creadoEn: true,
            compraItem: {
              select: {
                compra: {
                  select: {
                    idPublico: true,
                    numero: true,
                    proveedor: { select: { nombre: true } },
                  },
                },
              },
            },
          },
        },
      },
    });
    if (!producto) {
      throw new NotFoundException('No existe ese producto en este comercio');
    }
    const importe = (valor: Prisma.Decimal | null) =>
      valor === null ? null : formatearImporte(valor);
    const primera = producto.tandas.at(0);
    return {
      metodo: producto.comercio.metodoCosto,
      costoUltimaCompra: importe(producto.costo),
      costoPromedio: importe(producto.costoPromedio),
      costoProximaSalida: importe(
        primera ? (primera.costoUnitario ?? producto.costo) : producto.costo,
      ),
      tandas: producto.tandas.map((tanda) => {
        const compra = tanda.compraItem?.compra;
        return {
          origen: tanda.origen,
          cantidad: tanda.cantidad,
          restante: tanda.restante,
          costoUnitario: importe(tanda.costoUnitario),
          creadoEn: tanda.creadoEn,
          compra: compra
            ? {
                id: compra.idPublico,
                numero: compra.numero,
                proveedor: compra.proveedor?.nombre ?? null,
              }
            : null,
        };
      }),
    };
  }

  /** Registra un ajuste a mano y devuelve el producto como queda. */
  ajustar(
    comercioId: number,
    productoId: number,
    usuarioId: number,
    datos: AjusteStock,
  ): Promise<ProductoRespuesta> {
    return this.prisma.$transaction(async (tx) => {
      const { antes, despues, tipo } = await registrarAjuste(tx, {
        comercioId,
        productoId,
        usuarioId,
        motivo: datos.motivo,
        porPeso: datos.porPeso,
        cantidad: datos.cantidad,
        nota: datos.nota ?? null,
      });
      await registrarAuditoria(tx, {
        comercioId,
        usuarioId,
        accion: 'STOCK_AJUSTADO',
        entidad: 'producto',
        entidadId: productoId,
        antes: { stock: antes },
        despues: { stock: despues, tipo, nota: datos.nota ?? null },
      });
      const fila = await tx.producto.findUniqueOrThrow({
        where: { id: productoId },
        select: CAMPOS_PRODUCTO,
      });
      return aRespuestaProducto(fila);
    }, TX_CON_BLOQUEO);
  }

  private async exigirProducto(comercioId: number, productoId: number) {
    const producto = await this.prisma.producto.findFirst({
      where: { id: productoId, comercioId },
      select: { id: true },
    });
    if (!producto) {
      throw new NotFoundException('No existe ese producto en este comercio');
    }
  }
}
