import { Prisma } from '../generated/prisma/client.js';
import type { Medida, TipoMovimientoStock } from '../generated/prisma/enums.js';
import { formatearImporte } from '../comun/dinero.js';
import { gananciaDeRenglones } from '../comun/ganancia.js';
import { esPorPeso, importeDe } from '../comun/medida.js';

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
  /** Unidades que aparecieron al contar (y lo que valen, al costo). */
  sobrante: { unidades: number; importe: string };
  /** Cada producto que se compró, vendió o perdió en el mes. */
  productos: ProductoDelMesDelInventario[];
}

export interface PerdidaDelMes {
  motivo: MotivoDePerdida;
  unidades: number;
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
  /** Unidades perdidas (roturas, vencidos, faltantes, conteos). */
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
    producto: ProductoLeido & { costo: Prisma.Decimal | null };
    tipo: TipoMovimientoStock;
    /** Negativo: salió. Positivo (solo conteos): apareció. */
    cantidad: number;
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
 * Lo que valen las unidades que salieron en un ajuste: cada una al costo
 * de la tanda de donde salió; las que no salieron de ninguna tanda (el
 * stock quedó en negativo), al costo del producto.
 */
export function valorDeLoQueSalio(
  unidades: number,
  consumos: Array<{ cantidad: number; costoUnitario: Prisma.Decimal | null }>,
  costoDelProducto: Prisma.Decimal | null,
): Prisma.Decimal {
  let valor = CERO;
  let deTandas = 0;
  for (const consumo of consumos) {
    const unitario = consumo.costoUnitario ?? costoDelProducto;
    if (unitario !== null) valor = valor.plus(unitario.times(consumo.cantidad));
    deTandas += consumo.cantidad;
  }
  const sinTanda = unidades - deTandas;
  if (sinTanda > 0 && costoDelProducto !== null) {
    valor = valor.plus(costoDelProducto.times(sinTanda));
  }
  return valor;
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
      // Por ahora solo se compra por unidad (ver ComprasService).
      const producto = deProducto(item.productoId, item.producto, 'UNIDAD');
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
  const porMotivo = new Map<
    MotivoDePerdida,
    { unidades: number; importe: Prisma.Decimal }
  >();
  let sobranteUnidades = 0;
  let sobranteImporte = CERO;
  for (const ajuste of datos.ajustes) {
    if (ajuste.cantidad > 0) {
      // Un conteo que encontró más.
      sobranteUnidades += ajuste.cantidad;
      if (ajuste.producto.costo) {
        sobranteImporte = sobranteImporte.plus(
          ajuste.producto.costo.times(ajuste.cantidad),
        );
      }
      continue;
    }
    const motivo = MOTIVOS.find((m) => m === ajuste.tipo);
    if (!motivo || ajuste.cantidad === 0) continue;
    const unidades = -ajuste.cantidad;
    const importe = valorDeLoQueSalio(
      unidades,
      ajuste.consumos,
      ajuste.producto.costo,
    );
    const total = porMotivo.get(motivo) ?? { unidades: 0, importe: CERO };
    total.unidades += unidades;
    total.importe = total.importe.plus(importe);
    porMotivo.set(motivo, total);

    // Los ajustes, por ahora, son todos de productos por unidad.
    const producto = deProducto(ajuste.productoId, ajuste.producto, 'UNIDAD');
    producto.perdidas += unidades;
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
        importe: formatearImporte(porMotivo.get(motivo)!.importe),
      })),
    },
    sobrante: {
      unidades: sobranteUnidades,
      importe: formatearImporte(sobranteImporte),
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
