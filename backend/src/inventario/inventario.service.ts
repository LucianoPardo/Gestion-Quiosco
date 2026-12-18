import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';
import type { Prisma } from '../generated/prisma/client.js';
import { formatearImporte } from '../comun/dinero.js';
import {
  columnaDeDia,
  diaDeColumna,
  hoyEnArgentina,
  inicioDelDia,
} from '../comun/fechas.js';
import { seMidenIgual } from '../comun/medida.js';
import { armarXlsx } from '../comun/planilla/xlsx.js';
import { mesSiguiente } from '../resumen/resumen-del-mes.js';
import {
  armarInventario,
  DIAS_DE_VENTAS,
  diaMenos,
  TANDAS_POR_PRODUCTO,
  type Inventario,
} from './numeros-del-inventario.js';
import {
  armarMesDelInventario,
  type InventarioDelMes,
} from './mes-del-inventario.js';
import {
  hojasDelInventario,
  nombreDelArchivo,
  type CompraParaPlanilla,
} from './planilla-del-inventario.js';

const PRODUCTO_LEIDO = { select: { idPublico: true, nombre: true } } as const;

/**
 * Los números del inventario para el contador. Solo lee: todo sale de lo
 * que ya se guarda (productos, tandas, ventas, compras y el libro del
 * stock), y las cuentas las hacen las funciones puras de esta carpeta.
 */
@Injectable()
export class InventarioService {
  constructor(private readonly prisma: PrismaService) {}

  /** La mercadería de hoy: cuánto vale, cuánto rota y qué está parado. */
  async obtener(comercioId: number): Promise<Inventario> {
    const hoy = hoyEnArgentina();
    // Los últimos 30 días: hoy y los 29 anteriores.
    const desde = inicioDelDia(diaMenos(hoy, DIAS_DE_VENTAS - 1));

    const [comercio, productos, tandas, vendidas, ultimasVentas, terminadas] =
      await Promise.all([
        this.prisma.comercio.findUniqueOrThrow({
          where: { id: comercioId },
          select: { metodoCosto: true },
        }),
        this.prisma.producto.findMany({
          where: { comercioId, activo: true },
          orderBy: { nombre: 'asc' },
          select: {
            id: true,
            idPublico: true,
            nombre: true,
            medida: true,
            stock: true,
            costo: true,
            costoPromedio: true,
            creadoEn: true,
          },
        }),
        this.prisma.tanda.findMany({
          where: { comercioId, anulada: false, restante: { gt: 0 } },
          select: {
            productoId: true,
            restante: true,
            costoUnitario: true,
            creadoEn: true,
          },
        }),
        this.prisma.ventaItem.groupBy({
          by: ['productoId', 'medida'],
          where: {
            productoId: { not: null },
            venta: {
              comercioId,
              estado: 'ACTIVA',
              esSaldoInicial: false,
              creadoEn: { gte: desde },
            },
          },
          _sum: { cantidad: true },
        }),
        this.ultimasVentas(comercioId),
        this.tandasTerminadas(comercioId),
      ]);

    // Lo vendido se suma solo si se mide como hoy: si el producto pasó de
    // unidad a peso, 5 unidades de antes no se juntan con los gramos.
    const medidas = new Map(productos.map((p) => [p.id, p.medida]));
    const vendidasPorProducto = new Map<number, number>();
    for (const { productoId, medida, _sum } of vendidas) {
      const actual = productoId === null ? undefined : medidas.get(productoId);
      if (productoId === null || actual === undefined) continue;
      if (!seMidenIgual(medida, actual)) continue;
      vendidasPorProducto.set(
        productoId,
        (vendidasPorProducto.get(productoId) ?? 0) + (_sum.cantidad ?? 0),
      );
    }

    return armarInventario({
      hoy,
      metodo: comercio.metodoCosto,
      productos,
      tandas,
      vendidas: vendidasPorProducto,
      ultimasVentas,
      terminadas,
    });
  }

  /** Un mes ("AAAA-MM"; sin mes, el actual): compras contra ventas. */
  async delMes(comercioId: number, mes?: string): Promise<InventarioDelMes> {
    const { datos } = await this.leerMes(comercioId, mes);
    return armarMesDelInventario(datos);
  }

  /** La planilla de Excel con todo: el momento y el mes elegido. */
  async planilla(
    comercioId: number,
    mes?: string,
  ): Promise<{ archivo: Buffer; nombre: string }> {
    const [comercio, inventario, delMes] = await Promise.all([
      this.prisma.comercio.findUniqueOrThrow({
        where: { id: comercioId },
        select: { nombre: true },
      }),
      this.obtener(comercioId),
      this.leerMes(comercioId, mes),
    ]);
    const hojas = hojasDelInventario({
      comercio: comercio.nombre,
      inventario,
      mes: armarMesDelInventario(delMes.datos),
      compras: delMes.compras,
    });
    return {
      archivo: armarXlsx(hojas, new Date()),
      nombre: nombreDelArchivo(delMes.datos.mes),
    };
  }

  /** Lo que hace falta leer para un mes, y la lista de sus compras. */
  private async leerMes(comercioId: number, mes?: string) {
    const elMes = mes ?? hoyEnArgentina().slice(0, 7);
    const primerDia = `${elMes}-01`;
    const siguiente = `${mesSiguiente(elMes)}-01`;
    // Las compras van por la fecha de la factura (una columna DATE); lo
    // demás, por el momento en que pasó, en días argentinos.
    const enElMes = {
      gte: inicioDelDia(primerDia),
      lt: inicioDelDia(siguiente),
    };

    const [compras, ventas, ajustes] = await Promise.all([
      this.prisma.compra.findMany({
        where: {
          comercioId,
          estado: 'ACTIVA',
          fecha: { gte: columnaDeDia(primerDia), lt: columnaDeDia(siguiente) },
        },
        orderBy: [{ fecha: 'asc' }, { numero: 'asc' }],
        select: {
          numero: true,
          fecha: true,
          numeroFactura: true,
          total: true,
          proveedor: { select: { nombre: true } },
          items: {
            select: {
              productoId: true,
              producto: PRODUCTO_LEIDO,
              medida: true,
              unidades: true,
              subtotal: true,
            },
          },
        },
      }),
      this.prisma.venta.findMany({
        where: {
          comercioId,
          estado: 'ACTIVA',
          esSaldoInicial: false,
          creadoEn: enElMes,
        },
        select: {
          total: true,
          items: {
            select: {
              productoId: true,
              producto: PRODUCTO_LEIDO,
              medida: true,
              cantidad: true,
              subtotal: true,
              costoUnitario: true,
            },
          },
        },
      }),
      this.prisma.movimientoStock.findMany({
        where: {
          comercioId,
          creadoEn: enElMes,
          tipo: { in: ['ROTURA', 'VENCIDO', 'FALTANTE', 'CONTEO'] },
        },
        select: {
          productoId: true,
          tipo: true,
          medida: true,
          cantidad: true,
          costoUnitario: true,
          producto: {
            select: {
              idPublico: true,
              nombre: true,
              medida: true,
              costo: true,
            },
          },
          consumos: {
            select: {
              cantidad: true,
              tanda: { select: { costoUnitario: true } },
            },
          },
        },
      }),
    ]);

    return {
      datos: {
        mes: elMes,
        compras,
        ventas,
        ajustes: ajustes.map((ajuste) => ({
          ...ajuste,
          consumos: ajuste.consumos.map((consumo) => ({
            cantidad: consumo.cantidad,
            costoUnitario: consumo.tanda.costoUnitario,
          })),
        })),
      },
      compras: compras.map((compra): CompraParaPlanilla => ({
        numero: compra.numero,
        fecha: diaDeColumna(compra.fecha),
        proveedor: compra.proveedor?.nombre ?? null,
        numeroFactura: compra.numeroFactura,
        total: formatearImporte(compra.total),
      })),
    };
  }

  /**
   * Cuándo fue la última venta (activa) de cada producto. Con SQL, porque
   * hace falta el máximo de una columna de la venta agrupado por producto
   * del renglón, y eso Prisma no lo arma solo.
   */
  private async ultimasVentas(comercioId: number): Promise<Map<number, Date>> {
    const filas = await this.prisma.$queryRaw<
      Array<{ productoId: number; ultima: Date }>
    >`
      SELECT vi.producto_id AS productoId, MAX(v.creado_en) AS ultima
      FROM venta_items vi
      JOIN ventas v ON v.id = vi.venta_id
      WHERE v.comercio_id = ${comercioId}
        AND v.estado = 'ACTIVA'
        AND v.es_saldo_inicial = FALSE
        AND vi.producto_id IS NOT NULL
      GROUP BY vi.producto_id`;
    return new Map(
      filas.map((fila) => [Number(fila.productoId), new Date(fila.ultima)]),
    );
  }

  /**
   * Las últimas tandas terminadas de cada producto: las que ya no tienen
   * nada, con el momento en que salió su última unidad (la salida más
   * nueva que sacó de ella). Solo las últimas 3 de cada producto.
   */
  private async tandasTerminadas(comercioId: number) {
    const filas = await this.prisma.$queryRaw<
      Array<{
        productoId: number;
        cantidad: number;
        costoUnitario: Prisma.Decimal | null;
        creadoEn: Date;
        termino: Date;
        compraNumero: number | null;
      }>
    >`
      SELECT productoId, cantidad, costoUnitario, creadoEn, termino, compraNumero
      FROM (
        SELECT t.producto_id AS productoId,
               t.cantidad AS cantidad,
               t.costo_unitario AS costoUnitario,
               t.creado_en AS creadoEn,
               MAX(m.creado_en) AS termino,
               c.numero AS compraNumero,
               ROW_NUMBER() OVER (
                 PARTITION BY t.producto_id ORDER BY MAX(m.creado_en) DESC, t.id DESC
               ) AS puesto
        FROM tandas t
        JOIN consumos_tanda ct ON ct.tanda_id = t.id
        JOIN movimientos_stock m ON m.id = ct.movimiento_id
        LEFT JOIN compra_items ci ON ci.id = t.compra_item_id
        LEFT JOIN compras c ON c.id = ci.compra_id
        WHERE t.comercio_id = ${comercioId}
          AND t.anulada = FALSE
          AND t.restante = 0
        GROUP BY t.id, t.producto_id, t.cantidad, t.costo_unitario, t.creado_en, c.numero
      ) AS ultimas
      WHERE puesto <= ${TANDAS_POR_PRODUCTO}`;
    return filas.map((fila) => ({
      productoId: Number(fila.productoId),
      cantidad: Number(fila.cantidad),
      costoUnitario: fila.costoUnitario,
      creadoEn: new Date(fila.creadoEn),
      termino: new Date(fila.termino),
      compraNumero:
        fila.compraNumero === null ? null : Number(fila.compraNumero),
    }));
  }
}
