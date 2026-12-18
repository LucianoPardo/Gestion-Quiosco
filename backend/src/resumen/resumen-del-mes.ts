import { z } from 'zod';
import { Prisma } from '../generated/prisma/client.js';
import type { Medida, TipoVenta } from '../generated/prisma/enums.js';
import { formatearImporte } from '../comun/dinero.js';
import { hoyEnArgentina } from '../comun/fechas.js';
import { gananciaDeRenglones } from '../comun/ganancia.js';
import { esPorPeso } from '../comun/medida.js';

/** Un mes como texto "AAAA-MM" (ej.: "2026-12"). */
export const mesSchema = z
  .string()
  .regex(/^\d{4}-(0[1-9]|1[0-2])$/, 'El mes va como AAAA-MM, ej.: 2026-12');

/** Cuántos productos y clientes se muestran en cada ranking. */
const PUESTOS = 5;
const CERO = new Prisma.Decimal(0);

/** Lo que muestra la pantalla "Resumen del mes". */
export interface ResumenDelMes {
  /** "AAAA-MM". */
  mes: string;
  /** Todo lo vendido en el mes (contado y fiado, sin saldos iniciales). */
  vendido: string;
  cantidadVentas: number;
  contado: string;
  fiado: string;
  /** Lo que pagaron los clientes en el mes. */
  cobrado: string;
  cantidadCobros: number;
  /** Precio de venta − costo de lo vendido en el mes. */
  ganancia: { total: string; renglonesSinCosto: number };
  /** Un renglón por día del mes (hasta hoy, si es el mes en curso). */
  porDia: VentasDelDia[];
  /**
   * Los más vendidos, por unidades; de lo que va por peso, cada vez que se
   * pesó cuenta como una. Sin renglones libres.
   */
  productos: ProductoDelMes[];
  /** Los clientes que más compraron (por importe). */
  clientes: ClienteDelMes[];
}

export interface VentasDelDia {
  /** "AAAA-MM-DD". */
  dia: string;
  total: string;
  contado: string;
  fiado: string;
  cantidad: number;
}

export interface ProductoDelMes {
  nombre: string;
  /** Cómo se vendió: dice si `cantidad` son unidades o gramos. */
  medida: Medida;
  /** Unidades, o gramos si va por peso. */
  cantidad: number;
  importe: string;
}

export interface ClienteDelMes {
  /** Su código, para ir a su ficha (/panel/clientes/...). */
  id: string;
  nombre: string;
  importe: string;
  compras: number;
}

/** Una venta del mes, con lo que hace falta para el resumen. */
export interface VentaParaResumen {
  creadoEn: Date;
  tipo: TipoVenta;
  total: Prisma.Decimal;
  cliente: { idPublico: string; nombre: string } | null;
  items: Array<{
    productoId: number | null;
    descripcion: string;
    medida: Medida;
    cantidad: number;
    subtotal: Prisma.Decimal;
    costoUnitario: Prisma.Decimal | null;
  }>;
}

/** Cuántos días tiene el mes ("2026-02" → 28). */
export function diasDelMes(mes: string): number {
  const [anio, numero] = mes.split('-').map(Number);
  return new Date(Date.UTC(anio, numero, 0)).getUTCDate();
}

/** El mes siguiente: "2026-12" → "2027-01". */
export function mesSiguiente(mes: string): string {
  const [anio, numero] = mes.split('-').map(Number);
  return numero === 12
    ? `${anio + 1}-01`
    : `${anio}-${String(numero + 1).padStart(2, '0')}`;
}

/**
 * Arma el resumen a partir de las ventas activas y los pagos activos del
 * mes. Es una función pura (no lee la base): se prueba sola.
 */
export function armarResumenDelMes(
  mes: string,
  hoy: string,
  ventas: VentaParaResumen[],
  pagos: Array<{ monto: Prisma.Decimal }>,
): ResumenDelMes {
  // Los días del mes; si es el mes en curso, hasta hoy.
  const ultimoDia = hoy.startsWith(mes)
    ? Number(hoy.slice(8, 10))
    : hoy < `${mes}-01`
      ? 0
      : diasDelMes(mes);
  const dias = new Map<
    string,
    { contado: Prisma.Decimal; fiado: Prisma.Decimal; cantidad: number }
  >();
  for (let d = 1; d <= ultimoDia; d++) {
    dias.set(`${mes}-${String(d).padStart(2, '0')}`, {
      contado: CERO,
      fiado: CERO,
      cantidad: 0,
    });
  }

  let contado = CERO;
  let fiado = CERO;
  // Por producto y por cómo se vendió: si en el mes pasó de unidad a peso,
  // son dos renglones (3 unidades y 740 gramos no se pueden sumar).
  const productos = new Map<
    string,
    {
      nombre: string;
      medida: Medida;
      cantidad: number;
      /** Para ordenar: unidades, o veces que se pesó. */
      puntos: number;
      importe: Prisma.Decimal;
    }
  >();
  const clientes = new Map<
    string,
    { nombre: string; importe: Prisma.Decimal; compras: number }
  >();

  for (const venta of ventas) {
    if (venta.tipo === 'CREDITO') fiado = fiado.plus(venta.total);
    else contado = contado.plus(venta.total);

    const dia = dias.get(hoyEnArgentina(venta.creadoEn));
    if (dia) {
      dia.cantidad += 1;
      if (venta.tipo === 'CREDITO') dia.fiado = dia.fiado.plus(venta.total);
      else dia.contado = dia.contado.plus(venta.total);
    }

    for (const item of venta.items) {
      if (item.productoId === null) continue;
      const porPeso = esPorPeso(item.medida);
      const clave = `${item.productoId}-${porPeso ? 'peso' : 'unidad'}`;
      const producto = productos.get(clave) ?? {
        nombre: item.descripcion,
        medida: item.medida,
        cantidad: 0,
        puntos: 0,
        importe: CERO,
      };
      producto.cantidad += item.cantidad;
      producto.puntos += porPeso ? 1 : item.cantidad;
      producto.importe = producto.importe.plus(item.subtotal);
      productos.set(clave, producto);
    }

    if (venta.cliente) {
      const cliente = clientes.get(venta.cliente.idPublico) ?? {
        nombre: venta.cliente.nombre,
        importe: CERO,
        compras: 0,
      };
      cliente.importe = cliente.importe.plus(venta.total);
      cliente.compras += 1;
      clientes.set(venta.cliente.idPublico, cliente);
    }
  }

  const ganancia = gananciaDeRenglones(ventas.flatMap((v) => v.items));
  const cobrado = pagos.reduce((suma, p) => suma.plus(p.monto), CERO);

  return {
    mes,
    vendido: formatearImporte(contado.plus(fiado)),
    cantidadVentas: ventas.length,
    contado: formatearImporte(contado),
    fiado: formatearImporte(fiado),
    cobrado: formatearImporte(cobrado),
    cantidadCobros: pagos.length,
    ganancia: {
      total: formatearImporte(ganancia.total),
      renglonesSinCosto: ganancia.renglonesSinCosto,
    },
    porDia: [...dias.entries()].map(([dia, d]) => ({
      dia,
      total: formatearImporte(d.contado.plus(d.fiado)),
      contado: formatearImporte(d.contado),
      fiado: formatearImporte(d.fiado),
      cantidad: d.cantidad,
    })),
    productos: [...productos.values()]
      .sort((a, b) => b.puntos - a.puntos || b.importe.comparedTo(a.importe))
      .slice(0, PUESTOS)
      .map((p) => ({
        nombre: p.nombre,
        medida: p.medida,
        cantidad: p.cantidad,
        importe: formatearImporte(p.importe),
      })),
    clientes: [...clientes.entries()]
      .sort(([, a], [, b]) => b.importe.comparedTo(a.importe))
      .slice(0, PUESTOS)
      .map(([idPublico, c]) => ({
        id: idPublico,
        nombre: c.nombre,
        importe: formatearImporte(c.importe),
        compras: c.compras,
      })),
  };
}
