import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';
import { Prisma } from '../generated/prisma/client.js';
import { formatearImporte } from '../comun/dinero.js';
import { hoyEnArgentina, inicioDelDia } from '../comun/fechas.js';
import { saldosDeClientes } from '../clientes/saldos.js';
import { ordenarParaReponer } from './para-reponer.js';
import { variacion } from './variacion.js';
import type {
  ImporteDelDia,
  MovimientoReciente,
  ProductoParaReponer,
  Resumen,
} from './resumen.schemas.js';
import { gananciaDeRenglones } from '../comun/ganancia.js';
import {
  armarResumenDelMes,
  mesSiguiente,
  type ResumenDelMes,
} from './resumen-del-mes.js';

const UN_DIA_MS = 24 * 60 * 60 * 1000;
const CANTIDAD_MOVIMIENTOS = 6;
const CANTIDAD_PARA_REPONER = 8;
const CERO = new Prisma.Decimal(0);

type RangoFechas = { gte: Date; lt?: Date };

/**
 * Números del dashboard. Todo se calcula en el momento a partir de las
 * ventas y los pagos (no hay totales guardados que puedan desactualizarse).
 *
 * Las ventas y los pagos de hoy se comparan con ayer HASTA LA MISMA HORA:
 * a las 10 de la mañana, comparar con todo el día de ayer daría siempre
 * un porcentaje negativo. La deuda se compara con cómo cerró ayer.
 */
@Injectable()
export class ResumenService {
  constructor(private readonly prisma: PrismaService) {}

  obtener(comercioId: number): Promise<Resumen> {
    const ahora = new Date();
    const fecha = hoyEnArgentina(ahora);
    const inicioHoy = inicioDelDia(fecha);
    const inicioAyer = new Date(inicioHoy.getTime() - UN_DIA_MS);
    const mismaHoraAyer = new Date(ahora.getTime() - UN_DIA_MS);

    // Una sola transacción: todos los números salen de la misma "foto".
    return this.prisma.$transaction(async (tx) => {
      const ventasHoy = await this.importeDelDia(
        tx,
        'venta',
        comercioId,
        { gte: inicioHoy },
        { gte: inicioAyer, lt: mismaHoraAyer },
      );
      const gananciaHoy = await this.gananciaDesde(tx, comercioId, inicioHoy);
      const pagosHoy = await this.importeDelDia(
        tx,
        'pago',
        comercioId,
        { gte: inicioHoy },
        { gte: inicioAyer, lt: mismaHoraAyer },
      );

      const clientes = await tx.cliente.findMany({
        where: { comercioId },
        select: { id: true },
      });
      const ids = clientes.map((c) => c.id);
      const saldosHoy = [
        ...(await saldosDeClientes(tx, comercioId, ids)).values(),
      ];
      const saldosAyer = [
        ...(await saldosDeClientes(tx, comercioId, ids, inicioHoy)).values(),
      ];
      const deudaHoy = sumar(saldosHoy);
      const deudaAyer = sumar(saldosAyer);
      const conDeudaHoy = saldosHoy.filter((s) => s.gt(0)).length;
      const conDeudaAyer = saldosAyer.filter((s) => s.gt(0)).length;

      return {
        fecha,
        ventasHoy,
        gananciaHoy,
        pagosHoy,
        deudaPendiente: {
          total: formatearImporte(deudaHoy),
          ayer: formatearImporte(deudaAyer),
          variacion: variacion(deudaHoy, deudaAyer),
        },
        clientesConDeuda: {
          cantidad: conDeudaHoy,
          ayer: conDeudaAyer,
          diferencia: conDeudaHoy - conDeudaAyer,
        },
        movimientosRecientes: await this.movimientosRecientes(tx, comercioId),
        paraReponer: await this.paraReponer(tx, comercioId),
      };
    });
  }

  /**
   * Resumen de un mes ("AAAA-MM"; sin mes, el actual): lo vendido y lo
   * cobrado, la ganancia, las ventas de cada día y los rankings de
   * productos y clientes. Días y meses en hora argentina.
   */
  async delMes(comercioId: number, mes?: string): Promise<ResumenDelMes> {
    const hoy = hoyEnArgentina();
    const elMes = mes ?? hoy.slice(0, 7);
    const rango = {
      gte: inicioDelDia(`${elMes}-01`),
      lt: inicioDelDia(`${mesSiguiente(elMes)}-01`),
    };
    const [ventas, pagos] = await this.prisma.$transaction([
      this.prisma.venta.findMany({
        where: {
          comercioId,
          estado: 'ACTIVA',
          esSaldoInicial: false,
          creadoEn: rango,
        },
        select: {
          creadoEn: true,
          tipo: true,
          total: true,
          cliente: { select: { idPublico: true, nombre: true } },
          items: {
            select: {
              productoId: true,
              descripcion: true,
              medida: true,
              cantidad: true,
              subtotal: true,
              costoUnitario: true,
            },
          },
        },
      }),
      this.prisma.pago.findMany({
        where: { comercioId, estado: 'ACTIVA', creadoEn: rango },
        select: { monto: true },
      }),
    ]);
    return armarResumenDelMes(elMes, hoy, ventas, pagos);
  }

  /**
   * Ganancia de las ventas activas desde `inicio` (sin saldos iniciales),
   * con el costo que tenía cada producto al venderse.
   */
  private async gananciaDesde(
    tx: Prisma.TransactionClient,
    comercioId: number,
    inicio: Date,
  ): Promise<Resumen['gananciaHoy']> {
    const renglones = await tx.ventaItem.findMany({
      where: {
        venta: {
          comercioId,
          estado: 'ACTIVA',
          esSaldoInicial: false,
          creadoEn: { gte: inicio },
        },
      },
      select: {
        subtotal: true,
        costoUnitario: true,
        medida: true,
        cantidad: true,
      },
    });
    const { total, renglonesSinCosto } = gananciaDeRenglones(renglones);
    return { total: formatearImporte(total), renglonesSinCosto };
  }

  /** Total y cantidad de ventas o pagos activos de hoy, y lo de ayer. */
  private async importeDelDia(
    tx: Prisma.TransactionClient,
    tabla: 'venta' | 'pago',
    comercioId: number,
    hoy: RangoFechas,
    ayer: RangoFechas,
  ): Promise<ImporteDelDia> {
    const sumar = async (creadoEn: RangoFechas) => {
      if (tabla === 'venta') {
        const r = await tx.venta.aggregate({
          where: {
            comercioId,
            estado: 'ACTIVA',
            esSaldoInicial: false,
            creadoEn,
          },
          _sum: { total: true },
          _count: true,
        });
        return { total: r._sum.total ?? CERO, cantidad: r._count };
      }
      const r = await tx.pago.aggregate({
        where: { comercioId, estado: 'ACTIVA', creadoEn },
        _sum: { monto: true },
        _count: true,
      });
      return { total: r._sum.monto ?? CERO, cantidad: r._count };
    };
    const deHoy = await sumar(hoy);
    const deAyer = await sumar(ayer);
    return {
      total: formatearImporte(deHoy.total),
      cantidad: deHoy.cantidad,
      ayer: formatearImporte(deAyer.total),
      variacion: variacion(deHoy.total, deAyer.total),
    };
  }

  /**
   * Productos activos sin stock (0 o menos) o en su mínimo. Un stock null
   * ("sin contar") no cumple ninguna de las dos condiciones en la base,
   * así que no entra.
   */
  private async paraReponer(
    tx: Prisma.TransactionClient,
    comercioId: number,
  ): Promise<{ productos: ProductoParaReponer[]; total: number }> {
    const donde = {
      comercioId,
      activo: true,
      OR: [
        { stock: { lte: 0 } },
        // Compara dos columnas del mismo producto: stock <= stock_minimo.
        { stock: { lte: this.prisma.producto.fields.stockMinimo } },
      ],
    };
    const filas = await tx.producto.findMany({
      where: donde,
      select: {
        idPublico: true,
        nombre: true,
        medida: true,
        stock: true,
        stockMinimo: true,
      },
    });
    const productos = filas.map((fila) => ({
      id: fila.idPublico,
      nombre: fila.nombre,
      medida: fila.medida,
      // El filtro ya dejó afuera los null.
      stock: fila.stock ?? 0,
      stockMinimo: fila.stockMinimo,
    }));
    return {
      productos: ordenarParaReponer(productos).slice(0, CANTIDAD_PARA_REPONER),
      total: productos.length,
    };
  }

  /** Últimas ventas (sin saldos iniciales) y pagos, juntos. */
  private async movimientosRecientes(
    tx: Prisma.TransactionClient,
    comercioId: number,
  ): Promise<MovimientoReciente[]> {
    const orden = [{ creadoEn: 'desc' as const }, { id: 'desc' as const }];
    const ventas = await tx.venta.findMany({
      where: { comercioId, esSaldoInicial: false },
      orderBy: orden,
      take: CANTIDAD_MOVIMIENTOS,
      select: {
        idPublico: true,
        creadoEn: true,
        total: true,
        tipo: true,
        estado: true,
        cliente: { select: { nombre: true } },
      },
    });
    const pagos = await tx.pago.findMany({
      where: { comercioId },
      orderBy: orden,
      take: CANTIDAD_MOVIMIENTOS,
      select: {
        idPublico: true,
        creadoEn: true,
        monto: true,
        medio: true,
        estado: true,
        cliente: { select: { nombre: true } },
      },
    });

    const movimientos: MovimientoReciente[] = [
      ...ventas.map((v) => ({
        tipo: 'VENTA' as const,
        id: v.idPublico,
        fecha: v.creadoEn,
        cliente: v.cliente?.nombre ?? null,
        importe: formatearImporte(v.total),
        modalidad: v.tipo,
        medio: null,
        estado: v.estado,
      })),
      ...pagos.map((p) => ({
        tipo: 'PAGO' as const,
        id: p.idPublico,
        fecha: p.creadoEn,
        cliente: p.cliente.nombre,
        importe: formatearImporte(p.monto),
        modalidad: null,
        medio: p.medio,
        estado: p.estado,
      })),
    ];
    return movimientos
      .sort((a, b) => b.fecha.getTime() - a.fecha.getTime())
      .slice(0, CANTIDAD_MOVIMIENTOS);
  }
}

function sumar(importes: Prisma.Decimal[]): Prisma.Decimal {
  return importes.reduce((total, importe) => total.plus(importe), CERO);
}
