import { ErrorApi, mensajesDe } from './cliente-http';

describe('mensajes de error de la API', () => {
  it('usa los mensajes que mandó el backend', () => {
    expect(mensajesDe({ message: 'No existe ese cliente' }, 404)).toEqual([
      'No existe ese cliente',
    ]);
    expect(
      mensajesDe({ message: ['email: Ingresá un email válido'] }, 400),
    ).toEqual(['email: Ingresá un email válido']);
  });

  it('si el backend no responde (apagado o caído), lo dice claro', () => {
    for (const estado of [502, 503, 504]) {
      expect(mensajesDe(null, estado)).toEqual([
        'No se pudo conectar con el servidor. Revisá que esté encendido.',
      ]);
    }
  });

  it('sin mensaje, uno general según el tipo de error', () => {
    expect(mensajesDe(null, 500)).toEqual(['Ocurrió un error inesperado']);
    expect(mensajesDe({}, 400)).toEqual(['No se pudo completar la operación']);
  });

  it('separa los errores de cada campo del formulario', () => {
    const error = new ErrorApi(400, [
      'email: Ingresá un email válido',
      'Algo general',
    ]);
    expect(error.porCampo).toEqual({ email: 'Ingresá un email válido' });
    expect(error.message).toBe('Ingresá un email válido Algo general');
  });
});
