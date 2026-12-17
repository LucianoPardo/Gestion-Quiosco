import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { registrarAuditoria } from '../comun/auditoria.js';
import { formatearImporte, IMPORTE_MAXIMO } from '../comun/dinero.js';
import { columnaDeDia, diaDeColumna, hoyEnArgentina } from '../comun/fechas.js';
import { nuevoIdPublico } from '../comun/id-publico.js';
import type { Medida } from '../generated/prisma/enums.js';
import { esPorPeso } from '../comun/medida.js';
import { siguienteNumeroDeCompra } from '../comun/numeracion.js';
import {
  armarPagina,
  limitesDePagina,
  type Pagina,
} from '../comun/paginacion.js';
import { aAnulacion, aPersona, CAMPOS_PERSONA } from '../comun/respuestas.js';
import { TX_CON_BLOQUEO } from '../clientes/bloqueo-cliente.js';
import {
  entrarPorCompra,
  sacarPorAnulacionDeCompra,
} from '../stock/movimientos-stock.js';
import { describirRenglones } from '../ventas/renglones.js';
import { cuentaDelRenglon } from './cuenta-del-renglon.js';
import type {
  CompraDetalle,
  CompraResumen,
  CrearCompra,
  FiltroCompras,
  RenglonCompra,
} from './compras.schemas.js';

const CAMPOS_RESUMEN = {
  id: true,
  idPublico: true,
  numero: true,
  fecha: true,
  numeroFactura: true,
  total: true,
  estado: true,
  creadoEn: true,
  proveedor: { select: { idPublico: true, nombre: true } },
  creadoPor: CAMPOS_PERSONA,
  items: {
    select: {
      medida: true,
      unidades: true,
      producto: { select: { nombre: true } },
    },
    orderBy: { id: 'asc' },
  },
} as const;

const CAMPOS_DETALLE = {
  ...CAMPOS_RESUMEN,
  nota: true,
  anuladaEn: true,
  anuladaPor: CAMPOS_PERSONA,
  motivoAnulacion: true,
  items: {
    select: {
      medida: true,
      unidades: true,
      producto: { select: { idPublico: true, nombre: true } },
      presentacion: true,
      cantidad: true,
      unidadesPorCaja: true,
      costo: true,
      costoUnitario: true,
      subtotal: true,
      precioAnterior: true,
      precioNuevo: true,
      tanda: { select: { restante: true } },
    },
    orderBy: { id: 'asc' },
  },
} as const;

type FilaResumen = Prisma.CompraGetPayload<{ select: typeof CAMPOS_RESUMEN }>;
type FilaDetalle = Prisma.CompraGetPayload<{ select: typeof CAMPOS_DETALLE }>;

function aResumen(fila: FilaResumen | FilaDetalle): CompraResumen {
  return {
    id: fila.idPublico,
    numero: fila.numero,
    fecha: diaDeColumna(fila.fecha),
    proveedor: fila.proveedor
      ? { id: fila.proveedor.idPublico, nombre: fila.proveedor.nombre }
      : null,
    numeroFactura: fila.numeroFactura,
    total: formatearImporte(fila.total),
    estado: fila.estado,
    descripcion: describirRenglones(
      fila.items.map((item) => ({
        descripcion: item.producto.nombre,
        cantidad: item.unidades,
        medida: item.medida,
      })),
    ),
    creadoEn: fila.creadoEn,
    cargadaPor: aPersona(fila.creadoPor),
  };
}

function aDetalle(fila: FilaDetalle): CompraDetalle {
  return {
    ...aResumen(fila),
    nota: fila.nota,
    items: fila.items.map((item) => ({
      productoId: item.producto.idPublico,
      descripcion: item.producto.nombre,
      medida: item.medida,
      presentacion: item.presentacion,
      cantidad: item.cantidad,
      unidadesPorCaja: item.unidadesPorCaja,
      costo: formatearImporte(item.costo),
      unidades: item.unidades,
      costoUnitario: formatearImporte(item.costoUnitario),
      subtotal: formatearImporte(item.subtotal),
      precioAnterior: item.precioAnterior
        ? formatearImporte(item.precioAnterior)
        : null,
      precioNuevo: item.precioNuevo ? formatearImporte(item.precioNuevo) : null,
      quedan: item.tanda?.restante ?? 0,
    })),
    anulacion: aAnulacion(
      fila.anuladaEn,
      fila.anuladaPor,
      fila.motivoAnulacion,
    ),
  };
}

/** Lo que se calcula de cada renglón antes de guardarlo. */
interface RenglonCalculado {
  productoId: number;
  medida: Medida;
  presentacion: RenglonCompra['presentacion'];
  cantidad: number;
  unidadesPorCaja: number | null;
  costo: Prisma.Decimal;
  unidades: number;
  costoUnitario: Prisma.Decimal;
  subtotal: Prisma.Decimal;
  costoAnterior: Prisma.Decimal | null;
  precioAnterior: Prisma.Decimal | null;
  precioNuevo: Prisma.Decimal | null;
}

/**
 * Las compras de mercadería: cada una suma stock (una tanda por renglón)
 * y actualiza el costo de sus productos. No se borran: se anulan, y lo
 * que habían traído sale del stock (regla 8).
 */
@Injectable()
export class ComprasService {
  constructor(private readonly prisma: PrismaService) {}

  registrar(
    comercioId: number,
    usuarioId: number,
    datos: CrearCompra,
  ): Promise<CompraDetalle> {
    return this.prisma.$transaction(async (tx) => {
      // Primero el número: ver src/comun/numeracion.ts.
      const numero = await siguienteNumeroDeCompra(tx, comercioId);
      const proveedorId = await this.proveedorDeLaCompra(
        tx,
        comercioId,
        datos.proveedorId,
      );
      const renglones = await this.calcularRenglones(tx, comercioId, datos);
      const total = renglones.reduce(
        (suma, renglon) => suma.plus(renglon.subtotal),
        new Prisma.Decimal(0),
      );
      if (total.gt(IMPORTE_MAXIMO)) {
        throw new BadRequestException(
          'El total de la compra supera el máximo permitido',
        );
      }

      const compra = await tx.compra.create({
        data: {
          idPublico: nuevoIdPublico(),
          comercioId,
          numero,
          proveedorId,
          fecha: columnaDeDia(datos.fecha ?? hoyEnArgentina()),
          numeroFactura: datos.numeroFactura ?? null,
          nota: datos.nota ?? null,
          total,
          creadoPorId: usuarioId,
          items: { create: renglones },
        },
        select: {
          id: true,
          items: { select: { id: true }, orderBy: { id: 'asc' } },
        },
      });

      // Cada renglón entra al stock como una tanda nueva.
      await entrarPorCompra(tx, {
        comercioId,
        compraId: compra.id,
        usuarioId,
        renglones: renglones.map((renglon, i) => ({
          compraItemId: compra.items[i].id,
          productoId: renglon.productoId,
          unidades: renglon.unidades,
          costoUnitario: renglon.costoUnitario,
        })),
      });
      await this.actualizarProductos(
        tx,
        comercioId,
        usuarioId,
        numero,
        renglones,
      );

      await registrarAuditoria(tx, {
        comercioId,
        usuarioId,
        accion: 'COMPRA_REGISTRADA',
        entidad: 'compra',
        entidadId: compra.id,
        despues: {
          numero,
          proveedorId,
          total: formatearImporte(total),
          renglones: renglones.length,
        },
      });
      return this.leerDetalle(tx, comercioId, compra.id);
    }, TX_CON_BLOQUEO);
  }

  /**
   * Anula una compra (regla 8): queda en el historial como ANULADA y lo
   * que había traído sale del stock, aunque ya se haya vendido una parte
   * (las ventas conservan su costo).
   */
  anular(
    comercioId: number,
    usuarioId: number,
    compraId: number,
    motivo: string,
  ): Promise<CompraDetalle> {
    return this.prisma.$transaction(async (tx) => {
      const compra = await tx.compra.findFirst({
        where: { id: compraId, comercioId },
        select: { id: true, estado: true, numero: true },
      });
      if (!compra) {
        throw new NotFoundException('No existe esa compra en este comercio');
      }
      // Solo si sigue activa: dos anulaciones a la vez no la anulan dos veces.
      const { count } = await tx.compra.updateMany({
        where: { id: compra.id, estado: 'ACTIVA' },
        data: {
          estado: 'ANULADA',
          anuladaEn: new Date(),
          anuladaPorId: usuarioId,
          motivoAnulacion: motivo,
        },
      });
      if (count === 0) {
        throw new ConflictException('La compra ya está anulada');
      }
      await sacarPorAnulacionDeCompra(tx, {
        comercioId,
        compraId: compra.id,
        usuarioId,
      });
      await registrarAuditoria(tx, {
        comercioId,
        usuarioId,
        accion: 'COMPRA_ANULADA',
        entidad: 'compra',
        entidadId: compra.id,
        antes: { estado: 'ACTIVA' },
        despues: { estado: 'ANULADA', motivo },
      });
      return this.leerDetalle(tx, comercioId, compra.id);
    }, TX_CON_BLOQUEO);
  }

  /** Compras del comercio, de la factura más reciente a la más vieja. */
  async listar(
    comercioId: number,
    filtro: FiltroCompras,
  ): Promise<Pagina<CompraResumen>> {
    const where: Prisma.CompraWhereInput = {
      comercioId,
      // Por el código: el de un proveedor de otro comercio no encuentra nada.
      proveedor: filtro.proveedorId
        ? { idPublico: filtro.proveedorId }
        : undefined,
      estado: filtro.estado,
      fecha:
        filtro.desde || filtro.hasta
          ? {
              ...(filtro.desde ? { gte: columnaDeDia(filtro.desde) } : {}),
              ...(filtro.hasta ? { lte: columnaDeDia(filtro.hasta) } : {}),
            }
          : undefined,
    };
    const [total, filas] = await this.prisma.$transaction([
      this.prisma.compra.count({ where }),
      this.prisma.compra.findMany({
        where,
        orderBy: [{ fecha: 'desc' }, { numero: 'desc' }],
        select: CAMPOS_RESUMEN,
        ...limitesDePagina(filtro),
      }),
    ]);
    return armarPagina(filas.map(aResumen), total, filtro);
  }

  obtener(comercioId: number, compraId: number): Promise<CompraDetalle> {
    return this.leerDetalle(this.prisma, comercioId, compraId);
  }

  private async leerDetalle(
    db: Prisma.TransactionClient,
    comercioId: number,
    compraId: number,
  ): Promise<CompraDetalle> {
    const fila = await db.compra.findFirst({
      where: { id: compraId, comercioId },
      select: CAMPOS_DETALLE,
    });
    if (!fila) {
      throw new NotFoundException('No existe esa compra en este comercio');
    }
    return aDetalle(fila);
  }

  /** El proveedor (id de la base) a partir de su código; null = sin proveedor. */
  private async proveedorDeLaCompra(
    tx: Prisma.TransactionClient,
    comercioId: number,
    codigo: string | null | undefined,
  ): Promise<number | null> {
    if (!codigo) return null;
    const proveedor = await tx.proveedor.findFirst({
      where: { idPublico: codigo, comercioId },
      select: { id: true, nombre: true, activo: true },
    });
    if (!proveedor) {
      throw new NotFoundException('No existe ese proveedor en este comercio');
    }
    if (!proveedor.activo) {
      throw new ConflictException(
        `El proveedor "${proveedor.nombre}" está dado de baja`,
      );
    }
    return proveedor.id;
  }

  /**
   * De cada renglón: lo que entra y lo que costó cada unidad, o el kilo (ver
   * cuenta-del-renglon.ts). Los productos tienen que ser de este comercio,
   * estar activos y venderse como dice el renglón.
   */
  private async calcularRenglones(
    tx: Prisma.TransactionClient,
    comercioId: number,
    datos: CrearCompra,
  ): Promise<RenglonCalculado[]> {
    const codigos = [...new Set(datos.items.map((item) => item.productoId))];
    const productos = await tx.producto.findMany({
      where: { comercioId, idPublico: { in: codigos } },
      select: {
        id: true,
        idPublico: true,
        nombre: true,
        medida: true,
        precio: true,
        costo: true,
        activo: true,
      },
    });
    const porCodigo = new Map(productos.map((p) => [p.idPublico, p]));

    return datos.items.map((item) => {
      const producto = porCodigo.get(item.productoId);
      if (!producto) {
        throw new NotFoundException(
          `No existe el producto ${item.productoId} en este comercio`,
        );
      }
      if (!producto.activo) {
        throw new ConflictException(
          `El producto "${producto.nombre}" está dado de baja: reactivalo para cargarle compras`,
        );
      }
      if (esPorPeso(producto.medida) !== item.porPeso) {
        throw new ConflictException(
          `Cambió cómo se vende "${producto.nombre}" (por unidad o por peso): sacalo y volvé a agregarlo.`,
        );
      }
      const costo = new Prisma.Decimal(item.costo);
      const cuenta = cuentaDelRenglon(
        { cantidad: item.cantidad, porCaja: item.porCaja, costo },
        producto.medida,
      );
      if (cuenta.costoUnitario.gt(IMPORTE_MAXIMO)) {
        throw new BadRequestException(
          `Revisá "${producto.nombre}": el kilo saldría más que el máximo permitido.`,
        );
      }
      const precioNuevo =
        item.nuevoPrecio && !producto.precio.equals(item.nuevoPrecio)
          ? new Prisma.Decimal(item.nuevoPrecio)
          : null;
      return {
        productoId: producto.id,
        medida: producto.medida,
        presentacion: item.presentacion,
        cantidad: item.cantidad,
        unidadesPorCaja: item.porCaja,
        costo,
        ...cuenta,
        costoAnterior: producto.costo,
        precioAnterior: precioNuevo ? producto.precio : null,
        precioNuevo,
      };
    });
  }

  /**
   * Lo que la compra cambia de cada producto además del stock: cuántas
   * trae su caja (para la próxima) y, si se pidió, el precio de venta.
   */
  private async actualizarProductos(
    tx: Prisma.TransactionClient,
    comercioId: number,
    usuarioId: number,
    numero: number,
    renglones: RenglonCalculado[],
  ): Promise<void> {
    for (const renglon of renglones) {
      if (renglon.unidadesPorCaja !== null) {
        await tx.producto.update({
          where: { id: renglon.productoId },
          data: { unidadesPorCaja: renglon.unidadesPorCaja },
        });
      }
      if (renglon.precioNuevo && renglon.precioAnterior) {
        await tx.producto.update({
          where: { id: renglon.productoId },
          data: { precio: renglon.precioNuevo },
        });
        await registrarAuditoria(tx, {
          comercioId,
          usuarioId,
          accion: 'PRODUCTO_PRECIO_MODIFICADO',
          entidad: 'producto',
          entidadId: renglon.productoId,
          antes: { precio: formatearImporte(renglon.precioAnterior) },
          despues: {
            precio: formatearImporte(renglon.precioNuevo),
            motivo: `Compra #${numero}`,
          },
        });
      }
    }
  }
}
