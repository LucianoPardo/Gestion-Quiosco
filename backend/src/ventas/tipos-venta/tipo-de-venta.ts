import { ConflictException } from '@nestjs/common';
import type { Prisma } from '../../generated/prisma/client.js';
import type { ClienteBasico } from '../../clientes/bloqueo-cliente.js';

/**
 * PATRÓN STRATEGY (de comportamiento)
 *
 * Cada tipo de venta tiene sus propias reglas. En vez de llenar el
 * servicio de ventas de "if (tipo === 'CONTADO') ... else ...", cada tipo
 * escribe sus reglas en su propia clase (VentaAlContado, VentaACredito), y
 * todas cumplen esta misma interfaz. VentasService elige la clase según el
 * tipo de la venta y la usa sin saber cuál es.
 *
 * Como en el quiosco: el cajero atiende igual a todos, pero según cómo
 * paga el cliente sigue una receta distinta. Al contado, cobra y listo.
 * Fiado, revisa la libreta: si tiene crédito, si no se pasa del límite y
 * si está al día con el plazo.
 *
 * Para sumar un tipo de venta nuevo se escribe otra clase que cumpla esta
 * interfaz, sin tocar las que ya existen.
 */
export interface TipoDeVenta {
  /**
   * Revisa si la venta se puede registrar. Si no se puede, lanza un error
   * que explica por qué.
   */
  validarRegistro(
    tx: Prisma.TransactionClient,
    venta: VentaNueva,
  ): Promise<void>;
  // Día 4: validarAnulacion(), para las reglas de anulación de cada tipo.
}

/** Lo que necesitan saber las estrategias de una venta por registrar. */
export interface VentaNueva {
  comercioId: number;
  /** null = consumidor final. */
  clienteId: number | null;
  total: Prisma.Decimal;
}

/** A un cliente dado de baja no se le vende (pero sí se le cobra). */
export function exigirClienteActivo(cliente: ClienteBasico): void {
  if (!cliente.activo) {
    throw new ConflictException(
      `${cliente.nombre} está dado de baja. Reactivalo para poder venderle.`,
    );
  }
}
