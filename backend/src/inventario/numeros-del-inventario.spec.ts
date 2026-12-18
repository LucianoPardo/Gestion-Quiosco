import { Prisma } from '../generated/prisma/client.js';
import {
  alcanzaPara,
  armarInventario,
  diaMenos,
  diasEntre,
  type DatosDelInventario,
} from './numeros-del-inventario.js';

const $ = (valor: string | number) => new Prisma.Decimal(valor);
/** Un momento del día argentino (UTC−3) a las 12:00. */
const dia = (texto: string) => new Date(`${texto}T12:00:00-03:00`);

describe('días', () => {
  it('diasEntre cuenta días del calendario', () => {
    expect(diasEntre('2026-12-01', '2026-12-09')).toBe(8);
    expect(diasEntre('2026-11-25', '2026-12-05')).toBe(10);
    expect(diasEntre('2026-12-09', '2026-12-09')).toBe(0);
  });

  it('diaMenos vuelve atrás, cambiando de mes si hace falta', () => {
    expect(diaMenos('2026-12-09', 29)).toBe('2026-11-10');
    expect(diaMenos('2027-01-03', 5)).toBe('2026-12-29');
  });
});

describe('alcanzaPara', () => {
  it('al ritmo de los últimos 30 días', () => {
    // 30 vendidas en 30 días: una por día; 12 alcanzan para 12 días.
    expect(alcanzaPara(12, 30)).toBe(12);
    // 6 vendidas en 30 días: una cada 5 días; 4 alcanzan para 20.
    expect(alcanzaPara(4, 6)).toBe(20);
  });

  it('sin stock es 0; sin ventas o sin contar no se sabe', () => {
    expect(alcanzaPara(0, 10)).toBe(0);
    expect(alcanzaPara(-2, 10)).toBe(0);
    expect(alcanzaPara(8, 0)).toBeNull();
    expect(alcanzaPara(null, 10)).toBeNull();
  });
});

describe('armarInventario', () => {
  const datos: DatosDelInventario = {
    hoy: '2026-12-09',
    metodo: 'PEPS',
    productos: [
      // Quedan 4 de una tanda de $500 y 10 de una de $700.
      {
        id: 1,
        idPublico: 'alfajor00001',
        nombre: 'Alfajor',
        medida: 'UNIDAD',
        stock: 14,
        costo: $(700),
        costoPromedio: $(600),
        creadoEn: dia('2026-10-01'),
      },
      // 6 que entraron el 20/10 y nunca se vendieron: parada.
      {
        id: 2,
        idPublico: 'yerba0000002',
        nombre: 'Yerba',
        medida: 'UNIDAD',
        stock: 6,
        costo: $(800),
        costoPromedio: null,
        creadoEn: dia('2026-10-20'),
      },
      {
        id: 3,
        idPublico: 'caramelos003',
        nombre: 'Caramelos',
        medida: 'UNIDAD',
        stock: null,
        costo: $(30),
        costoPromedio: null,
        creadoEn: dia('2026-10-01'),
      },
      // Se vendió de más.
      {
        id: 4,
        idPublico: 'gaseosa00004',
        nombre: 'Gaseosa',
        medida: 'UNIDAD',
        stock: -2,
        costo: $(900),
        costoPromedio: $(900),
        creadoEn: dia('2026-10-01'),
      },
      // Llegaron hace 2 días, sin costo: no está parado (todavía no tuvo
      // tiempo), aunque la última venta fue en septiembre.
      {
        id: 5,
        idPublico: 'chicle000005',
        nombre: 'Chicle',
        medida: 'UNIDAD',
        stock: 50,
        costo: null,
        costoPromedio: null,
        creadoEn: dia('2026-08-01'),
      },
    ],
    tandas: [
      {
        productoId: 1,
        restante: 10,
        costoUnitario: $(700),
        creadoEn: dia('2026-12-05'),
      },
      {
        productoId: 1,
        restante: 4,
        costoUnitario: $(500),
        creadoEn: dia('2026-11-20'),
      },
      {
        productoId: 2,
        restante: 6,
        costoUnitario: $(800),
        creadoEn: dia('2026-10-20'),
      },
      {
        productoId: 5,
        restante: 50,
        costoUnitario: null,
        creadoEn: dia('2026-12-07'),
      },
    ],
    vendidas: new Map([
      [1, 30],
      [4, 15],
    ]),
    ultimasVentas: new Map([
      [1, dia('2026-12-08')],
      [4, dia('2026-12-09')],
      [5, dia('2026-09-01')],
    ]),
    terminadas: [
      // Entró el 01/11 a las 22:00 (en UTC ya es el 02/11) y se terminó
      // el 13/11: 12 días.
      {
        productoId: 1,
        cantidad: 12,
        costoUnitario: $(400),
        creadoEn: new Date('2026-11-02T01:00:00Z'),
        termino: dia('2026-11-13'),
        compraNumero: 1,
      },
      {
        productoId: 1,
        cantidad: 6,
        costoUnitario: null,
        creadoEn: dia('2026-11-14'),
        termino: dia('2026-11-14'),
        compraNumero: null,
      },
    ],
  };
  const inventario = armarInventario(datos);
  const de = (nombre: string) =>
    inventario.productos.find((p) => p.nombre === nombre)!;

  it('valora lo que hay con el método del comercio, y con el otro', () => {
    // PEPS: 4 × 500 + 10 × 700 + 6 × 800 = 13.800.
    expect(inventario.metodo).toBe('PEPS');
    expect(inventario.valor).toBe('13800.00');
    // Promedio: 14 × 600 + 6 × 800 (sin promedio, el costo) = 13.200.
    expect(inventario.valorConOtroMetodo).toBe('13200.00');
    expect(de('Alfajor').valor).toBe('9000.00');
    expect(inventario.unidades).toBe(14 + 6 + 50);
  });

  it('avisa lo que no suma: sin contar y sin costo', () => {
    expect(inventario.sinContar).toBe(1);
    expect(de('Caramelos')).toMatchObject({ stock: null, valor: '0.00' });
    expect(inventario.conValorParcial).toBe(1);
    expect(de('Chicle')).toMatchObject({
      valor: '0.00',
      unidadesSinCosto: 50,
    });
  });

  it('rotación: vendidas en 30 días y para cuántos días alcanza', () => {
    expect(de('Alfajor')).toMatchObject({
      vendidas: 30,
      alcanzaPara: 14,
      ultimaVenta: '2026-12-08',
      diasSinVender: 1,
      parada: false,
    });
    expect(de('Gaseosa')).toMatchObject({
      alcanzaPara: 0,
      diasSinVender: null,
      parada: false,
      valor: '0.00',
    });
    expect(de('Yerba')).toMatchObject({ vendidas: 0, alcanzaPara: null });
  });

  it('parada: con stock y 30 días o más sin moverse', () => {
    expect(de('Yerba')).toMatchObject({
      ultimaVenta: null,
      diasSinVender: 50,
      parada: true,
    });
    // Se vendió por última vez en septiembre, pero lo que hay llegó hace 2 días.
    expect(de('Chicle')).toMatchObject({ diasSinVender: 2, parada: false });
    expect(inventario.parada).toEqual({ productos: 1, valor: '4800.00' });
  });

  it('las tandas terminadas: cuánto tardó cada una, la más nueva primero', () => {
    expect(de('Alfajor').tandasTerminadas).toEqual([
      {
        entro: '2026-11-14',
        termino: '2026-11-14',
        dias: 0,
        unidades: 6,
        costoUnitario: null,
        compra: null,
      },
      {
        entro: '2026-11-01',
        termino: '2026-11-13',
        dias: 12,
        unidades: 12,
        costoUnitario: '400.00',
        compra: 1,
      },
    ]);
    expect(de('Yerba').tandasTerminadas).toEqual([]);
  });

  it('lo que va por peso: vale por kilo y se cuenta aparte de las unidades', () => {
    const queso = {
      idPublico: 'queso0000006',
      medida: 'KILO' as const,
      costo: $(10000),
      costoPromedio: $(9800),
      creadoEn: dia('2026-10-01'),
    };
    const conPeso = armarInventario({
      ...datos,
      productos: [
        ...datos.productos,
        { ...queso, id: 6, nombre: 'Queso', stock: 3500 },
        { ...queso, id: 7, nombre: 'Pan', stock: null },
      ],
      tandas: [
        ...datos.tandas,
        {
          productoId: 6,
          restante: 3500,
          costoUnitario: $(10000),
          creadoEn: dia('2026-12-05'),
        },
      ],
      // 7 kilos en 30 días: 3,5 alcanzan para 15.
      vendidas: new Map([...datos.vendidas, [6, 7000]]),
    });
    expect(conPeso.valor).toBe('48800.00');
    expect(conPeso.valorConOtroMetodo).toBe('47500.00');
    expect(conPeso.unidades).toBe(inventario.unidades);
    expect(conPeso.gramos).toBe(3500);
    // El pan todavía no se pesó: cuenta como sin contar.
    expect(conPeso.sinContar).toBe(inventario.sinContar + 1);
    expect(conPeso.productos.find((p) => p.nombre === 'Queso')).toMatchObject({
      valor: '35000.00',
      alcanzaPara: 15,
    });
    expect(inventario.gramos).toBe(0);
  });

  it('con el método promedio, el valor principal es el del promedio', () => {
    const conPromedio = armarInventario({ ...datos, metodo: 'PROMEDIO' });
    expect(conPromedio.valor).toBe('13200.00');
    expect(conPromedio.valorConOtroMetodo).toBe('13800.00');
    expect(conPromedio.parada.valor).toBe('4800.00');
  });
});
