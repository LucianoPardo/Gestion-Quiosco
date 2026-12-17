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
  unidades,
} from './formato';
import { gananciaPorUnidad, precioConRecargo } from './ganancia';
import {
  cantidadCorta,
  esPorPeso,
  GRAMOS_DE_STOCK_MAXIMOS,
  GRAMOS_MAXIMOS,
  leerKilos,
} from './medida';
import {
  cantidadParaCampo,
  errorDeCantidad,
  leerCantidad,
  leerUnidades,
  UNIDADES_MAXIMAS,
} from './stock';

/** Como el backend: de 2 a 10.000 unidades por caja. */
export const UNIDADES_POR_CAJA_MAXIMAS = 10_000;

/**
 * Un renglón mientras se carga la compra: lo que está escrito en cada
 * campo, tal cual (se lee recién al calcular). Lo que va por peso se carga
 * en kilos: suelto ("3,4 a $9.000 el kilo") o en bolsas u hormas, que son
 * su "caja" ("2 de 10 kilos a $18.000 cada una").
 */
export interface RenglonEnCarga {
  producto: Producto;
  presentacion: PresentacionCompra;
  /** Unidades o kilos si va suelto; si no, cuántas cajas. */
  cantidad: string;
  /** Cuántas unidades trae cada caja, o cuántos kilos pesa. */
  unidadesPorCaja: string;
  /** Lo que se pagó por cada unidad, por el kilo o por cada caja. */
  costo: string;
  /** Si tildó "subir el precio" en el aviso de ganancia. */
  subirPrecio: boolean;
}

/**
 * Un renglón nuevo para un producto. Si la última vez se compró en cajas (o
 * por horma), arranca así y con lo que traía cada una.
 */
export function renglonNuevo(producto: Producto): RenglonEnCarga {
  const porCaja = producto.unidadesPorCaja;
  return {
    producto,
    presentacion: porCaja ? 'CAJA' : 'UNIDAD',
    cantidad: '',
    unidadesPorCaja: porCaja ? cantidadParaCampo(porCaja, producto.medida) : '',
    costo: '',
    subirPrecio: false,
  };
}

/** Lo que dice la factura sobre el costo de antes, para el campo vacío. */
export function costoDeReferencia(renglon: RenglonEnCarga): string | null {
  const { producto } = renglon;
  if (producto.costo === null) return null;
  const porPeso = esPorPeso(producto.medida);
  if (renglon.presentacion === 'UNIDAD') {
    return `Antes: ${importeParaCampo(producto.costo)} ${porPeso ? 'el kilo' : 'c/u'}`;
  }
  const porCaja = leerCantidad(renglon.unidadesPorCaja, producto.medida);
  if (porCaja === null || porCaja < (porPeso ? 1 : 2)) return null;
  const deCadaCaja =
    aCentavos(producto.costo) * (porCaja / loQueCuesta(renglon));
  return `Antes: ${importeParaCampo(deCentavos(Math.round(deCadaCaja)))} ${porPeso ? 'cada una' : 'la caja'}`;
}

/** El costo es de 1 unidad, o de 1.000 gramos (el kilo). */
function loQueCuesta({ producto }: RenglonEnCarga): number {
  return esPorPeso(producto.medida) ? 1000 : 1;
}

export type CampoRenglon = 'cantidad' | 'unidadesPorCaja' | 'costo';

/** Un renglón ya leído: con números, listo para mandar. */
export interface RenglonLeido {
  /** Unidades (o gramos) que entran al stock. */
  unidades: number;
  /** Lo que se paga por el renglón, en centavos. */
  subtotal: number;
  /** Lo que cuesta cada unidad (o el kilo), en centavos (redondeado). */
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
  const { medida } = renglon.producto;
  const porPeso = esPorPeso(medida);

  const cantidad = enCajas
    ? leerUnidades(renglon.cantidad)
    : leerCantidad(renglon.cantidad, medida);
  if (renglon.cantidad.trim() === '') vacios.push('cantidad');
  else if (cantidad === null || cantidad < 1) {
    errores.cantidad =
      porPeso && !enCajas
        ? errorDeCantidad(medida)
        : `Escribí ${!enCajas ? 'cuántas unidades' : porPeso ? 'cuántas son' : 'cuántas cajas'}, por ejemplo 2.`;
  }

  let porCaja = 1;
  if (enCajas) {
    const leidas = porPeso
      ? leerKilos(renglon.unidadesPorCaja)
      : leerUnidades(renglon.unidadesPorCaja);
    const [minimo, maximo] = porPeso
      ? [1, GRAMOS_MAXIMOS]
      : [2, UNIDADES_POR_CAJA_MAXIMAS];
    if (renglon.unidadesPorCaja.trim() === '') vacios.push('unidadesPorCaja');
    else if (leidas === null || leidas < minimo || leidas > maximo) {
      errores.unidadesPorCaja = porPeso
        ? 'Escribí los kilos, hasta 100: por ejemplo 4,2.'
        : 'Entre 2 y 10.000 unidades por caja.';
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
    cantidad * porCaja > (porPeso ? GRAMOS_DE_STOCK_MAXIMOS : UNIDADES_MAXIMAS)
  ) {
    errores.cantidad = `Como máximo ${porPeso ? '10.000 kilos' : `${unidades(UNIDADES_MAXIMAS)} unidades`} por renglón.`;
  }

  if (
    vacios.length > 0 ||
    Object.keys(errores).length > 0 ||
    cantidad === null ||
    costo === null
  ) {
    return { leido: null, errores, vacios };
  }

  const centavos = aCentavos(costo);
  const unidad = loQueCuesta(renglon);
  return {
    leido: {
      unidades: cantidad * porCaja,
      subtotal: enCajas
        ? centavos * cantidad
        : Math.round((centavos * cantidad) / unidad),
      costoUnitario: enCajas
        ? Math.round((centavos * unidad) / porCaja)
        : centavos,
      item: {
        productoId: renglon.producto.id,
        ...cantidadesParaLaApi({ porPeso, enCajas, cantidad, porCaja }),
        costo,
      },
    },
    errores,
    vacios,
  };
}

/** Por peso, los gramos van en sus propios campos (ver RenglonCompraNuevo). */
function cantidadesParaLaApi({
  porPeso,
  enCajas,
  cantidad,
  porCaja,
}: {
  porPeso: boolean;
  enCajas: boolean;
  cantidad: number;
  porCaja: number;
}) {
  if (!enCajas) {
    return porPeso
      ? { presentacion: 'UNIDAD' as const, gramos: cantidad }
      : { presentacion: 'UNIDAD' as const, cantidad };
  }
  return porPeso
    ? { presentacion: 'CAJA' as const, cantidad, gramosPorCaja: porCaja }
    : { presentacion: 'CAJA' as const, cantidad, unidadesPorCaja: porCaja };
}

/** Qué pasa con la ganancia del producto con el costo nuevo. */
export interface AvisoGanancia {
  costoAntes: string;
  costoAhora: string;
  porcentajeAntes: number;
  porcentajeAhora: number;
  /**
   * El precio para seguir ganando el mismo porcentaje, redondeado a los
   * $10 (por peso, es el del kilo). null si no hace falta subirlo (el costo bajó, o ya alcanza).
   */
  precioSugerido: string | null;
}

/**
 * Si el costo por unidad (o por kilo) cambia, cuánto se gana ahora con el
 * mismo precio de venta. "Te costaba $500 y ahora $700: con $800 ganás 14% (antes 60%).
 * Para seguir ganando 60%, $1.120". null si el costo no cambió o el
 * producto no tenía costo.
 */
export function avisoDeGanancia(
  producto: Pick<Producto, 'precio' | 'costo' | 'medida'>,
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
    const sugerido = precioConRecargo(
      costoAhora,
      antes.porcentaje,
      producto.medida,
    );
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
  { stock, medida }: Pick<Producto, 'stock' | 'medida'>,
  entran: number,
): string {
  const texto = (cantidad: number) => cantidadCorta(cantidad, medida);
  if (stock === null) {
    return `Estaba sin contar: va a quedar en ${texto(entran)}.`;
  }
  if (stock < 0) {
    return `Figuraba en ${texto(stock)} (se vendió de más): va a quedar en ${texto(stock + entran)}.`;
  }
  return `Stock: ${texto(stock)} → ${texto(stock + entran)}.`;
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
