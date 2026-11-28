import {
  Body,
  Controller,
  Get,
  HttpCode,
  Param,
  Patch,
  Post,
  Put,
  Query,
} from '@nestjs/common';
import { CurrentUser } from '@nestjs/authentication';
import { Throttle } from '@nestjs/throttler';
import { ApiCookieAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { COOKIE_SESION } from '../auth/sesion.constants.js';
import type { UsuarioAutenticado } from '../auth/usuario-autenticado.js';
import {
  filtroListadoSchema,
  idSchema,
  type FiltroListado,
} from '../comun/esquemas.js';
import { idPublicoSchema } from '../comun/id-publico.js';
import { LIMITE_INTENTOS } from '../comun/limite-solicitudes.module.js';
import { PermisoComercio } from '../comercios/permiso-comercio.decorator.js';
import { ClientesService } from './clientes.service.js';
import { CuentaCorrienteService } from './cuenta-corriente.service.js';
import {
  agregarConCodigoSchema,
  consultarCodigoSchema,
  crearClienteSchema,
  fijarSaldoInicialSchema,
  filtroCuentaSchema,
  modificarClienteSchema,
  type AgregarConCodigo,
  type ClienteRespuesta,
  type CodigoVinculacionRespuesta,
  type ConsultarCodigo,
  type CrearCliente,
  type CuentaCorriente,
  type CuentaPorCodigo,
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

  @ApiOperation({
    summary: 'Ver un cliente por el código de su dirección',
    description:
      'El código al azar que va en /panel/clientes/... en lugar del id (que es un contador y dejaría ver cuántos clientes hay).',
  })
  @PermisoComercio('ver')
  @Get('ref/:idPublico')
  obtenerPorIdPublico(
    @Param('comercioId', { schema: idSchema }) comercioId: number,
    @Param('idPublico', { schema: idPublicoSchema }) idPublico: string,
  ): Promise<ClienteRespuesta> {
    return this.clientes.obtenerPorIdPublico(comercioId, idPublico);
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
    summary: 'Ver de quién es el código de un cliente',
    description:
      'El cliente genera su código en su panel (vale una vez y vence a las 24 horas) y se lo pasa al comercio. Esto muestra su nombre para confirmar que es la persona correcta, sin gastar el código. 409 si ya es cliente del comercio. Requiere el permiso "gestionar clientes".',
  })
  @PermisoComercio('gestionarClientes')
  // Limitado como el login: no se pueden probar códigos al azar.
  @Throttle(LIMITE_INTENTOS)
  @Post('consultar-codigo')
  @HttpCode(200)
  consultarCodigo(
    @Param('comercioId', { schema: idSchema }) comercioId: number,
    @Body({ schema: consultarCodigoSchema }) datos: ConsultarCodigo,
  ): Promise<CuentaPorCodigo> {
    return this.clientes.consultarCodigo(comercioId, datos.codigo);
  }

  @ApiOperation({
    summary: 'Agregar un cliente con el código de su cuenta',
    description:
      'Crea su ficha con el nombre de su cuenta, ya vinculada; o, con "clienteId", la une a una ficha (sin cuenta) que ya tenían anotada, que conserva su deuda y sus compras. Solo para una ficha nueva, el dueño puede cargar la deuda de la libreta. El código se gasta. Requiere el permiso "gestionar clientes".',
  })
  @PermisoComercio('gestionarClientes')
  @Throttle(LIMITE_INTENTOS)
  @Post('con-codigo')
  agregarConCodigo(
    @Param('comercioId', { schema: idSchema }) comercioId: number,
    @CurrentUser() usuario: UsuarioAutenticado,
    @Body({ schema: agregarConCodigoSchema }) datos: AgregarConCodigo,
  ): Promise<ClienteRespuesta> {
    return this.clientes.agregarConCodigo(comercioId, usuario, datos);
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

  @ApiOperation({
    summary: 'Desvincular la cuenta del cliente',
    description:
      'Solo el dueño. Por si la cuenta se unió a la ficha equivocada: esa cuenta deja de ver esta ficha, que conserva su deuda y sus compras. 409 si la ficha no tiene cuenta unida.',
  })
  @PermisoComercio('administrar')
  @Post(':clienteId/desvincular')
  @HttpCode(200)
  desvincular(
    @Param('comercioId', { schema: idSchema }) comercioId: number,
    @Param('clienteId', { schema: idSchema }) clienteId: number,
    @CurrentUser('id') usuarioId: number,
  ): Promise<ClienteRespuesta> {
    return this.clientes.desvincularCuenta(comercioId, clienteId, usuarioId);
  }
}
