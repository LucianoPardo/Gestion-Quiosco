import { erroresDeDatos } from './registro';

const BIEN = {
  nombre: 'Rosa Medina',
  email: 'rosa@ejemplo.com',
  password: 'Demo1234!',
  nombreComercio: 'Almacén La Esquina',
};

describe('erroresDeDatos', () => {
  it('con todo bien no hay errores', () => {
    expect(erroresDeDatos(BIEN)).toEqual({});
  });

  it('avisa cada campo que falta o está mal', () => {
    expect(
      erroresDeDatos({
        nombre: ' ',
        email: 'rosa@',
        password: 'corta',
        nombreComercio: '',
      }),
    ).toEqual({
      nombre: 'Escribí tu nombre.',
      email: 'Ingresá un email válido',
      password: 'La contraseña debe tener al menos 8 caracteres',
      nombreComercio: 'Escribí el nombre de tu comercio.',
    });
  });

  it('el email puede venir con espacios alrededor', () => {
    expect(erroresDeDatos({ ...BIEN, email: '  rosa@ejemplo.com ' })).toEqual(
      {},
    );
  });
});
