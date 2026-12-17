import type { Producto, VentaDetalle } from '../../api/tipos';
import { aCentavos, pesos } from '../../utiles/formato';
import { esPorPeso } from '../../utiles/medida';
import type { Renglon } from '../vender/carrito';

type ItemVendido = VentaDetalle['items'][number];

/**
 * Los renglones de una venta, listos para editarlos en el carrito al
 * corregirla. Los productos llevan el precio de HOY: al registrar la
 * corrección, la API usa el precio vigente (regla 6). Los renglones libres
 * conservan el suyo, y los que se pesaron, su peso y lo que se cobró.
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
    const producto = productos.find((p) => p.id === item.productoId);
    if (esPorPeso(item.medida)) {
      renglones.push({
        clave: `peso-original-${indice}`,
        tipo: 'peso',
        productoId: item.productoId,
        nombre: producto?.nombre ?? item.descripcion,
        medida: item.medida,
        precio: item.precioUnitario,
        pesada: {
          importe: item.subtotal,
          gramos: item.cantidad,
          segun: 'ambos',
        },
      });
      return;
    }
    const clave = `producto-${item.productoId}`;
    const repetido = renglones.find((r) => r.clave === clave);
    if (repetido && repetido.tipo !== 'peso') {
      repetido.cantidad += item.cantidad;
      return;
    }
    // Si ahora va por peso, el precio de hoy es otra cosa (el del kilo).
    const precioDeHoy =
      producto && !esPorPeso(producto.medida) ? producto.precio : null;
    renglones.push({
      clave,
      tipo: 'producto',
      productoId: item.productoId,
      nombre: producto?.nombre ?? item.descripcion,
      precio: precioDeHoy ?? item.precioUnitario,
      cantidad: item.cantidad,
    });
  });
  return renglones;
}

/**
 * Avisos antes de guardar la corrección: productos dados de baja o que
 * pasaron de unidad a peso, o al revés (la API los rechaza), y precios que
 * cambiaron desde la venta original. El precio de lo que se pesó no
 * importa: se cobra lo que marcó la balanza.
 */
export function avisosDeCorreccion(
  renglones: Renglon[],
  productos: Producto[],
  original: ItemVendido[],
): string[] {
  const avisos: string[] = [];
  for (const renglon of renglones) {
    if (renglon.tipo === 'libre') continue;
    const producto = productos.find((p) => p.id === renglon.productoId);
    if (!producto || !producto.activo) {
      avisos.push(
        `${renglon.nombre} está dado de baja: quitalo o agregalo como renglón libre.`,
      );
      continue;
    }
    if (esPorPeso(producto.medida) !== (renglon.tipo === 'peso')) {
      avisos.push(
        `${producto.nombre} ahora se vende ${esPorPeso(producto.medida) ? 'por peso' : 'por unidad'}: quitalo y volvé a agregarlo.`,
      );
      continue;
    }
    if (renglon.tipo === 'peso') continue;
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
