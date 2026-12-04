import { gananciaPorUnidad, textoGanancia } from './ganancia';

describe('gananciaPorUnidad (precio de venta − costo)', () => {
  it('en pesos y como porcentaje del precio', () => {
    expect(gananciaPorUnidad('1000.00', '600.00')).toEqual({
      importe: 400,
      porcentaje: 40,
    });
  });

  it('con centavos, sin errores de redondeo', () => {
    expect(gananciaPorUnidad('1500.50', '1000.25')?.importe).toBe(500.25);
  });

  it('sin costo cargado, no se puede calcular', () => {
    expect(gananciaPorUnidad('1000.00', null)).toBeNull();
  });
});

describe('textoGanancia', () => {
  it('cuánto cuesta y cuánto se gana', () => {
    expect(textoGanancia('1000.00', '600.00')).toBe(
      'Costo $600 · ganás $400 (40%)',
    );
  });

  it('si se vende por debajo del costo, avisa la pérdida', () => {
    expect(textoGanancia('500.00', '700.00')).toBe('Costo $700 · perdés $200');
  });

  it('sin costo, nada', () => {
    expect(textoGanancia('500.00', null)).toBeNull();
  });
});
