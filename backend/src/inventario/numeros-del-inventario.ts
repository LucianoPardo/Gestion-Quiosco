import { Prisma } from '../generated/prisma/client.js';
import type { Medida, MetodoCosto } from '../generated/prisma/enums.js';
import { formatearImporte } from '../comun/dinero.js';
import { hoyEnArgentina } from '../comun/fechas.js';
import { esPorPeso } from '../comun/medida.js';
import { METODOS_DE_COSTO } from '../stock/costeo/metodos.js';

/**
 * Los números del inventario que pidió el contador: cuánta plata hay en
 * mercadería, cuánto tarda en venderse cada cosa y qué está parado.
 *
 * Son funciones puras (no leen la base): reciben lo que ya se guarda
 * (productos, tandas, ventas) y hacen las cuentas. Así se prueban solas,
 * con números conocidos.
 */

/** Cuántos días se miran para la rotación y la mercadería parada. */
export const DIAS_DE_VENTAS = 30;
/** Cuántas tandas terminadas se muestran de cada producto. */
export const TANDAS_POR_PRODUCTO = 3;

const CERO = new Prisma.Decimal(0);
const UN_DIA_MS = 24 * 60 * 60 * 1000;

/** Lo que muestra "Números" del momento: la mercadería que hay hoy. */
export interface Inventario {
  /** Hoy en Argentina: "AAAA-MM-DD". */
  fecha: string;
  /** El método de costo del comercio: con él se calcula el valor. */
  metodo: MetodoCosto;
  /** Lo que vale la mercadería que hay. */
  valor: string;
  /** Lo mismo con el otro método, para comparar. */
  valorConOtroMetodo: string;
  /** Unidades que hay en total (sin contar el stock en negativo). */
  unidades: number;
  /** Lo que hay de lo que va por peso: aparte, porque no se suman. */
  gramos: number;
  /** Productos activos sin contar: no se sabe cuánto hay, no suman. */
  sinContar: number;
  /** Productos con algo en stock de lo que no se sabe el costo. */
  conValorParcial: number;
  /** Mercadería parada: con stock y sin ventas hace 30 días o más. */
  parada: { productos: number; valor: string };
  /** Cuántos días se miran para "vendidas" y "parada" (30). */
  diasDeVentas: number;
  /** Los productos activos, por nombre. */
  productos: ProductoDelInventario[];
}

export interface ProductoDelInventario {
  /** Código del producto. */
  id: string;
  nombre: string;
  /** Dice si el stock y lo vendido son unidades o gramos. */
  medida: Medida;
  /** null: sin contar. Puede ser negativo. */
  stock: number | null;
  /** Lo que vale lo que hay, con el método del comercio. */
  valor: string;
  /** Unidades (o gramos) que no suman al valor: no se sabe su costo. */
  unidadesSinCosto: number;
  /** Unidades (o gramos) vendidas en los últimos 30 días. */
  vendidas: number;
  /**
   * Para cuántos días alcanza lo que hay, al ritmo de los últimos 30.
   * 0: no hay stock. null: sin contar, o no se vendió nada (no se sabe).
   */
  alcanzaPara: number | null;
  /** Día de la última venta ("AAAA-MM-DD"), o null si nunca se vendió. */
  ultimaVenta: string | null;
  /**
   * Días que lleva sin moverse lo que hay: desde la última venta o desde
   * que entró la mercadería más vieja que queda (lo que sea más nuevo).
   * null si no hay stock.
   */
  diasSinVender: number | null;
  /** Hay stock y lleva 30 días o más sin venderse. */
  parada: boolean;
  /** Las últimas tandas que se terminaron, de la más nueva a la más vieja. */
  tandasTerminadas: TandaTerminada[];
}

/** Una tanda que ya se vendió toda: cuánto tardó. Se mide como su producto. */
export interface TandaTerminada {
  /** Día en que entró ("AAAA-MM-DD"). */
  entro: string;
  /** Día en que salió lo último. */
  termino: string;
  /** Días entre una cosa y la otra (0: se terminó el mismo día). */
  dias: number;
  /** Unidades (o gramos) que traía. */
  unidades: number;
  /** Lo que costó cada unidad, o el kilo ("500.00"); null si no se sabe. */
  costoUnitario: string | null;
  /** Número de la compra que la trajo, o null (conteo, acomodo). */
  compra: number | null;
}

/** Lo que hace falta leer de la base para los números del momento. */
export interface DatosDelInventario {
  hoy: string;
  metodo: MetodoCosto;
  productos: Array<{
    id: number;
    idPublico: string;
    nombre: string;
    medida: Medida;
    stock: number | null;
    costo: Prisma.Decimal | null;
    costoPromedio: Prisma.Decimal | null;
    creadoEn: Date;
  }>;
  /** Tandas con unidades (no anuladas), de cualquier orden. */
  tandas: Array<{
    productoId: number;
    restante: number;
    costoUnitario: Prisma.Decimal | null;
    creadoEn: Date;
  }>;
  /**
   * Unidades (o gramos) vendidas en los últimos 30 días, por producto, con
   * la medida que tiene hoy.
   */
  vendidas: Map<number, number>;
  /** Momento de la última venta (activa) de cada producto. */
  ultimasVentas: Map<number, Date>;
  /** Tandas terminadas (las últimas de cada producto). */
  terminadas: Array<{
    productoId: number;
    cantidad: number;
    costoUnitario: Prisma.Decimal | null;
    creadoEn: Date;
    termino: Date;
    compraNumero: number | null;
  }>;
}

/** Días entre dos días "AAAA-MM-DD" (el segundo menos el primero). */
export function diasEntre(desde: string, hasta: string): number {
  return Math.round(
    (Date.parse(`${hasta}T00:00:00Z`) - Date.parse(`${desde}T00:00:00Z`)) /
      UN_DIA_MS,
  );
}

/** El día que fue hace `dias` días: ("2026-12-09", 29) → "2026-11-10". */
export function diaMenos(dia: string, dias: number): string {
  return new Date(Date.parse(`${dia}T00:00:00Z`) - dias * UN_DIA_MS)
    .toISOString()
    .slice(0, 10);
}

/**
 * Para cuántos días alcanza el stock al ritmo de lo vendido en los
 * últimos 30: con 12 y 30 vendidas en 30 días (una por día), 12 días.
 */
export function alcanzaPara(
  stock: number | null,
  vendidas: number,
): number | null {
  if (stock === null) return null;
  if (stock <= 0) return 0;
  if (vendidas <= 0) return null;
  return Math.round((stock * DIAS_DE_VENTAS) / vendidas);
}

/** Arma los números del momento a partir de lo que se leyó de la base. */
export function armarInventario(datos: DatosDelInventario): Inventario {
  const otroMetodo: MetodoCosto = datos.metodo === 'PEPS' ? 'PROMEDIO' : 'PEPS';
  const metodo = METODOS_DE_COSTO[datos.metodo];
  const otro = METODOS_DE_COSTO[otroMetodo];

  const tandasDe = agrupar(datos.tandas, (t) => t.productoId);
  const terminadasDe = agrupar(datos.terminadas, (t) => t.productoId);

  let valor = CERO;
  let valorConOtroMetodo = CERO;
  let unidades = 0;
  let gramos = 0;
  let sinContar = 0;
  let conValorParcial = 0;
  let paradaProductos = 0;
  let paradaValor = CERO;

  const productos = datos.productos.map((producto): ProductoDelInventario => {
    const tandas = tandasDe.get(producto.id) ?? [];
    const stock = {
      medida: producto.medida,
      stock: producto.stock,
      tandas,
      costo: producto.costo,
      costoPromedio: producto.costoPromedio,
    };
    const conMetodo = metodo.valorDelStock(stock);
    valor = valor.plus(conMetodo.valor);
    valorConOtroMetodo = valorConOtroMetodo.plus(
      otro.valorDelStock(stock).valor,
    );
    if (producto.stock === null) sinContar += 1;
    else if (esPorPeso(producto.medida)) gramos += Math.max(producto.stock, 0);
    else unidades += Math.max(producto.stock, 0);
    if (conMetodo.unidadesSinCosto > 0) conValorParcial += 1;

    const vendidas = datos.vendidas.get(producto.id) ?? 0;
    const ultimaVenta = datos.ultimasVentas.get(producto.id) ?? null;
    const diasSinVender = diasQueLlevaSinMoverse(
      datos.hoy,
      producto,
      tandas,
      ultimaVenta,
    );
    const parada = diasSinVender !== null && diasSinVender >= DIAS_DE_VENTAS;
    if (parada) {
      paradaProductos += 1;
      paradaValor = paradaValor.plus(conMetodo.valor);
    }

    return {
      id: producto.idPublico,
      nombre: producto.nombre,
      medida: producto.medida,
      stock: producto.stock,
      valor: formatearImporte(conMetodo.valor),
      unidadesSinCosto: conMetodo.unidadesSinCosto,
      vendidas,
      alcanzaPara: alcanzaPara(producto.stock, vendidas),
      ultimaVenta: ultimaVenta ? hoyEnArgentina(ultimaVenta) : null,
      diasSinVender,
      parada,
      tandasTerminadas: (terminadasDe.get(producto.id) ?? [])
        .sort((a, b) => b.termino.getTime() - a.termino.getTime())
        .slice(0, TANDAS_POR_PRODUCTO)
        .map((tanda) => {
          const entro = hoyEnArgentina(tanda.creadoEn);
          const termino = hoyEnArgentina(tanda.termino);
          return {
            entro,
            termino,
            dias: Math.max(diasEntre(entro, termino), 0),
            unidades: tanda.cantidad,
            costoUnitario: tanda.costoUnitario
              ? formatearImporte(tanda.costoUnitario)
              : null,
            compra: tanda.compraNumero,
          };
        }),
    };
  });

  return {
    fecha: datos.hoy,
    metodo: datos.metodo,
    valor: formatearImporte(valor),
    valorConOtroMetodo: formatearImporte(valorConOtroMetodo),
    unidades,
    gramos,
    sinContar,
    conValorParcial,
    parada: {
      productos: paradaProductos,
      valor: formatearImporte(paradaValor),
    },
    diasDeVentas: DIAS_DE_VENTAS,
    productos,
  };
}

/**
 * Cuántos días lleva sin moverse lo que hay de un producto: desde la
 * última venta o desde que entró la tanda más vieja que queda, lo que sea
 * más nuevo. Así, lo que acaba de llegar no cuenta como parado aunque el
 * producto no se venda hace meses: todavía no tuvo tiempo.
 */
function diasQueLlevaSinMoverse(
  hoy: string,
  producto: { stock: number | null; creadoEn: Date },
  tandas: Array<{ creadoEn: Date }>,
  ultimaVenta: Date | null,
): number | null {
  if (producto.stock === null || producto.stock <= 0) return null;
  const masVieja = tandas.reduce<Date | null>(
    (vieja, tanda) =>
      vieja === null || tanda.creadoEn < vieja ? tanda.creadoEn : vieja,
    null,
  );
  const candidatos = [ultimaVenta, masVieja].filter(
    (fecha): fecha is Date => fecha !== null,
  );
  const desde =
    candidatos.length > 0
      ? new Date(Math.max(...candidatos.map((f) => f.getTime())))
      : producto.creadoEn;
  return Math.max(diasEntre(hoyEnArgentina(desde), hoy), 0);
}

function agrupar<T>(lista: T[], clave: (item: T) => number): Map<number, T[]> {
  const grupos = new Map<number, T[]>();
  for (const item of lista) {
    const grupo = grupos.get(clave(item));
    if (grupo) grupo.push(item);
    else grupos.set(clave(item), [item]);
  }
  return grupos;
}
