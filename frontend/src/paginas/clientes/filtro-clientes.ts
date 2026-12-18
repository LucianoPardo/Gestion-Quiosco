import type { Cliente } from '../../api/tipos';
import { aCentavos, normalizar } from '../../utiles/formato';

export type FiltroClientes = 'activos' | 'conDeuda' | 'alDia' | 'baja';

export const OPCIONES_FILTRO = [
  ['activos', 'Todos'],
  ['conDeuda', 'Con deuda'],
  ['alDia', 'Al día'],
  ['baja', 'Dados de baja'],
] as const;

/** Sin fiado no se filtra por deuda. */
export const OPCIONES_SIN_FIADO = OPCIONES_FILTRO.filter(
  ([valor]) => valor === 'activos' || valor === 'baja',
);

/** ¿Debe algo? */
export function tieneDeuda(cliente: Pick<Cliente, 'saldo'>): boolean {
  return aCentavos(cliente.saldo) > 0;
}

/**
 * Los clientes que se ven en la lista según el filtro y lo que se escribió
 * en el buscador (sin importar mayúsculas ni tildes). Los dados de baja
 * solo aparecen con su propio filtro.
 */
export function filtrarClientes(
  clientes: Cliente[],
  filtro: FiltroClientes,
  texto: string,
): Cliente[] {
  const buscado = normalizar(texto);
  return clientes.filter((cliente) => {
    if (buscado && !normalizar(cliente.nombre).includes(buscado)) {
      return false;
    }
    switch (filtro) {
      case 'activos':
        return cliente.activo;
      case 'conDeuda':
        return cliente.activo && tieneDeuda(cliente);
      case 'alDia':
        return cliente.activo && !tieneDeuda(cliente);
      case 'baja':
        return !cliente.activo;
    }
  });
}

/**
 * Los que deben, de mayor a menor deuda (para cobrar). Incluye a los dados
 * de baja: aunque ya no se les venda, se les sigue cobrando.
 */
export function deudores(clientes: Cliente[]): Cliente[] {
  return clientes
    .filter(tieneDeuda)
    .sort((a, b) => aCentavos(b.saldo) - aCentavos(a.saldo));
}
