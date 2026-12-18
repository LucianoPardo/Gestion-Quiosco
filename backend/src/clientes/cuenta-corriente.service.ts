import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';
import { Prisma } from '../generated/prisma/client.js';
import { formatearImporte } from '../comun/dinero.js';
import { inicioDelDia, rangoDeDias } from '../comun/fechas.js';
import { aRespuestaCredito, leerCredito } from '../credito/estado-credito.js';
import { buscarClienteDelComercio } from './bloqueo-cliente.js';
import { armarMovimientos } from './movimientos.js';
import { saldoDeCliente } from './saldos.js';
import type { CuentaCorriente, FiltroCuenta } from './clientes.schemas.js';

/**
 * Cuenta corriente de un cliente: todas sus compras (fiadas y al contado)
 * y sus pagos, con el saldo después de cada movimiento. Es la sección
 * para buscar ventas viejas de un cliente, filtrando por fechas.
 */
@Injectable()
export class CuentaCorrienteService {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * Con `paraCliente: true` (el panel del cliente) no se muestran las
   * notas internas que el comercio escribe en los pagos.
   */
  obtener(
    comercioId: number,
    clienteId: number,
    filtro: FiltroCuenta,
    { paraCliente }: { paraCliente: boolean } = { paraCliente: false },
  ): Promise<CuentaCorriente> {
    // Una sola transacción para leer todo "en la misma foto": si entra un
    // pago en el medio, el saldo y los movimientos no quedan desparejos.
    return this.prisma.$transaction(async (tx) => {
      const cliente = await buscarClienteDelComercio(tx, comercioId, clienteId);
      const creadoEn = rangoDeDias(filtro.desde, filtro.hasta);
      const saldoAnterior = filtro.desde
        ? await saldoDeCliente(
            tx,
            comercioId,
            clienteId,
            inicioDelDia(filtro.desde),
          )
        : new Prisma.Decimal(0);

      const ventas = await tx.venta.findMany({
        where: { comercioId, clienteId, creadoEn },
        orderBy: [{ creadoEn: 'asc' }, { id: 'asc' }],
        select: {
          id: true,
          idPublico: true,
          creadoEn: true,
          tipo: true,
          esSaldoInicial: true,
          total: true,
          estado: true,
          items: {
            select: { descripcion: true, cantidad: true, medida: true },
            orderBy: { id: 'asc' },
          },
        },
      });
      const pagos = await tx.pago.findMany({
        where: { comercioId, clienteId, creadoEn },
        orderBy: [{ creadoEn: 'asc' }, { id: 'asc' }],
        select: {
          id: true,
          idPublico: true,
          creadoEn: true,
          monto: true,
          medio: true,
          nota: true,
          estado: true,
        },
      });
      const credito = await leerCredito(tx, comercioId, clienteId);

      return {
        cliente: {
          id: cliente.idPublico,
          nombre: cliente.nombre,
          activo: cliente.activo,
        },
        saldo: formatearImporte(credito.saldo),
        credito: aRespuestaCredito(credito),
        desde: filtro.desde ?? null,
        hasta: filtro.hasta ?? null,
        saldoAnterior: formatearImporte(saldoAnterior),
        movimientos: armarMovimientos(saldoAnterior, ventas, pagos, {
          conNotas: !paraCliente,
        }),
      };
    });
  }
}
