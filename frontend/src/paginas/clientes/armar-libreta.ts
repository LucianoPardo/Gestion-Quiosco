import type {
  Codigo,
  CuentaCorriente,
  MovimientoCuenta,
} from '../../api/tipos';
import { fechaDeDia } from '../../utiles/formato';

/** Un renglón de la libreta: Fecha | Detalle | Compró | Pagó | Saldo. */
export interface RenglonLibreta {
  clave: string;
  /** null en el renglón "Saldo anterior". */
  fecha: string | null;
  detalle: string;
  /** "Contado", "Anulada", ... o null. */
  etiqueta: string | null;
  compro: string | null;
  pago: string | null;
  /** Saldo después del renglón; null si no lo cambia. */
  saldo: string | null;
  anulado: boolean;
  /** Id de la venta (compras y deuda de la libreta), para ver su detalle. */
  ventaId: Codigo | null;
}

const esCompra = (m: MovimientoCuenta) =>
  m.tipo === 'VENTA_FIADA' ||
  m.tipo === 'VENTA_CONTADO' ||
  m.tipo === 'SALDO_INICIAL';

/**
 * Arma la libreta del cliente como la de papel: de lo más viejo a lo más
 * nuevo, con lo que compró, lo que pagó y cuánto quedó debiendo. Si se
 * filtró desde una fecha, empieza con lo que debía antes.
 *
 * Las compras al contado se muestran, pero no cambian el saldo (las pagó
 * en el momento). Lo anulado queda a la vista, sin saldo.
 */
export function armarLibreta(cuenta: CuentaCorriente): RenglonLibreta[] {
  const renglones: RenglonLibreta[] = [];
  if (cuenta.desde) {
    renglones.push({
      clave: 'anterior',
      fecha: null,
      detalle: `Saldo anterior al ${fechaDeDia(cuenta.desde)}`,
      etiqueta: null,
      compro: null,
      pago: null,
      saldo: cuenta.saldoAnterior,
      anulado: false,
      ventaId: null,
    });
  }

  for (const m of cuenta.movimientos) {
    const anulado = m.estado === 'ANULADA';
    let etiqueta: string | null = null;
    if (anulado) etiqueta = m.tipo === 'PAGO' ? 'Anulado' : 'Anulada';
    else if (m.tipo === 'VENTA_CONTADO') etiqueta = 'Contado';

    renglones.push({
      clave: `${m.tipo === 'PAGO' ? 'pago' : 'venta'}-${m.id}`,
      fecha: m.fecha,
      detalle: m.descripcion,
      etiqueta,
      compro: esCompra(m) ? m.importe : null,
      pago: m.tipo === 'PAGO' ? m.importe : null,
      saldo: m.saldo,
      anulado,
      ventaId: m.tipo === 'PAGO' ? null : m.id,
    });
  }
  return renglones;
}

/** Las últimas compras (de la más nueva a la más vieja), para la ficha. */
export function ultimasCompras(
  cuenta: CuentaCorriente,
  cantidad: number,
): MovimientoCuenta[] {
  return cuenta.movimientos
    .filter((m) => m.tipo === 'VENTA_FIADA' || m.tipo === 'VENTA_CONTADO')
    .reverse()
    .slice(0, cantidad);
}
