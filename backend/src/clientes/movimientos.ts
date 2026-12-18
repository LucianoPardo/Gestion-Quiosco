import { Prisma } from '../generated/prisma/client.js';
import type {
  EstadoOperacion,
  Medida,
  MedioPago,
  TipoVenta,
} from '../generated/prisma/enums.js';
import { formatearImporte } from '../comun/dinero.js';
import { describirRenglones } from '../ventas/renglones.js';
import type { MovimientoCuenta } from './clientes.schemas.js';

/** Venta tal como la lee la cuenta corriente. */
export interface VentaDeCuenta {
  id: number;
  idPublico: string;
  creadoEn: Date;
  tipo: TipoVenta;
  esSaldoInicial: boolean;
  total: Prisma.Decimal;
  estado: EstadoOperacion;
  items: Array<{ descripcion: string; cantidad: number; medida: Medida }>;
}

/** Pago tal como lo lee la cuenta corriente. */
export interface PagoDeCuenta {
  id: number;
  idPublico: string;
  creadoEn: Date;
  monto: Prisma.Decimal;
  medio: MedioPago;
  nota: string | null;
  estado: EstadoOperacion;
}

const NOMBRE_MEDIO: Record<MedioPago, string> = {
  EFECTIVO: 'Pago en efectivo',
  TRANSFERENCIA: 'Pago por transferencia',
  TARJETA: 'Pago con tarjeta',
  OTRO: 'Pago (otro medio)',
};

/**
 * Junta ventas y pagos en orden cronológico, como en la libreta, y
 * calcula el saldo después de cada movimiento a partir de `saldoAnterior`.
 *
 * Suman a la deuda las ventas fiadas (y el saldo inicial) y restan los
 * pagos. Las ventas al contado y lo anulado aparecen en la lista pero no
 * mueven el saldo (su `saldo` es null).
 *
 * Con `conNotas: false` (la vista del cliente) no se muestran las notas
 * internas que el comercio escribe en los pagos.
 */
export function armarMovimientos(
  saldoAnterior: Prisma.Decimal,
  ventas: VentaDeCuenta[],
  pagos: PagoDeCuenta[],
  { conNotas }: { conNotas: boolean } = { conNotas: true },
): MovimientoCuenta[] {
  const sinSaldo = [
    ...ventas.map((venta) => ({
      orden: 0,
      idInterno: venta.id,
      efecto: venta.tipo === 'CREDITO' ? 1 : 0,
      importe: venta.total,
      movimiento: {
        tipo: venta.esSaldoInicial
          ? ('SALDO_INICIAL' as const)
          : venta.tipo === 'CREDITO'
            ? ('VENTA_FIADA' as const)
            : ('VENTA_CONTADO' as const),
        id: venta.idPublico,
        fecha: venta.creadoEn,
        descripcion: describirRenglones(venta.items),
        importe: formatearImporte(venta.total),
        estado: venta.estado,
      },
    })),
    ...pagos.map((pago) => ({
      orden: 1,
      idInterno: pago.id,
      efecto: -1,
      importe: pago.monto,
      movimiento: {
        tipo: 'PAGO' as const,
        id: pago.idPublico,
        fecha: pago.creadoEn,
        descripcion:
          pago.nota && conNotas
            ? `${NOMBRE_MEDIO[pago.medio]}: ${pago.nota}`
            : NOMBRE_MEDIO[pago.medio],
        importe: formatearImporte(pago.monto),
        estado: pago.estado,
      },
    })),
  ];

  // Por fecha; si coinciden, primero la venta y después el pago, y entre
  // dos iguales, el que se cargó antes (el id de la base, que es un orden;
  // el código no lo es).
  sinSaldo.sort(
    (a, b) =>
      a.movimiento.fecha.getTime() - b.movimiento.fecha.getTime() ||
      a.orden - b.orden ||
      a.idInterno - b.idInterno,
  );

  let saldo = saldoAnterior;
  return sinSaldo.map(({ efecto, importe, movimiento }) => {
    if (efecto === 0 || movimiento.estado === 'ANULADA') {
      return { ...movimiento, saldo: null };
    }
    saldo = efecto > 0 ? saldo.plus(importe) : saldo.minus(importe);
    return { ...movimiento, saldo: formatearImporte(saldo) };
  });
}
