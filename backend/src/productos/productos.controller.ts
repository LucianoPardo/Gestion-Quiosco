import {
  Body,
  Controller,
  Get,
  Param,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import { CurrentUser } from '@nestjs/authentication';
import { ApiCookieAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { COOKIE_SESION } from '../auth/sesion.constants.js';
import {
  filtroListadoSchema,
  idSchema,
  type FiltroListado,
} from '../comun/esquemas.js';
import { PermisoComercio } from '../comercios/permiso-comercio.decorator.js';
import { ProductosService } from './productos.service.js';
import {
  crearProductoSchema,
  modificarProductoSchema,
  type CrearProducto,
  type ModificarProducto,
  type ProductoRespuesta,
} from './productos.schemas.js';

@ApiTags('Productos')
@ApiCookieAuth(COOKIE_SESION)
@Controller('comercios/:comercioId/productos')
export class ProductosController {
  constructor(private readonly productos: ProductosService) {}

  @ApiOperation({
    summary: 'Listar productos',
    description:
      'Ordenados por nombre. Por defecto solo los activos. Cualquier miembro del comercio.',
  })
  @PermisoComercio('ver')
  @Get()
  listar(
    @Param('comercioId', { schema: idSchema }) comercioId: number,
    @Query({ schema: filtroListadoSchema }) filtro: FiltroListado,
  ): Promise<ProductoRespuesta[]> {
    return this.productos.listar(comercioId, filtro);
  }

  @ApiOperation({
    summary: 'Crear un producto',
    description: 'Requiere el permiso "gestionar productos".',
  })
  @PermisoComercio('gestionarProductos')
  @Post()
  crear(
    @Param('comercioId', { schema: idSchema }) comercioId: number,
    @CurrentUser('id') usuarioId: number,
    @Body({ schema: crearProductoSchema }) datos: CrearProducto,
  ): Promise<ProductoRespuesta> {
    return this.productos.crear(comercioId, usuarioId, datos);
  }

  @ApiOperation({
    summary: 'Modificar un producto, darlo de baja o reactivarlo',
    description:
      'Requiere el permiso "gestionar productos". Cambiar el precio no modifica las ventas ya hechas.',
  })
  @PermisoComercio('gestionarProductos')
  @Patch(':productoId')
  modificar(
    @Param('comercioId', { schema: idSchema }) comercioId: number,
    @Param('productoId', { schema: idSchema }) productoId: number,
    @CurrentUser('id') usuarioId: number,
    @Body({ schema: modificarProductoSchema }) datos: ModificarProducto,
  ): Promise<ProductoRespuesta> {
    return this.productos.modificar(comercioId, productoId, usuarioId, datos);
  }
}
