import type { Producto, VentaDetalle } from '../../api/tipos';
import { aCentavos, pesos } from '../../utiles/formato';
import type { Renglon } from '../vender/carrito';

type ItemVendido = VentaDetalle['items'][number];

/**
 * Los renglones de una venta, listos para editarlos en el carrito al
 * corregirla. Los productos llevan el precio de HOY: al registrar la
 * corrección, la API usa el precio vigente (regla 6). Los renglones libres
 * conservan el suyo.
 */
export function renglonesDeVenta(
  items: ItemVendido[],
  productos: Producto[],
): Renglon[] {
  const renglones: Renglon[] = [];
  items.forEach((item, indice) => {
    if (item.productoId === null) {
      renglones.push({
        clave: `libre-original-${indice}`,
        tipo: 'libre',
        nombre: item.descripcion,
        precio: item.precioUnitario,
        cantidad: item.cantidad,
      });
      return;
    }
    const clave = `producto-${item.productoId}`;
    const repetido = renglones.find((r) => r.clave === clave);
    if (repetido) {
      repetido.cantidad += item.cantidad;
      return;
    }
    const producto = productos.find((p) => p.id === item.productoId);
    renglones.push({
      clave,
      tipo: 'producto',
      productoId: item.productoId,
      nombre: producto?.nombre ?? item.descripcion,
      precio: producto?.precio ?? item.precioUnitario,
      cantidad: item.cantidad,
    });
  });
  return renglones;
}

/**
 * Avisos antes de guardar la corrección: productos dados de baja (la API
 * los rechaza) y precios que cambiaron desde la venta original.
 */
export function avisosDeCorreccion(
  renglones: Renglon[],
  productos: Producto[],
  original: ItemVendido[],
): string[] {
  const avisos: string[] = [];
  for (const renglon of renglones) {
    if (renglon.tipo !== 'producto') continue;
    const producto = productos.find((p) => p.id === renglon.productoId);
    if (!producto || !producto.activo) {
      avisos.push(
        `${renglon.nombre} está dado de baja: quitalo o agregalo como renglón libre.`,
      );
      continue;
    }
    const antes = original.find((i) => i.productoId === renglon.productoId);
    if (
      antes &&
      aCentavos(antes.precioUnitario) !== aCentavos(producto.precio)
    ) {
      avisos.push(
        `${producto.nombre} cambió de precio: era ${pesos(antes.precioUnitario)} y hoy es ${pesos(producto.precio)}. La corrección usa el de hoy.`,
      );
    }
  }
  return avisos;
}
