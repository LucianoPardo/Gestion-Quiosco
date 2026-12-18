import type { Cliente } from '../../api/tipos';
import {
  deudores,
  filtrarClientes,
  OPCIONES_SIN_FIADO,
} from './filtro-clientes';

function cliente(
  id: number,
  nombre: string,
  saldo: string,
  activo = true,
): Cliente {
  return {
    id: `c${String(id).padStart(11, '0')}`,
    nombre,
    saldo,
    activo,
    telefono: null,
    direccion: null,
    notas: null,
    aceptaWhatsapp: false,
    whatsapp: null,
    tieneCuenta: false,
    foto: null,
    creadoEn: '2026-11-01T12:00:00.000Z',
  };
}

const lucia = cliente(1, 'Lucía Fernández', '25000.00');
const carlos = cliente(2, 'Carlos Ruiz', '0.00');
const diego = cliente(3, 'Diego Martínez', '0.00', false);
const ana = cliente(4, 'Ana Torres', '5500.50', false);
const todos = [lucia, carlos, diego, ana];

const nombres = (lista: Cliente[]) => lista.map((c) => c.nombre);

describe('filtrarClientes', () => {
  it('"Todos" muestra solo los activos', () => {
    expect(nombres(filtrarClientes(todos, 'activos', ''))).toEqual([
      'Lucía Fernández',
      'Carlos Ruiz',
    ]);
  });

  it('separa a los que deben de los que están al día', () => {
    expect(nombres(filtrarClientes(todos, 'conDeuda', ''))).toEqual([
      'Lucía Fernández',
    ]);
    expect(nombres(filtrarClientes(todos, 'alDia', ''))).toEqual([
      'Carlos Ruiz',
    ]);
  });

  it('los dados de baja aparecen solo con su filtro', () => {
    expect(nombres(filtrarClientes(todos, 'baja', ''))).toEqual([
      'Diego Martínez',
      'Ana Torres',
    ]);
  });

  it('busca sin importar mayúsculas ni tildes', () => {
    expect(nombres(filtrarClientes(todos, 'activos', 'LUCIA'))).toEqual([
      'Lucía Fernández',
    ]);
    expect(nombres(filtrarClientes(todos, 'baja', 'martinez'))).toEqual([
      'Diego Martínez',
    ]);
    expect(filtrarClientes(todos, 'activos', 'zzz')).toEqual([]);
  });
});

describe('deudores', () => {
  it('de mayor a menor deuda, incluidos los dados de baja', () => {
    expect(nombres(deudores(todos))).toEqual(['Lucía Fernández', 'Ana Torres']);
  });
});

describe('OPCIONES_SIN_FIADO', () => {
  it('sin fiado no se filtra por deuda', () => {
    expect(OPCIONES_SIN_FIADO.map(([valor]) => valor)).toEqual([
      'activos',
      'baja',
    ]);
  });
});
