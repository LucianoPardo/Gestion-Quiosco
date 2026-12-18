import type { Prisma } from '../generated/prisma/client.js';
import { formatearImporte } from '../comun/dinero.js';
import { aPersona, CAMPOS_PERSONA } from '../comun/respuestas.js';
import { aNumeroParaEnlace } from '../whatsapp/telefono-whatsapp.js';
import { faltaPesar } from './reglas-pedidos.js';
import type {
  MiPedido,
  PedidoDelComercio,
  RenglonPedido,
} from './pedidos.schemas.js';

/** Lo que se lee de un pedido; lo comparten el cliente y el comercio. */
export const CAMPOS_PEDIDO = {
  idPublico: true,
  numero: true,
  estado: true,
  tipo: true,
  nota: true,
  total: true,
  creadoEn: true,
  listoEn: true,
  cerradoEn: true,
  cerradoPor: CAMPOS_PERSONA,
  motivo: true,
  venta: { select: { idPublico: true, numero: true, total: true } },
  cliente: { select: { idPublico: true, nombre: true, telefono: true } },
  items: {
    select: {
      producto: { select: { idPublico: true, stock: true, precio: true } },
      descripcion: true,
      medida: true,
      precioUnitario: true,
      cantidad: true,
      piezas: true,
      gramosPesados: true,
      subtotal: true,
    },
    orderBy: { id: 'asc' },
  },
} as const;

export type FilaPedido = Prisma.PedidoGetPayload<{
  select: typeof CAMPOS_PEDIDO;
}>;

function aRenglon(item: FilaPedido['items'][number]): RenglonPedido {
  return {
    productoId: item.producto.idPublico,
    descripcion: item.descripcion,
    medida: item.medida,
    precioUnitario: formatearImporte(item.precioUnitario),
    cantidad: item.cantidad,
    piezas: item.piezas,
    pesado: item.gramosPesados,
    subtotal: item.subtotal === null ? null : formatearImporte(item.subtotal),
  };
}

/**
 * Cuánto es. Una vez entregado vale lo que se cobró: al retirarlo se puede
 * sumar o sacar algo, y lo que va por peso se puede pesar recién ahí.
 */
function aTotal(fila: FilaPedido): Pick<MiPedido, 'total' | 'totalConfirmado'> {
  return fila.venta
    ? { total: formatearImporte(fila.venta.total), totalConfirmado: true }
    : {
        total: formatearImporte(fila.total),
        totalConfirmado: !fila.items.some(faltaPesar),
      };
}

/**
 * El pedido como lo ve el cliente: sin cuántas unidades quedan ni quién lo
 * atendió en el comercio.
 */
export function aMiPedido(fila: FilaPedido): MiPedido {
  return {
    id: fila.idPublico,
    numero: fila.numero,
    estado: fila.estado,
    tipo: fila.tipo,
    nota: fila.nota,
    ...aTotal(fila),
    creadoEn: fila.creadoEn,
    cerradoEn: fila.cerradoEn,
    motivo: fila.motivo,
    ventaId: fila.venta?.idPublico ?? null,
    items: fila.items.map(aRenglon),
  };
}

/** El pedido como lo ve el comercio. */
export function aPedidoDelComercio(fila: FilaPedido): PedidoDelComercio {
  return {
    id: fila.idPublico,
    numero: fila.numero,
    estado: fila.estado,
    tipo: fila.tipo,
    nota: fila.nota,
    ...aTotal(fila),
    creadoEn: fila.creadoEn,
    listoEn: fila.listoEn,
    cerradoEn: fila.cerradoEn,
    cerradoPor: fila.cerradoPor ? aPersona(fila.cerradoPor) : null,
    motivo: fila.motivo,
    venta: fila.venta
      ? { id: fila.venta.idPublico, numero: fila.venta.numero }
      : null,
    cliente: {
      id: fila.cliente.idPublico,
      nombre: fila.cliente.nombre,
      telefono: fila.cliente.telefono,
      whatsapp: aNumeroParaEnlace(fila.cliente.telefono),
    },
    items: fila.items.map((item) => ({
      ...aRenglon(item),
      quedan: item.producto.stock,
      precioDeHoy: formatearImporte(item.producto.precio),
    })),
  };
}
