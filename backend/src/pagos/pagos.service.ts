import { ConflictException, Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';
import { Prisma } from '../generated/prisma/client.js';
import { registrarAuditoria } from '../comun/auditoria.js';
import { formatearImporte, importeEnPesos } from '../comun/dinero.js';
import { rangoDeDias } from '../comun/fechas.js';
import {
  armarPagina,
  limitesDePagina,
  type Pagina,
} from '../comun/paginacion.js';
import { aAnulacion } from '../comun/respuestas.js';
import {
  bloquearCliente,
  TX_CON_BLOQUEO,
} from '../clientes/bloqueo-cliente.js';
import { saldoDeCliente } from '../clientes/saldos.js';
import type {
  FiltroPagos,
  PagoRegistrado,
  PagoRespuesta,
  RegistrarPago,
} from './pagos.schemas.js';

const PERSONA = { select: { id: true, nombre: true } } as const;

const CAMPOS_PAGO = {
  id: true,
  creadoEn: true,
  cliente: PERSONA,
  monto: true,
  medio: true,
  nota: true,
  estado: true,
  creadoPor: PERSONA,
  anuladoEn: true,
  anuladoPor: PERSONA,
  motivoAnulacion: true,
} as const;

type FilaPago = Prisma.PagoGetPayload<{ select: typeof CAMPOS_PAGO }>;

function aRespuesta(fila: FilaPago): PagoRespuesta {
  return {
    id: fila.id,
    creadoEn: fila.creadoEn,
    cliente: fila.cliente,
    monto: formatearImporte(fila.monto),
    medio: fila.medio,
    nota: fila.nota,
    estado: fila.estado,
    cobradoPor: fila.creadoPor,
    anulacion: aAnulacion(
      fila.anuladoEn,
      fila.anuladoPor,
      fila.motivoAnulacion,
    ),
  };
}

/**
 * Pagos de los clientes. Se aplican a la deuda general (no a una venta en
 * particular), pueden ser parciales o totales (regla 7) y nunca mayores a
 * lo que el cliente debe.
 */
@Injectable()
export class PagosService {
  constructor(private readonly prisma: PrismaService) {}

  registrar(
    comercioId: number,
    clienteId: number,
    usuarioId: number,
    datos: RegistrarPago,
  ): Promise<PagoRegistrado> {
    return this.prisma.$transaction(async (tx) => {
      // Candado: dos cobros simultáneos al mismo cliente no pueden dejarle
      // saldo a favor. A un cliente dado de baja igual se le puede cobrar.
      const cliente = await bloquearCliente(tx, comercioId, clienteId);
      const saldo = await saldoDeCliente(tx, comercioId, clienteId);
      const monto = new Prisma.Decimal(datos.monto);

      if (saldo.lte(0)) {
        throw new ConflictException(
          `${cliente.nombre} no tiene deuda en este comercio.`,
        );
      }
      if (monto.gt(saldo)) {
        throw new ConflictException(
          `El pago supera la deuda: ${cliente.nombre} debe ${importeEnPesos(saldo)}.`,
        );
      }

      const pago = await tx.pago.create({
        data: {
          comercioId,
          clienteId,
          monto,
          medio: datos.medio,
          nota: datos.nota,
          creadoPorId: usuarioId,
        },
        select: CAMPOS_PAGO,
      });
      await registrarAuditoria(tx, {
        comercioId,
        usuarioId,
        accion: 'PAGO_REGISTRADO',
        entidad: 'pago',
        entidadId: pago.id,
        despues: {
          clienteId,
          monto: datos.monto,
          medio: datos.medio,
        },
      });
      return {
        ...aRespuesta(pago),
        saldoRestante: formatearImporte(saldo.minus(monto)),
      };
    }, TX_CON_BLOQUEO);
  }

  /** Pagos del comercio, del más reciente al más viejo. */
  async listar(
    comercioId: number,
    filtro: FiltroPagos,
  ): Promise<Pagina<PagoRespuesta>> {
    const where: Prisma.PagoWhereInput = {
      comercioId,
      clienteId: filtro.clienteId,
      medio: filtro.medio,
      estado: filtro.estado,
      creadoEn: rangoDeDias(filtro.desde, filtro.hasta),
    };
    const [total, filas] = await this.prisma.$transaction([
      this.prisma.pago.count({ where }),
      this.prisma.pago.findMany({
        where,
        orderBy: [{ creadoEn: 'desc' }, { id: 'desc' }],
        select: CAMPOS_PAGO,
        ...limitesDePagina(filtro),
      }),
    ]);
    return armarPagina(filas.map(aRespuesta), total, filtro);
  }
}
