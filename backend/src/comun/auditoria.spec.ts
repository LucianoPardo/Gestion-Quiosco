import { diferencias } from './auditoria.js';

describe('diferencias', () => {
  const actual = { nombre: 'Alfajor', precio: '1200.00', activo: true };

  it('devuelve solo los campos que cambian, con su valor anterior', () => {
    expect(
      diferencias(actual, { nombre: 'Alfajor', precio: '1350.00' }),
    ).toEqual({
      antes: { precio: '1200.00' },
      despues: { precio: '1350.00' },
    });
  });

  it('ignora los campos no enviados', () => {
    expect(diferencias(actual, { activo: false, nombre: undefined })).toEqual({
      antes: { activo: true },
      despues: { activo: false },
    });
  });

  it('devuelve null si no cambia nada', () => {
    expect(diferencias(actual, { nombre: 'Alfajor' })).toBeNull();
    expect(diferencias(actual, {})).toBeNull();
  });

  it('detecta cuando se borra un dato (null)', () => {
    const cliente: { telefono: string | null } = { telefono: '11 5555' };
    expect(diferencias(cliente, { telefono: null })).toEqual({
      antes: { telefono: '11 5555' },
      despues: { telefono: null },
    });
  });
});
