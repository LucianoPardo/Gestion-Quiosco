import { useState } from 'react';
import { Link, useSearchParams } from 'react-router';
import { useQuery } from '@tanstack/react-query';
import { ClipboardList, Info } from 'lucide-react';
import { api } from '../../api/api';
import type { Codigo, PedidoDelComercio } from '../../api/tipos';
import { Cargando } from '../../componentes/Cargando';
import { Insignia } from '../../componentes/Insignia';
import { MensajeError } from '../../componentes/MensajeError';
import { Paginador } from '../../componentes/Paginador';
import { Encabezado } from '../../diseno/Encabezado';
import { useComercio } from '../../sesion/comercio-actual';
import { cuandoFue } from '../../utiles/formato';
import { ESTADO_PARA_COMERCIO, resumenDelPedido } from '../../utiles/pedidos';
import { DetalleVenta } from '../historial/DetalleVenta';
import { TarjetaPedido } from './TarjetaPedido';
import { useResumenPedidos } from './useResumenPedidos';
import { VentanaPesar } from './VentanaPesar';
import { VentanaRechazar } from './VentanaRechazar';
import historial from '../historial/Historial.module.css';
import estilos from './Pedidos.module.css';

type Vista = 'ABIERTOS' | 'CERRADOS';
const POR_PAGINA: Record<Vista, number> = { ABIERTOS: 50, CERRADOS: 20 };

/**
 * Los pedidos que hacen los clientes desde su cuenta: prepararlos,
 * avisarles y entregarlos. Entregar es registrar la venta: recién ahí se
 * mueven el stock y la deuda.
 */
export function Pedidos() {
  const { comercio, esDueno } = useComercio();
  const [parametros, setParametros] = useSearchParams();
  const vista: Vista =
    parametros.get('ver') === 'anteriores' ? 'CERRADOS' : 'ABIERTOS';
  const [pagina, setPagina] = useState(1);
  const [rechazando, setRechazando] = useState<PedidoDelComercio | null>(null);
  const [pesando, setPesando] = useState<PedidoDelComercio | null>(null);
  const [ventaAbierta, setVentaAbierta] = useState<Codigo | null>(null);

  const resumen = useResumenPedidos();
  const pedidos = useQuery({
    queryKey: ['pedidos', comercio.id, 'lista', vista, pagina],
    queryFn: () =>
      api.pedidos.listar(comercio.id, {
        estado: vista,
        pagina,
        porPagina: POR_PAGINA[vista],
      }),
    // Los nuevos aparecen solos.
    refetchInterval: vista === 'ABIERTOS' ? 30_000 : false,
  });

  const cambiarVista = (nueva: Vista) => {
    setParametros(nueva === 'CERRADOS' ? { ver: 'anteriores' } : {}, {
      replace: true,
    });
    setPagina(1);
  };

  const lista = pedidos.data?.resultados ?? [];
  const recibe = resumen.data?.recibePedidos;

  return (
    <>
      <Encabezado
        icono={ClipboardList}
        titulo="Pedidos"
        bajada="Lo que te encargan los clientes para pasar a buscar"
      />

      {recibe === false && (
        <p className={estilos.apagado}>
          <Info size={20} aria-hidden />
          <span>
            Ahora no estás recibiendo pedidos.{' '}
            {esDueno ? (
              <Link to="/panel/configuracion">Activarlos en Configuración</Link>
            ) : (
              'Los activa el dueño, desde Configuración.'
            )}
          </span>
        </p>
      )}

      <div className={historial.pestanas} role="tablist" aria-label="Pedidos">
        {(
          [
            ['ABIERTOS', 'Pendientes'],
            ['CERRADOS', 'Anteriores'],
          ] as const
        ).map(([valor, texto]) => (
          <button
            key={valor}
            type="button"
            role="tab"
            aria-selected={vista === valor}
            className={`${historial.pestana} ${vista === valor ? historial.pestanaActiva : ''}`}
            onClick={() => cambiarVista(valor)}
          >
            {texto}
          </button>
        ))}
      </div>

      {pedidos.isPending && <Cargando />}
      {pedidos.isError && (
        <MensajeError
          error={pedidos.error}
          reintentar={() => pedidos.refetch()}
        />
      )}

      {pedidos.data && vista === 'ABIERTOS' && (
        <>
          {lista.length === 0 ? (
            <p className={estilos.vacio}>
              {recibe
                ? 'No hay pedidos pendientes. Cuando un cliente te mande uno, aparece acá.'
                : 'No hay pedidos pendientes.'}
            </p>
          ) : (
            <>
              <Grupo
                titulo="Para preparar"
                pedidos={lista.filter((p) => p.estado === 'PENDIENTE')}
                alPesar={setPesando}
                alRechazar={setRechazando}
              />
              <Grupo
                titulo="Listos para retirar"
                pedidos={lista.filter((p) => p.estado === 'LISTO')}
                alPesar={setPesando}
                alRechazar={setRechazando}
              />
            </>
          )}
        </>
      )}

      {pedidos.data && vista === 'CERRADOS' && (
        <section className={historial.resultados} aria-label="Anteriores">
          {lista.length === 0 ? (
            <p className={historial.vacio}>
              Todavía no hay pedidos anteriores.
            </p>
          ) : (
            <ul className={estilos.anteriores}>
              {lista.map((pedido) => (
                <PedidoCerrado
                  key={pedido.id}
                  pedido={pedido}
                  alAbrirVenta={setVentaAbierta}
                />
              ))}
            </ul>
          )}
        </section>
      )}

      {pedidos.data && pedidos.data.totalPaginas > 1 && (
        <Paginador {...pedidos.data} alCambiar={setPagina} />
      )}

      {pesando && (
        <VentanaPesar pedido={pesando} alCerrar={() => setPesando(null)} />
      )}
      {rechazando && (
        <VentanaRechazar
          pedido={rechazando}
          alCerrar={() => setRechazando(null)}
        />
      )}
      {ventaAbierta && (
        <DetalleVenta
          ventaId={ventaAbierta}
          alAbrir={setVentaAbierta}
          alCerrar={() => setVentaAbierta(null)}
        />
      )}
    </>
  );
}

/** "Para preparar (2)" y sus tarjetas. Sin pedidos, no se muestra. */
function Grupo({
  titulo,
  pedidos,
  alPesar,
  alRechazar,
}: {
  titulo: string;
  pedidos: PedidoDelComercio[];
  alPesar: (pedido: PedidoDelComercio) => void;
  alRechazar: (pedido: PedidoDelComercio) => void;
}) {
  if (pedidos.length === 0) return null;
  return (
    <section className={estilos.grupo} aria-label={titulo}>
      <h2 className={estilos.tituloGrupo}>
        {titulo} <span>({pedidos.length})</span>
      </h2>
      <ul className={estilos.tarjetas}>
        {pedidos.map((pedido) => (
          <TarjetaPedido
            key={pedido.id}
            pedido={pedido}
            alPesar={() => alPesar(pedido)}
            alRechazar={() => alRechazar(pedido)}
          />
        ))}
      </ul>
    </section>
  );
}

function PedidoCerrado({
  pedido,
  alAbrirVenta,
}: {
  pedido: PedidoDelComercio;
  alAbrirVenta: (ventaId: Codigo) => void;
}) {
  const { texto, variante } = ESTADO_PARA_COMERCIO[pedido.estado];
  const { venta } = pedido;
  return (
    <li className={estilos.anterior}>
      <div className={estilos.cabecera}>
        <strong>
          #{pedido.numero} · {pedido.cliente.nombre}
        </strong>
        <Insignia variante={variante}>{texto}</Insignia>
      </div>
      <p>{resumenDelPedido(pedido)}</p>
      <p className={estilos.dato}>
        {cuandoFue(pedido.cerradoEn ?? pedido.creadoEn)}
        {pedido.cerradoPor &&
          pedido.estado !== 'CANCELADO' &&
          ` · ${pedido.cerradoPor.nombre}`}
        {pedido.motivo && ` · ${pedido.motivo}`}
      </p>
      {venta && (
        <button
          type="button"
          className={estilos.enlace}
          onClick={() => alAbrirVenta(venta.id)}
        >
          Ver la venta{venta.numero !== null && ` #${venta.numero}`}
        </button>
      )}
    </li>
  );
}
