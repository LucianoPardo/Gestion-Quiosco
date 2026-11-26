import { BadRequestException, type ExecutionContext } from '@nestjs/common';
import { Can, type Ability } from '@nestjs/authorization';
import type { Request } from 'express';
import { idSchema } from '../comun/esquemas.js';
import { ComercioPolicy } from './comercio.policy.js';

/** Las preguntas que sabe responder ComercioPolicy: 'ver', 'administrar', 'vender', ... */
export type AccionComercio = Ability<ComercioPolicy>;

/**
 * Lee el :comercioId de la URL. Se ejecuta en el guard, ANTES de la
 * validación de parámetros, así que el valor llega como texto crudo.
 */
function comercioDeLaRuta(context: ExecutionContext): readonly [number] {
  const request = context.switchToHttp().getRequest<Request>();
  const resultado = idSchema.safeParse(request.params.comercioId);
  if (!resultado.success) {
    throw new BadRequestException('El id del comercio no es válido');
  }
  return [resultado.data];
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
