import { useState } from 'react';
import { Link } from 'react-router';
import { useMutation, useQuery } from '@tanstack/react-query';
import { ShoppingBasket } from 'lucide-react';
import { api } from '../../api/api';
import type { Codigo, MiPedido } from '../../api/tipos';
import { useAvisos } from '../../componentes/Avisos';
import { Boton, clasesBoton } from '../../componentes/Boton';
import { Confirmar } from '../../componentes/Confirmar';
import { Insignia } from '../../componentes/Insignia';
import { MensajeError } from '../../componentes/MensajeError';
import { cuandoFue } from '../../utiles/formato';
import {
  ESTADO_PARA_CLIENTE,
  estaAbierto,
  faltaPesar,
  loPedido,
  resumenDelPedido,
  textoImporte,
  textoRenglon,
  textoTotalDelPedido,
} from '../../utiles/pedidos';
import { useRefrescar } from '../../utiles/useRefrescar';
import cuenta from './MiCuenta.module.css';
import estilos from './TusPedidos.module.css';

/** Cada cuánto se fija si ya está listo, mientras espera alguno. */
const CADA_MS = 30_000;

/**
 * Los pedidos del cliente en un comercio: cómo va cada uno, y el botón
 * para hacer otro. Si el comercio no recibe pedidos y nunca le hizo uno,
 * no se muestra nada.
 */
export function TusPedidos({
  comercioId,
  alAbrirCompra,
}: {
  comercioId: Codigo;
  alAbrirCompra: (ventaId: Codigo) => void;
}) {
  const [cancelando, setCancelando] = useState<MiPedido | null>(null);
  const pedidos = useQuery({
    queryKey: ['miCuenta', 'pedidos', comercioId],
    queryFn: () => api.miCuenta.pedidos(comercioId),
    staleTime: 0,
    refetchInterval: ({ state }) =>
      state.data?.pedidos.some(estaAbierto) ? CADA_MS : false,
  });

  if (pedidos.isError && !pedidos.data) {
    return (
      <div className={estilos.error}>
        <MensajeError
          error={pedidos.error}
          reintentar={() => pedidos.refetch()}
        />
      </div>
    );
  }
  if (!pedidos.data) return null;

  const { recibePedidos, maximoAbiertos, pedidos: todos } = pedidos.data;
  if (!recibePedidos && todos.length === 0) return null;
  const abiertos = todos.filter(estaAbierto);
  const cerrados = todos.filter((p) => !estaAbierto(p));
  const puedePedir = recibePedidos && abiertos.length < maximoAbiertos;

  return (
    <section
      className={`${cuenta.libreta} ${estilos.pedidos}`}
      aria-labelledby="titulo-tus-pedidos"
    >
      <div className={cuenta.cabeceraLibreta}>
        <h2 id="titulo-tus-pedidos" className={cuenta.tituloLibreta}>
          Tus pedidos
        </h2>
        {puedePedir && (
          <Link
            to={`/mi-cuenta/comercios/${comercioId}/pedir`}
            className={clasesBoton('primario')}
          >
            <ShoppingBasket size={18} aria-hidden /> Hacer un pedido
          </Link>
        )}
      </div>

      {!recibePedidos && (
        <p className={cuenta.explicacion}>
          Este comercio no está recibiendo pedidos por ahora.
        </p>
      )}
      {recibePedidos && !puedePedir && (
        <p className={cuenta.explicacion}>
          Tenés {abiertos.length} pedidos sin retirar. Retirá o cancelá alguno
          para hacer otro.
        </p>
      )}
      {puedePedir && abiertos.length === 0 && (
        <p className={cuenta.explicacion}>
          Pedí lo que necesitás y pasalo a buscar cuando esté listo.
        </p>
      )}

      {abiertos.length > 0 && (
        <ul className={estilos.abiertos}>
          {abiertos.map((pedido) => (
            <PedidoAbierto
              key={pedido.id}
              pedido={pedido}
              alCancelar={() => setCancelando(pedido)}
            />
          ))}
        </ul>
      )}

      {cerrados.length > 0 && (
        <details className={estilos.anteriores}>
          <summary>Pedidos anteriores</summary>
          <ul>
            {cerrados.map((pedido) => (
              <PedidoCerrado
                key={pedido.id}
                pedido={pedido}
                alAbrirCompra={alAbrirCompra}
              />
            ))}
          </ul>
        </details>
      )}

      {cancelando && (
        <CancelarPedido
          comercioId={comercioId}
          pedido={cancelando}
          alCerrar={() => setCancelando(null)}
        />
      )}
    </section>
  );
}

function PedidoAbierto({
  pedido,
  alCancelar,
}: {
  pedido: MiPedido;
  alCancelar: () => void;
}) {
  const listo = pedido.estado === 'LISTO';
  return (
    <li className={`${estilos.pedido} ${listo ? estilos.listo : ''}`}>
      <div className={estilos.cabecera}>
        <strong>Pedido #{pedido.numero}</strong>
        <span className={estilos.cuando}>{cuandoFue(pedido.creadoEn)}</span>
        <Estado pedido={pedido} />
      </div>
      <p className={estilos.queHacer}>
        {listo
          ? '¡Ya lo podés pasar a buscar!'
          : pedido.totalConfirmado
            ? 'Ya les llegó. Cuando esté listo, lo vas a ver acá.'
            : 'Ya les llegó. Cuando lo pesen y esté listo, vas a ver acá cuánto es.'}
      </p>
      <ul className={estilos.items}>
        {pedido.items.map((item) => (
          <li key={item.productoId}>
            <span>
              {textoRenglon(item)}
              {item.pesado !== null && (
                <small className={estilos.pediste}>
                  Pediste {loPedido(item)}
                </small>
              )}
            </span>
            <span className={faltaPesar(item) ? estilos.sinPesar : ''}>
              {textoImporte(item)}
            </span>
          </li>
        ))}
      </ul>
      {pedido.nota && <p className={estilos.nota}>“{pedido.nota}”</p>}
      <div className={estilos.pie}>
        <span>
          <strong className={estilos.total}>
            {textoTotalDelPedido(pedido)}
          </strong>
          <span className={estilos.comoPaga}>
            {pedido.tipo === 'CREDITO' ? 'Va fiado' : 'Pagás al retirar'}
          </span>
        </span>
        {!listo && (
          <Boton variante="fantasma" tamano="chico" onClick={alCancelar}>
            Cancelar pedido
          </Boton>
        )}
      </div>
    </li>
  );
}

function PedidoCerrado({
  pedido,
  alAbrirCompra,
}: {
  pedido: MiPedido;
  alAbrirCompra: (ventaId: Codigo) => void;
}) {
  const { ventaId } = pedido;
  return (
    <li className={estilos.cerrado}>
      <div className={estilos.cabecera}>
        <strong>#{pedido.numero}</strong>
        <span className={estilos.cuando}>
          {cuandoFue(pedido.cerradoEn ?? pedido.creadoEn)}
        </span>
        <Estado pedido={pedido} />
      </div>
      <p>{resumenDelPedido(pedido)}</p>
      {pedido.motivo && <p className={estilos.nota}>{pedido.motivo}</p>}
      {ventaId && (
        <button
          type="button"
          className={estilos.enlace}
          onClick={() => alAbrirCompra(ventaId)}
        >
          Ver la compra
        </button>
      )}
    </li>
  );
}

function Estado({ pedido }: { pedido: MiPedido }) {
  const { texto, variante } = ESTADO_PARA_CLIENTE[pedido.estado];
  return <Insignia variante={variante}>{texto}</Insignia>;
}

function CancelarPedido({
  comercioId,
  pedido,
  alCerrar,
}: {
  comercioId: Codigo;
  pedido: MiPedido;
  alCerrar: () => void;
}) {
  const avisar = useAvisos();
  const refrescar = useRefrescar();
  const cancelar = useMutation({
    mutationFn: () => api.miCuenta.cancelarPedido(comercioId, pedido.id),
    onSuccess: () => {
      avisar(`Cancelaste el pedido #${pedido.numero}.`, 'info');
      alCerrar();
    },
    // También si no se pudo: capaz que justo lo marcaron como listo.
    onSettled: () => refrescar('miCuenta'),
  });
  return (
    <Confirmar
      titulo={`¿Cancelar el pedido #${pedido.numero}?`}
      textoConfirmar="Sí, cancelarlo"
      cargando={cancelar.isPending}
      error={cancelar.error ?? undefined}
      alConfirmar={() => cancelar.mutate()}
      alCerrar={alCerrar}
    >
      <p>El comercio va a ver que ya no lo querés. No se te cobra nada.</p>
    </Confirmar>
  );
}
