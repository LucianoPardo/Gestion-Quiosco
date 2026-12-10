import type {
  PresentacionCompra,
  Producto,
  RenglonCompraNuevo,
} from '../api/tipos';
import {
  aCentavos,
  deCentavos,
  importeParaCampo,
  leerImporte,
} from './formato';
import { gananciaPorUnidad, precioConRecargo } from './ganancia';
import { leerUnidades, UNIDADES_MAXIMAS, unidades } from './stock';

/** Como el backend: de 2 a 10.000 unidades por caja. */
export const UNIDADES_POR_CAJA_MAXIMAS = 10_000;

/**
 * Un renglón mientras se carga la compra: lo que está escrito en cada
 * campo, tal cual (se lee recién al calcular).
 */
export interface RenglonEnCarga {
  producto: Producto;
  presentacion: PresentacionCompra;
  /** Unidades o cajas, según la presentación. */
  cantidad: string;
  unidadesPorCaja: string;
  /** Lo que se pagó por cada unidad o por cada caja. */
  costo: string;
  /** Si tildó "subir el precio" en el aviso de ganancia. */
  subirPrecio: boolean;
}

/**
 * Un renglón nuevo para un producto. Si la última vez se compró en cajas,
 * arranca en cajas y con las unidades que traía cada una.
 */
export function renglonNuevo(producto: Producto): RenglonEnCarga {
  const porCaja = producto.unidadesPorCaja;
  return {
    producto,
    presentacion: porCaja ? 'CAJA' : 'UNIDAD',
    cantidad: '',
    unidadesPorCaja: porCaja ? String(porCaja) : '',
    costo: '',
    subirPrecio: false,
  };
}

/** Lo que dice la factura sobre el costo de antes, para el campo vacío. */
export function costoDeReferencia(renglon: RenglonEnCarga): string | null {
  const { producto } = renglon;
  if (producto.costo === null) return null;
  if (renglon.presentacion === 'UNIDAD') {
    return `Antes: ${importeParaCampo(producto.costo)} c/u`;
  }
  const porCaja = leerUnidades(renglon.unidadesPorCaja);
  if (porCaja === null || porCaja < 2) return null;
  return `Antes: ${importeParaCampo(deCentavos(aCentavos(producto.costo) * porCaja))} la caja`;
}

export type CampoRenglon = 'cantidad' | 'unidadesPorCaja' | 'costo';

/** Un renglón ya leído: con números, listo para mandar. */
export interface RenglonLeido {
  /** Unidades que entran al stock. */
  unidades: number;
  /** Lo que se paga por el renglón, en centavos. */
  subtotal: number;
  /** Lo que cuesta cada unidad, en centavos (redondeado). */
  costoUnitario: number;
  item: RenglonCompraNuevo;
}

/**
 * Lee los campos de un renglón. Devuelve el renglón leído (null si falta
 * algo o algo está mal) y el error de cada campo mal escrito. Un campo
 * vacío no es un error todavía: el que llama decide cuándo avisarlo.
 */
export function leerRenglon(renglon: RenglonEnCarga): {
  leido: RenglonLeido | null;
  errores: Partial<Record<CampoRenglon, string>>;
  vacios: CampoRenglon[];
} {
  const errores: Partial<Record<CampoRenglon, string>> = {};
  const vacios: CampoRenglon[] = [];
  const enCajas = renglon.presentacion === 'CAJA';

  const cantidad = leerUnidades(renglon.cantidad);
  if (renglon.cantidad.trim() === '') vacios.push('cantidad');
  else if (cantidad === null || cantidad < 1) {
    errores.cantidad = `Escribí ${enCajas ? 'cuántas cajas' : 'cuántas unidades'}, por ejemplo 2.`;
  }

  let porCaja = 1;
  if (enCajas) {
    const leidas = leerUnidades(renglon.unidadesPorCaja);
    if (renglon.unidadesPorCaja.trim() === '') vacios.push('unidadesPorCaja');
    else if (
      leidas === null ||
      leidas < 2 ||
      leidas > UNIDADES_POR_CAJA_MAXIMAS
    ) {
      errores.unidadesPorCaja = 'Entre 2 y 10.000 unidades por caja.';
    } else porCaja = leidas;
  }

  const costo = leerImporte(renglon.costo);
  if (renglon.costo.trim() === '') vacios.push('costo');
  else if (costo === null) {
    errores.costo = 'Escribí un importe mayor a cero, por ejemplo 6000.';
  }

  if (
    cantidad !== null &&
    cantidad >= 1 &&
    !errores.unidadesPorCaja &&
    cantidad * porCaja > UNIDADES_MAXIMAS
  ) {
    errores.cantidad = `Como máximo ${unidades(UNIDADES_MAXIMAS)} unidades por renglón.`;
  }

  if (
    vacios.length > 0 ||
    Object.keys(errores).length > 0 ||
    cantidad === null ||
    costo === null
  ) {
    return { leido: null, errores, vacios };
  }

  const totalUnidades = cantidad * porCaja;
  const subtotal = aCentavos(costo) * cantidad;
  return {
    leido: {
      unidades: totalUnidades,
      subtotal,
      costoUnitario: Math.round(subtotal / totalUnidades),
      item: {
        productoId: renglon.producto.id,
        presentacion: renglon.presentacion,
        cantidad,
        ...(enCajas ? { unidadesPorCaja: porCaja } : {}),
        costo,
      },
    },
    errores,
    vacios,
  };
}

/** Qué pasa con la ganancia del producto con el costo nuevo. */
export interface AvisoGanancia {
  costoAntes: string;
  costoAhora: string;
  porcentajeAntes: number;
  porcentajeAhora: number;
  /**
   * El precio para seguir ganando el mismo porcentaje, redondeado a los
   * $10. null si no hace falta subirlo (el costo bajó, o ya alcanza).
   */
  precioSugerido: string | null;
}

/**
 * Si el costo por unidad cambia, cuánto se gana ahora con el mismo precio
 * de venta. "Te costaba $500 y ahora $700: con $800 ganás 14% (antes 60%).
 * Para seguir ganando 60%, $1.120". null si el costo no cambió o el
 * producto no tenía costo.
 */
export function avisoDeGanancia(
  producto: Pick<Producto, 'precio' | 'costo'>,
  costoUnitario: number,
): AvisoGanancia | null {
  if (producto.costo === null || costoUnitario <= 0) return null;
  if (aCentavos(producto.costo) === costoUnitario) return null;
  const costoAhora = deCentavos(costoUnitario);
  const antes = gananciaPorUnidad(producto.precio, producto.costo);
  const ahora = gananciaPorUnidad(producto.precio, costoAhora);
  if (!antes || !ahora) return null;

  let precioSugerido: string | null = null;
  if (antes.porcentaje > 0 && ahora.porcentaje < antes.porcentaje) {
    const sugerido = precioConRecargo(costoAhora, antes.porcentaje);
    if (aCentavos(sugerido) > aCentavos(producto.precio)) {
      precioSugerido = sugerido;
    }
  }
  return {
    costoAntes: producto.costo,
    costoAhora,
    porcentajeAntes: antes.porcentaje,
    porcentajeAhora: ahora.porcentaje,
    precioSugerido,
  };
}

/** Cómo queda el stock: "Estaba sin contar: va a quedar en 24", etc. */
export function stockDespuesDeComprar(
  producto: Pick<Producto, 'stock'>,
  entran: number,
): string {
  if (producto.stock === null) {
    return `Estaba sin contar: va a quedar en ${unidades(entran)}.`;
  }
  const despues = producto.stock + entran;
  if (producto.stock < 0) {
    return `Figuraba en ${unidades(producto.stock)} (se vendió de más): va a quedar en ${unidades(despues)}.`;
  }
  return `Stock: ${unidades(producto.stock)} → ${unidades(despues)}.`;
}

/**
 * Lo que se manda a la API: los renglones leídos, con el precio nuevo en
 * los que tildó "subir el precio". null si algún renglón está incompleto.
 */
export function aItemsDeCompra(
  renglones: RenglonEnCarga[],
): RenglonCompraNuevo[] | null {
  const items: RenglonCompraNuevo[] = [];
  for (const renglon of renglones) {
    const { leido } = leerRenglon(renglon);
    if (!leido) return null;
    const aviso = avisoDeGanancia(renglon.producto, leido.costoUnitario);
    items.push(
      renglon.subirPrecio && aviso?.precioSugerido
        ? { ...leido.item, nuevoPrecio: aviso.precioSugerido }
        : leido.item,
    );
  }
  return items;
}

/** El total de la compra, en centavos (solo los renglones completos). */
export function totalDeCompra(renglones: RenglonEnCarga[]): number {
  return renglones.reduce(
    (suma, renglon) => suma + (leerRenglon(renglon).leido?.subtotal ?? 0),
    0,
  );
}
