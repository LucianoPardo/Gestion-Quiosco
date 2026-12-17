import type {
  Codigo,
  ItemVentaNuevo,
  Medida,
  RenglonPedido,
} from '../../api/tipos';
import { aCentavos } from '../../utiles/formato';
import { gramosPorImporte, importePorGramos } from '../../utiles/medida';

/**
 * El carrito de la venta que se está armando. Es solo lógica (sin
 * pantalla), así se puede probar aparte.
 *
 * El precio que se muestra de cada producto es el de la lista; al
 * registrar, la API usa el precio vigente en ese momento (regla 6). La
 * excepción es un pedido: vale el precio que vio el cliente al pedir.
 */

export const CANTIDAD_MAXIMA = 999;

/** Lo que se agrega al carrito al tocar un producto. */
export interface ProductoElegido {
  id: Codigo;
  nombre: string;
  medida: Medida;
  precio: string;
}

/**
 * Una pesada: lo que se cobra y cuánto pesa. Se escribe uno de los dos (el
 * otro sale de la cuenta) y a la API se le manda ese. De una venta que se
 * está corrigiendo van los dos, para no cambiarle el peso.
 */
export interface Pesada {
  importe: string;
  gramos: number;
  segun: 'importe' | 'gramos' | 'ambos';
}

/** La balanza marcó $1.850: son 740 g. */
export function pesadaPorImporte(importe: string, precio: string): Pesada {
  return {
    importe,
    gramos: gramosPorImporte(importe, precio),
    segun: 'importe',
  };
}

/** Pesó 740 g: son $1.850. */
export function pesadaPorGramos(gramos: number, precio: string): Pesada {
  return {
    importe: importePorGramos(gramos, precio),
    gramos,
    segun: 'gramos',
  };
}

/** Algo que se pesó. Cada pesada es un renglón: no se juntan. */
export interface RenglonPeso {
  clave: string;
  tipo: 'peso';
  productoId: Codigo;
  nombre: string;
  medida: Medida;
  /** Por kilo. */
  precio: string;
  pesada: Pesada;
}

export type Renglon =
  | RenglonPeso
  | {
      clave: string;
      tipo: 'producto';
      productoId: Codigo;
      nombre: string;
      precio: string;
      cantidad: number;
    }
  | {
      clave: string;
      tipo: 'libre';
      nombre: string;
      precio: string;
      cantidad: number;
    };

export type AccionCarrito =
  | {
      tipo: 'agregarProducto';
      producto: { id: Codigo; nombre: string; precio: string };
    }
  | { tipo: 'agregarPesada'; producto: ProductoElegido; pesada: Pesada }
  | { tipo: 'cambiarPesada'; clave: string; pesada: Pesada }
  | { tipo: 'agregarLibre'; descripcion: string; precio: string }
  | { tipo: 'cambiarCantidad'; clave: string; cantidad: number }
  | { tipo: 'quitar'; clave: string }
  | { tipo: 'cargarPedido'; items: RenglonPedido[] }
  | { tipo: 'vaciar' };

// Para que cada renglón libre y cada pesada tenga su propia clave.
let siguiente = 1;

function limitar(cantidad: number): number {
  if (!Number.isFinite(cantidad)) return 1;
  return Math.min(CANTIDAD_MAXIMA, Math.max(1, Math.trunc(cantidad)));
}

export function carritoReducer(
  renglones: Renglon[],
  accion: AccionCarrito,
): Renglon[] {
  switch (accion.tipo) {
    case 'agregarProducto': {
      // Si ya está en el carrito, se suma uno más en el mismo renglón.
      const clave = `producto-${accion.producto.id}`;
      if (renglones.some((r) => r.clave === clave)) {
        return renglones.map((r) =>
          r.clave === clave && r.tipo !== 'peso'
            ? { ...r, cantidad: limitar(r.cantidad + 1) }
            : r,
        );
      }
      return [
        ...renglones,
        {
          clave,
          tipo: 'producto',
          productoId: accion.producto.id,
          nombre: accion.producto.nombre,
          precio: accion.producto.precio,
          cantidad: 1,
        },
      ];
    }
    case 'agregarPesada':
      return [
        ...renglones,
        {
          clave: `peso-${siguiente++}`,
          tipo: 'peso',
          productoId: accion.producto.id,
          nombre: accion.producto.nombre,
          medida: accion.producto.medida,
          precio: accion.producto.precio,
          pesada: accion.pesada,
        },
      ];
    case 'cambiarPesada':
      return renglones.map((r) =>
        r.clave === accion.clave && r.tipo === 'peso'
          ? { ...r, pesada: accion.pesada }
          : r,
      );
    case 'agregarLibre':
      return [
        ...renglones,
        {
          clave: `libre-${siguiente++}`,
          tipo: 'libre',
          nombre: accion.descripcion,
          precio: accion.precio,
          cantidad: 1,
        },
      ];
    case 'cambiarCantidad':
      return renglones.map((r) =>
        r.clave === accion.clave && r.tipo !== 'peso'
          ? { ...r, cantidad: limitar(accion.cantidad) }
          : r,
      );
    case 'quitar':
      return renglones.filter((r) => r.clave !== accion.clave);
    case 'cargarPedido':
      return accion.items.map((item) => ({
        clave: `producto-${item.productoId}`,
        tipo: 'producto',
        productoId: item.productoId,
        nombre: item.descripcion,
        precio: item.precioUnitario,
        cantidad: item.cantidad,
      }));
    case 'vaciar':
      return [];
  }
}

/** Lo que se cobra por un renglón, en centavos. */
export function subtotalEnCentavos(renglon: Renglon): number {
  return renglon.tipo === 'peso'
    ? aCentavos(renglon.pesada.importe)
    : aCentavos(renglon.precio) * renglon.cantidad;
}

/** Total del carrito en centavos (para sumar sin errores de redondeo). */
export function totalEnCentavos(renglones: Renglon[]): number {
  return renglones.reduce((total, r) => total + subtotalEnCentavos(r), 0);
}

/** Cuántas cosas lleva: cada pesada cuenta como una (una bolsa de pan). */
export function cuantosProductos(renglones: Renglon[]): number {
  return renglones.reduce(
    (suma, r) => suma + (r.tipo === 'peso' ? 1 : r.cantidad),
    0,
  );
}

/** Los renglones como los espera la API. */
export function aItemsDeVenta(renglones: Renglon[]): ItemVentaNuevo[] {
  return renglones.map((r) => {
    switch (r.tipo) {
      case 'producto':
        return { productoId: r.productoId, cantidad: r.cantidad };
      case 'peso':
        return {
          productoId: r.productoId,
          ...(r.pesada.segun === 'gramos' ? {} : { importe: r.pesada.importe }),
          ...(r.pesada.segun === 'importe' ? {} : { gramos: r.pesada.gramos }),
        };
      case 'libre':
        return {
          descripcion: r.nombre,
          precioUnitario: r.precio,
          cantidad: r.cantidad,
        };
    }
  });
}
