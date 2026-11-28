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
import { Throttle } from '@nestjs/throttler';
import { LIMITE_INTENTOS } from '../comun/limite-solicitudes.module.js';
import {
  consultarCodigoSchema,
  type ConsultarCodigo,
} from '../clientes/clientes.schemas.js';
import { EmpleadosService } from './empleados.service.js';
import {
  agregarConCodigoSchema,
  type AgregarEmpleadoConCodigo,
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
    summary: 'Ver de quién es el código de una cuenta',
    description:
      'La persona genera su código en "Mis compras" (vale una vez y vence a las 24 horas). Esto muestra su nombre para confirmar, sin gastar el código. 409 si ya trabaja en el comercio. Solo el dueño.',
  })
  // Limitado como el login: no se pueden probar códigos al azar.
  @Throttle(LIMITE_INTENTOS)
  @Post('consultar-codigo')
  @HttpCode(200)
  consultarCodigo(
    @Param('comercioId', { schema: idSchema }) comercioId: number,
    @Body({ schema: consultarCodigoSchema }) datos: ConsultarCodigo,
  ): Promise<{ nombre: string }> {
    return this.empleados.consultarCodigo(comercioId, datos.codigo);
  }

  @ApiOperation({
    summary: 'Agregar un empleado con el código de su cuenta',
    description:
      'Para alguien que ya tiene cuenta en la app (por ejemplo, cliente de otro comercio): entra con su propia contraseña, que el dueño nunca conoce. El código se gasta. Solo el dueño.',
  })
  @Throttle(LIMITE_INTENTOS)
  @Post('con-codigo')
  agregarConCodigo(
    @Param('comercioId', { schema: idSchema }) comercioId: number,
    @CurrentUser('id') duenoId: number,
    @Body({ schema: agregarConCodigoSchema }) datos: AgregarEmpleadoConCodigo,
  ): Promise<EmpleadoRespuesta> {
    return this.empleados.agregarConCodigo(comercioId, duenoId, datos);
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
