import { ConflictException } from '@nestjs/common';
import { Prisma } from '../generated/prisma/client.js';
import { saldosDeClientes } from '../clientes/saldos.js';
import { importeEnPesos } from '../comun/dinero.js';

/**
 * Las funciones que cada comercio elige usar ("Qué usás en tu comercio",
 * en Configuración). Funcionan como las llaves del tablero de luces de una
 * casa (el patrón Feature Toggle): la instalación está siempre, y cada
 * comercio decide qué prende. Apagar una solo la oculta; no se borra
 * ningún dato.
 */
export interface Funciones {
  usaFiado: boolean;
  usaStock: boolean;
  usaCosto: boolean;
  usaWhatsapp: boolean;
  recibePedidos: boolean;
  vendePorPeso: boolean;
}

export const CLAVES_FUNCIONES = [
  'usaFiado',
  'usaStock',
  'usaCosto',
  'usaWhatsapp',
  'recibePedidos',
  'vendePorPeso',
] as const satisfies ReadonlyArray<keyof Funciones>;

/**
 * Lo que hoy impide apagar una función, en palabras para el dueño; null si
 * se puede apagar. Solo dos tienen impedimentos: las demás se apagan
 * siempre, porque lo que había sigue guardado y funcionando.
 */
export interface Impedimentos {
  /** Clientes que deben plata, o pedidos para fiar sin entregar. */
  usaFiado: string | null;
  /** Productos activos que se venden por kilo. */
  vendePorPeso: string | null;
}

/** "1 cliente te debe" / "3 clientes te deben". */
function cuantos(cantidad: number, uno: string, varios: string): string {
  return cantidad === 1 ? `1 ${uno}` : `${cantidad} ${varios}`;
}

/**
 * Por qué no se puede apagar el fiado: mientras alguien deba plata, sus
 * cuentas tienen que seguir a la vista hasta cobrarlas. Tampoco con
 * pedidos para fiar sin entregar, porque al entregarlos se fiaría.
 */
export function impedimentoFiado(
  clientesConDeuda: number,
  deuda: Prisma.Decimal,
  pedidosParaFiar: number,
): string | null {
  const motivos: string[] = [];
  if (clientesConDeuda > 0) {
    motivos.push(
      `${cuantos(clientesConDeuda, 'cliente te debe', 'clientes te deben')} ${importeEnPesos(deuda)}`,
    );
  }
  if (pedidosParaFiar > 0) {
    motivos.push(
      `tenés ${cuantos(pedidosParaFiar, 'pedido para fiar', 'pedidos para fiar')} sin entregar`,
    );
  }
  if (motivos.length === 0) return null;
  const cuando =
    clientesConDeuda > 0 && pedidosParaFiar > 0
      ? 'Cuando cobres todo y termines esos pedidos'
      : clientesConDeuda > 0
        ? 'Cuando cobres todo'
        : 'Cuando los entregues o los rechaces';
  return `No podés apagar el fiado: ${motivos.join(' y ')}. ${cuando}, lo vas a poder apagar.`;
}

/**
 * Por qué no se puede apagar la venta por peso: si quedaran productos por
 * kilo, se seguirían vendiendo así aunque la opción no se vea.
 */
export function impedimentoPeso(productosPorPeso: number): string | null {
  if (productosPorPeso === 0) return null;
  const que =
    productosPorPeso === 1
      ? 'tenés 1 producto que se vende por kilo. Pasalo a unidad o dalo de baja'
      : `tenés ${productosPorPeso} productos que se venden por kilo. Pasalos a unidad o dalos de baja`;
  return `No podés apagar la venta por peso: ${que}, y después la vas a poder apagar.`;
}

export const SIN_FIADO_NO_HAY_WHATSAPP =
  'Los avisos por WhatsApp son para recordar deudas: primero prendé el fiado.';

/**
 * Cómo quedan las funciones después de un cambio. Apagar el fiado apaga
 * también los avisos por WhatsApp, que son para recordar deudas; y no se
 * pueden prender esos avisos sin el fiado (409).
 */
export function funcionesDespues(
  actual: Funciones,
  cambios: Partial<Funciones>,
): Funciones {
  // Solo las funciones: `actual` puede traer otros datos del comercio.
  const despues = {} as Funciones;
  for (const clave of CLAVES_FUNCIONES) {
    despues[clave] = cambios[clave] ?? actual[clave];
  }
  if (actual.usaFiado && !despues.usaFiado && cambios.usaWhatsapp !== true) {
    despues.usaWhatsapp = false;
  }
  if (despues.usaWhatsapp && !despues.usaFiado) {
    throw new ConflictException(SIN_FIADO_NO_HAY_WHATSAPP);
  }
  return despues;
}

/** Lo que hoy impide apagar el fiado y la venta por peso de un comercio. */
export async function buscarImpedimentos(
  db: Prisma.TransactionClient,
  comercioId: number,
): Promise<Impedimentos> {
  const clientes = await db.cliente.findMany({
    where: { comercioId },
    select: { id: true },
  });
  const saldos = [
    ...(
      await saldosDeClientes(
        db,
        comercioId,
        clientes.map((c) => c.id),
      )
    ).values(),
  ].filter((saldo) => saldo.gt(0));
  const deuda = saldos.reduce((suma, s) => suma.plus(s), new Prisma.Decimal(0));
  const pedidosParaFiar = await db.pedido.count({
    where: {
      comercioId,
      tipo: 'CREDITO',
      estado: { in: ['PENDIENTE', 'LISTO'] },
    },
  });
  const productosPorPeso = await db.producto.count({
    where: { comercioId, activo: true, medida: { not: 'UNIDAD' } },
  });
  return {
    usaFiado: impedimentoFiado(saldos.length, deuda, pedidosParaFiar),
    vendePorPeso: impedimentoPeso(productosPorPeso),
  };
}
