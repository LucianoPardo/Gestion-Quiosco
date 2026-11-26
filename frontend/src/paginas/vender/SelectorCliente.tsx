import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Search, X } from 'lucide-react';
import { api } from '../../api/api';
import type { Cliente } from '../../api/tipos';
import { Avatar } from '../../componentes/Avatar';
import { useComercio } from '../../sesion/comercio-actual';
import { pesos } from '../../utiles/formato';
import { useDemora } from '../../utiles/useDemora';
import estilos from './RegistrarVenta.module.css';

/**
 * Buscador de clientes para la venta. Sin cliente elegido, la venta es a
 * "consumidor final" (solo al contado).
 */
export function SelectorCliente({
  cliente,
  onElegir,
}: {
  cliente: Cliente | null;
  onElegir: (cliente: Cliente | null) => void;
}) {
  const { comercio } = useComercio();
  const [texto, setTexto] = useState('');
  const buscar = useDemora(texto.trim());

  const resultados = useQuery({
    queryKey: ['clientes', comercio.id, { buscar }],
    queryFn: () => api.clientes.listar(comercio.id, { buscar }),
    enabled: buscar.length > 0 && cliente === null,
  });

  if (cliente) {
    return (
      <div className={estilos.clienteElegido}>
        <Avatar nombre={cliente.nombre} tamano={44} />
        <div className={estilos.datosCliente}>
          <p className={estilos.nombreCliente}>{cliente.nombre}</p>
          <p className={estilos.saldoCliente}>Debe {pesos(cliente.saldo)}</p>
        </div>
        <button
          type="button"
          className={estilos.botonIcono}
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
      <label className={estilos.buscador}>
        <Search size={20} aria-hidden />
        <span className="solo-lector">Buscar cliente</span>
        <input
          value={texto}
          onChange={(e) => setTexto(e.target.value)}
          placeholder="Buscar cliente… (vacío = consumidor final)"
          autoComplete="off"
        />
      </label>
      {buscar.length > 0 && resultados.data && (
        <ul className={estilos.resultados}>
          {resultados.data.length === 0 && (
            <li className={estilos.sinResultados}>
              No hay clientes con ese nombre
            </li>
          )}
          {resultados.data.slice(0, 8).map((c) => (
            <li key={c.id}>
              <button
                type="button"
                className={estilos.resultado}
                onClick={() => onElegir(c)}
              >
                <Avatar nombre={c.nombre} tamano={34} />
                <span className={estilos.nombreResultado}>{c.nombre}</span>
                <span className={estilos.saldoResultado}>{pesos(c.saldo)}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
