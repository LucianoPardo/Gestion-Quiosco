import { leerPesada, soloElPeso, textoInicial } from './pesaje';

const PRECIO = '2500.00';

describe('leerPesada', () => {
  it('del importe saca el peso, y del peso el importe', () => {
    expect(leerPesada('1.850', 'importe', PRECIO)).toEqual({
      importe: '1850.00',
      gramos: 740,
      segun: 'importe',
    });
    expect(leerPesada('0,740', 'gramos', PRECIO)).toEqual({
      importe: '1850.00',
      gramos: 740,
      segun: 'gramos',
    });
  });

  it('si no se entiende o es demasiado, dice qué corregir', () => {
    expect(leerPesada('', 'importe', PRECIO)).toContain('Escribí el importe');
    expect(leerPesada('pan', 'gramos', PRECIO)).toContain('Escribí el peso');
    // $1.850.000 de pan serían 740 kilos.
    expect(leerPesada('1850000', 'importe', PRECIO)).toContain(
      'no sobra un cero',
    );
  });
});

describe('soloElPeso', () => {
  it('cuando el precio del pedido ya no es el de la lista', () => {
    expect(soloElPeso({ precio: PRECIO })).toBe(false);
    expect(soloElPeso({ precio: PRECIO, precioDeHoy: PRECIO })).toBe(false);
    expect(soloElPeso({ precio: PRECIO, precioDeHoy: '3000.00' })).toBe(true);
  });
});

it('una pesada que ya estaba se muestra de las dos formas', () => {
  const pesada = { importe: '1850.00', gramos: 740, segun: 'ambos' } as const;
  expect(textoInicial(pesada, 'gramos')).toBe('740');
  expect(
    leerPesada(textoInicial(pesada, 'importe'), 'importe', PRECIO),
  ).toEqual({ ...pesada, segun: 'importe' });
});
