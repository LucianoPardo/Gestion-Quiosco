import type { ExecutionContext } from '@nestjs/common';
import { Can, type Ability } from '@nestjs/authorization';
import { idDeLaRuta } from '../comun/codigos-de-la-ruta.js';
import { ComercioPolicy } from './comercio.policy.js';

/** Las preguntas que sabe responder ComercioPolicy: 'ver', 'administrar', 'vender', ... */
export type AccionComercio = Ability<ComercioPolicy>;

/**
 * El comercio de la URL. La dirección trae su código; CodigosDeLaRutaGuard
 * ya lo tradujo al id de la base (o a 0 si no existe, y entonces la
 * política responde que no).
 */
function comercioDeLaRuta(context: ExecutionContext): readonly [number] {
  return [idDeLaRuta(context, 'comercioId')];
}

/**
 * Exige un permiso sobre el comercio de la URL antes de ejecutar la ruta.
 *
 * @example
 * @PermisoComercio('gestionarClientes')
 * @Post()
 * crear(...) {}
 *
 * Sin sesión responde 401; con sesión pero sin el permiso (o en un
 * comercio ajeno), 403.
 */
export function PermisoComercio(accion: AccionComercio) {
  return Can(ComercioPolicy, accion, comercioDeLaRuta);
}
