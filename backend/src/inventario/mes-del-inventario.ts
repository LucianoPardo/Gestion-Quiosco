import { Prisma } from '../generated/prisma/client.js';
import type { Medida, TipoMovimientoStock } from '../generated/prisma/enums.js';
import { formatearImporte } from '../comun/dinero.js';
import { gananciaDeRenglones } from '../comun/ganancia.js';
import { esPorPeso, importeDe, seMidenIgual } from '../comun/medida.js';

/**
 * Un mes del inventario: lo que se compró contra lo que se vendió, y lo
 * que se perdió (roturas, vencidos, faltantes). Es "cuánto invertiste y
 * cuánto volvió", en total y por producto. Función pura: no lee la base.
 */

const CERO = new Prisma.Decimal(0);

/** Motivos de pérdida. CONTEO: un conteo encontró menos de lo que figuraba. */
export type MotivoDePerdida = 'ROTURA' | 'VENCIDO' | 'FALTANTE' | 'CONTEO';
const MOTIVOS: MotivoDePerdida[] = ['ROTURA', 'VENCIDO', 'FALTANTE', 'CONTEO'];

export interface InventarioDelMes {
  /** "AAAA-MM". */
  mes: string;
  /** Compras activas con fecha de factura en el mes. */
  compras: { total: string; cantidad: number };
  /** Ventas activas del mes (contado y fiado, sin saldos iniciales). */
  ventas: { total: string; cantidad: number };
  /** Lo que costó lo vendido (con el costo guardado en cada venta). */
  costoDeLoVendido: string;
  /** Precio de venta − costo, como en el resumen del mes. */
  ganancia: string;
  /** Renglones vendidos sin costo: no suman a la ganancia ni al costo. */
  renglonesSinCosto: number;
  /** Lo que salió sin venderse, al costo de la tanda de donde salió. */
  perdidas: { total: string; porMotivo: PerdidaDelMes[] };
  /** Lo que apareció al contar (y lo que vale, al costo). */
  sobrante: CantidadesDelMes & { importe: string };
  /** Cada producto que se compró, vendió o perdió en el mes. */
  productos: ProductoDelMesDelInventario[];
}

/** Cantidades de varios productos: las unidades y los gramos no se suman. */
export interface CantidadesDelMes {
  unidades: number;
  gramos: number;
}

export interface PerdidaDelMes extends CantidadesDelMes {
  motivo: MotivoDePerdida;
  importe: string;
}

export interface ProductoDelMesDelInventario {
  /** Código del producto. */
  id: string;
  nombre: string;
  /**
   * Dice si las cantidades son unidades o gramos. Si en el mes pasó de una
   * forma a la otra, el producto sale dos veces, una por cada una.
   */
  medida: Medida;
  /** Unidades (o gramos) que entraron con compras, y lo que se pagó. */
  compradas: number;
  comprado: string;
  /** Unidades (o gramos) vendidas, y lo que se cobró por ellas. */
  vendidas: number;
  vendido: string;
  /** Lo que costó lo vendido. */
  costoDeLoVendido: string;
  ganancia: string;
  /** Algún renglón vendido no tenía costo: la ganancia es parcial. */
  sinCosto: boolean;
  /** Unidades (o gramos) perdidas: roturas, vencidos, faltantes, conteos. */
  perdidas: number;
  importePerdido: string;
}

interface ProductoLeido {
  idPublico: string;
  nombre: string;
}

/** Lo que hace falta leer de la base para el mes. */
export interface DatosDelMes {
  mes: string;
  compras: Array<{
    total: Prisma.Decimal;
    items: Array<{
      productoId: number;
      producto: ProductoLeido;
      medida: Medida;
      unidades: number;
      subtotal: Prisma.Decimal;
    }>;
  }>;
  ventas: Array<{
    total: Prisma.Decimal;
    items: Array<{
      productoId: number | null;
      producto: ProductoLeido | null;
      medida: Medida;
      cantidad: number;
      subtotal: Prisma.Decimal;
      costoUnitario: Prisma.Decimal | null;
    }>;
  }>;
  /** Roturas, vencidos, faltantes y conteos del mes. */
  ajustes: Array<{
    productoId: number;
    /** Cómo se vende hoy, con su costo de hoy. */
    producto: ProductoLeido & { medida: Medida; costo: Prisma.Decimal | null };
    tipo: TipoMovimientoStock;
    /** Cómo se vendía cuando se hizo el ajuste. */
    medida: Medida;
    /** Negativo: salió. Positivo (solo conteos): apareció. */
    cantidad: number;
    /** El costo que tenía ese día; null si no tenía o no se guardaba. */
    costoUnitario: Prisma.Decimal | null;
    /** De qué tandas salió, con el costo de cada una. */
    consumos: Array<{ cantidad: number; costoUnitario: Prisma.Decimal | null }>;
  }>;
}

interface Acumulado {
  idPublico: string;
  nombre: string;
  medida: Medida;
  compradas: number;
  comprado: Prisma.Decimal;
  vendidas: number;
  vendido: Prisma.Decimal;
  costoDeLoVendido: Prisma.Decimal;
  ganancia: Prisma.Decimal;
  sinCosto: boolean;
  perdidas: number;
  importePerdido: Prisma.Decimal;
}

/**
 * Lo que valen las unidades (o los gramos) que salieron en un ajuste: cada
 * una al costo de la tanda de donde salió; las que no salieron de ninguna
 * tanda (el stock quedó en negativo), al costo del producto.
 */
export function valorDeLoQueSalio(
  cantidad: number,
  medida: Medida,
  consumos: Array<{ cantidad: number; costoUnitario: Prisma.Decimal | null }>,
  costoDelProducto: Prisma.Decimal | null,
): Prisma.Decimal {
  let valor = CERO;
  let deTandas = 0;
  for (const consumo of consumos) {
    const unitario = consumo.costoUnitario ?? costoDelProducto;
    if (unitario !== null) {
      valor = valor.plus(importeDe(unitario, consumo.cantidad, medida));
    }
    deTandas += consumo.cantidad;
  }
  const sinTanda = cantidad - deTandas;
  if (sinTanda > 0 && costoDelProducto !== null) {
    valor = valor.plus(importeDe(costoDelProducto, sinTanda, medida));
  }
  return valor;
}

/**
 * A qué costo se cuenta un ajuste: al que tenía el producto ese día. Los de
 * antes de que se guardara van al costo de hoy, salvo que el producto haya
 * pasado de unidad a peso (o al revés): ahí el de hoy no sirve.
 */
function costoDelAjuste(
  ajuste: DatosDelMes['ajustes'][number],
): Prisma.Decimal | null {
  if (ajuste.costoUnitario !== null) return ajuste.costoUnitario;
  return seMidenIgual(ajuste.medida, ajuste.producto.medida)
    ? ajuste.producto.costo
    : null;
}

/** Una suma de varios productos: unidades por un lado, gramos por el otro. */
interface Suelto {
  unidades: number;
  gramos: number;
  importe: Prisma.Decimal;
}

function sumar(
  total: Suelto,
  cantidad: number,
  medida: Medida,
  importe: Prisma.Decimal,
): void {
  if (esPorPeso(medida)) total.gramos += cantidad;
  else total.unidades += cantidad;
  total.importe = total.importe.plus(importe);
}

export function armarMesDelInventario(datos: DatosDelMes): InventarioDelMes {
  const productos = new Map<string, Acumulado>();
  // Por producto y por cómo se mide: unidades y gramos no se suman.
  const deProducto = (
    id: number,
    leido: ProductoLeido,
    medida: Medida,
  ): Acumulado => {
    const clave = `${id}-${esPorPeso(medida) ? 'peso' : 'unidad'}`;
    let acumulado = productos.get(clave);
    if (!acumulado) {
      acumulado = {
        idPublico: leido.idPublico,
        nombre: leido.nombre,
        medida,
        compradas: 0,
        comprado: CERO,
        vendidas: 0,
        vendido: CERO,
        costoDeLoVendido: CERO,
        ganancia: CERO,
        sinCosto: false,
        perdidas: 0,
        importePerdido: CERO,
      };
      productos.set(clave, acumulado);
    }
    return acumulado;
  };

  // Compras.
  let comprado = CERO;
  for (const compra of datos.compras) {
    comprado = comprado.plus(compra.total);
    for (const item of compra.items) {
      const producto = deProducto(item.productoId, item.producto, item.medida);
      producto.compradas += item.unidades;
      producto.comprado = producto.comprado.plus(item.subtotal);
    }
  }

  // Ventas.
  let vendido = CERO;
  let costoDeLoVendido = CERO;
  const renglones = datos.ventas.flatMap((venta) => venta.items);
  for (const venta of datos.ventas) vendido = vendido.plus(venta.total);
  for (const item of renglones) {
    const costo =
      item.costoUnitario === null
        ? null
        : importeDe(item.costoUnitario, item.cantidad, item.medida);
    if (costo) costoDeLoVendido = costoDeLoVendido.plus(costo);
    if (item.productoId === null || item.producto === null) continue;
    const producto = deProducto(item.productoId, item.producto, item.medida);
    producto.vendidas += item.cantidad;
    producto.vendido = producto.vendido.plus(item.subtotal);
    if (costo) {
      producto.costoDeLoVendido = producto.costoDeLoVendido.plus(costo);
      producto.ganancia = producto.ganancia.plus(item.subtotal).minus(costo);
    } else {
      producto.sinCosto = true;
    }
  }
  const ganancia = gananciaDeRenglones(renglones);

  // Pérdidas y sobrantes.
  const porMotivo = new Map<MotivoDePerdida, Suelto>();
  const sobrante: Suelto = { unidades: 0, gramos: 0, importe: CERO };
  for (const ajuste of datos.ajustes) {
    const { medida } = ajuste;
    const costo = costoDelAjuste(ajuste);
    if (ajuste.cantidad > 0) {
      // Un conteo que encontró más.
      const importe = costo ? importeDe(costo, ajuste.cantidad, medida) : CERO;
      sumar(sobrante, ajuste.cantidad, medida, importe);
      continue;
    }
    const motivo = MOTIVOS.find((m) => m === ajuste.tipo);
    if (!motivo || ajuste.cantidad === 0) continue;
    const salio = -ajuste.cantidad;
    const importe = valorDeLoQueSalio(salio, medida, ajuste.consumos, costo);
    const total = porMotivo.get(motivo) ?? {
      unidades: 0,
      gramos: 0,
      importe: CERO,
    };
    sumar(total, salio, medida, importe);
    porMotivo.set(motivo, total);

    const producto = deProducto(ajuste.productoId, ajuste.producto, medida);
    producto.perdidas += salio;
    producto.importePerdido = producto.importePerdido.plus(importe);
  }
  const perdido = [...porMotivo.values()].reduce(
    (suma, p) => suma.plus(p.importe),
    CERO,
  );

  return {
    mes: datos.mes,
    compras: {
      total: formatearImporte(comprado),
      cantidad: datos.compras.length,
    },
    ventas: { total: formatearImporte(vendido), cantidad: datos.ventas.length },
    costoDeLoVendido: formatearImporte(costoDeLoVendido),
    ganancia: formatearImporte(ganancia.total),
    renglonesSinCosto: ganancia.renglonesSinCosto,
    perdidas: {
      total: formatearImporte(perdido),
      porMotivo: MOTIVOS.filter((m) => porMotivo.has(m)).map((motivo) => ({
        motivo,
        unidades: porMotivo.get(motivo)!.unidades,
        gramos: porMotivo.get(motivo)!.gramos,
        importe: formatearImporte(porMotivo.get(motivo)!.importe),
      })),
    },
    sobrante: {
      unidades: sobrante.unidades,
      gramos: sobrante.gramos,
      importe: formatearImporte(sobrante.importe),
    },
    productos: [...productos.values()]
      .sort(
        (a, b) =>
          b.vendido.comparedTo(a.vendido) ||
          b.comprado.comparedTo(a.comprado) ||
          a.nombre.localeCompare(b.nombre, 'es'),
      )
      .map((p) => ({
        id: p.idPublico,
        nombre: p.nombre,
        medida: p.medida,
        compradas: p.compradas,
        comprado: formatearImporte(p.comprado),
        vendidas: p.vendidas,
        vendido: formatearImporte(p.vendido),
        costoDeLoVendido: formatearImporte(p.costoDeLoVendido),
        ganancia: formatearImporte(p.ganancia),
        sinCosto: p.sinCosto,
        perdidas: p.perdidas,
        importePerdido: formatearImporte(p.importePerdido),
      })),
  };
}
