import { Prisma } from '../generated/prisma/client.js';
import type { Medida } from '../generated/prisma/enums.js';
import { cuentaDelRenglon } from './cuenta-del-renglon.js';

/** La cuenta, como textos: [entran, costo unitario, subtotal]. */
function cuenta(
  cantidad: number,
  porCaja: number | null,
  costo: string,
  medida: Medida,
) {
  const { unidades, costoUnitario, subtotal } = cuentaDelRenglon(
    { cantidad, porCaja, costo: new Prisma.Decimal(costo) },
    medida,
  );
  return [unidades, costoUnitario.toFixed(4), subtotal.toFixed(2)];
}

describe('cuentaDelRenglon', () => {
  it('por unidad: sueltas o en cajas', () => {
    expect(cuenta(24, null, '500', 'UNIDAD')).toEqual([
      24,
      '500.0000',
      '12000.00',
    ]);
    expect(cuenta(2, 12, '6000', 'UNIDAD')).toEqual([
      24,
      '500.0000',
      '12000.00',
    ]);
    // No da justo: con 4 decimales, para no perder centavos.
    expect(cuenta(1, 12, '1000', 'UNIDAD')).toEqual([12, '83.3333', '1000.00']);
  });

  it('por peso, suelto: kilos a tanto el kilo', () => {
    expect(cuenta(3400, null, '9000', 'KILO')).toEqual([
      3400,
      '9000.0000',
      '30600.00',
    ]);
    // El total, a centavos.
    expect(cuenta(333, null, '9999.99', 'KILO')).toEqual([
      333,
      '9999.9900',
      '3330.00',
    ]);
  });

  it('por peso, en bolsas u hormas: el kilo sale de lo que pesa cada una', () => {
    expect(cuenta(2, 10_000, '18000', 'KILO')).toEqual([
      20_000,
      '1800.0000',
      '36000.00',
    ]);
    expect(cuenta(1, 3800, '25840', 'CIEN_GRAMOS')).toEqual([
      3800,
      '6800.0000',
      '25840.00',
    ]);
  });
});
