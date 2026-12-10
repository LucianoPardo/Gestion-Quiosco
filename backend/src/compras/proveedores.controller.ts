import { Body, Controller, Get, Patch, Post, Query } from '@nestjs/common';
import { CurrentUser } from '@nestjs/authentication';
import { ApiCookieAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { COOKIE_SESION } from '../auth/sesion.constants.js';
import { IdComercio, IdProveedor } from '../comun/codigos-de-la-ruta.js';
import { filtroListadoSchema, type FiltroListado } from '../comun/esquemas.js';
import { PermisoComercio } from '../comercios/permiso-comercio.decorator.js';
import { ProveedoresService } from './proveedores.service.js';
import {
  crearProveedorSchema,
  modificarProveedorSchema,
  type CrearProveedor,
  type ModificarProveedor,
  type ProveedorRespuesta,
} from './proveedores.schemas.js';

/** Como las compras: todo pide el permiso "gestionar productos". */
@ApiTags('Compras')
@ApiCookieAuth(COOKIE_SESION)
@Controller('comercios/:comercioId/proveedores')
export class ProveedoresController {
  constructor(private readonly proveedores: ProveedoresService) {}

  @ApiOperation({
    summary: 'Listar proveedores',
    description:
      'Ordenados por nombre. Por defecto solo los activos. Requiere el permiso "gestionar productos".',
  })
  @PermisoComercio('gestionarProductos')
  @Get()
  listar(
    @IdComercio() comercioId: number,
    @Query({ schema: filtroListadoSchema }) filtro: FiltroListado,
  ): Promise<ProveedorRespuesta[]> {
    return this.proveedores.listar(comercioId, filtro);
  }

  @ApiOperation({
    summary: 'Agregar un proveedor',
    description: 'Requiere el permiso "gestionar productos".',
  })
  @PermisoComercio('gestionarProductos')
  @Post()
  crear(
    @IdComercio() comercioId: number,
    @CurrentUser('id') usuarioId: number,
    @Body({ schema: crearProveedorSchema }) datos: CrearProveedor,
  ): Promise<ProveedorRespuesta> {
    return this.proveedores.crear(comercioId, usuarioId, datos);
  }

  @ApiOperation({
    summary: 'Modificar un proveedor, darlo de baja o reactivarlo',
    description: 'Requiere el permiso "gestionar productos".',
  })
  @PermisoComercio('gestionarProductos')
  @Patch(':proveedorId')
  modificar(
    @IdComercio() comercioId: number,
    @IdProveedor() proveedorId: number,
    @CurrentUser('id') usuarioId: number,
    @Body({ schema: modificarProveedorSchema }) datos: ModificarProveedor,
  ): Promise<ProveedorRespuesta> {
    return this.proveedores.modificar(
      comercioId,
      proveedorId,
      usuarioId,
      datos,
    );
  }
}
