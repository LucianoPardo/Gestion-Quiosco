import {
  BadRequestException,
  ConflictException,
  Injectable,
} from '@nestjs/common';
import type { Prisma } from '../../generated/prisma/client.js';
import { bloquearCliente } from '../../clientes/bloqueo-cliente.js';
import { leerCredito } from '../../credito/estado-credito.js';
import { motivoParaNoFiar } from '../../credito/evaluar-credito.js';
import {
  exigirClienteActivo,
  type TipoDeVenta,
  type VentaNueva,
} from './tipo-de-venta.js';

/**
 * Estrategia para las ventas A CRÉDITO (fiado): suman a la deuda del
 * cliente. Solo se permiten si el cliente tiene crédito habilitado, no
 * tiene un plazo vencido sin cumplir y la venta no lo pasa del límite
 * (reglas 4 y 5). Si no puede fiar, igual puede comprar al contado.
 */
@Injectable()
export class VentaACredito implements TipoDeVenta {
  async validarRegistro(
    tx: Prisma.TransactionClient,
    venta: VentaNueva,
  ): Promise<void> {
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
}
