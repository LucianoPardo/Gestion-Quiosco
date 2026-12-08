import {
  enlaceWhatsapp,
  motivoParaNoAvisar,
  textoAvisoDeuda,
} from './mensajes-whatsapp';

describe('textoAvisoDeuda', () => {
  it('arma el mensaje como la plantilla de Meta, con el importe como en pantalla', () => {
    expect(
      textoAvisoDeuda('Carlos Ruiz', 'Almacén La Esquina', '12400.00'),
    ).toBe(
      'Hola Carlos Ruiz, te escribimos de Almacén La Esquina. Tu saldo pendiente es de $12.400. Si ya pagaste, ignorá este mensaje.',
    );
  });

  it('muestra los centavos solo si los hay', () => {
    expect(textoAvisoDeuda('Ana', 'Kiosco', '1500.50')).toContain('$1.500,50');
  });
});

describe('motivoParaNoAvisar', () => {
  it('se puede si aceptó avisos y debe algo', () => {
    expect(motivoParaNoAvisar({ aceptaWhatsapp: true, saldo: '100.00' })).toBe(
      null,
    );
  });

  it('no, si no aceptó avisos', () => {
    expect(
      motivoParaNoAvisar({ aceptaWhatsapp: false, saldo: '100.00' }),
    ).toContain('No aceptó');
  });

  it('no, si no debe nada', () => {
    expect(motivoParaNoAvisar({ aceptaWhatsapp: true, saldo: '0.00' })).toBe(
      'No debe nada.',
    );
  });
});

describe('enlaceWhatsapp', () => {
  it('abre el chat con el número y el mensaje escrito', () => {
    expect(enlaceWhatsapp('5491155550101', 'Hola Carlos, debés $1.500.')).toBe(
      'https://wa.me/5491155550101?text=Hola%20Carlos%2C%20deb%C3%A9s%20%241.500.',
    );
  });
});
