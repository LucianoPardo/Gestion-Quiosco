import { armarXlsx } from '../comun/planilla/xlsx.js';
import type { InventarioDelMes } from './mes-del-inventario.js';
import type { Inventario } from './numeros-del-inventario.js';
import {
  hojasDelInventario,
  nombreDelArchivo,
  nombreDelMes,
} from './planilla-del-inventario.js';

const inventario: Inventario = {
  fecha: '2026-12-09',
  metodo: 'PEPS',
  valor: '13800.00',
  valorConOtroMetodo: '13200.00',
  unidades: 20,
  sinContar: 1,
  conValorParcial: 0,
  parada: { productos: 1, valor: '4800.00' },
  diasDeVentas: 30,
  productos: [
    {
      id: 'alfajor00001',
      nombre: 'Alfajor',
      medida: 'UNIDAD',
      stock: 14,
      valor: '9000.00',
      unidadesSinCosto: 0,
      vendidas: 30,
      alcanzaPara: 14,
      ultimaVenta: '2026-12-08',
      diasSinVender: 1,
      parada: false,
      tandasTerminadas: [
        {
          entro: '2026-11-01',
          termino: '2026-11-13',
          dias: 12,
          unidades: 12,
          costoUnitario: '400.00',
          compra: 1,
        },
      ],
    },
    {
      id: 'caramelos003',
      nombre: 'Caramelos',
      medida: 'UNIDAD',
      stock: null,
      valor: '0.00',
      unidadesSinCosto: 0,
      vendidas: 0,
      alcanzaPara: null,
      ultimaVenta: null,
      diasSinVender: null,
      parada: false,
      tandasTerminadas: [],
    },
    {
      id: 'pan000000004',
      nombre: 'Pan',
      medida: 'KILO',
      stock: null,
      valor: '0.00',
      unidadesSinCosto: 0,
      // En gramos.
      vendidas: 3400,
      alcanzaPara: null,
      ultimaVenta: '2026-12-09',
      diasSinVender: null,
      parada: false,
      tandasTerminadas: [],
    },
  ],
};

const mes: InventarioDelMes = {
  mes: '2026-12',
  compras: { total: '13000.00', cantidad: 2 },
  ventas: { total: '3900.00', cantidad: 2 },
  costoDeLoVendido: '1400.00',
  ganancia: '1000.00',
  renglonesSinCosto: 0,
  perdidas: {
    total: '1000.00',
    porMotivo: [{ motivo: 'ROTURA', unidades: 2, importe: '1000.00' }],
  },
  sobrante: { unidades: 0, importe: '0.00' },
  productos: [
    {
      id: 'pan000000004',
      nombre: 'Pan',
      medida: 'KILO',
      compradas: 0,
      comprado: '0.00',
      vendidas: 3400,
      vendido: '8500.00',
      costoDeLoVendido: '5100.00',
      ganancia: '3400.00',
      sinCosto: false,
      perdidas: 0,
      importePerdido: '0.00',
    },
  ],
};

describe('planilla del inventario', () => {
  const hojas = hojasDelInventario({
    comercio: 'Kiosco de Rosa',
    inventario,
    mes,
    compras: [
      {
        numero: 4,
        fecha: '2026-12-02',
        proveedor: null,
        numeroFactura: 'A-0001-123',
        total: '10000.00',
      },
    ],
  });
  const hoja = (nombre: string) => hojas.find((h) => h.nombre === nombre)!;

  it('tiene una hoja por cada cosa', () => {
    expect(hojas.map((h) => h.nombre)).toEqual([
      'Resumen',
      'Mercadería',
      'Productos de diciembre 2026',
      'Compras de diciembre 2026',
      'Tandas terminadas',
    ]);
  });

  it('el resumen: la plata en mercadería y el mes', () => {
    const filas = hoja('Resumen').filas;
    expect(filas).toContainEqual(['Comercio', null, 'Kiosco de Rosa']);
    expect(filas).toContainEqual([
      'Plata en mercadería',
      '13800.00',
      '20 unidades',
    ]);
    expect(filas).toContainEqual([
      'Con el otro método',
      '13200.00',
      'Promedio ponderado',
    ]);
    expect(filas).toContainEqual(['Compraste', '13000.00', '2 compras']);
    expect(filas).toContainEqual([
      '  Pérdidas por rotura',
      '1000.00',
      '2 unidades',
    ]);
    // Avisa lo que no suma.
    expect(filas).toContainEqual([
      'Productos sin contar',
      null,
      '1: no se sabe cuántos hay, no suman',
    ]);
  });

  it('la mercadería: un producto por fila, con su total', () => {
    const mercaderia = hoja('Mercadería');
    expect(mercaderia.filas).toEqual([
      ['Alfajor', 'Unidad', 14, '9000.00', 30, 14, '2026-12-08', 1, null],
      ['Caramelos', 'Unidad', 'Sin contar', '0.00', 0, null, null, null, null],
      // Lo que va por peso, en kilos.
      [
        'Pan',
        'Kilo',
        'Sin contar',
        '0.00',
        3.4,
        null,
        '2026-12-09',
        null,
        null,
      ],
    ]);
    // El total de cantidades es de unidades: los kilos no se suman ahí.
    expect(mercaderia.total).toEqual([
      'Total',
      'Unidad',
      20,
      '13800.00',
      30,
      null,
      null,
      null,
      '1',
    ]);
  });

  it('los productos del mes, con lo que va por peso en kilos', () => {
    expect(hoja('Productos de diciembre 2026').filas).toEqual([
      [
        'Pan',
        'Kilo',
        0,
        '0.00',
        3.4,
        '8500.00',
        '5100.00',
        '3400.00',
        0,
        '0.00',
      ],
    ]);
  });

  it('las compras y las tandas terminadas', () => {
    expect(hoja('Compras de diciembre 2026').filas).toEqual([
      [4, '2026-12-02', 'Sin proveedor', 'A-0001-123', '10000.00'],
    ]);
    expect(hoja('Tandas terminadas').filas).toEqual([
      ['Alfajor', '2026-11-01', '2026-11-13', 12, 12, '400.00', 1],
    ]);
  });

  it('se puede armar el archivo', () => {
    const archivo = armarXlsx(hojas, new Date(2026, 11, 9));
    expect(archivo.subarray(0, 2).toString()).toBe('PK');
  });

  it('nombres del mes y del archivo', () => {
    expect(nombreDelMes('2026-01')).toBe('enero 2026');
    expect(nombreDelArchivo('2026-12')).toBe('numeros-2026-12.xlsx');
  });
});
