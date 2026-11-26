import type { ItemVentaNuevo } from '../../api/tipos';
import { aCentavos } from '../../utiles/formato';

/**
 * El carrito de la venta que se está armando. Es solo lógica (sin
 * pantalla), así se puede probar aparte.
 *
 * El precio que se muestra de cada producto es el de la lista; al
 * registrar, la API usa el precio vigente en ese momento (regla 6).
 */

export const CANTIDAD_MAXIMA = 999;

export type Renglon =
  | {
      clave: string;
      tipo: 'producto';
      productoId: number;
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
      producto: { id: number; nombre: string; precio: string };
    }
  | { tipo: 'agregarLibre'; descripcion: string; precio: string }
  | { tipo: 'cambiarCantidad'; clave: string; cantidad: number }
  | { tipo: 'quitar'; clave: string }
  | { tipo: 'vaciar' };

let siguienteLibre = 1;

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
          r.clave === clave ? { ...r, cantidad: limitar(r.cantidad + 1) } : r,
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
    case 'agregarLibre':
      return [
        ...renglones,
        {
          clave: `libre-${siguienteLibre++}`,
          tipo: 'libre',
          nombre: accion.descripcion,
          precio: accion.precio,
          cantidad: 1,
        },
      ];
    case 'cambiarCantidad':
      return renglones.map((r) =>
        r.clave === accion.clave
          ? { ...r, cantidad: limitar(accion.cantidad) }
          : r,
      );
    case 'quitar':
      return renglones.filter((r) => r.clave !== accion.clave);
    case 'vaciar':
      return [];
  }
}

/** Total del carrito en centavos (para sumar sin errores de redondeo). */
export function totalEnCentavos(renglones: Renglon[]): number {
  return renglones.reduce(
    (total, r) => total + aCentavos(r.precio) * r.cantidad,
    0,
  );
}

/** Los renglones como los espera la API. */
export function aItemsDeVenta(renglones: Renglon[]): ItemVentaNuevo[] {
  return renglones.map((r) =>
    r.tipo === 'producto'
      ? { productoId: r.productoId, cantidad: r.cantidad }
      : {
          descripcion: r.nombre,
          precioUnitario: r.precio,
          cantidad: r.cantidad,
        },
  );
}

/**
 * Lee un precio escrito a mano ("1500", "1500,50", "1.500,50") y lo
 * devuelve como "1500.50", o null si no es válido.
 */
export function leerPrecio(texto: string): string | null {
  let limpio = texto.trim().replace(/\s|\$/g, '');
  // "1.500,50" → "1500.50"; "1500,5" → "1500.5"
  if (limpio.includes(','))
    limpio = limpio.replace(/\./g, '').replace(',', '.');
  if (!/^\d{1,10}(\.\d{1,2})?$/.test(limpio)) return null;
  const valor = Number(limpio);
  return valor > 0 ? valor.toFixed(2) : null;
}
