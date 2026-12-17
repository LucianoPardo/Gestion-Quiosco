import type {
  CatalogoParaPedir,
  Codigo,
  EstadoPedido,
  ProductoParaPedir,
  ResumenPedidos,
  TipoVenta,
} from '../api/tipos';
import type { VarianteInsignia } from '../componentes/Insignia';
import { aCentavos, pesos } from './formato';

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

/**
 * Lo que eligió: cuántos de cada producto. No guarda el precio a
 * propósito: sale siempre del catálogo, así el total que se ve es el de
 * los precios de ese momento.
 */
export type Eleccion = Record<Codigo, number>;

/** Cambia cuántos lleva de un producto; con 0 se saca. */
export function elegir(
  eleccion: Eleccion,
  productoId: Codigo,
  cantidad: number,
): Eleccion {
  const { [productoId]: _anterior, ...resto } = eleccion;
  const entera = Number.isFinite(cantidad) ? Math.trunc(cantidad) : 1;
  if (entera <= 0) return resto;
  return { ...eleccion, [productoId]: Math.min(entera, MAXIMO_POR_PRODUCTO) };
}

export interface RenglonElegido {
  producto: ProductoParaPedir;
  cantidad: number;
}

/**
 * Los renglones del pedido, en el orden del catálogo. Si un producto que
 * había elegido ya no está en la lista (lo dieron de baja), queda afuera.
 */
export function renglonesElegidos(
  productos: ProductoParaPedir[],
  eleccion: Eleccion,
): RenglonElegido[] {
  return productos.flatMap((producto) => {
    const cantidad = eleccion[producto.id];
    return cantidad ? [{ producto, cantidad }] : [];
  });
}

/** El total en centavos (para sumar sin errores de redondeo). */
export function totalElegido(renglones: RenglonElegido[]): number {
  return renglones.reduce(
    (total, { producto, cantidad }) =>
      total + aCentavos(producto.precio) * cantidad,
    0,
  );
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
    if (!fiado.puede) return 'Por ahora no podés pedir fiado.';
    if (
      fiado.disponible !== null &&
      totalElegido(renglones) > aCentavos(fiado.disponible)
    ) {
      return `Podés pedir fiado hasta ${pesos(fiado.disponible)}. Sacá algo o elegí pagar al retirar.`;
    }
  }
  return null;
}

// --------------------------------------------------------------- comercio

/** "Alfajor x2, Gaseosa x1" */
export function resumenDeRenglones(
  items: Array<{ descripcion: string; cantidad: number }>,
): string {
  return items.map((i) => `${i.descripcion} x${i.cantidad}`).join(', ');
}

/**
 * Aviso si de un renglón no alcanza lo que hay: "No hay", "Solo quedan 2".
 * null si alcanza, o si el producto está sin contar.
 */
export function avisoDeFaltante({
  cantidad,
  quedan,
}: {
  cantidad: number;
  quedan: number | null;
}): string | null {
  if (quedan === null || quedan >= cantidad) return null;
  if (quedan <= 0) return 'No hay';
  return quedan === 1 ? 'Solo queda 1' : `Solo quedan ${quedan}`;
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
