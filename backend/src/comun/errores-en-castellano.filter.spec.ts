import { traducirMensaje } from './errores-en-castellano.filter.js';

describe('traducirMensaje', () => {
  it.each([
    [401, 'Unauthorized', 'Tenés que iniciar sesión'],
    [403, 'Forbidden', 'No tenés permiso para hacer esto'],
    [403, 'Forbidden resource', 'No tenés permiso para hacer esto'],
    [404, 'Cannot GET /api/no-existe', 'No existe esa ruta'],
    [
      429,
      'ThrottlerException: Too Many Requests',
      'Demasiados intentos. Esperá un minuto y volvé a probar.',
    ],
    [
      400,
      'Unexpected end of JSON input',
      'El cuerpo del pedido no es un JSON válido',
    ],
  ])('%i "%s" → "%s"', (estado, ingles, castellano) => {
    expect(traducirMensaje(estado, ingles)).toBe(castellano);
  });

  it('los mensajes propios de la app pasan sin cambios', () => {
    expect(traducirMensaje(401, 'Email o contraseña incorrectos')).toBe(
      'Email o contraseña incorrectos',
    );
    expect(traducirMensaje(404, 'No existe esa venta en este comercio')).toBe(
      'No existe esa venta en este comercio',
    );
  });

  it('solo traduce con el código que corresponde', () => {
    expect(traducirMensaje(400, 'Forbidden')).toBe('Forbidden');
  });
});
