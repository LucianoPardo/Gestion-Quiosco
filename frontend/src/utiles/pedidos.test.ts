import type { ProductoParaPedir } from '../api/tipos';
import {
  avisoDeFaltante,
  elegir,
  estaAbierto,
  motivoParaNoMandar,
  renglonesElegidos,
  resumenDeRenglones,
  textoDePendientes,
  textoPedidoListo,
  totalElegido,
} from './pedidos';

const alfajor: ProductoParaPedir = {
  id: 'p00000000001',
  nombre: 'Alfajor',
  precio: '1200.50',
  disponible: true,
};
const gaseosa: ProductoParaPedir = {
  id: 'p00000000002',
  nombre: 'Gaseosa',
  precio: '2500.00',
  disponible: true,
};
const catalogo = [alfajor, gaseosa];
const sinLimite = { puede: true, disponible: null };

describe('elegir', () => {
  it('suma, cambia y saca', () => {
    let eleccion = elegir({}, alfajor.id, 1);
    eleccion = elegir(eleccion, gaseosa.id, 2);
    eleccion = elegir(eleccion, alfajor.id, 3);
    expect(eleccion).toEqual({ [alfajor.id]: 3, [gaseosa.id]: 2 });
    expect(elegir(eleccion, alfajor.id, 0)).toEqual({ [gaseosa.id]: 2 });
  });

  it('entre 1 y 99, sin decimales', () => {
    expect(elegir({}, alfajor.id, 500)[alfajor.id]).toBe(99);
    expect(elegir({}, alfajor.id, 2.7)[alfajor.id]).toBe(2);
    expect(elegir({}, alfajor.id, -4)).toEqual({});
    // El campo vacío o con algo raro no borra lo elegido.
    expect(elegir({}, alfajor.id, Number.NaN)[alfajor.id]).toBe(1);
  });
});

describe('el pedido que se arma', () => {
  it('usa los precios del catálogo y suma sin errores de centavos', () => {
    const renglones = renglonesElegidos(catalogo, {
      [gaseosa.id]: 1,
      [alfajor.id]: 3,
    });
    expect(renglones.map((r) => [r.producto.nombre, r.cantidad])).toEqual([
      ['Alfajor', 3],
      ['Gaseosa', 1],
    ]);
    expect(totalElegido(renglones)).toBe(610150);
  });

  it('lo que ya no está en la lista queda afuera', () => {
    expect(renglonesElegidos([gaseosa], { [alfajor.id]: 3 })).toEqual([]);
  });
});

describe('motivoParaNoMandar', () => {
  const dos = renglonesElegidos(catalogo, { [gaseosa.id]: 2 });

  it('al contado no hay límite', () => {
    expect(
      motivoParaNoMandar(dos, 'CONTADO', { puede: false, disponible: '0.00' }),
    ).toBeNull();
  });

  it('avisa si algo se agotó mientras lo armaba', () => {
    const agotado = [
      { producto: { ...alfajor, disponible: false }, cantidad: 1 },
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
    expect(avisoDeFaltante({ cantidad: 3, quedan: 3 })).toBeNull();
    expect(avisoDeFaltante({ cantidad: 3, quedan: null })).toBeNull();
    expect(avisoDeFaltante({ cantidad: 3, quedan: 2 })).toBe('Solo quedan 2');
    expect(avisoDeFaltante({ cantidad: 3, quedan: 1 })).toBe('Solo queda 1');
    expect(avisoDeFaltante({ cantidad: 3, quedan: -2 })).toBe('No hay');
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

  it('arma el resumen y el mensaje de WhatsApp', () => {
    expect(
      resumenDeRenglones([
        { descripcion: 'Alfajor', cantidad: 2 },
        { descripcion: 'Gaseosa', cantidad: 1 },
      ]),
    ).toBe('Alfajor x2, Gaseosa x1');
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
