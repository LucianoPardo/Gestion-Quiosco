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
 * Este guard traduce los códigos de la dirección (:comercioId, :clienteId,
 * :productoId, :ventaId, :pagoId, :empleadoId, :proveedorId, :compraId,
 * :pedidoId) a los ids de la base apenas llega el pedido, ANTES de revisar
 * los permisos, y los deja en el pedido. Los permisos (ComercioPolicy) y los
 * servicios siguen trabajando con los ids de siempre; los controladores
 * los leen con @IdComercio(), @IdCliente(), @IdProducto(), @IdVenta(),
 * @IdPago(), @IdEmpleado(), @IdProveedor(), @IdCompra() e @IdPedido().
 *
 * Todo lo que no es el comercio se busca DENTRO del comercio de la
 * dirección: el código de una venta de otro comercio no se encuentra.
 *
 * Un código que no existe se traduce a NINGUNO (0, un id que la base nunca
 * da). Así, quien decide qué responder sigue siendo el mismo de antes: los
 * permisos responden 403 ("no es tu comercio") y los servicios 404 ("no
 * existe esa venta en este comercio"). Este paso nunca responde distinto
 * según el código exista o no, para no dar pistas de qué códigos son reales.
 */
const NINGUNO = 0;

type Encontrado = Promise<{ id: number } | null>;

/**
 * Cómo se busca cada cosa de la dirección dentro de su comercio, y cómo se
 * nombra en el mensaje de error ("El código de la venta no es válido").
 */
const DEL_COMERCIO = {
  clienteId: {
    nombre: 'del cliente',
    buscar: (db: PrismaService, comercioId: number, idPublico: string) =>
      db.cliente.findFirst({
        where: { idPublico, comercioId },
        select: { id: true },
      }),
  },
  productoId: {
    nombre: 'del producto',
    buscar: (db: PrismaService, comercioId: number, idPublico: string) =>
      db.producto.findFirst({
        where: { idPublico, comercioId },
        select: { id: true },
      }),
  },
  ventaId: {
    nombre: 'de la venta',
    buscar: (db: PrismaService, comercioId: number, idPublico: string) =>
      db.venta.findFirst({
        where: { idPublico, comercioId },
        select: { id: true },
      }),
  },
  pagoId: {
    nombre: 'del pago',
    buscar: (db: PrismaService, comercioId: number, idPublico: string) =>
      db.pago.findFirst({
        where: { idPublico, comercioId },
        select: { id: true },
      }),
  },
  empleadoId: {
    nombre: 'del empleado',
    buscar: (db: PrismaService, comercioId: number, idPublico: string) =>
      db.miembroComercio.findFirst({
        where: { idPublico, comercioId },
        select: { id: true },
      }),
  },
  proveedorId: {
    nombre: 'del proveedor',
    buscar: (db: PrismaService, comercioId: number, idPublico: string) =>
      db.proveedor.findFirst({
        where: { idPublico, comercioId },
        select: { id: true },
      }),
  },
  compraId: {
    nombre: 'de la compra',
    buscar: (db: PrismaService, comercioId: number, idPublico: string) =>
      db.compra.findFirst({
        where: { idPublico, comercioId },
        select: { id: true },
      }),
  },
  // El pedido de un cliente (no confundir con el pedido HTTP).
  pedidoId: {
    nombre: 'del pedido',
    buscar: (db: PrismaService, comercioId: number, idPublico: string) =>
      db.pedido.findFirst({
        where: { idPublico, comercioId },
        select: { id: true },
      }),
  },
} satisfies Record<
  string,
  {
    nombre: string;
    buscar: (
      db: PrismaService,
      comercioId: number,
      idPublico: string,
    ) => Encontrado;
  }
>;

type ParametroDelComercio = keyof typeof DEL_COMERCIO;
type IdsInternos = Partial<Record<'comercioId' | ParametroDelComercio, number>>;

type PedidoConCodigos = Request & { idsInternos?: IdsInternos };

/** Valida el formato del código (400 si está mal escrito, sin buscar nada). */
function codigo(valor: string, de: string): string {
  const resultado = idPublicoSchema.safeParse(valor);
  if (!resultado.success) {
    throw new BadRequestException(`El código ${de} no es válido`);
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

    // Primero se revisa que todos los códigos estén bien escritos.
    const codigoComercio = codigo(params.comercioId, 'del comercio');
    const pedidos: Array<[ParametroDelComercio, string]> = [];
    for (const parametro of Object.keys(
      DEL_COMERCIO,
    ) as ParametroDelComercio[]) {
      const valor = params[parametro];
      if (valor !== undefined) {
        pedidos.push([
          parametro,
          codigo(valor, DEL_COMERCIO[parametro].nombre),
        ]);
      }
    }

    const comercio = await this.prisma.comercio.findUnique({
      where: { idPublico: codigoComercio },
      select: { id: true },
    });
    const ids: IdsInternos = { comercioId: comercio?.id ?? NINGUNO };
    for (const [parametro, idPublico] of pedidos) {
      const encontrado = comercio
        ? await DEL_COMERCIO[parametro].buscar(
            this.prisma,
            comercio.id,
            idPublico,
          )
        : null;
      ids[parametro] = encontrado?.id ?? NINGUNO;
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

/** El id de la base del producto de la dirección (:productoId). */
export const IdProducto = createParamDecorator(
  (_: unknown, context: ExecutionContext) => idDeLaRuta(context, 'productoId'),
  [documentar('productoId', 'Código del producto (12 letras y números).')],
);

/** El id de la base de la venta de la dirección (:ventaId). */
export const IdVenta = createParamDecorator(
  (_: unknown, context: ExecutionContext) => idDeLaRuta(context, 'ventaId'),
  [documentar('ventaId', 'Código de la venta (12 letras y números).')],
);

/** El id de la base del pago de la dirección (:pagoId). */
export const IdPago = createParamDecorator(
  (_: unknown, context: ExecutionContext) => idDeLaRuta(context, 'pagoId'),
  [documentar('pagoId', 'Código del pago (12 letras y números).')],
);

/**
 * El id de la base del empleado de la dirección (:empleadoId): el de su
 * membresía en el comercio, no el de su usuario.
 */
export const IdEmpleado = createParamDecorator(
  (_: unknown, context: ExecutionContext) => idDeLaRuta(context, 'empleadoId'),
  [documentar('empleadoId', 'Código del empleado (12 letras y números).')],
);

/** El id de la base del proveedor de la dirección (:proveedorId). */
export const IdProveedor = createParamDecorator(
  (_: unknown, context: ExecutionContext) => idDeLaRuta(context, 'proveedorId'),
  [documentar('proveedorId', 'Código del proveedor (12 letras y números).')],
);

/** El id de la base de la compra de la dirección (:compraId). */
export const IdCompra = createParamDecorator(
  (_: unknown, context: ExecutionContext) => idDeLaRuta(context, 'compraId'),
  [documentar('compraId', 'Código de la compra (12 letras y números).')],
);

/** El id de la base del pedido de un cliente de la dirección (:pedidoId). */
export const IdPedido = createParamDecorator(
  (_: unknown, context: ExecutionContext) => idDeLaRuta(context, 'pedidoId'),
  [documentar('pedidoId', 'Código del pedido (12 letras y números).')],
);

/**
 * Registra el guard. Va en AppModule DESPUÉS de la autenticación y ANTES
 * de AuthorizationModule: los guards globales corren en ese orden, y los
 * permisos necesitan el id ya traducido.
 */
@Module({ providers: [{ provide: APP_GUARD, useClass: CodigosDeLaRutaGuard }] })
export class CodigosDeLaRutaModule {}
