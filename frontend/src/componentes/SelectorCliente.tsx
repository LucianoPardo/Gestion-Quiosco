import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { X } from 'lucide-react';
import { api } from '../api/api';
import type { Cliente } from '../api/tipos';
import { useComercio } from '../sesion/comercio-actual';
import { pesos } from '../utiles/formato';
import { useDemora } from '../utiles/useDemora';
import { Avatar } from './Avatar';
import { Buscador } from './Buscador';
import estilos from './SelectorCliente.module.css';

/**
 * Buscador para elegir un cliente (al vender o al cobrar). Con un cliente
 * elegido, muestra su tarjeta con una X para cambiarlo.
 */
export function SelectorCliente({
  cliente,
  onElegir,
  placeholder = 'Buscar cliente…',
  incluirInactivos = false,
  soloSinCuenta = false,
}: {
  cliente: Cliente | null;
  onElegir: (cliente: Cliente | null) => void;
  placeholder?: string;
  /** Al cobrar también se busca entre los dados de baja. */
  incluirInactivos?: boolean;
  /** Solo fichas que todavía no tienen una cuenta vinculada. */
  soloSinCuenta?: boolean;
}) {
  const { comercio, usa } = useComercio();
  // La deuda, solo si el comercio fía.
  const conFiado = usa('usaFiado');
  const [texto, setTexto] = useState('');
  const buscar = useDemora(texto.trim());

  const resultados = useQuery({
    queryKey: ['clientes', comercio.id, { buscar, incluirInactivos }],
    queryFn: () =>
      api.clientes.listar(comercio.id, { buscar, incluirInactivos }),
    enabled: buscar.length > 0 && cliente === null,
  });

  const encontrados = soloSinCuenta
    ? resultados.data?.filter((c) => !c.tieneCuenta)
    : resultados.data;

  if (cliente) {
    return (
      <div className={estilos.clienteElegido}>
        <Avatar nombre={cliente.nombre} foto={cliente.foto} tamano={44} />
        <div className={estilos.datosCliente}>
          <p className={estilos.nombreCliente}>{cliente.nombre}</p>
          {conFiado && (
            <p className={estilos.saldoCliente}>Debe {pesos(cliente.saldo)}</p>
          )}
        </div>
        <button
          type="button"
          className={estilos.quitar}
          onClick={() => {
            onElegir(null);
            setTexto('');
          }}
          aria-label="Quitar cliente"
        >
          <X size={20} />
        </button>
      </div>
    );
  }

  return (
    <div className={estilos.selector}>
      <Buscador
        valor={texto}
        alCambiar={setTexto}
        etiqueta="Buscar cliente"
        placeholder={placeholder}
      />
      {buscar.length > 0 && encontrados && (
        <ul className={estilos.resultados}>
          {encontrados.length === 0 && (
            <li className={estilos.sinResultados}>
              {soloSinCuenta
                ? 'No hay clientes sin cuenta con ese nombre'
                : 'No hay clientes con ese nombre'}
            </li>
          )}
          {encontrados.slice(0, 8).map((c) => (
            <li key={c.id}>
              <button
                type="button"
                className={estilos.resultado}
                onClick={() => onElegir(c)}
              >
                <Avatar nombre={c.nombre} foto={c.foto} tamano={34} />
                <span className={estilos.nombreResultado}>{c.nombre}</span>
                {conFiado && (
                  <span className={estilos.saldoResultado}>
                    {pesos(c.saldo)}
                  </span>
                )}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
