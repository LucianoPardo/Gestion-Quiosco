import type { Permisos } from '../api/tipos';
import type { ClaveFuncion } from '../utiles/funciones';

/** Cada permiso del empleado, con su nombre corto y qué le deja hacer. */
export const PERMISOS: ReadonlyArray<
  readonly [permiso: keyof Permisos, nombre: string, detalle: string]
> = [
  ['vender', 'Vender', 'Registrar ventas, al contado o fiadas.'],
  ['cobrar', 'Cobrar', 'Registrar los pagos de los clientes.'],
  [
    'anular',
    'Anular',
    'Anular ventas y pagos. Con "Vender", también corregir ventas.',
  ],
  ['gestionarProductos', 'Productos', 'Agregar productos y cambiar precios.'],
  [
    'gestionarClientes',
    'Clientes',
    'Agregar y editar clientes, y darles el código para su panel.',
  ],
];

/** Los permisos que tienen sentido con lo que usa el comercio. */
export function permisosQueSeUsan(usa: (funcion: ClaveFuncion) => boolean) {
  // Sin fiado no hay pagos que cobrar.
  return PERMISOS.filter(
    ([permiso]) => permiso !== 'cobrar' || usa('usaFiado'),
  );
}
