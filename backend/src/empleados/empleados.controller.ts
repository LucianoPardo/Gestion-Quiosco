import {
  Body,
  Controller,
  Get,
  HttpCode,
  Param,
  Patch,
  Post,
  Put,
} from '@nestjs/common';
import { CurrentUser } from '@nestjs/authentication';
import {
  ApiCookieAuth,
  ApiNoContentResponse,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';
import { COOKIE_SESION } from '../auth/sesion.constants.js';
import { idSchema } from '../comun/esquemas.js';
import { PermisoComercio } from '../comercios/permiso-comercio.decorator.js';
import { EmpleadosService } from './empleados.service.js';
import {
  crearEmpleadoSchema,
  modificarEmpleadoSchema,
  restablecerPasswordSchema,
  type CrearEmpleado,
  type EmpleadoRespuesta,
  type ModificarEmpleado,
  type RestablecerPassword,
} from './empleados.schemas.js';

/** Todo lo de empleados es exclusivo del dueño. */
@ApiTags('Empleados')
@ApiCookieAuth(COOKIE_SESION)
@PermisoComercio('administrar')
@Controller('comercios/:comercioId/empleados')
export class EmpleadosController {
  constructor(private readonly empleados: EmpleadosService) {}

  @ApiOperation({
    summary: 'Listar empleados',
    description: 'Incluye los dados de baja. Solo el dueño.',
  })
  @Get()
  listar(
    @Param('comercioId', { schema: idSchema }) comercioId: number,
  ): Promise<EmpleadoRespuesta[]> {
    return this.empleados.listar(comercioId);
  }

  @ApiOperation({
    summary: 'Crear un empleado',
    description:
      'Crea la cuenta del empleado con una contraseña inicial y sus permisos. Solo el dueño.',
  })
  @Post()
  crear(
    @Param('comercioId', { schema: idSchema }) comercioId: number,
    @CurrentUser('id') duenoId: number,
    @Body({ schema: crearEmpleadoSchema }) datos: CrearEmpleado,
  ): Promise<EmpleadoRespuesta> {
    return this.empleados.crear(comercioId, duenoId, datos);
  }

  @ApiOperation({
    summary: 'Modificar permisos, dar de baja o reactivar un empleado',
    description: 'Los permisos no enviados no cambian. Solo el dueño.',
  })
  @Patch(':empleadoId')
  modificar(
    @Param('comercioId', { schema: idSchema }) comercioId: number,
    @Param('empleadoId', { schema: idSchema }) empleadoId: number,
    @CurrentUser('id') duenoId: number,
    @Body({ schema: modificarEmpleadoSchema }) datos: ModificarEmpleado,
  ): Promise<EmpleadoRespuesta> {
    return this.empleados.modificar(comercioId, empleadoId, duenoId, datos);
  }

  @ApiOperation({
    summary: 'Poner una contraseña nueva a un empleado',
    description:
      'Para un empleado que se olvidó la suya: el dueño se la comunica. No se permite si esa cuenta también se usa en otro comercio. Solo el dueño.',
  })
  @ApiNoContentResponse({ description: 'Contraseña cambiada' })
  @Put(':empleadoId/password')
  @HttpCode(204)
  restablecerPassword(
    @Param('comercioId', { schema: idSchema }) comercioId: number,
    @Param('empleadoId', { schema: idSchema }) empleadoId: number,
    @CurrentUser('id') duenoId: number,
    @Body({ schema: restablecerPasswordSchema }) datos: RestablecerPassword,
  ): Promise<void> {
    return this.empleados.restablecerPassword(
      comercioId,
      empleadoId,
      duenoId,
      datos.password,
    );
  }
}
