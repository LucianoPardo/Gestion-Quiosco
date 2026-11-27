import type { Permisos } from '../../api/tipos';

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
