import { gananciaPorUnidad, precioConRecargo, textoGanancia } from './ganancia';

describe('gananciaPorUnidad (precio de venta − costo)', () => {
  it('en pesos y como porcentaje sobre el costo', () => {
    expect(gananciaPorUnidad('1200.00', '800.00')).toEqual({
      importe: 400,
      porcentaje: 50,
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
    expect(textoGanancia('1200.00', '800.00')).toBe(
      'Costo $800 · ganás $400 (50% sobre el costo)',
    );
  });

  it('si se vende por debajo del costo, avisa la pérdida', () => {
    expect(textoGanancia('500.00', '700.00')).toBe('Costo $700 · perdés $200');
  });

  it('sin costo, nada', () => {
    expect(textoGanancia('500.00', null)).toBeNull();
  });

  it('por peso, aclara que es por kilo', () => {
    expect(textoGanancia('12000.00', '8000.00', 'CIEN_GRAMOS')).toBe(
      'Costo $8.000 el kilo · ganás $4.000 (50% sobre el costo)',
    );
  });
});

describe('precioConRecargo (precio = costo + un porcentaje)', () => {
  it('si da redondo, queda igual', () => {
    expect(precioConRecargo('800.00', 50)).toBe('1200.00');
  });

  it('redondea para arriba a los $10', () => {
    // 735 + 40% = 1029 → 1030
    expect(precioConRecargo('735.00', 40)).toBe('1030.00');
    // 999,99 + 0% → 1000
    expect(precioConRecargo('999.99', 0)).toBe('1000.00');
  });

  it('con 0%, el precio es el costo (redondeado)', () => {
    expect(precioConRecargo('1500.00', 0)).toBe('1500.00');
  });
});
