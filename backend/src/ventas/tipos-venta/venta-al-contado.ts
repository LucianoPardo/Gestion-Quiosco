import { Injectable } from '@nestjs/common';
import type { Prisma } from '../../generated/prisma/client.js';
import { buscarClienteDelComercio } from '../../clientes/bloqueo-cliente.js';
import {
  exigirClienteActivo,
  type TipoDeVenta,
  type VentaNueva,
} from './tipo-de-venta.js';

/**
 * Estrategia para las ventas AL CONTADO: se pagan en el momento, así que
 * no tocan la cuenta corriente. El cliente es opcional (consumidor final);
 * si se indica, tiene que ser de este comercio y estar activo. Anularla
 * no cambia ninguna deuda, así que no hay nada que revisar.
 */
@Injectable()
export class VentaAlContado implements TipoDeVenta {
  async validarRegistro(
    tx: Prisma.TransactionClient,
    venta: VentaNueva,
  ): Promise<void> {
    if (venta.clienteId === null) return;
    const cliente = await buscarClienteDelComercio(
      tx,
      venta.comercioId,
      venta.clienteId,
    );
    exigirClienteActivo(cliente);
  }

  // La plata se devuelve en el momento: la libreta no cambia.
  async validarAnulacion(): Promise<void> {}
}
