import { Module } from '@nestjs/common';
import { APP_FILTER } from '@nestjs/core';
import { ConfigModule } from '@nestjs/config';
import { AuthenticationModule } from '@nestjs/authentication';
import { AuthorizationModule } from '@nestjs/authorization';
import { esquemaEntorno } from './config/entorno.js';
import { PrismaModule } from './prisma/prisma.module.js';
import { EventosModule } from './comun/eventos.js';
import { LimiteSolicitudesModule } from './comun/limite-solicitudes.module.js';
import { CodigosDeLaRutaModule } from './comun/codigos-de-la-ruta.js';
import { AuthModule } from './auth/auth.module.js';
import { ComerciosModule } from './comercios/comercios.module.js';
import { EmpleadosModule } from './empleados/empleados.module.js';
import { ClientesModule } from './clientes/clientes.module.js';
import { ProductosModule } from './productos/productos.module.js';
import { StockModule } from './stock/stock.module.js';
import { ComprasModule } from './compras/compras.module.js';
import { InventarioModule } from './inventario/inventario.module.js';
import { CreditoModule } from './credito/credito.module.js';
import { VentasModule } from './ventas/ventas.module.js';
import { PagosModule } from './pagos/pagos.module.js';
import { MiCuentaModule } from './mi-cuenta/mi-cuenta.module.js';
import { PedidosModule } from './pedidos/pedidos.module.js';
import { ResumenModule } from './resumen/resumen.module.js';
import { FotosModule } from './fotos/fotos.module.js';
import { WhatsappModule } from './whatsapp/whatsapp.module.js';
import { ErroresEnCastellanoFilter } from './comun/errores-en-castellano.filter.js';
import { SaludController } from './salud/salud.controller.js';

@Module({
  imports: [
    // Lee .env y valida las variables al arrancar.
    ConfigModule.forRoot({ isGlobal: true, validationSchema: esquemaEntorno }),
    // Los guards globales se ejecutan en este orden:
    // 1. Autenticación: toda ruta exige sesión salvo las marcadas con @Public().
    AuthenticationModule.forRoot({}),
    // 2. Límite de pedidos por minuto (necesita saber quién es el usuario).
    LimiteSolicitudesModule,
    // 3. Traduce los códigos de la dirección (:comercioId, :clienteId) a
    //    los ids de la base, para que los permisos los puedan revisar.
    CodigosDeLaRutaModule,
    // 4. Permisos: cada ruta declara qué permiso exige (@PermisoComercio o
    //    @Can.Anyone). Una ruta que no declara nada queda bloqueada.
    AuthorizationModule.forRoot(),
    PrismaModule,
    // Avisos entre módulos (patrón Observer): ver comun/eventos.ts.
    EventosModule,
    AuthModule,
    ComerciosModule,
    EmpleadosModule,
    ClientesModule,
    ProductosModule,
    StockModule,
    ComprasModule,
    InventarioModule,
    CreditoModule,
    VentasModule,
    PagosModule,
    MiCuentaModule,
    PedidosModule,
    ResumenModule,
    FotosModule,
    WhatsappModule,
  ],
  controllers: [SaludController],
  // Traduce al castellano los errores que llegan en inglés (401, 403, ...).
  providers: [{ provide: APP_FILTER, useClass: ErroresEnCastellanoFilter }],
})
export class AppModule {}
