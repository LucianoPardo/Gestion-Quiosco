import { Injectable, type OnModuleInit } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';
import { Prisma } from '../generated/prisma/client.js';
import { Eventos, type EventosDelNegocio } from '../comun/eventos.js';
import { saldoDeCliente } from '../clientes/saldos.js';
import { importeParaMensaje } from './importe-para-mensaje.js';
import { WhatsappService } from './whatsapp.service.js';

/**
 * Suscriptor (patrón Observer, ver src/comun/eventos.ts): cuando se
 * registra una venta fiada o un pago, le manda al cliente el comprobante
 * por WhatsApp, si aceptó recibir avisos.
 *
 * Ventas y pagos no saben que esto existe: solo anuncian lo que pasó.
 * Si WhatsApp falla, la venta o el pago ya están guardados igual, y el
 * intento queda registrado con el motivo.
 */
@Injectable()
export class ComprobantesWhatsapp implements OnModuleInit {
  constructor(
    private readonly eventos: Eventos,
    private readonly prisma: PrismaService,
    private readonly whatsapp: WhatsappService,
  ) {}

  /** Al arrancar, se anota en los eventos que le interesan. */
  onModuleInit(): void {
    this.eventos.suscribir('venta.registrada', (venta) =>
      this.alRegistrarVenta(venta),
    );
    this.eventos.suscribir('pago.registrado', (pago) =>
      this.alRegistrarPago(pago),
    );
  }

  private async alRegistrarVenta(
    venta: EventosDelNegocio['venta.registrada'],
  ): Promise<void> {
    // Al contado no cambia la deuda; sin cliente, no hay a quién mandarle.
    if (venta.tipo !== 'CREDITO' || venta.clienteId === null) return;
    const datos = await this.datosSiAcepta(venta.comercioId, venta.clienteId);
    if (!datos) return;

    // La venta ya está guardada: este es el saldo con ella incluida.
    const saldo = await saldoDeCliente(
      this.prisma,
      venta.comercioId,
      venta.clienteId,
    );
    await this.whatsapp.enviarACliente({
      comercioId: venta.comercioId,
      clienteId: venta.clienteId,
      tipo: 'COMPROBANTE_COMPRA',
      parametros: [
        datos.cliente,
        datos.comercio,
        importeParaMensaje(new Prisma.Decimal(venta.total)),
        importeParaMensaje(saldo),
      ],
      enviadoPorId: null,
      referencia: `venta:${venta.ventaId}`,
    });
  }

  private async alRegistrarPago(
    pago: EventosDelNegocio['pago.registrado'],
  ): Promise<void> {
    const datos = await this.datosSiAcepta(pago.comercioId, pago.clienteId);
    if (!datos) return;

    await this.whatsapp.enviarACliente({
      comercioId: pago.comercioId,
      clienteId: pago.clienteId,
      tipo: 'COMPROBANTE_PAGO',
      parametros: [
        datos.cliente,
        datos.comercio,
        importeParaMensaje(new Prisma.Decimal(pago.monto)),
        importeParaMensaje(new Prisma.Decimal(pago.saldoRestante)),
      ],
      enviadoPorId: null,
      referencia: `pago:${pago.pagoId}`,
    });
  }

  /**
   * El nombre del cliente y del comercio, o null si el cliente no aceptó
   * avisos (así no se calcula nada de más para la mayoría, que no los usa).
   */
  private async datosSiAcepta(
    comercioId: number,
    clienteId: number,
  ): Promise<{ cliente: string; comercio: string } | null> {
    const fila = await this.prisma.cliente.findFirst({
      where: { id: clienteId, comercioId },
      select: {
        nombre: true,
        aceptaWhatsapp: true,
        comercio: { select: { nombre: true, usaWhatsapp: true } },
      },
    });
    // Tampoco si el dueño apagó los avisos por WhatsApp.
    if (!fila?.aceptaWhatsapp || !fila.comercio.usaWhatsapp) return null;
    return { cliente: fila.nombre, comercio: fila.comercio.nombre };
  }
}
