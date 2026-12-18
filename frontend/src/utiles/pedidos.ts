import type {
  CatalogoParaPedir,
  Codigo,
  EstadoPedido,
  ItemDePedido,
  Medida,
  MiPedido,
  ProductoParaPedir,
  RenglonPedido,
  ResumenPedidos,
  TipoVenta,
} from '../api/tipos';
import type { VarianteInsignia } from '../componentes/Insignia';
import { aCentavos, pesos, unidades } from './formato';
import {
  cantidadCorta,
  esPorPeso,
  importePorGramos,
  textoCantidad,
  textoPeso,
} from './medida';

/**
 * Los pedidos de los clientes: cómo se cuentan en la pantalla y cómo se
 * arma uno. Es solo lógica (sin pantalla), así se puede probar aparte.
 */

interface EtiquetaEstado {
  texto: string;
  variante: VarianteInsignia;
}

/** El estado, contado al cliente que pidió. */
export const ESTADO_PARA_CLIENTE: Record<EstadoPedido, EtiquetaEstado> = {
  PENDIENTE: { texto: 'Enviado', variante: 'atencion' },
  LISTO: { texto: 'Listo para retirar', variante: 'bien' },
  ENTREGADO: { texto: 'Entregado', variante: 'neutra' },
  CANCELADO: { texto: 'Lo cancelaste', variante: 'neutra' },
  RECHAZADO: { texto: 'No lo pudieron tomar', variante: 'error' },
};

/** El mismo estado, contado a quien atiende. */
export const ESTADO_PARA_COMERCIO: Record<EstadoPedido, EtiquetaEstado> = {
  PENDIENTE: { texto: 'Para preparar', variante: 'atencion' },
  LISTO: { texto: 'Listo para retirar', variante: 'bien' },
  ENTREGADO: { texto: 'Entregado', variante: 'bien' },
  CANCELADO: { texto: 'Lo canceló el cliente', variante: 'neutra' },
  RECHAZADO: { texto: 'Rechazado', variante: 'error' },
};

/** Los que todavía esperan algo: prepararlos o retirarlos. */
export function estaAbierto({ estado }: { estado: EstadoPedido }): boolean {
  return estado === 'PENDIENTE' || estado === 'LISTO';
}

// ------------------------------------------------- armar un pedido (cliente)

/** Como máximo de cada producto, igual que el backend. */
export const MAXIMO_POR_PRODUCTO = 99;
/** Como máximo de productos distintos, igual que el backend. */
export const MAXIMO_DE_PRODUCTOS = 30;
/** Entre cuántos gramos se puede pedir, igual que el backend. */
export const GRAMOS_MINIMOS_DEL_PEDIDO = 50;
export const GRAMOS_MAXIMOS_DEL_PEDIDO = 20_000;

/**
 * Cuánto quiere de un producto: las unidades; o, si va por peso, los gramos
 * ("medio kilo") o las piezas ("5 bollitos").
 */
export type Cuanto =
  { cantidad: number } | { gramos: number } | { piezas: number };

/**
 * Lo que eligió: cuánto de cada producto. No guarda el precio a propósito:
 * sale siempre del catálogo, así el total que se ve es el de los precios de
 * ese momento.
 */
export type Eleccion = Record<Codigo, Cuanto>;

/** Cambia cuánto lleva de un producto; con 0 se saca. */
export function elegir(
  eleccion: Eleccion,
  productoId: Codigo,
  cuanto: Cuanto,
): Eleccion {
  const { [productoId]: _anterior, ...resto } = eleccion;
  const limitado = limitar(cuanto);
  return limitado === null ? resto : { ...eleccion, [productoId]: limitado };
}

function limitar(cuanto: Cuanto): Cuanto | null {
  if ('gramos' in cuanto) return cuanto.gramos > 0 ? cuanto : null;
  if ('piezas' in cuanto) return cuanto.piezas > 0 ? cuanto : null;
  const entera = Number.isFinite(cuanto.cantidad)
    ? Math.trunc(cuanto.cantidad)
    : 1;
  return entera <= 0
    ? null
    : { cantidad: Math.min(entera, MAXIMO_POR_PRODUCTO) };
}

export interface RenglonElegido {
  producto: ProductoParaPedir;
  cuanto: Cuanto;
}

/**
 * Los renglones del pedido, en el orden del catálogo. Si un producto que
 * había elegido ya no está en la lista (lo dieron de baja), o ahora se vende
 * de otra forma (por unidad o por peso), queda afuera.
 */
export function renglonesElegidos(
  productos: ProductoParaPedir[],
  eleccion: Eleccion,
): RenglonElegido[] {
  return productos.flatMap((producto) => {
    const cuanto = eleccion[producto.id];
    return cuanto && 'cantidad' in cuanto !== esPorPeso(producto.medida)
      ? [{ producto, cuanto }]
      : [];
  });
}

/**
 * Cuánto es un renglón, en centavos. Por gramos es aproximado; de "5
 * bollitos" no se sabe hasta pesarlos: null.
 */
export function subtotalElegido({
  producto,
  cuanto,
}: RenglonElegido): number | null {
  if ('piezas' in cuanto) return null;
  return 'gramos' in cuanto
    ? aCentavos(importePorGramos(cuanto.gramos, producto.precio))
    : aCentavos(producto.precio) * cuanto.cantidad;
}

/**
 * El total en centavos (para sumar sin errores de redondeo). Lo que pidió
 * por piezas no suma: todavía no tiene importe.
 */
export function totalElegido(renglones: RenglonElegido[]): number {
  return renglones.reduce((total, r) => total + (subtotalElegido(r) ?? 0), 0);
}

/** Cuántas cosas lleva: lo que va por peso cuenta como una. */
export function cuantosElegidos(renglones: RenglonElegido[]): number {
  return renglones.reduce(
    (suma, { cuanto }) => suma + ('cantidad' in cuanto ? cuanto.cantidad : 1),
    0,
  );
}

/** "500 g" o "5 unidades": lo que eligió de algo que va por peso. */
export function textoCuanto(cuanto: Cuanto): string {
  if ('gramos' in cuanto) return textoPeso(cuanto.gramos);
  return textoCantidad(
    'piezas' in cuanto ? cuanto.piezas : cuanto.cantidad,
    'UNIDAD',
  );
}

/** Los renglones como los espera la API. */
export function aItemsDePedido(renglones: RenglonElegido[]): ItemDePedido[] {
  return renglones.map(({ producto, cuanto }) =>
    'piezas' in cuanto
      ? { productoId: producto.id, ...cuanto, precioVisto: producto.precio }
      : { productoId: producto.id, ...cuanto },
  );
}

/**
 * El total, dicho según lo que se sabe: "$4.950"; si falta pesar, "Unos
 * $4.950"; y si hay algo pedido por piezas, que todavía no tiene importe,
 * "$4.950 + lo que se pese".
 */
export function textoTotal({
  total,
  confirmado,
  hayPiezas,
}: {
  total: string;
  /** Ya está todo pesado (o no lleva nada por peso). */
  confirmado: boolean;
  /** Lleva algo sin importe. */
  hayPiezas: boolean;
}): string {
  if (confirmado) return pesos(total);
  if (!hayPiezas) return `Unos ${pesos(total)}`;
  return aCentavos(total) === 0
    ? 'Se confirma al pesar'
    : `${pesos(total)} + lo que se pese`;
}

/**
 * Qué falta para poder mandarlo, o null si está listo. (El servidor lo
 * vuelve a revisar todo: esto es para avisar antes.)
 */
export function motivoParaNoMandar(
  renglones: RenglonElegido[],
  tipo: TipoVenta,
  fiado: CatalogoParaPedir['fiado'],
): string | null {
  if (renglones.length > MAXIMO_DE_PRODUCTOS) {
    return `Un pedido puede tener hasta ${MAXIMO_DE_PRODUCTOS} productos distintos.`;
  }
  const agotado = renglones.find(({ producto }) => !producto.disponible);
  if (agotado) {
    return `Ya no queda "${agotado.producto.nombre}": sacalo para mandar el pedido.`;
  }
  if (tipo === 'CREDITO') {
    if (!fiado?.puede) return 'Por ahora no podés pedir fiado.';
    if (
      fiado.disponible !== null &&
      totalElegido(renglones) > aCentavos(fiado.disponible)
    ) {
      return `Podés pedir fiado hasta ${pesos(fiado.disponible)}. Sacá algo o elegí pagar al retirar.`;
    }
  }
  return null;
}

// ------------------------------------------- un pedido hecho (los dos lados)

type ComoSePidio = Pick<
  RenglonPedido,
  'medida' | 'cantidad' | 'piezas' | 'pesado'
>;

/** Si todavía hay que pasarlo por la balanza. */
export function faltaPesar({
  medida,
  pesado,
}: {
  medida: Medida;
  pesado: number | null;
}): boolean {
  return esPorPeso(medida) && pesado === null;
}

/** Lo que pidió: "3", "5" (bollitos) o "500 g". */
export function loPedido({ medida, cantidad, piezas }: ComoSePidio): string {
  return piezas !== null
    ? unidades(piezas)
    : cantidadCorta(cantidad ?? 0, medida);
}

/** Lo que lleva: lo que pesó, si ya se pesó; si no, lo que pidió. */
export function loQueLleva(item: ComoSePidio): string {
  return item.pesado !== null ? textoPeso(item.pesado) : loPedido(item);
}

/** Si loQueLleva son gramos (y no unidades ni bollitos). */
function vaEnGramos({ medida, piezas, pesado }: ComoSePidio): boolean {
  return pesado !== null || (piezas === null && esPorPeso(medida));
}

/** "3 × Alfajor", "5 × Pan francés" o "480 g de Pan francés". */
export function textoRenglon(
  item: ComoSePidio & { descripcion: string },
): string {
  return `${loQueLleva(item)} ${vaEnGramos(item) ? 'de' : '×'} ${item.descripcion}`;
}

/** "$1.350"; sin pesar, "unos $1.400" o "a pesar". */
export function textoImporte(
  item: Pick<RenglonPedido, 'medida' | 'pesado' | 'subtotal'>,
): string {
  if (item.subtotal === null) return 'a pesar';
  return `${faltaPesar(item) ? 'unos ' : ''}${pesos(item.subtotal)}`;
}

/** El total de un pedido ya hecho: ver textoTotal. */
export function textoTotalDelPedido(
  pedido: Pick<MiPedido, 'total' | 'totalConfirmado'> & {
    items: Array<Pick<RenglonPedido, 'subtotal'>>;
  },
): string {
  return textoTotal({
    total: pedido.total,
    confirmado: pedido.totalConfirmado,
    hayPiezas: pedido.items.some((item) => item.subtotal === null),
  });
}

/**
 * "Alfajor x2, Pan francés 480 g · $3.750", para los que ya se cerraron. Si
 * se cortó antes de pesarlo, va sin el total: nunca se supo cuánto era.
 */
export function resumenDelPedido(
  pedido: Pick<MiPedido, 'total' | 'totalConfirmado'> & {
    items: Array<ComoSePidio & { descripcion: string }>;
  },
): string {
  const renglones = pedido.items
    .map(
      (item) =>
        `${item.descripcion} ${vaEnGramos(item) ? '' : 'x'}${loQueLleva(item)}`,
    )
    .join(', ');
  return pedido.totalConfirmado
    ? `${renglones} · ${pesos(pedido.total)}`
    : renglones;
}

// --------------------------------------------------------------- comercio

/**
 * Aviso si de un renglón no alcanza lo que hay: "No hay", "Solo quedan 2",
 * "Solo quedan 300 g". null si alcanza, o si el producto está sin contar. De
 * "5 bollitos" no se sabe cuánto pesan: solo avisa si no hay nada.
 */
export function avisoDeFaltante({
  medida,
  cantidad,
  pesado,
  quedan,
}: Pick<RenglonPedido, 'medida' | 'cantidad' | 'pesado'> & {
  quedan: number | null;
}): string | null {
  if (quedan === null) return null;
  if (quedan <= 0) return 'No hay';
  if (quedan >= (pesado ?? cantidad ?? 0)) return null;
  const uno = quedan === (esPorPeso(medida) ? 1000 : 1);
  return `Solo ${uno ? 'queda' : 'quedan'} ${cantidadCorta(quedan, medida)}`;
}

/** "2 para preparar y 1 listo para retirar", para la tarjeta de Inicio. */
export function textoDePendientes({
  pendientes,
  listos,
}: Pick<ResumenPedidos, 'pendientes' | 'listos'>): string {
  const partes: string[] = [];
  if (pendientes > 0) partes.push(`${pendientes} para preparar`);
  if (listos > 0) {
    partes.push(`${listos} ${listos === 1 ? 'listo' : 'listos'} para retirar`);
  }
  return partes.length > 0 ? partes.join(' y ') : 'No hay pedidos pendientes';
}

/** El mensaje que manda el comercio, desde su WhatsApp, cuando está listo. */
export function textoPedidoListo(
  comercio: string,
  pedido: { numero: number; total: string; cliente: { nombre: string } },
): string {
  return `Hola ${pedido.cliente.nombre}, tu pedido #${pedido.numero} de ${comercio} ya está listo para retirar. Total: ${pesos(pedido.total)}. ¡Te esperamos!`;
}
