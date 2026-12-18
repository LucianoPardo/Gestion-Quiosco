import type { Producto } from '../api/tipos';
import {
  aItemsDeCompra,
  avisoDeGanancia,
  costoDeReferencia,
  leerRenglon,
  renglonNuevo,
  stockDespuesDeComprar,
  totalDeCompra,
  type RenglonEnCarga,
} from './compra';

const ALFAJOR: Producto = {
  id: 'a1b2c3d4e5f6',
  nombre: 'Alfajor',
  precio: '800.00',
  costo: '500.00',
  stock: 10,
  stockMinimo: null,
  medida: 'UNIDAD',
  unidadesPorCaja: null,
  activo: true,
};

const renglon = (cambios: Partial<RenglonEnCarga>): RenglonEnCarga => ({
  ...renglonNuevo(ALFAJOR),
  ...cambios,
});

describe('renglonNuevo', () => {
  it('en unidades, si nunca se compró en cajas', () => {
    expect(renglonNuevo(ALFAJOR)).toMatchObject({
      presentacion: 'UNIDAD',
      unidadesPorCaja: '',
      cantidad: '',
      costo: '',
      subirPrecio: false,
    });
  });

  it('en cajas, con las unidades que traía la última', () => {
    expect(renglonNuevo({ ...ALFAJOR, unidadesPorCaja: 12 })).toMatchObject({
      presentacion: 'CAJA',
      unidadesPorCaja: '12',
    });
  });
});

describe('costoDeReferencia (lo que costaba, para el campo vacío)', () => {
  it('por unidad o por caja', () => {
    expect(costoDeReferencia(renglon({}))).toBe('Antes: 500 c/u');
    expect(
      costoDeReferencia(
        renglon({ presentacion: 'CAJA', unidadesPorCaja: '12' }),
      ),
    ).toBe('Antes: 6000 la caja');
  });

  it('sin costo o sin saber cuántas trae la caja, nada', () => {
    expect(
      costoDeReferencia(renglonNuevo({ ...ALFAJOR, costo: null })),
    ).toBeNull();
    expect(costoDeReferencia(renglon({ presentacion: 'CAJA' }))).toBeNull();
  });
});

describe('leerRenglon', () => {
  it('en unidades: 24 a $500', () => {
    const { leido } = leerRenglon(renglon({ cantidad: '24', costo: '500' }));
    expect(leido).toEqual({
      unidades: 24,
      subtotal: 1_200_000,
      costoUnitario: 50_000,
      item: {
        productoId: ALFAJOR.id,
        presentacion: 'UNIDAD',
        cantidad: 24,
        costo: '500.00',
      },
    });
  });

  it('en cajas: 2 cajas de 12 a $6.000 son 24 a $500', () => {
    const { leido } = leerRenglon(
      renglon({
        presentacion: 'CAJA',
        cantidad: '2',
        unidadesPorCaja: '12',
        costo: '6.000',
      }),
    );
    expect(leido).toMatchObject({
      unidades: 24,
      subtotal: 1_200_000,
      costoUnitario: 50_000,
      item: { presentacion: 'CAJA', cantidad: 2, unidadesPorCaja: 12 },
    });
  });

  it('el costo por unidad se redondea al centavo', () => {
    // $1.000 la caja de 12 = $83,33 cada una.
    const { leido } = leerRenglon(
      renglon({
        presentacion: 'CAJA',
        cantidad: '1',
        unidadesPorCaja: '12',
        costo: '1000',
      }),
    );
    expect(leido?.costoUnitario).toBe(8333);
  });

  it('los campos vacíos no son errores, pero el renglón no está listo', () => {
    expect(leerRenglon(renglon({}))).toEqual({
      leido: null,
      errores: {},
      vacios: ['cantidad', 'costo'],
    });
  });

  it('avisa lo que está mal escrito', () => {
    const { errores } = leerRenglon(
      renglon({
        presentacion: 'CAJA',
        cantidad: '0',
        unidadesPorCaja: '1',
        costo: 'mucho',
      }),
    );
    expect(Object.keys(errores).sort()).toEqual([
      'cantidad',
      'costo',
      'unidadesPorCaja',
    ]);
  });

  it('como máximo 99.999 unidades por renglón', () => {
    const { leido, errores } = leerRenglon(
      renglon({
        presentacion: 'CAJA',
        cantidad: '100',
        unidadesPorCaja: '1000',
        costo: '1',
      }),
    );
    expect(leido).toBeNull();
    expect(errores.cantidad).toMatch(/99\.999/);
  });
});

describe('lo que va por peso', () => {
  const QUESO: Producto = {
    ...ALFAJOR,
    nombre: 'Queso',
    medida: 'KILO',
    precio: '11000.00',
    costo: '7000.00',
    stock: 800,
  };
  const deQueso = (cambios: Partial<RenglonEnCarga>): RenglonEnCarga => ({
    ...renglonNuevo(QUESO),
    ...cambios,
  });

  it('suelto: 3,4 kilos a $9.000 el kilo', () => {
    const { leido } = leerRenglon(deQueso({ cantidad: '3,4', costo: '9000' }));
    expect(leido).toEqual({
      unidades: 3400,
      subtotal: 3_060_000,
      costoUnitario: 900_000,
      item: {
        productoId: QUESO.id,
        presentacion: 'UNIDAD',
        gramos: 3400,
        costo: '9000.00',
      },
    });
    // "20" en una compra son 20 kilos, no 20 gramos.
    expect(
      leerRenglon(deQueso({ cantidad: '20', costo: '9000' })).leido?.unidades,
    ).toBe(20_000);
  });

  it('por horma: 2 de 4,2 kilos a $29.400 son a $7.000 el kilo', () => {
    const { leido } = leerRenglon(
      deQueso({
        presentacion: 'CAJA',
        cantidad: '2',
        unidadesPorCaja: '4,2',
        costo: '29400',
      }),
    );
    expect(leido).toEqual({
      unidades: 8400,
      subtotal: 5_880_000,
      costoUnitario: 700_000,
      item: {
        productoId: QUESO.id,
        presentacion: 'CAJA',
        cantidad: 2,
        gramosPorCaja: 4200,
        costo: '29400.00',
      },
    });
  });

  it('la próxima vez arranca con lo que pesaba la última horma', () => {
    const nuevo = renglonNuevo({ ...QUESO, unidadesPorCaja: 3800 });
    expect(nuevo).toMatchObject({
      presentacion: 'CAJA',
      unidadesPorCaja: '3,8',
    });
    expect(costoDeReferencia(nuevo)).toBe('Antes: 26600 cada una');
    expect(costoDeReferencia(renglonNuevo(QUESO))).toBe('Antes: 7000 el kilo');
  });

  it('avisa lo que está mal escrito', () => {
    expect(
      leerRenglon(deQueso({ cantidad: 'mucho', costo: '1' })).errores.cantidad,
    ).toMatch(/kilos/);
    const { errores } = leerRenglon(
      deQueso({
        presentacion: 'CAJA',
        cantidad: '2,5',
        unidadesPorCaja: '101',
        costo: '1',
      }),
    );
    expect(Object.keys(errores).sort()).toEqual([
      'cantidad',
      'unidadesPorCaja',
    ]);
    expect(
      leerRenglon(deQueso({ cantidad: '10001', costo: '1' })).leido,
    ).toBeNull();
  });

  it('el precio sugerido queda redondo como se ve: por kilo o cada 100 g', () => {
    // Costaba $7.000 (57% con $11.000) y ahora $7.650 el kilo.
    expect(avisoDeGanancia(QUESO, 765_000)?.precioSugerido).toBe('12020.00');
    // $1.210 los 100 g, y no $1.201,05.
    expect(
      avisoDeGanancia({ ...QUESO, medida: 'CIEN_GRAMOS' }, 765_000)
        ?.precioSugerido,
    ).toBe('12100.00');
  });
});

describe('avisoDeGanancia', () => {
  it('si sube el costo: cuánto se gana ahora y qué precio sostiene la ganancia', () => {
    // Costaba $500 (60% con $800) y ahora $700: con $800 se gana 14%.
    expect(avisoDeGanancia(ALFAJOR, 70_000)).toEqual({
      costoAntes: '500.00',
      costoAhora: '700.00',
      porcentajeAntes: 60,
      porcentajeAhora: 14,
      precioSugerido: '1120.00',
    });
  });

  it('si baja el costo, no sugiere subir el precio', () => {
    expect(avisoDeGanancia(ALFAJOR, 40_000)).toMatchObject({
      porcentajeAntes: 60,
      porcentajeAhora: 100,
      precioSugerido: null,
    });
  });

  it('si el costo no cambió, o no había costo, no hay aviso', () => {
    expect(avisoDeGanancia(ALFAJOR, 50_000)).toBeNull();
    expect(avisoDeGanancia({ ...ALFAJOR, costo: null }, 70_000)).toBeNull();
  });
});

describe('stockDespuesDeComprar', () => {
  it('cómo queda el stock', () => {
    const despues = (stock: number | null, entran: number) =>
      stockDespuesDeComprar({ stock, medida: 'UNIDAD' }, entran);
    expect(despues(10, 24)).toBe('Stock: 10 → 34.');
    expect(despues(null, 24)).toBe('Estaba sin contar: va a quedar en 24.');
    expect(despues(-3, 10)).toBe(
      'Figuraba en −3 (se vendió de más): va a quedar en 7.',
    );
    expect(
      stockDespuesDeComprar({ stock: 800, medida: 'KILO' }, 3800).replaceAll(
        '\u00a0',
        ' ',
      ),
    ).toBe('Stock: 800 g → 4,6 kg.');
  });
});

describe('aItemsDeCompra y totalDeCompra', () => {
  const caro = renglon({ cantidad: '10', costo: '700', subirPrecio: true });
  const chicle = renglon({
    producto: { ...ALFAJOR, id: 'f6e5d4c3b2a1', nombre: 'Chicle' },
    cantidad: '5',
    costo: '100',
  });

  it('manda el precio nuevo solo si se tildó y hace falta', () => {
    expect(aItemsDeCompra([caro, chicle])).toEqual([
      expect.objectContaining({ cantidad: 10, nuevoPrecio: '1120.00' }),
      expect.not.objectContaining({ nuevoPrecio: expect.anything() }),
    ]);
  });

  it('con un renglón incompleto, todavía no se puede mandar', () => {
    expect(aItemsDeCompra([caro, renglon({})])).toBeNull();
  });

  it('el total suma los renglones completos', () => {
    expect(totalDeCompra([caro, chicle, renglon({})])).toBe(7_000_00 + 500_00);
  });
});
