import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';
import type { Prisma } from '../generated/prisma/client.js';
import type { TipoVenta } from '../generated/prisma/enums.js';
import { registrarAuditoria } from '../comun/auditoria.js';
import { formatearImporte } from '../comun/dinero.js';
import { rangoDeDias } from '../comun/fechas.js';
import {
  armarPagina,
  limitesDePagina,
  type Pagina,
} from '../comun/paginacion.js';
import { aAnulacion } from '../comun/respuestas.js';
import { TX_CON_BLOQUEO } from '../clientes/bloqueo-cliente.js';
import { armarRenglones } from './renglones.js';
import type { TipoDeVenta } from './tipos-venta/tipo-de-venta.js';
import { VentaAlContado } from './tipos-venta/venta-al-contado.js';
import { VentaACredito } from './tipos-venta/venta-a-credito.js';
import type {
  CrearVenta,
  FiltroVentas,
  VentaDetalle,
  VentaResumen,
} from './ventas.schemas.js';

const PERSONA = { select: { id: true, nombre: true } } as const;

const CAMPOS_RESUMEN = {
  id: true,
  creadoEn: true,
  tipo: true,
  estado: true,
  total: true,
  cliente: PERSONA,
  creadoPor: PERSONA,
} as const;

const CAMPOS_DETALLE = {
  ...CAMPOS_RESUMEN,
  esSaldoInicial: true,
  anuladaEn: true,
  anuladaPor: PERSONA,
  motivoAnulacion: true,
  items: {
    select: {
      productoId: true,
      descripcion: true,
      precioUnitario: true,
      cantidad: true,
      subtotal: true,
    },
    orderBy: { id: 'asc' },
  },
} as const;

type FilaResumen = Prisma.VentaGetPayload<{ select: typeof CAMPOS_RESUMEN }>;
type FilaDetalle = Prisma.VentaGetPayload<{ select: typeof CAMPOS_DETALLE }>;

function aResumen(fila: FilaResumen): VentaResumen {
  return {
    id: fila.id,
    creadoEn: fila.creadoEn,
    tipo: fila.tipo,
    estado: fila.estado,
    total: formatearImporte(fila.total),
    cliente: fila.cliente,
    vendidoPor: fila.creadoPor,
  };
}

function aDetalle(fila: FilaDetalle): VentaDetalle {
  return {
    ...aResumen(fila),
    esSaldoInicial: fila.esSaldoInicial,
    items: fila.items.map((item) => ({
      productoId: item.productoId,
      descripcion: item.descripcion,
      precioUnitario: formatearImporte(item.precioUnitario),
      cantidad: item.cantidad,
      subtotal: formatearImporte(item.subtotal),
    })),
    anulacion: aAnulacion(
      fila.anuladaEn,
      fila.anuladaPor,
      fila.motivoAnulacion,
    ),
  };
}

/**
 * Ventas al contado y a crédito. Las reglas propias de cada tipo de venta
 * están en tipos-venta/ (patrón Strategy).
 */
@Injectable()
export class VentasService {
  /**
   * PATRÓN STRATEGY: una estrategia por cada tipo de venta. El Record
   * obliga a que estén todas: si se agrega un tipo nuevo al enum
   * TipoVenta, TypeScript no compila hasta que se escriba su estrategia.
   */
  private readonly tipos: Record<TipoVenta, TipoDeVenta>;

  constructor(
    private readonly prisma: PrismaService,
    alContado: VentaAlContado,
    aCredito: VentaACredito,
  ) {
    this.tipos = { CONTADO: alContado, CREDITO: aCredito };
  }

  /**
   * Registra una venta. Toma el precio actual de cada producto, deja que
   * la estrategia del tipo de venta revise sus reglas, y guarda la venta
   * con sus renglones y la auditoría, todo junto o nada.
   */
  registrar(
    comercioId: number,
    usuarioId: number,
    datos: CrearVenta,
  ): Promise<VentaDetalle> {
    return this.prisma.$transaction(async (tx) => {
      const { renglones, total } = await armarRenglones(
        tx,
        comercioId,
        datos.items,
      );
      const clienteId = datos.clienteId ?? null;

      // Se elige la estrategia según el tipo, y se la usa sin saber cuál es.
      const tipoDeVenta = this.tipos[datos.tipo];
      await tipoDeVenta.validarRegistro(tx, { comercioId, clienteId, total });

      const venta = await tx.venta.create({
        data: {
          comercioId,
          clienteId,
          tipo: datos.tipo,
          total,
          creadoPorId: usuarioId,
          items: { create: renglones },
        },
        select: CAMPOS_DETALLE,
      });
      await registrarAuditoria(tx, {
        comercioId,
        usuarioId,
        accion: 'VENTA_REGISTRADA',
        entidad: 'venta',
        entidadId: venta.id,
        despues: {
          tipo: venta.tipo,
          clienteId,
          total: formatearImporte(total),
          renglones: renglones.length,
        },
      });
      return aDetalle(venta);
    }, TX_CON_BLOQUEO);
  }

  /** Ventas del comercio, de la más reciente a la más vieja. */
  async listar(
    comercioId: number,
    filtro: FiltroVentas,
  ): Promise<Pagina<VentaResumen>> {
    const where: Prisma.VentaWhereInput = {
      comercioId,
      esSaldoInicial: false,
      clienteId: filtro.clienteId,
      tipo: filtro.tipo,
      estado: filtro.estado,
      creadoEn: rangoDeDias(filtro.desde, filtro.hasta),
    };
    const [total, filas] = await this.prisma.$transaction([
      this.prisma.venta.count({ where }),
      this.prisma.venta.findMany({
        where,
        orderBy: [{ creadoEn: 'desc' }, { id: 'desc' }],
        select: CAMPOS_RESUMEN,
        ...limitesDePagina(filtro),
      }),
    ]);
    return armarPagina(filas.map(aResumen), total, filtro);
  }

  async obtener(comercioId: number, ventaId: number): Promise<VentaDetalle> {
    const venta = await this.prisma.venta.findFirst({
      where: { id: ventaId, comercioId },
      select: CAMPOS_DETALLE,
    });
    if (!venta) {
      throw new NotFoundException('No existe esa venta en este comercio');
    }
    return aDetalle(venta);
  }
}
