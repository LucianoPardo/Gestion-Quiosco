import { Link } from 'react-router';
import { useMutation } from '@tanstack/react-query';
import {
  MessageCircle,
  PackageCheck,
  ShoppingCart,
  TriangleAlert,
} from 'lucide-react';
import { api } from '../../api/api';
import type { PedidoDelComercio } from '../../api/tipos';
import { useAvisos } from '../../componentes/Avisos';
import { Boton, clasesBoton } from '../../componentes/Boton';
import { Insignia } from '../../componentes/Insignia';
import { MensajeError } from '../../componentes/MensajeError';
import { useComercio } from '../../sesion/comercio-actual';
import { cuandoFue, pesos } from '../../utiles/formato';
import { enlaceWhatsapp } from '../../utiles/mensajes-whatsapp';
import { avisoDeFaltante, textoPedidoListo } from '../../utiles/pedidos';
import { useRefrescar } from '../../utiles/useRefrescar';
import estilos from './Pedidos.module.css';

/**
 * Un pedido que espera algo: qué pidió (y si alcanza), cómo lo paga, la
 * nota y lo que se puede hacer.
 */
export function TarjetaPedido({
  pedido,
  alRechazar,
}: {
  pedido: PedidoDelComercio;
  alRechazar: () => void;
}) {
  const { comercio } = useComercio();
  const avisar = useAvisos();
  const refrescar = useRefrescar();
  const { cliente } = pedido;
  const listo = pedido.estado === 'LISTO';

  const marcarListo = useMutation({
    mutationFn: () => api.pedidos.marcarListo(comercio.id, pedido.id),
    onSuccess: () =>
      avisar(
        `El pedido #${pedido.numero} está listo: ${cliente.nombre} ya lo ve en su cuenta.`,
      ),
    // También si no se pudo: capaz que el cliente justo lo canceló.
    onSettled: () => refrescar('pedidos'),
  });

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
              <span className={estilos.cantidad}>{item.cantidad}</span>
              <span className={estilos.producto}>
                {item.descripcion}
                {falta ? (
                  <small className={estilos.falta}>
                    <TriangleAlert size={14} aria-hidden /> {falta}
                  </small>
                ) : (
                  item.quedan !== null && <small>Tenés {item.quedan}</small>
                )}
              </span>
              <span>{pesos(item.subtotal)}</span>
            </li>
          );
        })}
      </ul>
      <p className={estilos.total}>
        <span>Total</span> {pesos(pedido.total)}
      </p>

      {marcarListo.isError && <MensajeError error={marcarListo.error} />}

      <div className={estilos.acciones}>
        {!listo && (
          <Boton
            icono={PackageCheck}
            cargando={marcarListo.isPending}
            onClick={() => marcarListo.mutate()}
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
