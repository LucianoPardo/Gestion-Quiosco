import type { MiembroComercio } from '../generated/prisma/client.js';

/**
 * Permisos que el dueño puede activar o desactivar para cada empleado.
 * El dueño siempre tiene todos. Las acciones exclusivas del dueño
 * (crédito, empleados, datos del comercio) no son permisos delegables.
 */
export interface MapaPermisos {
  vender: boolean;
  cobrar: boolean;
  anular: boolean;
  gestionarProductos: boolean;
  gestionarClientes: boolean;
}

export type Permiso = keyof MapaPermisos;

type CamposPermiso = Pick<
  MiembroComercio,
  | 'rol'
  | 'puedeVender'
  | 'puedeCobrar'
  | 'puedeAnular'
  | 'puedeGestionarProductos'
  | 'puedeGestionarClientes'
>;

/** Lo inverso: del mapa de permisos de la API a las columnas de la tabla. */
export function columnasDePermisos(
  permisos: Partial<MapaPermisos>,
): Partial<Omit<CamposPermiso, 'rol'>> {
  return {
    puedeVender: permisos.vender,
    puedeCobrar: permisos.cobrar,
    puedeAnular: permisos.anular,
    puedeGestionarProductos: permisos.gestionarProductos,
    puedeGestionarClientes: permisos.gestionarClientes,
  };
}

/** Traduce la fila de membresía al mapa de permisos efectivos. */
export function permisosDe(miembro: CamposPermiso): MapaPermisos {
  if (miembro.rol === 'DUENO') {
    return {
      vender: true,
      cobrar: true,
      anular: true,
      gestionarProductos: true,
      gestionarClientes: true,
    };
  }
  return {
    vender: miembro.puedeVender,
    cobrar: miembro.puedeCobrar,
    anular: miembro.puedeAnular,
    gestionarProductos: miembro.puedeGestionarProductos,
    gestionarClientes: miembro.puedeGestionarClientes,
  };
}
