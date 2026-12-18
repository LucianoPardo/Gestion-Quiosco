import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { AuthorizationService } from '@nestjs/authorization';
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
import { siguienteNumeroDeVenta } from '../comun/numeracion.js';
import { tomarPedidoParaEntregar } from '../pedidos/estado-pedido.js';
import { aAnulacion, aPersona, CAMPOS_PERSONA } from '../comun/respuestas.js';
import { TX_CON_BLOQUEO } from '../clientes/bloqueo-cliente.js';
import { ComercioPolicy } from '../comercios/comercio.policy.js';
import type { UsuarioAutenticado } from '../auth/usuario-autenticado.js';
import { marcarVentaAnulada } from './anular-venta.js';
import { descontarPorVenta } from '../stock/movimientos-stock.js';
import { armarRenglones, describirRenglones } from './renglones.js';
import type { TipoDeVenta } from './tipos-venta/tipo-de-venta.js';
import { Eventos } from '../comun/eventos.js';
import { VentaAlContado } from './tipos-venta/venta-al-contado.js';
import { VentaACredito } from './tipos-venta/venta-a-credito.js';
import { idDeClientePorCodigo } from '../clientes/codigo-cliente.js';
import type {
  CorregirVenta,
  CrearVenta,
  FiltroVentas,
  VentaDetalle,
  VentaResumen,
} from './ventas.schemas.js';
import { nuevoIdPublico } from '../comun/id-publico.js';

/** Del cliente sale su código, no el id de la base. */
const CLIENTE = { select: { idPublico: true, nombre: true } } as const;

const CAMPOS_RESUMEN = {
  id: true,
  idPublico: true,
  numero: true,
  creadoEn: true,
  tipo: true,
  estado: true,
  total: true,
  cliente: CLIENTE,
  creadoPor: CAMPOS_PERSONA,
  items: {
    select: { descripcion: true, cantidad: true, medida: true },
    orderBy: { id: 'asc' },
  },
} as const;

const CAMPOS_DETALLE = {
  ...CAMPOS_RESUMEN,
  esSaldoInicial: true,
  anuladaEn: true,
  anuladaPor: CAMPOS_PERSONA,
  motivoAnulacion: true,
  // De las ventas enlazadas y de los productos salen sus códigos.
  reemplazaAVenta: { select: { idPublico: true, numero: true } },
  reemplazadaPor: { select: { idPublico: true, numero: true } },
  items: {
    select: {
      producto: { select: { idPublico: true } },
      descripcion: true,
      medida: true,
      precioUnitario: true,
      cantidad: true,
      subtotal: true,
    },
    orderBy: { id: 'asc' },
  },
} as const;

/** Lo que hace falta saber de una venta para anularla. */
const CAMPOS_PARA_ANULAR = {
  id: true,
  tipo: true,
  clienteId: true,
  total: true,
  estado: true,
  esSaldoInicial: true,
} as const;

type FilaResumen = Prisma.VentaGetPayload<{ select: typeof CAMPOS_RESUMEN }>;
type FilaDetalle = Prisma.VentaGetPayload<{ select: typeof CAMPOS_DETALLE }>;
type FilaParaAnular = Prisma.VentaGetPayload<{
  select: typeof CAMPOS_PARA_ANULAR;
}>;

/** De la venta sale su código, no el id de la base. */
function aResumen(fila: FilaResumen): VentaResumen {
  return {
    id: fila.idPublico,
    numero: fila.numero,
    creadoEn: fila.creadoEn,
    tipo: fila.tipo,
    estado: fila.estado,
    total: formatearImporte(fila.total),
    descripcion: describirRenglones(fila.items),
    cliente: fila.cliente
      ? { id: fila.cliente.idPublico, nombre: fila.cliente.nombre }
      : null,
    vendidoPor: aPersona(fila.creadoPor),
  };
}

function aDetalle(fila: FilaDetalle): VentaDetalle {
  return {
    ...aResumen(fila),
    esSaldoInicial: fila.esSaldoInicial,
    items: fila.items.map((item) => ({
      productoId: item.producto?.idPublico ?? null,
      descripcion: item.descripcion,
      medida: item.medida,
      precioUnitario: formatearImporte(item.precioUnitario),
      cantidad: item.cantidad,
      subtotal: formatearImporte(item.subtotal),
    })),
    anulacion: aAnulacion(
      fila.anuladaEn,
      fila.anuladaPor,
      fila.motivoAnulacion,
    ),
    reemplazaAVentaId: fila.reemplazaAVenta?.idPublico ?? null,
    reemplazaANumero: fila.reemplazaAVenta?.numero ?? null,
    reemplazadaPorVentaId: fila.reemplazadaPor?.idPublico ?? null,
    reemplazadaPorNumero: fila.reemplazadaPor?.numero ?? null,
  };
}

/**
 * El cliente de la venta (id de la base) a partir del código que llega en
 * el pedido; null = consumidor final.
 */
function clienteDeLaVenta(
  tx: Prisma.TransactionClient,
  comercioId: number,
  datos: CrearVenta,
): Promise<number | null> {
  return datos.clienteId
    ? idDeClientePorCodigo(tx, comercioId, datos.clienteId)
    : Promise.resolve(null);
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
    private readonly authorization: AuthorizationService,
    private readonly eventos: Eventos,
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
  async registrar(
    comercioId: number,
    usuarioId: number,
    datos: CrearVenta,
  ): Promise<VentaDetalle> {
    const { venta, clienteId } = await this.prisma.$transaction(async (tx) => {
      // Primero el número: ver src/comun/numeracion.ts.
      const numero = await siguienteNumeroDeVenta(tx, comercioId);
      const clienteId = await clienteDeLaVenta(tx, comercioId, datos);
      // Si se entrega un pedido, se toma ahora: si otro ya lo entregó, no
      // hay venta; y si la venta no se puede hacer, el pedido queda como
      // estaba (todo está en la misma transacción).
      const pedido = datos.pedidoId
        ? await tomarPedidoParaEntregar(tx, {
            comercioId,
            codigo: datos.pedidoId,
            clienteId,
            usuarioId,
          })
        : null;
      const venta = await this.crearVenta(
        tx,
        comercioId,
        usuarioId,
        datos,
        clienteId,
        numero,
        null,
        pedido?.precios,
      );
      if (pedido) {
        await tx.pedido.update({
          where: { id: pedido.id },
          data: { ventaId: venta.id },
        });
        await registrarAuditoria(tx, {
          comercioId,
          usuarioId,
          accion: 'PEDIDO_ENTREGADO',
          entidad: 'pedido',
          entidadId: pedido.id,
          despues: { numero: pedido.numero, ventaNumero: numero },
        });
      }
      return { venta, clienteId };
    }, TX_CON_BLOQUEO);

    // Patrón Observer: con la venta ya guardada, se anuncia que pasó. Quien
    // esté suscripto (por ejemplo, el comprobante por WhatsApp) reacciona
    // por su cuenta, sin demorar ni poner en riesgo la venta.
    this.eventos.emitir('venta.registrada', {
      comercioId,
      ventaId: venta.id,
      numero: venta.detalle.numero,
      tipo: venta.detalle.tipo,
      clienteId,
      total: venta.detalle.total,
    });
    return venta.detalle;
  }

  /**
   * Anula una venta (regla 8): queda en el historial como ANULADA y deja
   * de contar para el saldo. La estrategia del tipo de venta revisa que
   * el resultado quede en regla. El saldo inicial solo lo anula el dueño.
   */
  anular(
    comercioId: number,
    usuario: UsuarioAutenticado,
    ventaId: number,
    motivo: string,
  ): Promise<VentaDetalle> {
    return this.prisma.$transaction(async (tx) => {
      const venta = await this.buscarParaAnular(tx, comercioId, ventaId);
      if (venta.esSaldoInicial) {
        // 403 si no es el dueño: el saldo inicial es cosa suya.
        await this.authorization.authorize(
          ComercioPolicy,
          'administrar',
          usuario,
          comercioId,
        );
      }

      await marcarVentaAnulada(tx, venta.id, usuario.id, motivo);
      // Se elige la estrategia según el tipo, y se la usa sin saber cuál es.
      await this.tipos[venta.tipo].validarAnulacion(tx, {
        ...venta,
        comercioId,
      });
      await registrarAuditoria(tx, {
        comercioId,
        usuarioId: usuario.id,
        accion: 'VENTA_ANULADA',
        entidad: 'venta',
        entidadId: venta.id,
        antes: { estado: 'ACTIVA' },
        despues: { estado: 'ANULADA', motivo },
      });
      return this.leerDetalle(tx, comercioId, venta.id);
    }, TX_CON_BLOQUEO);
  }

  /**
   * Corrige una venta: anula la original y registra la correcta, que
   * queda enlazada con ella. Todo en una transacción: si la nueva no se
   * puede registrar (por ejemplo, porque pasa el límite de crédito), la
   * original sigue como estaba.
   */
  corregir(
    comercioId: number,
    usuarioId: number,
    ventaId: number,
    datos: CorregirVenta,
  ): Promise<VentaDetalle> {
    return this.prisma.$transaction(async (tx) => {
      // La venta correcta lleva el número siguiente del talonario. Se pide
      // primero: ver src/comun/numeracion.ts.
      const numero = await siguienteNumeroDeVenta(tx, comercioId);
      const original = await this.buscarParaAnular(tx, comercioId, ventaId);
      if (original.esSaldoInicial) {
        throw new ConflictException(
          'El saldo inicial se corrige desde la ficha del cliente (PUT /clientes/:clienteId/saldo-inicial)',
        );
      }

      await marcarVentaAnulada(tx, original.id, usuarioId, datos.motivo);
      const clienteId = await clienteDeLaVenta(tx, comercioId, datos);
      // Primero se registra la nueva (con el saldo ya sin la original) y
      // después se revisa que anular la original no deje saldo a favor.
      const nueva = await this.crearVenta(
        tx,
        comercioId,
        usuarioId,
        datos,
        clienteId,
        numero,
        original.id,
      );
      // Si la original entregó un pedido, ahora lo entrega la correcta: el
      // cliente abre la que vale, no la anulada.
      await tx.pedido.updateMany({
        where: { comercioId, ventaId: original.id },
        data: { ventaId: nueva.id },
      });
      await this.tipos[original.tipo].validarAnulacion(tx, {
        ...original,
        comercioId,
      });
      await registrarAuditoria(tx, {
        comercioId,
        usuarioId,
        accion: 'VENTA_CORREGIDA',
        entidad: 'venta',
        entidadId: original.id,
        antes: { estado: 'ACTIVA' },
        despues: {
          estado: 'ANULADA',
          motivo: datos.motivo,
          reemplazadaPorVentaId: nueva.id,
        },
      });
      return nueva.detalle;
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
      // Por el código: el de un cliente de otro comercio no encuentra nada.
      cliente: filtro.clienteId ? { idPublico: filtro.clienteId } : undefined,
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

  obtener(comercioId: number, ventaId: number): Promise<VentaDetalle> {
    return this.leerDetalle(this.prisma, comercioId, ventaId);
  }

  /**
   * Arma los renglones, deja que la estrategia del tipo revise sus
   * reglas y guarda la venta con su auditoría. Devuelve el id de la base
   * (para el aviso y la auditoría) y la venta como la ve la API.
   */
  private async crearVenta(
    tx: Prisma.TransactionClient,
    comercioId: number,
    usuarioId: number,
    datos: CrearVenta,
    clienteId: number | null,
    numero: number,
    reemplazaAVentaId: number | null,
    preciosAcordados?: ReadonlyMap<number, Prisma.Decimal>,
  ): Promise<{ id: number; detalle: VentaDetalle }> {
    const { renglones, total } = await armarRenglones(
      tx,
      comercioId,
      datos.items,
      preciosAcordados,
    );

    // Se elige la estrategia según el tipo, y se la usa sin saber cuál es.
    const tipoDeVenta = this.tipos[datos.tipo];
    await tipoDeVenta.validarRegistro(tx, { comercioId, clienteId, total });

    const venta = await tx.venta.create({
      data: {
        idPublico: nuevoIdPublico(),
        comercioId,
        numero,
        clienteId,
        tipo: datos.tipo,
        total,
        creadoPorId: usuarioId,
        reemplazaAVentaId,
        items: { create: renglones },
      },
      select: CAMPOS_DETALLE,
    });
    // El stock baja en la misma transacción: o se guardan las dos cosas o
    // ninguna. De ahí sale el costo de cada producto, según el método del
    // comercio (PEPS o promedio), y queda fijo en sus renglones (regla 6).
    const costos = await descontarPorVenta(tx, {
      comercioId,
      ventaId: venta.id,
      usuarioId,
      renglones,
    });
    for (const [productoId, costoUnitario] of costos) {
      await tx.ventaItem.updateMany({
        where: { ventaId: venta.id, productoId },
        data: { costoUnitario },
      });
    }
    await registrarAuditoria(tx, {
      comercioId,
      usuarioId,
      accion: 'VENTA_REGISTRADA',
      entidad: 'venta',
      entidadId: venta.id,
      despues: {
        numero,
        tipo: venta.tipo,
        clienteId,
        total: formatearImporte(total),
        renglones: renglones.length,
        reemplazaAVentaId,
      },
    });
    return { id: venta.id, detalle: aDetalle(venta) };
  }

  private async buscarParaAnular(
    tx: Prisma.TransactionClient,
    comercioId: number,
    ventaId: number,
  ): Promise<FilaParaAnular> {
    const venta = await tx.venta.findFirst({
      where: { id: ventaId, comercioId },
      select: CAMPOS_PARA_ANULAR,
    });
    if (!venta) {
      throw new NotFoundException('No existe esa venta en este comercio');
    }
    if (venta.estado === 'ANULADA') {
      throw new ConflictException('La venta ya está anulada');
    }
    return venta;
  }

  private async leerDetalle(
    db: Prisma.TransactionClient,
    comercioId: number,
    ventaId: number,
  ): Promise<VentaDetalle> {
    const venta = await db.venta.findFirst({
      where: { id: ventaId, comercioId },
      select: CAMPOS_DETALLE,
    });
    if (!venta) {
      throw new NotFoundException('No existe esa venta en este comercio');
    }
    return aDetalle(venta);
  }
}
