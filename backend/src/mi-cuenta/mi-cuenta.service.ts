import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';
import { formatearImporte } from '../comun/dinero.js';
import { CuentaCorrienteService } from '../clientes/cuenta-corriente.service.js';
import type {
  CuentaCorriente,
  FiltroCuenta,
} from '../clientes/clientes.schemas.js';
import { vincularFicha } from '../clientes/vinculacion.js';
import {
  generarCodigo,
  mostrarCodigo,
} from '../clientes/codigo-vinculacion.js';
import { VIGENCIA_CODIGO_PERSONAL_MS } from '../clientes/codigo-personal.js';
import { esViolacionUnica } from '../comun/errores-prisma.js';
import { leerCredito } from '../credito/estado-credito.js';
import type {
  CodigoPersonalRespuesta,
  ComercioDelCliente,
  CompraDetalle,
} from './mi-cuenta.schemas.js';

/**
 * Panel del cliente: lo que un usuario ve de sus propias fichas de
 * cliente. Todas las consultas parten del usuario de la sesión, así que
 * nadie puede ver la cuenta de otra persona: una ficha ajena "no existe".
 */
@Injectable()
export class MiCuentaService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly cuentas: CuentaCorrienteService,
  ) {}

  /** Suma un comercio al panel con el código que le dio ese comercio. */
  async vincular(
    usuarioId: number,
    codigo: string,
  ): Promise<ComercioDelCliente> {
    const ficha = await this.prisma.$transaction((tx) =>
      vincularFicha(tx, usuarioId, codigo),
    );
    const [comercio] = await this.comercios(usuarioId, ficha.comercioId);
    return comercio;
  }

  /** Su código personal vigente, si tiene uno. */
  async codigoPersonal(usuarioId: number): Promise<CodigoPersonalRespuesta> {
    const usuario = await this.prisma.usuario.findUniqueOrThrow({
      where: { id: usuarioId },
      select: { codigoPersonal: true, codigoPersonalVenceEn: true },
    });
    const vigente =
      usuario.codigoPersonal !== null &&
      usuario.codigoPersonalVenceEn !== null &&
      usuario.codigoPersonalVenceEn > new Date();
    return vigente
      ? {
          codigo: mostrarCodigo(usuario.codigoPersonal!),
          venceEn: usuario.codigoPersonalVenceEn,
        }
      : { codigo: null, venceEn: null };
  }

  /**
   * Genera un código personal nuevo, que vence en 24 horas. El anterior
   * deja de servir.
   */
  async generarCodigoPersonal(
    usuarioId: number,
  ): Promise<CodigoPersonalRespuesta> {
    // El código es único: si por casualidad sale uno que ya existe, se
    // prueba con otro.
    for (let intento = 0; intento < 5; intento++) {
      const codigo = generarCodigo();
      const venceEn = new Date(Date.now() + VIGENCIA_CODIGO_PERSONAL_MS);
      try {
        await this.prisma.usuario.update({
          where: { id: usuarioId },
          data: { codigoPersonal: codigo, codigoPersonalVenceEn: venceEn },
        });
        return { codigo: mostrarCodigo(codigo), venceEn };
      } catch (error) {
        if (!esViolacionUnica(error)) throw error;
      }
    }
    throw new Error('No se pudo generar un código personal único');
  }

  /** Los comercios donde es cliente, con cuánto debe en cada uno. */
  async comercios(
    usuarioId: number,
    soloComercioId?: number,
  ): Promise<ComercioDelCliente[]> {
    const fichas = await this.prisma.cliente.findMany({
      where: {
        usuarioId,
        comercioId: soloComercioId,
        comercio: { activo: true },
      },
      orderBy: { comercioId: 'asc' },
      select: {
        id: true,
        activo: true,
        comercio: {
          select: {
            id: true,
            idPublico: true,
            nombre: true,
            recibePedidos: true,
            usaFiado: true,
          },
        },
      },
    });
    return Promise.all(
      fichas.map(async (ficha) => {
        const { saldo, evaluacion } = await leerCredito(
          this.prisma,
          ficha.comercio.id,
          ficha.id,
        );
        return {
          comercio: {
            id: ficha.comercio.idPublico,
            nombre: ficha.comercio.nombre,
          },
          saldo: formatearImporte(saldo),
          // Si el comercio no fía, no se le ofrece (y sin deuda, no debe).
          usaFiado: ficha.comercio.usaFiado,
          puedeFiar: ficha.comercio.usaFiado && evaluacion.puedeFiar,
          motivo: ficha.comercio.usaFiado ? evaluacion.motivo : null,
          recibePedidos: ficha.activo && ficha.comercio.recibePedidos,
        };
      }),
    );
  }

  /** Su cuenta corriente en un comercio (sin notas internas). */
  async cuenta(
    usuarioId: number,
    comercioId: number,
    filtro: FiltroCuenta,
  ): Promise<CuentaCorriente> {
    const clienteId = await this.fichaEn(usuarioId, comercioId);
    return this.cuentas.obtener(comercioId, clienteId, filtro, {
      paraCliente: true,
    });
  }

  /** El detalle de una de sus compras. */
  async compra(
    usuarioId: number,
    comercioId: number,
    ventaId: number,
  ): Promise<CompraDetalle> {
    const clienteId = await this.fichaEn(usuarioId, comercioId);
    const venta = await this.prisma.venta.findFirst({
      where: { id: ventaId, comercioId, clienteId },
      select: {
        idPublico: true,
        creadoEn: true,
        tipo: true,
        estado: true,
        total: true,
        esSaldoInicial: true,
        anuladaEn: true,
        items: {
          select: {
            producto: { select: { idPublico: true } },
            descripcion: true,
            medida: true,
            precioUnitario: true,
            cantidad: true,
            subtotal: true,
          },
          orderBy: { id: 'asc' },
        },
      },
    });
    if (!venta) throw new NotFoundException('No existe esa compra');

    return {
      id: venta.idPublico,
      creadoEn: venta.creadoEn,
      tipo: venta.tipo,
      estado: venta.estado,
      total: formatearImporte(venta.total),
      esSaldoInicial: venta.esSaldoInicial,
      items: venta.items.map((item) => ({
        productoId: item.producto?.idPublico ?? null,
        descripcion: item.descripcion,
        medida: item.medida,
        precioUnitario: formatearImporte(item.precioUnitario),
        cantidad: item.cantidad,
        subtotal: formatearImporte(item.subtotal),
      })),
      // Solo cuándo: el motivo lo escribe el comercio para su historial
      // (puede decir quién se equivocó), no es para el cliente.
      anulacion: venta.anuladaEn ? { anuladaEn: venta.anuladaEn } : null,
    };
  }

  /** Id de la ficha del usuario en ese comercio; 404 si no tiene. */
  private async fichaEn(usuarioId: number, comercioId: number) {
    const ficha = await this.prisma.cliente.findFirst({
      where: { usuarioId, comercioId, comercio: { activo: true } },
      select: { id: true },
    });
    if (!ficha) {
      throw new NotFoundException('No tenés una cuenta en ese comercio');
    }
    return ficha.id;
  }
}
