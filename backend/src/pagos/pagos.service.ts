import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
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
import { siguienteNumeroDePago } from '../comun/numeracion.js';
import { aAnulacion } from '../comun/respuestas.js';
import {
  bloquearCliente,
  TX_CON_BLOQUEO,
} from '../clientes/bloqueo-cliente.js';
import { saldoDeCliente } from '../clientes/saldos.js';
import { Eventos } from '../comun/eventos.js';
import type {
  FiltroPagos,
  PagoAnulado,
  PagoRegistrado,
  PagoRespuesta,
  RegistrarPago,
} from './pagos.schemas.js';
import { nuevoIdPublico } from '../comun/id-publico.js';

const PERSONA = { select: { id: true, nombre: true } } as const;
/** Del cliente sale su código, no el id de la base. */
const CLIENTE = { select: { idPublico: true, nombre: true } } as const;

const CAMPOS_PAGO = {
  id: true,
  idPublico: true,
  numero: true,
  creadoEn: true,
  cliente: CLIENTE,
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

/** Del pago sale su código, no el id de la base. */
function aRespuesta(fila: FilaPago): PagoRespuesta {
  return {
    id: fila.idPublico,
    numero: fila.numero,
    creadoEn: fila.creadoEn,
    cliente: { id: fila.cliente.idPublico, nombre: fila.cliente.nombre },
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
  constructor(
    private readonly prisma: PrismaService,
    private readonly eventos: Eventos,
  ) {}

  async registrar(
    comercioId: number,
    clienteId: number,
    usuarioId: number,
    datos: RegistrarPago,
  ): Promise<PagoRegistrado> {
    const { pagoId, pago } = await this.prisma.$transaction(async (tx) => {
      // Primero el número del pago: ver src/comun/numeracion.ts.
      const numero = await siguienteNumeroDePago(tx, comercioId);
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
          idPublico: nuevoIdPublico(),
          comercioId,
          numero,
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
          numero,
          clienteId,
          monto: datos.monto,
          medio: datos.medio,
        },
      });
      return {
        // El id de la base, para el aviso; la API ve el código.
        pagoId: pago.id,
        pago: {
          ...aRespuesta(pago),
          saldoRestante: formatearImporte(saldo.minus(monto)),
        },
      };
    }, TX_CON_BLOQUEO);

    // Patrón Observer: con el pago ya guardado, se anuncia (ver
    // comun/eventos.ts). Por ejemplo, el comprobante por WhatsApp.
    this.eventos.emitir('pago.registrado', {
      comercioId,
      pagoId,
      numero: pago.numero,
      clienteId,
      monto: pago.monto,
      saldoRestante: pago.saldoRestante,
    });
    return pago;
  }

  /**
   * Anula un pago (regla 8): queda en el historial como ANULADO y vuelve a
   * sumar a la deuda. Si con eso el cliente queda con un plazo vencido sin
   * cumplir, vuelve a no poder fiar.
   */
  anular(
    comercioId: number,
    pagoId: number,
    usuarioId: number,
    motivo: string,
  ): Promise<PagoAnulado> {
    return this.prisma.$transaction(async (tx) => {
      const pago = await tx.pago.findFirst({
        where: { id: pagoId, comercioId },
        select: { clienteId: true, estado: true },
      });
      if (!pago) {
        throw new NotFoundException('No existe ese pago en este comercio');
      }
      await bloquearCliente(tx, comercioId, pago.clienteId);

      // Solo cambia si sigue activo: si dos personas lo anulan a la vez,
      // la segunda recibe "ya está anulado".
      const { count } = await tx.pago.updateMany({
        where: { id: pagoId, estado: 'ACTIVA' },
        data: {
          estado: 'ANULADA',
          anuladoEn: new Date(),
          anuladoPorId: usuarioId,
          motivoAnulacion: motivo,
        },
      });
      if (count === 0) {
        throw new ConflictException('El pago ya está anulado');
      }
      await registrarAuditoria(tx, {
        comercioId,
        usuarioId,
        accion: 'PAGO_ANULADO',
        entidad: 'pago',
        entidadId: pagoId,
        antes: { estado: 'ACTIVA' },
        despues: { estado: 'ANULADA', motivo },
      });

      const fila = await tx.pago.findUniqueOrThrow({
        where: { id: pagoId },
        select: CAMPOS_PAGO,
      });
      const saldo = await saldoDeCliente(tx, comercioId, pago.clienteId);
      return { ...aRespuesta(fila), saldoCliente: formatearImporte(saldo) };
    }, TX_CON_BLOQUEO);
  }

  /** Pagos del comercio, del más reciente al más viejo. */
  async listar(
    comercioId: number,
    filtro: FiltroPagos,
  ): Promise<Pagina<PagoRespuesta>> {
    const where: Prisma.PagoWhereInput = {
      comercioId,
      // Por el código: el de un cliente de otro comercio no encuentra nada.
      cliente: filtro.clienteId ? { idPublico: filtro.clienteId } : undefined,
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
