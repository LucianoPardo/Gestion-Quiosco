import { useMutation } from '@tanstack/react-query';
import { api } from '../../api/api';
import type { PedidoDelComercio, PesadaDelPedido } from '../../api/tipos';
import { useAvisos } from '../../componentes/Avisos';
import { useComercio } from '../../sesion/comercio-actual';
import { pesos } from '../../utiles/formato';
import { useRefrescar } from '../../utiles/useRefrescar';

/**
 * "Ya está listo": el cliente ve que lo puede pasar a buscar. Si lleva algo
 * por peso, va con lo que marcó la balanza, y ve el total de verdad.
 */
export function useMarcarListo(pedido: PedidoDelComercio) {
  const { comercio } = useComercio();
  const avisar = useAvisos();
  const refrescar = useRefrescar();
  return useMutation({
    mutationFn: (pesadas: PesadaDelPedido[]) =>
      api.pedidos.marcarListo(comercio.id, pedido.id, pesadas),
    onSuccess: ({ total }, pesadas) =>
      avisar(
        `El pedido #${pedido.numero} está listo: ${pedido.cliente.nombre} ya lo ve en su cuenta${
          pesadas.length > 0 ? `, con el total de ${pesos(total)}` : ''
        }.`,
      ),
    // También si no se pudo: capaz que el cliente justo lo canceló.
    onSettled: () => refrescar('pedidos'),
  });
}
