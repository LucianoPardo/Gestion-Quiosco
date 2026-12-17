import { Link } from 'react-router';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { ClipboardList } from 'lucide-react';
import { api } from '../../api/api';
import type { Comercio } from '../../api/tipos';
import { useAvisos } from '../../componentes/Avisos';
import { MensajeError } from '../../componentes/MensajeError';
import { useComercio } from '../../sesion/comercio-actual';
import { useRefrescar } from '../../utiles/useRefrescar';
import formularios from '../../componentes/Formulario.module.css';
import estilos from './Configuracion.module.css';

/**
 * La llave para recibir pedidos de los clientes. Arranca apagada: hasta
 * que el dueño la prende, ningún cliente ve la lista de productos.
 */
export function RecibirPedidos({ datos }: { datos: Comercio }) {
  const { comercio } = useComercio();
  const consultas = useQueryClient();
  const avisar = useAvisos();
  const refrescar = useRefrescar();

  const cambiar = useMutation({
    mutationFn: (recibePedidos: boolean) =>
      api.comercio.modificar(comercio.id, { recibePedidos }),
    onSuccess: (guardado) => {
      consultas.setQueryData(['comercio', comercio.id], guardado);
      refrescar('pedidos', 'miCuenta');
      avisar(
        guardado.recibePedidos
          ? 'Listo: tus clientes ya te pueden hacer pedidos.'
          : 'Ya no recibís pedidos nuevos. Los que tenías los podés terminar.',
      );
    },
  });
  const activado = cambiar.isPending ? cambiar.variables : datos.recibePedidos;

  return (
    <section className={estilos.tarjeta} aria-labelledby="titulo-pedidos">
      <h2 id="titulo-pedidos" className={estilos.tituloTarjeta}>
        <ClipboardList size={24} aria-hidden /> Pedidos de tus clientes
      </h2>
      <label className={formularios.llave}>
        <input
          type="checkbox"
          checked={activado}
          disabled={cambiar.isPending}
          onChange={(e) => cambiar.mutate(e.target.checked)}
        />
        <span className={formularios.textoLlave}>
          Recibir pedidos
          <span className={formularios.detalleLlave}>
            Te encargan desde su cuenta y lo pasan a buscar.
          </span>
        </span>
      </label>
      <ul className={estilos.listaAvisos}>
        <li>
          Solo pueden pedir los clientes que uniste a su cuenta. Ven tus
          productos activos con el precio, y si hay o no: nunca cuántos te
          quedan ni cuánto te cuestan.
        </li>
        <li>Pagan al retirar, o fiado si vos les das crédito.</li>
      </ul>
      {datos.recibePedidos && (
        <p className={estilos.notaMetodo}>
          Te llegan a <Link to="/panel/pedidos">Pedidos</Link>.
        </p>
      )}
      {cambiar.isError && <MensajeError error={cambiar.error} />}
    </section>
  );
}
