import { Link } from 'react-router';
import {
  MessageCircle,
  PackageCheck,
  ShoppingCart,
  TriangleAlert,
} from 'lucide-react';
import type {
  PedidoDelComercio,
  RenglonPedidoDelComercio,
} from '../../api/tipos';
import { Boton, clasesBoton } from '../../componentes/Boton';
import { Insignia } from '../../componentes/Insignia';
import { MensajeError } from '../../componentes/MensajeError';
import { useComercio } from '../../sesion/comercio-actual';
import { cuandoFue } from '../../utiles/formato';
import { cantidadCorta } from '../../utiles/medida';
import { enlaceWhatsapp } from '../../utiles/mensajes-whatsapp';
import {
  avisoDeFaltante,
  faltaPesar,
  loPedido,
  loQueLleva,
  textoImporte,
  textoPedidoListo,
  textoTotalDelPedido,
} from '../../utiles/pedidos';
import { useMarcarListo } from './useMarcarListo';
import estilos from './Pedidos.module.css';

/**
 * Un pedido que espera algo: qué pidió (y si alcanza), cómo lo paga, la
 * nota y lo que se puede hacer.
 */
export function TarjetaPedido({
  pedido,
  alPesar,
  alRechazar,
}: {
  pedido: PedidoDelComercio;
  /** Abre la ventana para pesar lo que va por peso y marcarlo listo. */
  alPesar: () => void;
  alRechazar: () => void;
}) {
  const { comercio, usa } = useComercio();
  const { cliente } = pedido;
  const listo = pedido.estado === 'LISTO';
  const marcarListo = useMarcarListo(pedido);

  return (
    <li className={`${estilos.tarjeta} ${listo ? estilos.listo : ''}`}>
      <div className={estilos.cabecera}>
        <div>
          <p className={estilos.numero}>Pedido #{pedido.numero}</p>
          <Link
            to={`/panel/clientes/${cliente.id}`}
            className={estilos.cliente}
          >
            {cliente.nombre}
          </Link>
          <p className={estilos.dato}>
            {cuandoFue(pedido.creadoEn)}
            {cliente.telefono && ` · ${cliente.telefono}`}
          </p>
        </div>
        <Insignia variante={pedido.tipo === 'CREDITO' ? 'atencion' : 'neutra'}>
          {pedido.tipo === 'CREDITO' ? 'Lo pide fiado' : 'Paga al retirar'}
        </Insignia>
      </div>

      {pedido.nota && <p className={estilos.nota}>“{pedido.nota}”</p>}

      <ul className={estilos.items}>
        {pedido.items.map((item) => {
          const falta = avisoDeFaltante(item);
          return (
            <li key={item.productoId}>
              <span className={estilos.cantidad}>{loQueLleva(item)}</span>
              <span className={estilos.producto}>
                {item.descripcion}
                {falta ? (
                  <small className={estilos.falta}>
                    <TriangleAlert size={14} aria-hidden /> {falta}
                  </small>
                ) : (
                  <small>{detalleDe(item, usa('usaStock'))}</small>
                )}
              </span>
              <span className={faltaPesar(item) ? estilos.sinPesar : ''}>
                {textoImporte(item)}
              </span>
            </li>
          );
        })}
      </ul>
      <p className={estilos.total}>
        <span>Total</span> {textoTotalDelPedido(pedido)}
      </p>

      {marcarListo.isError && <MensajeError error={marcarListo.error} />}

      <div className={estilos.acciones}>
        {!listo && (
          <Boton
            icono={PackageCheck}
            cargando={marcarListo.isPending}
            onClick={() =>
              pedido.items.some(faltaPesar) ? alPesar() : marcarListo.mutate([])
            }
          >
            Ya está listo
          </Boton>
        )}
        <Link
          to={`/panel/vender?pedido=${pedido.id}`}
          className={clasesBoton(listo ? 'primario' : 'secundario')}
        >
          <ShoppingCart size={18} aria-hidden /> Entregar
        </Link>
        {/* Desde el WhatsApp de quien atiende, con el mensaje ya escrito. */}
        {listo && cliente.whatsapp && (
          <a
            href={enlaceWhatsapp(
              cliente.whatsapp,
              textoPedidoListo(comercio.nombre, pedido),
            )}
            target="_blank"
            rel="noreferrer"
            className={clasesBoton('secundario')}
          >
            <MessageCircle size={18} aria-hidden /> Avisarle
          </a>
        )}
        <Boton
          variante="fantasma"
          className={estilos.rechazar}
          onClick={alRechazar}
        >
          {listo ? 'No lo retiró' : 'Rechazar'}
        </Boton>
      </div>
    </li>
  );
}

/**
 * "Pidió 5 · Tenés 3,4 kg": lo que haya para decir de un renglón. Lo que
 * queda, solo si el comercio usa el stock.
 */
function detalleDe(item: RenglonPedidoDelComercio, conStock: boolean): string {
  const partes: string[] = [];
  if (item.pesado !== null) partes.push(`Pidió ${loPedido(item)}`);
  if (conStock && item.quedan !== null) {
    partes.push(`Tenés ${cantidadCorta(item.quedan, item.medida)}`);
  }
  return partes.join(' · ');
}
