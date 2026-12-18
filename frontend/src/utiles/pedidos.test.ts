import type { ProductoParaPedir } from '../api/tipos';
import {
  aItemsDePedido,
  avisoDeFaltante,
  cuantosElegidos,
  elegir,
  estaAbierto,
  faltaPesar,
  loPedido,
  motivoParaNoMandar,
  renglonesElegidos,
  resumenDelPedido,
  subtotalElegido,
  textoCuanto,
  textoDePendientes,
  textoImporte,
  textoPedidoListo,
  textoRenglon,
  textoTotal,
  textoTotalDelPedido,
  totalElegido,
} from './pedidos';

const alfajor: ProductoParaPedir = {
  id: 'p00000000001',
  nombre: 'Alfajor',
  medida: 'UNIDAD',
  precio: '1200.50',
  disponible: true,
};
const gaseosa: ProductoParaPedir = {
  id: 'p00000000002',
  nombre: 'Gaseosa',
  medida: 'UNIDAD',
  precio: '2500.00',
  disponible: true,
};
const jamon: ProductoParaPedir = {
  id: 'p00000000003',
  nombre: 'Jamón',
  medida: 'CIEN_GRAMOS',
  precio: '12000.00',
  disponible: true,
};
const pan: ProductoParaPedir = {
  id: 'p00000000004',
  nombre: 'Pan',
  medida: 'KILO',
  precio: '2800.00',
  disponible: true,
};
const catalogo = [alfajor, gaseosa, jamon, pan];
const sinLimite = { puede: true, disponible: null };

/** La "g" va pegada al número con un espacio que no se corta. */
const conEspacios = (texto: string | null) =>
  texto?.replaceAll('\u00a0', ' ') ?? null;

describe('elegir', () => {
  it('suma, cambia y saca', () => {
    let eleccion = elegir({}, alfajor.id, { cantidad: 1 });
    eleccion = elegir(eleccion, gaseosa.id, { cantidad: 2 });
    eleccion = elegir(eleccion, alfajor.id, { cantidad: 3 });
    expect(eleccion).toEqual({
      [alfajor.id]: { cantidad: 3 },
      [gaseosa.id]: { cantidad: 2 },
    });
    expect(elegir(eleccion, alfajor.id, { cantidad: 0 })).toEqual({
      [gaseosa.id]: { cantidad: 2 },
    });
  });

  it('por peso: los gramos o cuántos, y cambiar de uno al otro', () => {
    let eleccion = elegir({}, pan.id, { gramos: 500 });
    expect(eleccion).toEqual({ [pan.id]: { gramos: 500 } });
    eleccion = elegir(eleccion, pan.id, { piezas: 5 });
    expect(eleccion).toEqual({ [pan.id]: { piezas: 5 } });
    expect(elegir(eleccion, pan.id, { cantidad: 0 })).toEqual({});
  });

  it('entre 1 y 99, sin decimales', () => {
    const con = (cantidad: number) =>
      elegir({}, alfajor.id, { cantidad })[alfajor.id];
    expect(con(500)).toEqual({ cantidad: 99 });
    expect(con(2.7)).toEqual({ cantidad: 2 });
    expect(con(-4)).toBeUndefined();
    // El campo vacío o con algo raro no borra lo elegido.
    expect(con(Number.NaN)).toEqual({ cantidad: 1 });
  });
});

describe('el pedido que se arma', () => {
  it('usa los precios del catálogo y suma sin errores de centavos', () => {
    const renglones = renglonesElegidos(catalogo, {
      [gaseosa.id]: { cantidad: 1 },
      [alfajor.id]: { cantidad: 3 },
    });
    expect(
      renglones.map((r) => [r.producto.nombre, textoCuanto(r.cuanto)]),
    ).toEqual([
      ['Alfajor', '3 unidades'],
      ['Gaseosa', '1 unidad'],
    ]);
    expect(totalElegido(renglones)).toBe(610150);
  });

  it('por gramos es aproximado; por cantidad no suma hasta pesarlo', () => {
    const renglones = renglonesElegidos(catalogo, {
      [gaseosa.id]: { cantidad: 2 },
      [jamon.id]: { gramos: 250 },
      [pan.id]: { piezas: 5 },
    });
    // 250 g a $12.000 el kilo (que se ve como $1.200 los 100 g).
    expect(renglones.map(subtotalElegido)).toEqual([500000, 300000, null]);
    expect(totalElegido(renglones)).toBe(800000);
    // Una bolsa de pan es una cosa, aunque lleve 5.
    expect(cuantosElegidos(renglones)).toBe(4);
    expect(conEspacios(textoCuanto(renglones[1].cuanto))).toBe('250 g');
    expect(textoCuanto(renglones[2].cuanto)).toBe('5 unidades');
    expect(aItemsDePedido(renglones)).toEqual([
      { productoId: gaseosa.id, cantidad: 2 },
      { productoId: jamon.id, gramos: 250 },
      { productoId: pan.id, piezas: 5, precioVisto: '2800.00' },
    ]);
  });

  it('lo que ya no está en la lista queda afuera', () => {
    const tres = { [alfajor.id]: { cantidad: 3 } };
    expect(renglonesElegidos([gaseosa], tres)).toEqual([]);
    // Y lo que cambió de unidad a peso, o al revés: hay que elegirlo de nuevo.
    expect(renglonesElegidos([{ ...alfajor, medida: 'KILO' }], tres)).toEqual(
      [],
    );
    expect(
      renglonesElegidos([{ ...pan, medida: 'UNIDAD' }], {
        [pan.id]: { piezas: 5 },
      }),
    ).toEqual([]);
  });
});

describe('textoTotal', () => {
  it('dice lo que se sabe hasta ahora', () => {
    const texto = (total: string, confirmado: boolean, hayPiezas: boolean) =>
      textoTotal({ total, confirmado, hayPiezas });
    expect(texto('4950.00', true, false)).toBe('$4.950');
    expect(texto('4950.00', false, false)).toBe('Unos $4.950');
    expect(texto('4950.00', false, true)).toBe('$4.950 + lo que se pese');
    expect(texto('0.00', false, true)).toBe('Se confirma al pesar');
    // Ya entregado: se sabe, aunque no se haya pesado antes.
    expect(texto('700.00', true, true)).toBe('$700');
  });
});

describe('un pedido hecho', () => {
  const base = { piezas: null, pesado: null };
  const gaseosas = {
    ...base,
    descripcion: 'Gaseosa',
    medida: 'UNIDAD' as const,
    cantidad: 2,
    subtotal: '5000.00',
  };
  const medioDePan = {
    ...base,
    descripcion: 'Pan',
    medida: 'KILO' as const,
    cantidad: 500,
    subtotal: '1400.00',
  };
  const bollitos = {
    ...medioDePan,
    cantidad: null,
    piezas: 5,
    subtotal: null,
  };
  const pesados = { ...bollitos, pesado: 480, subtotal: '1344.00' };
  const todos = [gaseosas, medioDePan, bollitos, pesados];

  it('cada renglón, antes y después de pesarlo', () => {
    expect(todos.map((i) => conEspacios(textoRenglon(i)))).toEqual([
      '2 × Gaseosa',
      '500 g de Pan',
      '5 × Pan',
      '480 g de Pan',
    ]);
    expect(todos.map(textoImporte)).toEqual([
      '$5.000',
      'unos $1.400',
      'a pesar',
      '$1.344',
    ]);
    expect(todos.map(faltaPesar)).toEqual([false, true, true, false]);
    // Ya pesado, se sigue sabiendo qué había pedido.
    expect(loPedido(pesados)).toBe('5');
    expect(conEspacios(loPedido({ ...medioDePan, pesado: 520 }))).toBe('500 g');
  });

  it('el total y el resumen', () => {
    const sinPesar = {
      total: '6400.00',
      totalConfirmado: false,
      items: [gaseosas, medioDePan],
    };
    expect(textoTotalDelPedido(sinPesar)).toBe('Unos $6.400');
    expect(
      textoTotalDelPedido({
        ...sinPesar,
        items: [...sinPesar.items, bollitos],
      }),
    ).toBe('$6.400 + lo que se pese');
    // Se canceló sin pesarlo: nunca se supo el total.
    expect(conEspacios(resumenDelPedido(sinPesar))).toBe(
      'Gaseosa x2, Pan 500 g',
    );
    expect(
      conEspacios(
        resumenDelPedido({
          total: '6344.00',
          totalConfirmado: true,
          items: [gaseosas, pesados],
        }),
      ),
    ).toBe('Gaseosa x2, Pan 480 g · $6.344');
  });
});

describe('motivoParaNoMandar', () => {
  const dos = renglonesElegidos(catalogo, {
    [gaseosa.id]: { cantidad: 2 },
  });

  it('al contado no hay límite', () => {
    expect(
      motivoParaNoMandar(dos, 'CONTADO', { puede: false, disponible: '0.00' }),
    ).toBeNull();
  });

  it('avisa si algo se agotó mientras lo armaba', () => {
    const agotado = [
      { producto: { ...alfajor, disponible: false }, cuanto: { cantidad: 1 } },
    ];
    expect(motivoParaNoMandar(agotado, 'CONTADO', sinLimite)).toContain(
      'Ya no queda "Alfajor"',
    );
  });

  it('fiado: hasta lo que le queda, justo incluido', () => {
    expect(motivoParaNoMandar(dos, 'CREDITO', sinLimite)).toBeNull();
    expect(
      motivoParaNoMandar(dos, 'CREDITO', {
        puede: true,
        disponible: '5000.00',
      }),
    ).toBeNull();
    expect(
      motivoParaNoMandar(dos, 'CREDITO', {
        puede: true,
        disponible: '4999.99',
      }),
    ).toContain('hasta $4.999,99');
    expect(
      motivoParaNoMandar(dos, 'CREDITO', { puede: false, disponible: '0.00' }),
    ).toContain('no podés pedir fiado');
  });
});

describe('del lado del comercio', () => {
  it('abiertos son los que esperan algo', () => {
    expect(estaAbierto({ estado: 'PENDIENTE' })).toBe(true);
    expect(estaAbierto({ estado: 'LISTO' })).toBe(true);
    expect(estaAbierto({ estado: 'ENTREGADO' })).toBe(false);
    expect(estaAbierto({ estado: 'RECHAZADO' })).toBe(false);
  });

  it('avisa si no alcanza lo que hay', () => {
    const tres = { medida: 'UNIDAD' as const, cantidad: 3, pesado: null };
    expect(avisoDeFaltante({ ...tres, quedan: 3 })).toBeNull();
    expect(avisoDeFaltante({ ...tres, quedan: null })).toBeNull();
    expect(avisoDeFaltante({ ...tres, quedan: 2 })).toBe('Solo quedan 2');
    expect(avisoDeFaltante({ ...tres, quedan: 1 })).toBe('Solo queda 1');
    expect(avisoDeFaltante({ ...tres, quedan: -2 })).toBe('No hay');
  });

  it('por peso compara gramos; de las piezas solo sabe si no hay nada', () => {
    const dosKilos = { medida: 'KILO' as const, cantidad: 2000, pesado: null };
    const aviso = (datos: Parameters<typeof avisoDeFaltante>[0]) =>
      conEspacios(avisoDeFaltante(datos));
    expect(aviso({ ...dosKilos, quedan: 2000 })).toBeNull();
    expect(aviso({ ...dosKilos, quedan: 300 })).toBe('Solo quedan 300 g');
    expect(aviso({ ...dosKilos, quedan: 1000 })).toBe('Solo queda 1 kg');
    expect(aviso({ ...dosKilos, pesado: 2100, quedan: 2000 })).toBe(
      'Solo quedan 2 kg',
    );
    const bollitos = { ...dosKilos, cantidad: null };
    expect(aviso({ ...bollitos, quedan: 100 })).toBeNull();
    expect(aviso({ ...bollitos, quedan: 0 })).toBe('No hay');
  });

  it('cuenta los pendientes', () => {
    expect(textoDePendientes({ pendientes: 2, listos: 1 })).toBe(
      '2 para preparar y 1 listo para retirar',
    );
    expect(textoDePendientes({ pendientes: 0, listos: 3 })).toBe(
      '3 listos para retirar',
    );
    expect(textoDePendientes({ pendientes: 0, listos: 0 })).toBe(
      'No hay pedidos pendientes',
    );
  });

  it('arma el mensaje de WhatsApp', () => {
    expect(
      textoPedidoListo('Quiosco Esperanza', {
        numero: 4,
        total: '3000.00',
        cliente: { nombre: 'Ana' },
      }),
    ).toBe(
      'Hola Ana, tu pedido #4 de Quiosco Esperanza ya está listo para retirar. Total: $3.000. ¡Te esperamos!',
    );
  });
});
