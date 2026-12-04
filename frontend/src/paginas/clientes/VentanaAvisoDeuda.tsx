import { useMutation } from '@tanstack/react-query';
import { ExternalLink } from 'lucide-react';
import { api } from '../../api/api';
import type { Cliente } from '../../api/tipos';
import { useAvisos } from '../../componentes/Avisos';
import { Confirmar } from '../../componentes/Confirmar';
import { useComercio } from '../../sesion/comercio-actual';
import {
  enlaceWhatsapp,
  textoAvisoDeuda,
} from '../../utiles/mensajes-whatsapp';
import { useRefrescar } from '../../utiles/useRefrescar';
import estilos from './Clientes.module.css';

/**
 * Muestra el aviso de deuda tal como le va a llegar al cliente, y lo manda
 * por WhatsApp recién cuando se confirma.
 */
export function VentanaAvisoDeuda({
  cliente,
  alCerrar,
}: {
  cliente: Cliente;
  alCerrar: () => void;
}) {
  const { comercio } = useComercio();
  const avisar = useAvisos();
  const refrescar = useRefrescar();

  const enviar = useMutation({
    mutationFn: () => api.whatsapp.avisarDeuda(comercio.id, cliente.id),
    onSuccess: (resultado) => {
      // Salga o no, el intento queda en el historial de la ficha.
      refrescar('whatsapp');
      if (resultado.estado === 'ENVIADO') {
        avisar(`Se le mandó el aviso a ${cliente.nombre} por WhatsApp.`);
        alCerrar();
      }
    },
  });
  const rechazo =
    enviar.data?.estado === 'FALLIDO'
      ? `No salió: ${enviar.data.motivo} Quedó anotado en su ficha.`
      : null;
  const texto = textoAvisoDeuda(cliente.nombre, comercio.nombre, cliente.saldo);

  return (
    <Confirmar
      titulo={`Avisar a ${cliente.nombre} por WhatsApp`}
      textoConfirmar={rechazo ? 'Probar de nuevo' : 'Enviar aviso'}
      variante="primario"
      cargando={enviar.isPending}
      error={enviar.error ?? rechazo ?? undefined}
      alConfirmar={() => enviar.mutate()}
      alCerrar={alCerrar}
    >
      <p>Le va a llegar este mensaje al {cliente.telefono}:</p>
      <p className={estilos.burbujaWhatsapp}>{texto}</p>
      {/* Respaldo: si la app no puede mandarlo sola (por ejemplo, Meta
          todavía no aprobó la plantilla), se abre el chat en el WhatsApp
          de quien atiende, con el mensaje ya escrito. */}
      {cliente.whatsapp && (
        <p className={rechazo ? estilos.respaldoDestacado : estilos.respaldo}>
          {rechazo
            ? 'Podés mandarlo vos desde tu WhatsApp: '
            : '¿Preferís mandarlo vos? '}
          <a
            href={enlaceWhatsapp(cliente.whatsapp, texto)}
            target="_blank"
            rel="noreferrer"
          >
            Abrir en mi WhatsApp <ExternalLink size={14} aria-hidden />
          </a>
        </p>
      )}
    </Confirmar>
  );
}
