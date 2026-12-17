import { useQuery } from '@tanstack/react-query';
import { api } from '../../api/api';
import { useComercio } from '../../sesion/comercio-actual';

/**
 * Cuántos pedidos esperan algo: para el número del menú y la tarjeta de
 * Inicio. Se fija solo cada medio minuto, así un pedido nuevo aparece
 * aunque se esté en otra sección. Solo para quien puede vender.
 */
export function useResumenPedidos() {
  const { comercio, puede } = useComercio();
  return useQuery({
    queryKey: ['pedidos', comercio.id, 'resumen'],
    queryFn: () => api.pedidos.resumen(comercio.id),
    enabled: puede('vender'),
    refetchInterval: 30_000,
  });
}
