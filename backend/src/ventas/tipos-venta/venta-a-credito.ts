import {
  BadRequestException,
  ConflictException,
  Injectable,
} from '@nestjs/common';
import type { Prisma } from '../../generated/prisma/client.js';
import { importeEnPesos } from '../../comun/dinero.js';
import { bloquearCliente } from '../../clientes/bloqueo-cliente.js';
import { saldoDeCliente } from '../../clientes/saldos.js';
import { leerCredito } from '../../credito/estado-credito.js';
import { motivoParaNoFiar } from '../../credito/evaluar-credito.js';
import { APAGADA, exigirFuncion } from '../../comercios/funciones.js';
import {
  exigirClienteActivo,
  type TipoDeVenta,
  type VentaNueva,
  type VentaRegistrada,
} from './tipo-de-venta.js';

/**
 * Estrategia para las ventas A CRÉDITO (fiado): suman a la deuda del
 * cliente. Solo se permiten si el cliente tiene crédito habilitado, no
 * tiene un plazo vencido sin cumplir y la venta no lo pasa del límite
 * (reglas 4 y 5). Si no puede fiar, igual puede comprar al contado.
 *
 * Anularla resta de la deuda, y no se permite si eso le deja saldo a
 * favor (porque ya pagó esa parte): primero hay que anular el pago.
 */
@Injectable()
export class VentaACredito implements TipoDeVenta {
  async validarRegistro(
    tx: Prisma.TransactionClient,
    venta: VentaNueva,
  ): Promise<void> {
    // Si el dueño apagó el fiado, solo al contado.
    await exigirFuncion(tx, venta.comercioId, 'usaFiado', APAGADA.fiadoEnVenta);
    if (venta.clienteId === null) {
      throw new BadRequestException(
        'Para vender fiado hay que indicar el cliente',
      );
    }
    // Candado: hasta que se guarde esta venta, ninguna otra venta fiada ni
    // pago de este cliente puede cambiar su deuda.
    const cliente = await bloquearCliente(
      tx,
      venta.comercioId,
      venta.clienteId,
    );
    exigirClienteActivo(cliente);

    const { evaluacion } = await leerCredito(
      tx,
      venta.comercioId,
      venta.clienteId,
    );
    const motivo = motivoParaNoFiar(evaluacion, venta.total);
    if (motivo) {
      throw new ConflictException(
        `No se le puede fiar a ${cliente.nombre}. ${motivo} Puede comprar al contado.`,
      );
    }
  }

  async validarAnulacion(
    tx: Prisma.TransactionClient,
    venta: VentaRegistrada,
  ): Promise<void> {
    // Una venta fiada siempre tiene cliente; el if es solo por las dudas.
    if (venta.clienteId === null) return;
    const cliente = await bloquearCliente(
      tx,
      venta.comercioId,
      venta.clienteId,
    );
    // La venta ya está marcada como anulada: este es el saldo resultante.
    const saldo = await saldoDeCliente(tx, venta.comercioId, cliente.id);
    if (saldo.isNegative()) {
      throw new ConflictException(
        `Con este cambio, ${cliente.nombre} quedaría con ${importeEnPesos(saldo.negated())} a favor, porque ya pagó esa parte. Primero anulá pagos por al menos esa cifra.`,
      );
    }
  }
}
