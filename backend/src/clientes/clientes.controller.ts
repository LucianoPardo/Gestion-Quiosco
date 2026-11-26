import {
  Body,
  Controller,
  Get,
  Param,
  Patch,
  Post,
  Put,
  Query,
} from '@nestjs/common';
import { CurrentUser } from '@nestjs/authentication';
import { ApiCookieAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { COOKIE_SESION } from '../auth/sesion.constants.js';
import type { UsuarioAutenticado } from '../auth/usuario-autenticado.js';
import {
  filtroListadoSchema,
  idSchema,
  type FiltroListado,
} from '../comun/esquemas.js';
import { PermisoComercio } from '../comercios/permiso-comercio.decorator.js';
import { ClientesService } from './clientes.service.js';
import { CuentaCorrienteService } from './cuenta-corriente.service.js';
import {
  crearClienteSchema,
  fijarSaldoInicialSchema,
  filtroCuentaSchema,
  modificarClienteSchema,
  type ClienteRespuesta,
  type CodigoVinculacionRespuesta,
  type CrearCliente,
  type CuentaCorriente,
  type FijarSaldoInicial,
  type FiltroCuenta,
  type ModificarCliente,
  type ProductoFrecuente,
} from './clientes.schemas.js';

@ApiTags('Clientes')
@ApiCookieAuth(COOKIE_SESION)
@Controller('comercios/:comercioId/clientes')
export class ClientesController {
  constructor(
    private readonly clientes: ClientesService,
    private readonly cuentas: CuentaCorrienteService,
  ) {}

  @ApiOperation({
    summary: 'Listar clientes con su saldo',
    description:
      'Ordenados por nombre. Por defecto solo los activos. Cualquier miembro del comercio.',
  })
  @PermisoComercio('ver')
  @Get()
  listar(
    @Param('comercioId', { schema: idSchema }) comercioId: number,
    @Query({ schema: filtroListadoSchema }) filtro: FiltroListado,
  ): Promise<ClienteRespuesta[]> {
    return this.clientes.listar(comercioId, filtro);
  }

  @ApiOperation({ summary: 'Ver un cliente con su saldo' })
  @PermisoComercio('ver')
  @Get(':clienteId')
  obtener(
    @Param('comercioId', { schema: idSchema }) comercioId: number,
    @Param('clienteId', { schema: idSchema }) clienteId: number,
  ): Promise<ClienteRespuesta> {
    return this.clientes.obtener(comercioId, clienteId);
  }

  @ApiOperation({
    summary: 'Productos frecuentes del cliente',
    description:
      'Su "lista personal de compras": los productos que más compra (hasta 5), para cargarle una venta rápido. Cualquier miembro del comercio.',
  })
  @PermisoComercio('ver')
  @Get(':clienteId/frecuentes')
  frecuentes(
    @Param('comercioId', { schema: idSchema }) comercioId: number,
    @Param('clienteId', { schema: idSchema }) clienteId: number,
  ): Promise<ProductoFrecuente[]> {
    return this.clientes.frecuentes(comercioId, clienteId);
  }

  @ApiOperation({
    summary: 'Cuenta corriente de un cliente',
    description:
      'Todas sus compras (fiadas y al contado) y sus pagos, en orden cronológico, con el saldo después de cada movimiento, y el estado de su crédito. Con "desde"/"hasta" se filtra por fechas (y se informa el saldo anterior). Cualquier miembro del comercio.',
  })
  @PermisoComercio('ver')
  @Get(':clienteId/cuenta')
  cuenta(
    @Param('comercioId', { schema: idSchema }) comercioId: number,
    @Param('clienteId', { schema: idSchema }) clienteId: number,
    @Query({ schema: filtroCuentaSchema }) filtro: FiltroCuenta,
  ): Promise<CuentaCorriente> {
    return this.cuentas.obtener(comercioId, clienteId, filtro);
  }

  @ApiOperation({
    summary: 'Crear un cliente',
    description:
      'Requiere el permiso "gestionar clientes". El saldo inicial (deuda de la libreta) solo lo puede cargar el dueño.',
  })
  @PermisoComercio('gestionarClientes')
  @Post()
  crear(
    @Param('comercioId', { schema: idSchema }) comercioId: number,
    @CurrentUser() usuario: UsuarioAutenticado,
    @Body({ schema: crearClienteSchema }) datos: CrearCliente,
  ): Promise<ClienteRespuesta> {
    return this.clientes.crear(comercioId, usuario, datos);
  }

  @ApiOperation({
    summary: 'Modificar un cliente, darlo de baja o reactivarlo',
    description: 'Requiere el permiso "gestionar clientes".',
  })
  @PermisoComercio('gestionarClientes')
  @Patch(':clienteId')
  modificar(
    @Param('comercioId', { schema: idSchema }) comercioId: number,
    @Param('clienteId', { schema: idSchema }) clienteId: number,
    @CurrentUser('id') usuarioId: number,
    @Body({ schema: modificarClienteSchema }) datos: ModificarCliente,
  ): Promise<ClienteRespuesta> {
    return this.clientes.modificar(comercioId, clienteId, usuarioId, datos);
  }

  @ApiOperation({
    summary: 'Corregir (o cargar) el saldo inicial',
    description:
      'Solo el dueño. La deuda que traía anotada en la libreta. El saldo inicial anterior queda anulado y enlazado con el nuevo. No puede quedar por debajo de lo que el cliente ya pagó.',
  })
  @PermisoComercio('administrar')
  @Put(':clienteId/saldo-inicial')
  fijarSaldoInicial(
    @Param('comercioId', { schema: idSchema }) comercioId: number,
    @Param('clienteId', { schema: idSchema }) clienteId: number,
    @CurrentUser('id') usuarioId: number,
    @Body({ schema: fijarSaldoInicialSchema }) datos: FijarSaldoInicial,
  ): Promise<ClienteRespuesta> {
    return this.clientes.fijarSaldoInicial(
      comercioId,
      clienteId,
      usuarioId,
      datos,
    );
  }

  @ApiOperation({
    summary: 'Generar el código de vinculación del cliente',
    description:
      'Requiere el permiso "gestionar clientes". El cliente lo usa una sola vez para vincular su cuenta y ver su panel. Generar uno nuevo invalida el anterior.',
  })
  @PermisoComercio('gestionarClientes')
  @Post(':clienteId/codigo')
  generarCodigo(
    @Param('comercioId', { schema: idSchema }) comercioId: number,
    @Param('clienteId', { schema: idSchema }) clienteId: number,
    @CurrentUser('id') usuarioId: number,
  ): Promise<CodigoVinculacionRespuesta> {
    return this.clientes.generarCodigoVinculacion(
      comercioId,
      clienteId,
      usuarioId,
    );
  }
}
