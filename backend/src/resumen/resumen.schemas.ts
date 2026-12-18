import type {
  EstadoOperacion,
  Medida,
  MedioPago,
  TipoVenta,
} from '../generated/prisma/enums.js';

/** Un importe del día comparado con ayer a la misma hora. */
export interface ImporteDelDia {
  total: string;
  /** Cuántas operaciones. */
  cantidad: number;
  /** Lo mismo, ayer hasta esta misma hora. */
  ayer: string;
  /** % de cambio contra ayer; null si ayer fue $0. */
  variacion: number | null;
}

/** Lo que muestra el dashboard del comercio. */
export interface Resumen {
  /** Hoy en Argentina: "AAAA-MM-DD". */
  fecha: string;
  /** Ventas activas de hoy (contado y fiado; sin saldos iniciales). */
  ventasHoy: ImporteDelDia;
  /** Ganancia de las ventas de hoy: precio de venta − costo. */
  gananciaHoy: {
    total: string;
    /**
     * Renglones de hoy sin costo (renglones libres o productos sin costo
     * cargado): no suman, así que la ganancia es parcial si hay alguno.
     */
    renglonesSinCosto: number;
  };
  /** Pagos activos de hoy. */
  pagosHoy: ImporteDelDia;
  /** Lo que deben todos los clientes juntos. */
  deudaPendiente: {
    total: string;
    /** Lo que debían al terminar el día de ayer. */
    ayer: string;
    variacion: number | null;
  };
  clientesConDeuda: {
    cantidad: number;
    /** Cuántos debían al terminar el día de ayer. */
    ayer: number;
    /** Diferencia con ayer (+2, -1, ...). */
    diferencia: number;
  };
  /** Últimas ventas y pagos, del más nuevo al más viejo. */
  movimientosRecientes: MovimientoReciente[];
  /**
   * Productos activos que hay que reponer: sin stock (0 o menos) o con
   * lo justo (en su mínimo o por debajo). Los que faltan primero, y después
   * los que están más lejos de su mínimo. No entran los "sin contar": no se
   * sabe cuánto hay.
   */
  paraReponer: {
    /** Los primeros (hasta 8). */
    productos: ProductoParaReponer[];
    /** Cuántos son en total. */
    total: number;
  };
}

export interface ProductoParaReponer {
  /** Código del producto. */
  id: string;
  nombre: string;
  /** Dice si el stock y el mínimo son unidades o gramos. */
  medida: Medida;
  /** Puede ser negativo: se vendió más de lo que figuraba. */
  stock: number;
  stockMinimo: number | null;
}

export interface MovimientoReciente {
  tipo: 'VENTA' | 'PAGO';
  /** Código de la venta o del pago (12 letras y números). */
  id: string;
  fecha: Date;
  /** null = consumidor final. */
  cliente: string | null;
  importe: string;
  /** Contado o fiado (solo ventas). */
  modalidad: TipoVenta | null;
  /** Medio de pago (solo pagos). */
  medio: MedioPago | null;
  estado: EstadoOperacion;
}
