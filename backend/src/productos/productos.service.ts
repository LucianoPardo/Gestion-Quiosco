import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type { Prisma } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { diferencias, registrarAuditoria } from '../comun/auditoria.js';
import type { FiltroListado } from '../comun/esquemas.js';
import { esPorPeso, excesoDeStock, seMidenIgual } from '../comun/medida.js';
import type {
  CrearProducto,
  ModificarProducto,
  ProductoRespuesta,
} from './productos.schemas.js';
import { nuevoIdPublico } from '../comun/id-publico.js';
import { TX_CON_BLOQUEO } from '../clientes/bloqueo-cliente.js';
import { APAGADA, funcionesConBloqueo } from '../comercios/funciones.js';
import { ESTADOS_ABIERTOS } from '../pedidos/reglas-pedidos.js';
import {
  olvidarStockPorCambioDeMedida,
  registrarAjuste,
} from '../stock/movimientos-stock.js';
import {
  aRespuestaProducto as aRespuesta,
  CAMPOS_PRODUCTO,
} from './respuesta-producto.js';

/** 400 al cargar un producto sin costo, si el comercio usa costos. */
const FALTA_EL_COSTO =
  'Falta el costo: cargá cuánto te cuesta, así la app calcula la ganancia.';

/**
 * Lista de precios del comercio, con el stock de cada producto. Los
 * productos no se borran: se dan de baja, porque las ventas viejas los
 * referencian. El stock no se cambia acá (salvo el de un producto
 * nuevo): lo mueven las ventas y los ajustes, que quedan en el libro de
 * movimientos (src/stock/).
 */
@Injectable()
export class ProductosService {
  constructor(private readonly prisma: PrismaService) {}

  async listar(
    comercioId: number,
    filtro: FiltroListado,
  ): Promise<ProductoRespuesta[]> {
    const filas = await this.prisma.producto.findMany({
      where: {
        comercioId,
        ...(filtro.incluirInactivos ? {} : { activo: true }),
        ...(filtro.buscar ? { nombre: { contains: filtro.buscar } } : {}),
      },
      orderBy: [{ nombre: 'asc' }, { id: 'asc' }],
      select: CAMPOS_PRODUCTO,
    });
    return filas.map(aRespuesta);
  }

  crear(
    comercioId: number,
    usuarioId: number,
    datos: CrearProducto,
  ): Promise<ProductoRespuesta> {
    return this.prisma.$transaction(async (tx) => {
      const funciones = await funcionesConBloqueo(tx, comercioId);
      if (esPorPeso(datos.medida) && !funciones.vendePorPeso) {
        throw new ConflictException(APAGADA.peso);
      }
      // El costo se pide solo a quien usa "Costo y ganancia".
      if (datos.costo === undefined && funciones.usaCosto) {
        throw new BadRequestException(FALTA_EL_COSTO);
      }
      const fila = await tx.producto.create({
        data: {
          idPublico: nuevoIdPublico(),
          comercioId,
          nombre: datos.nombre,
          medida: datos.medida,
          precio: datos.precio,
          costo: datos.costo,
          costoPromedio: datos.costo,
          // Queda "sin contar" (null) hasta que se cuente.
          stockMinimo: datos.stockMinimo,
          creadoPorId: usuarioId,
        },
        select: CAMPOS_PRODUCTO,
      });
      if (datos.stock !== undefined) {
        // Lo que había al cargarlo es su primer conteo: queda en el libro
        // y es su primera tanda.
        await registrarAjuste(tx, {
          comercioId,
          productoId: fila.id,
          usuarioId,
          motivo: 'CONTEO',
          porPeso: esPorPeso(datos.medida),
          cantidad: datos.stock,
          nota: null,
        });
      }
      const producto = aRespuesta({ ...fila, stock: datos.stock ?? null });
      await registrarAuditoria(tx, {
        comercioId,
        usuarioId,
        accion: 'PRODUCTO_CREADO',
        entidad: 'producto',
        entidadId: fila.id,
        despues: {
          nombre: producto.nombre,
          medida: producto.medida,
          precio: producto.precio,
          costo: producto.costo,
          stock: producto.stock,
          stockMinimo: producto.stockMinimo,
        },
      });
      return producto;
    }, TX_CON_BLOQUEO);
  }

  /**
   * Modifica nombre, precio o cómo se vende, o da de baja / reactiva. Si
   * cambia el precio, la auditoría lo registra como
   * PRODUCTO_PRECIO_MODIFICADO con el precio viejo y el nuevo.
   */
  modificar(
    comercioId: number,
    productoId: number,
    usuarioId: number,
    datos: ModificarProducto,
  ): Promise<ProductoRespuesta> {
    return this.prisma.$transaction(async (tx) => {
      // Cambiar la medida espera a las ventas y los pedidos en curso (que
      // toman el comercio primero): ninguno queda a medio camino. También
      // reactivar, que puede devolver a la venta algo que va por peso.
      const funciones =
        datos.medida !== undefined || datos.activo === true
          ? await funcionesConBloqueo(tx, comercioId)
          : null;
      const fila = await tx.producto.findFirst({
        where: { id: productoId, comercioId },
        select: CAMPOS_PRODUCTO,
      });
      if (!fila) {
        throw new NotFoundException('No existe ese producto en este comercio');
      }

      const actual = aRespuesta(fila);
      const cambios = diferencias(
        {
          nombre: actual.nombre,
          medida: actual.medida,
          precio: actual.precio,
          costo: actual.costo,
          activo: actual.activo,
          stockMinimo: actual.stockMinimo,
        },
        datos,
      );
      if (!cambios) return actual;

      const medida = datos.medida ?? actual.medida;
      const exceso = excesoDeStock(datos.stockMinimo ?? 0, medida);
      if (exceso) throw new BadRequestException(exceso);
      const cambiaLaMedida = !seMidenIgual(medida, actual.medida);
      // Con la venta por peso apagada, no vuelve a venderse nada por kilo.
      if (
        funciones &&
        !funciones.vendePorPeso &&
        esPorPeso(medida) &&
        (datos.activo ?? actual.activo)
      ) {
        throw new ConflictException(APAGADA.peso);
      }
      if (cambiaLaMedida) {
        await this.exigirQuePuedaCambiarDeMedida(
          tx,
          productoId,
          datos,
          funciones?.usaCosto ?? true,
        );
        await olvidarStockPorCambioDeMedida(tx, {
          comercioId,
          productoId,
          usuarioId,
        });
      }

      // Un costo cargado a mano también es el promedio, mientras el
      // producto no tenga compras (con compras, el promedio sale de ellas).
      // Las que se anularon no cuentan, y las de antes de un cambio de
      // medida tampoco: las tandas de las dos están cerradas.
      const conPromedio =
        datos.costo !== undefined &&
        (cambiaLaMedida ||
          (cambios.despues.costo !== undefined &&
            (await tx.tanda.count({
              where: { productoId, origen: 'COMPRA', anulada: false },
            })) === 0));
      const actualizada = await tx.producto.update({
        where: { id: productoId },
        data: {
          ...cambios.despues,
          ...(conPromedio ? { costoPromedio: datos.costo } : {}),
          // Sin costo nuevo (quien no usa costos), el de antes no sirve:
          // era de cada uno, o del kilo.
          ...(cambiaLaMedida && datos.costo === undefined
            ? { costo: null, costoPromedio: null }
            : {}),
          // El cambio de medida borró el mínimo de antes: vale el que llega,
          // aunque el número sea el mismo (5 unidades no son 5 gramos).
          ...(cambiaLaMedida ? { stockMinimo: datos.stockMinimo ?? null } : {}),
        },
        select: CAMPOS_PRODUCTO,
      });
      await registrarAuditoria(tx, {
        comercioId,
        usuarioId,
        accion:
          cambios.despues.precio === undefined
            ? 'PRODUCTO_MODIFICADO'
            : 'PRODUCTO_PRECIO_MODIFICADO',
        entidad: 'producto',
        entidadId: productoId,
        ...cambios,
      });
      return aRespuesta(actualizada);
    }, TX_CON_BLOQUEO);
  }

  /**
   * Pasar de unidad a peso (o al revés) pide volver a cargar el precio y el
   * costo: los de cada uno no sirven para el kilo. Y no se puede con
   * pedidos sin retirar: el cliente encargó "3", y 3 ya no dice nada.
   */
  private async exigirQuePuedaCambiarDeMedida(
    tx: Prisma.TransactionClient,
    productoId: number,
    datos: ModificarProducto,
    pideCosto: boolean,
  ): Promise<void> {
    if (datos.precio === undefined) {
      throw new BadRequestException(
        pideCosto
          ? 'Al cambiar cómo se vende hay que cargar de nuevo el precio y el costo'
          : 'Al cambiar cómo se vende hay que cargar de nuevo el precio',
      );
    }
    if (pideCosto && datos.costo === undefined) {
      throw new BadRequestException(
        'Al cambiar cómo se vende hay que cargar de nuevo el precio y el costo',
      );
    }
    const encargado = await tx.pedidoItem.findFirst({
      where: { productoId, pedido: { estado: { in: ESTADOS_ABIERTOS } } },
      select: { pedido: { select: { numero: true } } },
    });
    if (encargado) {
      throw new ConflictException(
        `Está en el pedido #${encargado.pedido.numero}, sin retirar: entregalo o rechazalo antes de cambiar cómo se vende.`,
      );
    }
  }
}
