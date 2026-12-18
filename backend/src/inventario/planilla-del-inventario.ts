import type { Medida, MetodoCosto } from '../generated/prisma/enums.js';
import { diaParaMensaje } from '../comun/fechas.js';
import { esPorPeso, GRAMOS_POR_KILO, textoPeso } from '../comun/medida.js';
import type { Hoja, Valor } from '../comun/planilla/xlsx.js';
import type {
  InventarioDelMes,
  MotivoDePerdida,
} from './mes-del-inventario.js';
import type { Inventario } from './numeros-del-inventario.js';

/**
 * La planilla para el contador: los mismos números de la pantalla, en
 * hojas de Excel con los importes como números (para que pueda sumar,
 * filtrar y ordenar a su gusto).
 */

const MESES = [
  'enero',
  'febrero',
  'marzo',
  'abril',
  'mayo',
  'junio',
  'julio',
  'agosto',
  'septiembre',
  'octubre',
  'noviembre',
  'diciembre',
];

const METODOS: Record<MetodoCosto, string> = {
  PEPS: 'PEPS (primero entrado, primero salido)',
  PROMEDIO: 'Promedio ponderado',
};

const PERDIDAS: Record<MotivoDePerdida, string> = {
  ROTURA: 'Pérdidas por rotura',
  VENCIDO: 'Pérdidas por vencimiento',
  FALTANTE: 'Faltantes (robo o pérdida)',
  CONTEO: 'Faltó al contar',
};

/** Una compra del mes, para la hoja de compras. */
export interface CompraParaPlanilla {
  numero: number;
  /** "AAAA-MM-DD". */
  fecha: string;
  proveedor: string | null;
  numeroFactura: string | null;
  total: string;
}

/** "2026-12" → "diciembre 2026". */
export function nombreDelMes(mes: string): string {
  const [anio, numero] = mes.split('-').map(Number);
  return `${MESES[numero - 1]} ${anio}`;
}

/** Nombre del archivo: "numeros-2026-12.xlsx". */
export function nombreDelArchivo(mes: string): string {
  return `numeros-${mes}.xlsx`;
}

/** En la planilla, lo que va por peso se lee en kilos: 3400 g → 3,4. */
function enSuMedida(cantidad: number, medida: Medida): number {
  return esPorPeso(medida) ? cantidad / GRAMOS_POR_KILO : cantidad;
}

function nombreDeLaMedida(medida: Medida): string {
  return esPorPeso(medida) ? 'Kilo' : 'Unidad';
}

/** Lo vendido en total, de lo que va por unidad o de lo que va por peso. */
function totalVendido(
  productos: Array<{ medida: Medida; vendidas: number }>,
  porPeso: boolean,
): number {
  return productos
    .filter((producto) => esPorPeso(producto.medida) === porPeso)
    .reduce((suma, producto) => suma + producto.vendidas, 0);
}

/** "120 unidades", "8,5 kg" o "120 unidades y 8,5 kg". */
function cantidades(total: { unidades: number; gramos: number }): string {
  const textos: string[] = [];
  if (total.unidades > 0 || total.gramos === 0) {
    textos.push(
      `${total.unidades} ${total.unidades === 1 ? 'unidad' : 'unidades'}`,
    );
  }
  if (total.gramos > 0) textos.push(textoPeso(total.gramos));
  return textos.join(' y ');
}

/**
 * Los totales de la mercadería. La plata se suma toda junta; las cantidades,
 * no: si hay productos por peso, las unidades y los kilos van en dos filas.
 */
function totalesDeLaMercaderia(inventario: Inventario): Valor[][] {
  const { productos } = inventario;
  const paradas = String(inventario.parada.productos);
  const unidades = [inventario.unidades, totalVendido(productos, false)];
  if (!productos.some((producto) => esPorPeso(producto.medida))) {
    const [stock, vendidas] = unidades;
    return [
      [
        'Total',
        'Unidad',
        stock,
        inventario.valor,
        vendidas,
        null,
        null,
        null,
        paradas,
      ],
    ];
  }
  const kilos = [inventario.gramos, totalVendido(productos, true)];
  const [stock, vendidas] = kilos.map((gramos) => enSuMedida(gramos, 'KILO'));
  return [
    ['Total', null, null, inventario.valor, null, null, null, null, paradas],
    ['Total en unidades', 'Unidad', unidades[0], null, unidades[1]],
    ['Total en kilos', 'Kilo', stock, null, vendidas],
  ];
}

export function hojasDelInventario(datos: {
  comercio: string;
  inventario: Inventario;
  mes: InventarioDelMes;
  compras: CompraParaPlanilla[];
}): Hoja[] {
  const { inventario, mes } = datos;
  const otroMetodo: MetodoCosto =
    inventario.metodo === 'PEPS' ? 'PROMEDIO' : 'PEPS';

  const resumen: Valor[][] = [
    ['Comercio', null, datos.comercio],
    ['Fecha', null, diaParaMensaje(inventario.fecha)],
    ['Método de costo', null, METODOS[inventario.metodo]],
    [],
    ['Plata en mercadería', inventario.valor, cantidades(inventario)],
    ['Con el otro método', inventario.valorConOtroMetodo, METODOS[otroMetodo]],
    [
      'Mercadería parada',
      inventario.parada.valor,
      `${inventario.parada.productos} con stock y sin ventas hace ${inventario.diasDeVentas} días o más`,
    ],
  ];
  if (inventario.sinContar > 0) {
    resumen.push([
      'Productos sin contar',
      null,
      `${inventario.sinContar}: no se sabe cuánto hay, no suman`,
    ]);
  }
  if (inventario.conValorParcial > 0) {
    resumen.push([
      'Productos sin costo',
      null,
      `${inventario.conValorParcial}: tienen mercadería sin costo, que no suma`,
    ]);
  }
  resumen.push(
    [],
    [`Mes: ${nombreDelMes(mes.mes)}`],
    [
      'Compraste',
      mes.compras.total,
      `${mes.compras.cantidad} ${mes.compras.cantidad === 1 ? 'compra' : 'compras'}`,
    ],
    [
      'Vendiste',
      mes.ventas.total,
      `${mes.ventas.cantidad} ${mes.ventas.cantidad === 1 ? 'venta' : 'ventas'}`,
    ],
    [
      'Costo de lo vendido',
      mes.costoDeLoVendido,
      mes.renglonesSinCosto > 0
        ? `Sin contar ${mes.renglonesSinCosto} ${mes.renglonesSinCosto === 1 ? 'renglón' : 'renglones'} sin costo`
        : null,
    ],
    ['Ganancia', mes.ganancia, 'Precio de venta − costo'],
    ['Pérdidas', mes.perdidas.total, 'Lo que salió sin venderse, a su costo'],
    ...mes.perdidas.porMotivo.map((p): Valor[] => [
      `  ${PERDIDAS[p.motivo]}`,
      p.importe,
      cantidades(p),
    ]),
  );
  if (mes.sobrante.unidades > 0 || mes.sobrante.gramos > 0) {
    resumen.push([
      'Apareció al contar',
      mes.sobrante.importe,
      cantidades(mes.sobrante),
    ]);
  }

  const terminadas = inventario.productos.flatMap((producto) =>
    producto.tandasTerminadas.map((tanda) => ({ producto, tanda })),
  );

  return [
    {
      nombre: 'Resumen',
      columnas: [
        { titulo: 'Concepto', ancho: 28 },
        { titulo: 'Importe', ancho: 16, formato: 'importe' },
        { titulo: 'Detalle', ancho: 52 },
      ],
      filas: resumen,
    },
    {
      nombre: 'Mercadería',
      columnas: [
        { titulo: 'Producto', ancho: 32 },
        { titulo: 'Se vende por', ancho: 13 },
        { titulo: 'Stock', ancho: 10, formato: 'cantidad' },
        { titulo: 'Valor', ancho: 16, formato: 'importe' },
        {
          titulo: `Vendidas (${inventario.diasDeVentas} días)`,
          ancho: 18,
          formato: 'cantidad',
        },
        { titulo: 'Alcanza para (días)', ancho: 19, formato: 'entero' },
        { titulo: 'Última venta', ancho: 14, formato: 'dia' },
        { titulo: 'Días sin vender', ancho: 16, formato: 'entero' },
        { titulo: 'Parada', ancho: 9 },
      ],
      filas: inventario.productos.map((p) => [
        p.nombre,
        nombreDeLaMedida(p.medida),
        p.stock === null ? 'Sin contar' : enSuMedida(p.stock, p.medida),
        p.valor,
        enSuMedida(p.vendidas, p.medida),
        p.alcanzaPara,
        p.ultimaVenta,
        p.diasSinVender,
        p.parada ? 'Sí' : null,
      ]),
      totales: totalesDeLaMercaderia(inventario),
    },
    {
      nombre: `Productos de ${nombreDelMes(mes.mes)}`,
      columnas: [
        { titulo: 'Producto', ancho: 32 },
        { titulo: 'Se vende por', ancho: 13 },
        { titulo: 'Compradas', ancho: 11, formato: 'cantidad' },
        { titulo: 'Comprado', ancho: 15, formato: 'importe' },
        { titulo: 'Vendidas', ancho: 10, formato: 'cantidad' },
        { titulo: 'Vendido', ancho: 15, formato: 'importe' },
        { titulo: 'Costo de lo vendido', ancho: 19, formato: 'importe' },
        { titulo: 'Ganancia', ancho: 15, formato: 'importe' },
        { titulo: 'Perdidas', ancho: 10, formato: 'cantidad' },
        { titulo: 'Perdido', ancho: 14, formato: 'importe' },
      ],
      filas: mes.productos.map((p) => [
        p.sinCosto ? `${p.nombre} (con ventas sin costo)` : p.nombre,
        nombreDeLaMedida(p.medida),
        enSuMedida(p.compradas, p.medida),
        p.comprado,
        enSuMedida(p.vendidas, p.medida),
        p.vendido,
        p.costoDeLoVendido,
        p.ganancia,
        enSuMedida(p.perdidas, p.medida),
        p.importePerdido,
      ]),
    },
    {
      nombre: `Compras de ${nombreDelMes(mes.mes)}`,
      columnas: [
        { titulo: 'Nº', ancho: 7, formato: 'entero' },
        { titulo: 'Fecha', ancho: 12, formato: 'dia' },
        { titulo: 'Proveedor', ancho: 28 },
        { titulo: 'Factura', ancho: 18 },
        { titulo: 'Total', ancho: 16, formato: 'importe' },
      ],
      filas: datos.compras.map((c) => [
        c.numero,
        c.fecha,
        c.proveedor ?? 'Sin proveedor',
        c.numeroFactura,
        c.total,
      ]),
      totales: [['Total', null, null, null, mes.compras.total]],
    },
    {
      nombre: 'Tandas terminadas',
      columnas: [
        { titulo: 'Producto', ancho: 32 },
        { titulo: 'Se vende por', ancho: 13 },
        { titulo: 'Entró', ancho: 12, formato: 'dia' },
        { titulo: 'Terminó', ancho: 12, formato: 'dia' },
        { titulo: 'Días', ancho: 8, formato: 'entero' },
        { titulo: 'Cantidad', ancho: 10, formato: 'cantidad' },
        { titulo: 'Costo de cada uno', ancho: 18, formato: 'importe' },
        { titulo: 'Compra Nº', ancho: 11, formato: 'entero' },
      ],
      filas: terminadas.map(({ producto, tanda }) => [
        producto.nombre,
        nombreDeLaMedida(producto.medida),
        tanda.entro,
        tanda.termino,
        tanda.dias,
        enSuMedida(tanda.unidades, producto.medida),
        tanda.costoUnitario,
        tanda.compra,
      ]),
    },
  ];
}
