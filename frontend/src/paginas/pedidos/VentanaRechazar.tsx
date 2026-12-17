import { useState, type FormEvent } from 'react';
import { useMutation } from '@tanstack/react-query';
import { api } from '../../api/api';
import { ErrorApi } from '../../api/cliente-http';
import type { PedidoDelComercio } from '../../api/tipos';
import { useAvisos } from '../../componentes/Avisos';
import { Boton } from '../../componentes/Boton';
import { Campo } from '../../componentes/Campo';
import { MensajeError } from '../../componentes/MensajeError';
import { Modal } from '../../componentes/Modal';
import { useComercio } from '../../sesion/comercio-actual';
import { useRefrescar } from '../../utiles/useRefrescar';
import formularios from '../../componentes/Formulario.module.css';
import vender from '../vender/RegistrarVenta.module.css';

const MOTIVOS = {
  PENDIENTE: ['No tengo lo que pediste', 'Hoy cerramos temprano'],
  LISTO: ['No lo pasaste a buscar'],
};

/**
 * Cierra un pedido sin entregarlo: no se puede preparar, o no lo vinieron
 * a buscar. El motivo lo lee el cliente.
 */
export function VentanaRechazar({
  pedido,
  alCerrar,
}: {
  pedido: PedidoDelComercio;
  alCerrar: () => void;
}) {
  const { comercio } = useComercio();
  const avisar = useAvisos();
  const refrescar = useRefrescar();
  const listo = pedido.estado === 'LISTO';
  const [motivo, setMotivo] = useState('');

  const rechazar = useMutation({
    mutationFn: () => api.pedidos.rechazar(comercio.id, pedido.id, motivo),
    onSuccess: () => {
      avisar(
        `El pedido #${pedido.numero} se cerró sin entregar. ${pedido.cliente.nombre} ve el motivo en su cuenta.`,
        'info',
      );
      alCerrar();
    },
    onSettled: () => refrescar('pedidos'),
  });
  const enviar = (evento: FormEvent) => {
    evento.preventDefault();
    rechazar.mutate();
  };
  const errorMotivo =
    rechazar.error instanceof ErrorApi
      ? rechazar.error.porCampo.motivo
      : undefined;

  return (
    <Modal
      titulo={
        listo
          ? `El pedido #${pedido.numero} no se retiró`
          : `Rechazar el pedido #${pedido.numero}`
      }
      alCerrar={alCerrar}
    >
      <form className={formularios.formulario} onSubmit={enviar} noValidate>
        <p>
          Se cierra sin registrar ninguna venta. {pedido.cliente.nombre} va a
          leer el motivo.
        </p>
        <div className={vender.chips}>
          {MOTIVOS[listo ? 'LISTO' : 'PENDIENTE'].map((texto) => (
            <button
              key={texto}
              type="button"
              className={vender.chip}
              onClick={() => setMotivo(texto)}
            >
              {texto}
            </button>
          ))}
        </div>
        <Campo
          etiqueta="Motivo"
          placeholder="Ej.: no me quedan alfajores"
          maxLength={255}
          value={motivo}
          onChange={(e) => setMotivo(e.target.value)}
          error={errorMotivo}
        />
        {rechazar.isError && !errorMotivo && (
          <MensajeError error={rechazar.error} />
        )}
        <div className={formularios.botones}>
          <Boton variante="fantasma" onClick={alCerrar}>
            Volver
          </Boton>
          <Boton
            type="submit"
            variante="peligro"
            disabled={motivo.trim() === ''}
            cargando={rechazar.isPending}
          >
            {listo ? 'Cerrar sin entregar' : 'Rechazar pedido'}
          </Boton>
        </div>
      </form>
    </Modal>
  );
}
