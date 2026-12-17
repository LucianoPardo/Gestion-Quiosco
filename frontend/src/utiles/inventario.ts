import type {
  Medida,
  MotivoDePerdida,
  ProductoDelInventario,
  TandaTerminada,
} from '../api/tipos';
import { aCentavos, fechaDeDia, unidades } from './formato';
import { cantidadCorta, esPorPeso } from './medida';

/**
 * Textos y órdenes de la pantalla Productos → Números. Las cuentas las
 * hace el backend; acá solo se decide cómo se muestran.
 */

/** Con esto o menos días de mercadería, conviene ir reponiendo. */
export const DIAS_PARA_REPONER = 7;

/** "1 día", "12 días". */
export function dias(cantidad: number): string {
  return `${unidades(cantidad)} ${cantidad === 1 ? 'día' : 'días'}`;
}

/** Para cuántos días alcanza lo que hay, en palabras. */
export function textoAlcanza(producto: ProductoDelInventario): string {
  const { stock, alcanzaPara } = producto;
  if (stock === null) return 'Sin contar';
  if (stock <= 0) return 'Sin stock';
  if (alcanzaPara === null) return 'Sin ventas en 30 días';
  if (alcanzaPara === 0) return 'Menos de un día';
  if (alcanzaPara === 1) return 'Un día';
  if (alcanzaPara > 365) return 'Más de un año';
  return `Unos ${dias(alcanzaPara)}`;
}

/** Hay que reponer pronto: sin stock o para una semana o menos. */
export function alcanzaPoco(producto: ProductoDelInventario): boolean {
  const { stock, alcanzaPara } = producto;
  if (stock === null) return false;
  return (
    stock <= 0 || (alcanzaPara !== null && alcanzaPara <= DIAS_PARA_REPONER)
  );
}

/** Para una tabla: "6 u." o "1,25 kg". */
export function cantidadConUnidad(cantidad: number, medida: Medida): string {
  const texto = cantidadCorta(cantidad, medida);
  return esPorPeso(medida) ? texto : `${texto} u.`;
}

/** Una tanda terminada, corto: "6 u. en 11 días" o "1,25 kg en el día". */
export function textoTanda(tanda: TandaTerminada, medida: Medida): string {
  const tiempo = tanda.dias === 0 ? 'en el día' : `en ${dias(tanda.dias)}`;
  return `${cantidadConUnidad(tanda.unidades, medida)} ${tiempo}`;
}

/** Una tanda terminada, con fechas: "Entró el 17/11/2026 (compra #3)…". */
export function detalleTanda(tanda: TandaTerminada): string {
  const compra = tanda.compra === null ? '' : ` (compra #${tanda.compra})`;
  return `Entró el ${fechaDeDia(tanda.entro)}${compra} y se terminó el ${fechaDeDia(tanda.termino)}`;
}

/** Por qué está parada: "Nunca se vendió" o "Última venta: 30/10/2026". */
export function textoParada(producto: ProductoDelInventario): string {
  return producto.ultimaVenta === null
    ? 'Nunca se vendió'
    : `Última venta: ${fechaDeDia(producto.ultimaVenta)}`;
}

export const MOTIVOS_DE_PERDIDA: Record<MotivoDePerdida, string> = {
  ROTURA: 'Roturas',
  VENCIDO: 'Vencidos',
  FALTANTE: 'Faltantes',
  CONTEO: 'Faltó al contar',
};

/** Para ordenar, un kilo pesa como una unidad: 5 kilos de pan, 5 alfajores. */
function vendidas({ vendidas: cantidad, medida }: ProductoDelInventario) {
  return esPorPeso(medida) ? cantidad / 1000 : cantidad;
}

/**
 * Los productos para la tabla de rotación: los contados (de los otros no
 * se sabe cuánto hay), primero los que más se venden.
 */
export function paraRotacion(
  productos: ProductoDelInventario[],
): ProductoDelInventario[] {
  return productos
    .filter((p) => p.stock !== null)
    .sort(
      (a, b) => vendidas(b) - vendidas(a) || a.nombre.localeCompare(b.nombre),
    );
}

/** La mercadería parada, primero la que más plata tiene quieta. */
export function parados(
  productos: ProductoDelInventario[],
): ProductoDelInventario[] {
  return productos
    .filter((p) => p.parada)
    .sort(
      (a, b) =>
        aCentavos(b.valor) - aCentavos(a.valor) ||
        a.nombre.localeCompare(b.nombre),
    );
}
