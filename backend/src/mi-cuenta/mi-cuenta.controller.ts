import { Body, Controller, Get, Param, Post, Query } from '@nestjs/common';
import { IdComercio } from '../comun/codigos-de-la-ruta.js';
import { CurrentUser } from '@nestjs/authentication';
import { Can } from '@nestjs/authorization';
import { Throttle } from '@nestjs/throttler';
import { ApiCookieAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { COOKIE_SESION } from '../auth/sesion.constants.js';
import { idSchema } from '../comun/esquemas.js';
import { LIMITE_INTENTOS } from '../comun/limite-solicitudes.module.js';
import {
  filtroCuentaSchema,
  type CuentaCorriente,
  type FiltroCuenta,
} from '../clientes/clientes.schemas.js';
import { MiCuentaService } from './mi-cuenta.service.js';
import {
  vincularSchema,
  type CodigoPersonalRespuesta,
  type ComercioDelCliente,
  type CompraDetalle,
  type Vincular,
} from './mi-cuenta.schemas.js';

/**
 * Panel del cliente. Cualquier usuario con sesión puede usarlo
 * (@Can.Anyone): el servicio solo le muestra SUS fichas.
 */
@ApiTags('Mi cuenta (panel del cliente)')
@ApiCookieAuth(COOKIE_SESION)
@Controller('mi-cuenta')
export class MiCuentaController {
  constructor(private readonly miCuenta: MiCuentaService) {}

  @ApiOperation({
    summary: 'Sumar un comercio con su código',
    description:
      'Vincula la cuenta con la ficha de cliente que tiene ese código, así el comercio aparece en el panel. Se puede sumar un comercio tras otro. El código sirve una sola vez.',
  })
  @Can.Anyone()
  @Throttle(LIMITE_INTENTOS)
  @Post('vincular')
  vincular(
    @CurrentUser('id') usuarioId: number,
    @Body({ schema: vincularSchema }) datos: Vincular,
  ): Promise<ComercioDelCliente> {
    return this.miCuenta.vincular(usuarioId, datos.codigo);
  }

  @ApiOperation({
    summary: 'Mi código para que un comercio me agregue',
    description:
      'El código vigente, o null si no tengo uno. Se lo paso al comercio y me agrega como cliente sin llenar mis datos.',
  })
  @Can.Anyone()
  @Get('codigo')
  codigo(
    @CurrentUser('id') usuarioId: number,
  ): Promise<CodigoPersonalRespuesta> {
    return this.miCuenta.codigoPersonal(usuarioId);
  }

  @ApiOperation({
    summary: 'Generar mi código para que un comercio me agregue',
    description:
      'Sirve una sola vez y vence a las 24 horas. Generar uno nuevo invalida el anterior.',
  })
  @Can.Anyone()
  @Post('codigo')
  generarCodigo(
    @CurrentUser('id') usuarioId: number,
  ): Promise<CodigoPersonalRespuesta> {
    return this.miCuenta.generarCodigoPersonal(usuarioId);
  }

  @ApiOperation({
    summary: 'Mis comercios',
    description:
      'Los comercios donde soy cliente, con cuánto debo en cada uno.',
  })
  @Can.Anyone()
  @Get('comercios')
  comercios(
    @CurrentUser('id') usuarioId: number,
  ): Promise<ComercioDelCliente[]> {
    return this.miCuenta.comercios(usuarioId);
  }

  @ApiOperation({
    summary: 'Mi cuenta en un comercio',
    description:
      'Mis compras y pagos con el saldo después de cada movimiento, y el estado de mi crédito. Con "desde"/"hasta" se filtra por fechas.',
  })
  @Can.Anyone()
  @Get('comercios/:comercioId')
  cuenta(
    @CurrentUser('id') usuarioId: number,
    @IdComercio() comercioId: number,
    @Query({ schema: filtroCuentaSchema }) filtro: FiltroCuenta,
  ): Promise<CuentaCorriente> {
    return this.miCuenta.cuenta(usuarioId, comercioId, filtro);
  }

  @ApiOperation({ summary: 'Detalle de una de mis compras' })
  @Can.Anyone()
  @Get('comercios/:comercioId/ventas/:ventaId')
  compra(
    @CurrentUser('id') usuarioId: number,
    @IdComercio() comercioId: number,
    @Param('ventaId', { schema: idSchema }) ventaId: number,
  ): Promise<CompraDetalle> {
    return this.miCuenta.compra(usuarioId, comercioId, ventaId);
  }
}
