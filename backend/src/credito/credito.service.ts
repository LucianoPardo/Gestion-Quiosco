import { BadRequestException, Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';
import { registrarAuditoria } from '../comun/auditoria.js';
import { formatearImporte } from '../comun/dinero.js';
import { columnaDeDia, diaDeColumna, hoyEnArgentina } from '../comun/fechas.js';
import {
  bloquearCliente,
  buscarClienteDelComercio,
  TX_CON_BLOQUEO,
} from '../clientes/bloqueo-cliente.js';
import {
  aRespuestaCredito,
  condicionVigente,
  leerCredito,
  type FilaCondicion,
} from './estado-credito.js';
import type { CreditoRespuesta, FijarCredito } from './credito.schemas.js';
import { APAGADA, exigirFuncion } from '../comercios/funciones.js';

/** La condición tal como se guarda en la auditoría. */
interface CondicionAuditable {
  [campo: string]: string | boolean | null;
  habilitado: boolean;
  limiteMonto: string | null;
  plazoFecha: string | null;
  plazoMonto: string | null;
}

function aAuditable(fila: FilaCondicion): CondicionAuditable {
  return {
    habilitado: fila.habilitado,
    limiteMonto: fila.limiteMonto ? formatearImporte(fila.limiteMonto) : null,
    plazoFecha: fila.plazoFecha ? diaDeColumna(fila.plazoFecha) : null,
    plazoMonto: fila.plazoMonto ? formatearImporte(fila.plazoMonto) : null,
  };
}

/**
 * Condiciones de crédito ("fiado") de los clientes. Solo el dueño las
 * fija (regla 4); cualquier miembro puede consultarlas.
 */
@Injectable()
export class CreditoService {
  constructor(private readonly prisma: PrismaService) {}

  async obtener(
    comercioId: number,
    clienteId: number,
  ): Promise<CreditoRespuesta> {
    await buscarClienteDelComercio(this.prisma, comercioId, clienteId);
    return aRespuestaCredito(
      await leerCredito(this.prisma, comercioId, clienteId),
    );
  }

  /**
   * Fija una condición nueva. Si es igual a la vigente no guarda nada.
   *
   * Los pagos para cumplir un plazo se cuentan desde que el dueño lo fija.
   * Si el dueño cambia otra cosa (por ejemplo el límite) y deja el mismo
   * plazo, se siguen contando desde la fecha original.
   */
  fijar(
    comercioId: number,
    clienteId: number,
    usuarioId: number,
    datos: FijarCredito,
  ): Promise<CreditoRespuesta> {
    return this.prisma.$transaction(async (tx) => {
      await exigirFuncion(tx, comercioId, 'usaFiado', APAGADA.fiado);
      await bloquearCliente(tx, comercioId, clienteId);
      const vigente = await condicionVigente(tx, clienteId);
      const antes = vigente ? aAuditable(vigente) : null;
      const despues: CondicionAuditable = {
        habilitado: datos.habilitado,
        limiteMonto: datos.limiteMonto ?? null,
        plazoFecha: datos.plazo?.fecha ?? null,
        plazoMonto: datos.plazo?.monto ?? null,
      };

      const mismoPlazo =
        antes !== null &&
        antes.plazoFecha === despues.plazoFecha &&
        antes.plazoMonto === despues.plazoMonto;
      const sinCambios =
        mismoPlazo &&
        antes.habilitado === despues.habilitado &&
        antes.limiteMonto === despues.limiteMonto;

      if (!sinCambios) {
        // Un plazo nuevo no puede vencer en el pasado (el de hoy sí vale).
        if (
          datos.plazo &&
          !mismoPlazo &&
          datos.plazo.fecha < hoyEnArgentina()
        ) {
          throw new BadRequestException(
            'La fecha del plazo no puede ser anterior a hoy',
          );
        }
        let plazoDesde: Date | null = null;
        if (datos.plazo) {
          plazoDesde = (mismoPlazo ? vigente?.plazoDesde : null) ?? new Date();
        }

        await tx.condicionCredito.create({
          data: {
            clienteId,
            habilitado: despues.habilitado,
            limiteMonto: despues.limiteMonto,
            plazoFecha: datos.plazo ? columnaDeDia(datos.plazo.fecha) : null,
            plazoMonto: despues.plazoMonto,
            plazoDesde,
            creadoPorId: usuarioId,
          },
        });
        await registrarAuditoria(tx, {
          comercioId,
          usuarioId,
          accion: 'CREDITO_MODIFICADO',
          entidad: 'cliente',
          entidadId: clienteId,
          antes: antes ?? undefined,
          despues,
        });
      }

      return aRespuestaCredito(await leerCredito(tx, comercioId, clienteId));
    }, TX_CON_BLOQUEO);
  }
}
