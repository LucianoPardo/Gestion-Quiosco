import { ordenarParaReponer } from './para-reponer.js';

describe('ordenarParaReponer', () => {
  it('lo que se terminó primero; después, lo más lejos de su mínimo', () => {
    const orden = ordenarParaReponer([
      { nombre: 'Gaseosa', stock: 5, stockMinimo: 6 },
      // En gramos: 800 de un mínimo de 3 kilos.
      { nombre: 'Queso', stock: 800, stockMinimo: 3000 },
      { nombre: 'Yerba', stock: 0, stockMinimo: null },
      { nombre: 'Alfajor', stock: -2, stockMinimo: 10 },
      { nombre: 'Leche', stock: 10, stockMinimo: 10 },
    ]);
    expect(orden.map((p) => p.nombre)).toEqual([
      'Alfajor',
      'Yerba',
      'Queso',
      'Gaseosa',
      'Leche',
    ]);
  });
});
