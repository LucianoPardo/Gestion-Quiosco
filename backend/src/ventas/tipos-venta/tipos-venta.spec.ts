import {
  BadRequestException,
  ConflictException,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '../../generated/prisma/client.js';
import {
  bloquearCliente,
  buscarClienteDelComercio,
} from '../../clientes/bloqueo-cliente.js';
import { saldoDeCliente } from '../../clientes/saldos.js';
import { leerCredito } from '../../credito/estado-credito.js';
import { evaluarCredito } from '../../credito/evaluar-credito.js';
import { VentaAlContado } from './venta-al-contado.js';
import { VentaACredito } from './venta-a-credito.js';
import { APAGADA, exigirFuncion } from '../../comercios/funciones.js';

// Las estrategias se prueban sin base: se reemplazan las funciones que la
// leen por respuestas fijas.
vi.mock('../../clientes/bloqueo-cliente.js', () => ({
  bloquearCliente: vi.fn(),
  buscarClienteDelComercio: vi.fn(),
}));
vi.mock('../../clientes/saldos.js', () => ({ saldoDeCliente: vi.fn() }));
vi.mock('../../credito/estado-credito.js', () => ({ leerCredito: vi.fn() }));
// El interruptor del fiado: por defecto, prendido (no frena nada).
vi.mock('../../comercios/funciones.js', async (original) => ({
  ...(await original<typeof import('../../comercios/funciones.js')>()),
  exigirFuncion: vi.fn(),
}));

const $ = (valor: string) => new Prisma.Decimal(valor);
const tx = {} as Prisma.TransactionClient;
const carlos = {
  id: 2,
  idPublico: 'cccccccccccc',
  nombre: 'Carlos Ruiz',
  activo: true,
};

/** Simula el crédito de un cliente con límite de 50.000 que debe `saldo`. */
function creditoConLimite(saldo: string) {
  const evaluacion = evaluarCredito(
    { habilitado: true, limiteMonto: $('50000'), plazo: null },
    { saldo: $(saldo), pagadoEnPlazo: $('0'), hoy: '2026-11-26' },
  );
  vi.mocked(leerCredito).mockResolvedValue({
    condicion: null,
    saldo: $(saldo),
    evaluacion,
  });
}

beforeEach(() => {
  vi.resetAllMocks();
});

describe('VentaAlContado', () => {
  const estrategia = new VentaAlContado();

  it('sin cliente (consumidor final) no revisa nada', async () => {
    await expect(
      estrategia.validarRegistro(tx, {
        comercioId: 1,
        clienteId: null,
        total: $('500'),
      }),
    ).resolves.toBeUndefined();
    expect(buscarClienteDelComercio).not.toHaveBeenCalled();
  });

  it('con un cliente activo, se permite aunque no tenga crédito', async () => {
    vi.mocked(buscarClienteDelComercio).mockResolvedValue(carlos);
    await expect(
      estrategia.validarRegistro(tx, {
        comercioId: 1,
        clienteId: 2,
        total: $('500'),
      }),
    ).resolves.toBeUndefined();
    expect(leerCredito).not.toHaveBeenCalled();
  });

  it('a un cliente dado de baja no se le vende', async () => {
    vi.mocked(buscarClienteDelComercio).mockResolvedValue({
      ...carlos,
      activo: false,
    });
    await expect(
      estrategia.validarRegistro(tx, {
        comercioId: 1,
        clienteId: 2,
        total: $('500'),
      }),
    ).rejects.toThrow(ConflictException);
  });

  it('un cliente de otro comercio da 404', async () => {
    vi.mocked(buscarClienteDelComercio).mockRejectedValue(
      new NotFoundException(),
    );
    await expect(
      estrategia.validarRegistro(tx, {
        comercioId: 1,
        clienteId: 99,
        total: $('500'),
      }),
    ).rejects.toThrow(NotFoundException);
  });
});

describe('VentaACredito', () => {
  const estrategia = new VentaACredito();

  it('con el fiado apagado no se fía, y ni se mira al cliente', async () => {
    vi.mocked(exigirFuncion).mockRejectedValue(
      new ConflictException(APAGADA.fiadoEnVenta),
    );
    await expect(
      estrategia.validarRegistro(tx, {
        comercioId: 1,
        clienteId: 2,
        total: $('500'),
      }),
    ).rejects.toThrow(APAGADA.fiadoEnVenta);
    expect(exigirFuncion).toHaveBeenCalledWith(
      tx,
      1,
      'usaFiado',
      APAGADA.fiadoEnVenta,
    );
    expect(bloquearCliente).not.toHaveBeenCalled();
  });

  it('sin cliente no se puede fiar', async () => {
    await expect(
      estrategia.validarRegistro(tx, {
        comercioId: 1,
        clienteId: null,
        total: $('500'),
      }),
    ).rejects.toThrow(BadRequestException);
  });

  it('toma el candado del cliente y permite una venta dentro del límite', async () => {
    vi.mocked(bloquearCliente).mockResolvedValue(carlos);
    creditoConLimite('12400');
    await expect(
      estrategia.validarRegistro(tx, {
        comercioId: 1,
        clienteId: 2,
        total: $('4900'),
      }),
    ).resolves.toBeUndefined();
    expect(bloquearCliente).toHaveBeenCalledWith(tx, 1, 2);
  });

  it('rechaza la venta que lo pasa del límite, con el motivo', async () => {
    vi.mocked(bloquearCliente).mockResolvedValue(carlos);
    creditoConLimite('12400');
    await expect(
      estrategia.validarRegistro(tx, {
        comercioId: 1,
        clienteId: 2,
        total: $('40000'),
      }),
    ).rejects.toThrow(
      'No se le puede fiar a Carlos Ruiz. La venta supera su límite de crédito: puede fiar hasta $37.600,00. Puede comprar al contado.',
    );
  });

  it('a un cliente dado de baja no se le fía (ni se evalúa su crédito)', async () => {
    vi.mocked(bloquearCliente).mockResolvedValue({ ...carlos, activo: false });
    await expect(
      estrategia.validarRegistro(tx, {
        comercioId: 1,
        clienteId: 2,
        total: $('100'),
      }),
    ).rejects.toThrow(ConflictException);
    expect(leerCredito).not.toHaveBeenCalled();
  });
});

describe('validarAnulacion (se llama con la venta ya marcada como anulada)', () => {
  const venta = { id: 7, comercioId: 1, clienteId: 2, total: $('3000') };

  it('al contado no hay nada que revisar', async () => {
    await expect(
      new VentaAlContado().validarAnulacion(),
    ).resolves.toBeUndefined();
  });

  it('fiado: si el saldo queda en cero o más, se permite', async () => {
    vi.mocked(bloquearCliente).mockResolvedValue(carlos);
    vi.mocked(saldoDeCliente).mockResolvedValue($('0'));
    await expect(
      new VentaACredito().validarAnulacion(tx, venta),
    ).resolves.toBeUndefined();
    expect(bloquearCliente).toHaveBeenCalledWith(tx, 1, 2);
  });

  it('fiado: si ya la pagó (el saldo quedaría negativo), se rechaza', async () => {
    vi.mocked(bloquearCliente).mockResolvedValue(carlos);
    vi.mocked(saldoDeCliente).mockResolvedValue($('-3000'));
    await expect(
      new VentaACredito().validarAnulacion(tx, venta),
    ).rejects.toThrow(
      'Con este cambio, Carlos Ruiz quedaría con $3.000,00 a favor, porque ya pagó esa parte. Primero anulá pagos por al menos esa cifra.',
    );
  });
});
