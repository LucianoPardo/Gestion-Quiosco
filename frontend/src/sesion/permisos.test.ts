import type { ClaveFuncion } from '../utiles/funciones';
import { PERMISOS, permisosQueSeUsan } from './permisos';

const nombres = (usa: (f: ClaveFuncion) => boolean) =>
  permisosQueSeUsan(usa).map(([permiso]) => permiso);

describe('permisosQueSeUsan', () => {
  it('con el fiado prendido están todos', () => {
    expect(nombres(() => true)).toEqual(PERMISOS.map(([p]) => p));
  });

  it('sin fiado no aparece "Cobrar"', () => {
    const quedan = nombres((f) => f !== 'usaFiado');
    expect(quedan).not.toContain('cobrar');
    expect(quedan).toContain('vender');
  });
});
