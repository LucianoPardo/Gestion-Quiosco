import {
  BadRequestException,
  createParamDecorator,
  Injectable,
  InternalServerErrorException,
  Module,
  type CanActivate,
  type ExecutionContext,
} from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { ApiParam } from '@nestjs/swagger';
import type { Request } from 'express';
import { PrismaService } from '../prisma/prisma.service.js';
import { idPublicoSchema } from './id-publico.js';

/**
 * Las direcciones de la API llevan CÓDIGOS al azar, no los ids de la base:
 *
 *   /api/comercios/7f3a9c2e41b8/clientes/0b5d1e93a7c4
 *
 * El id de la base es un contador (1, 2, 3...): mostrarlo deja calcular
 * cuántos comercios o clientes tiene toda la app. El código no sigue
 * ningún orden (ver id-publico.ts).
 *
 * Este guard traduce los códigos de :comercioId y :clienteId a los ids de
 * la base apenas llega el pedido, ANTES de revisar los permisos, y los deja
 * en el pedido. Los permisos (ComercioPolicy) y los servicios siguen
 * trabajando con los ids de siempre; los controladores los leen con
 * @IdComercio() y @IdCliente().
 *
 * Un código que no existe se traduce a NINGUNO (0, un id que la base nunca
 * da). Así, quien decide qué responder sigue siendo el mismo de antes: los
 * permisos responden 403 ("no es tu comercio") y los servicios 404 ("no
 * existe ese cliente en este comercio"). Este paso nunca responde distinto
 * según el código exista o no, para no dar pistas de qué códigos son reales.
 */
const NINGUNO = 0;

interface IdsInternos {
  comercioId?: number;
  clienteId?: number;
}

type PedidoConCodigos = Request & { idsInternos?: IdsInternos };

/** Valida el formato del código (400 si está mal escrito, sin buscar nada). */
function codigo(valor: string, de: 'comercio' | 'cliente'): string {
  const resultado = idPublicoSchema.safeParse(valor);
  if (!resultado.success) {
    throw new BadRequestException(`El código del ${de} no es válido`);
  }
  return resultado.data;
}

@Injectable()
export class CodigosDeLaRutaGuard implements CanActivate {
  constructor(private readonly prisma: PrismaService) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    if (context.getType() !== 'http') return true;
    const pedido = context.switchToHttp().getRequest<PedidoConCodigos>();
    const params = (pedido.params ?? {}) as Record<string, string | undefined>;
    if (params.comercioId === undefined) return true;

    const codigoComercio = codigo(params.comercioId, 'comercio');
    const codigoCliente =
      params.clienteId === undefined
        ? undefined
        : codigo(params.clienteId, 'cliente');

    const comercio = await this.prisma.comercio.findUnique({
      where: { idPublico: codigoComercio },
      select: { id: true },
    });
    const ids: IdsInternos = { comercioId: comercio?.id ?? NINGUNO };

    if (codigoCliente !== undefined) {
      const cliente = comercio
        ? await this.prisma.cliente.findFirst({
            where: { idPublico: codigoCliente, comercioId: comercio.id },
            select: { id: true },
          })
        : null;
      ids.clienteId = cliente?.id ?? NINGUNO;
    }

    pedido.idsInternos = ids;
    return true;
  }
}

/** Lee el id (ya traducido) que dejó el guard en el pedido. */
export function idDeLaRuta(
  context: ExecutionContext,
  clave: keyof IdsInternos,
): number {
  const pedido = context.switchToHttp().getRequest<PedidoConCodigos>();
  const id = pedido.idsInternos?.[clave];
  if (id === undefined) {
    // Error de programación: la ruta no tiene ese parámetro.
    throw new InternalServerErrorException(
      `La ruta no tiene :${clave} para traducir`,
    );
  }
  return id;
}

/** Documenta el parámetro en Swagger como un código (no como un número). */
function documentar(nombre: string, descripcion: string): ParameterDecorator {
  return (target, propiedad) => {
    if (propiedad === undefined) return;
    const descriptor = Object.getOwnPropertyDescriptor(target, propiedad);
    if (!descriptor) return;
    ApiParam({
      name: nombre,
      description: descripcion,
      schema: { type: 'string', example: '7f3a9c2e41b8' },
    })(target, propiedad, descriptor);
  };
}

/** El id de la base del comercio de la dirección (:comercioId). */
export const IdComercio = createParamDecorator(
  (_: unknown, context: ExecutionContext) => idDeLaRuta(context, 'comercioId'),
  [documentar('comercioId', 'Código del comercio (12 letras y números).')],
);

/** El id de la base del cliente de la dirección (:clienteId). */
export const IdCliente = createParamDecorator(
  (_: unknown, context: ExecutionContext) => idDeLaRuta(context, 'clienteId'),
  [documentar('clienteId', 'Código del cliente (12 letras y números).')],
);

/**
 * Registra el guard. Va en AppModule DESPUÉS de la autenticación y ANTES
 * de AuthorizationModule: los guards globales corren en ese orden, y los
 * permisos necesitan el id ya traducido.
 */
@Module({ providers: [{ provide: APP_GUARD, useClass: CodigosDeLaRutaGuard }] })
export class CodigosDeLaRutaModule {}
