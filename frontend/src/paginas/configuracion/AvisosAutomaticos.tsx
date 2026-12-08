import { useMutation } from '@tanstack/react-query';
import { MessageCircle, Send } from 'lucide-react';
import { api } from '../../api/api';
import { useAvisos } from '../../componentes/Avisos';
import { Boton } from '../../componentes/Boton';
import { MensajeError } from '../../componentes/MensajeError';
import { useComercio } from '../../sesion/comercio-actual';
import { useRefrescar } from '../../utiles/useRefrescar';
import estilos from './Configuracion.module.css';

/**
 * Lo que la app manda sola por WhatsApp, y un botón para mandar ya los
 * recordatorios de los plazos por vencer (sin esperar a la revisión de
 * cada hora).
 */
export function AvisosAutomaticos() {
  const { comercio } = useComercio();
  const avisar = useAvisos();
  const refrescar = useRefrescar();

  const mandar = useMutation({
    mutationFn: () => api.whatsapp.mandarRecordatorios(comercio.id),
    onSuccess: (resumen) => {
      refrescar('whatsapp');
      if (resumen.porRecordar === 0) {
        avisar(
          'No hay plazos que venzan hoy o mañana sin recordar todavía.',
          'info',
        );
      } else if (resumen.fallidos === 0) {
        avisar(
          resumen.enviados === 1
            ? 'Se mandó 1 recordatorio por WhatsApp.'
            : `Se mandaron ${resumen.enviados} recordatorios por WhatsApp.`,
        );
      } else {
        avisar(
          `Se mandaron ${resumen.enviados} y ${resumen.fallidos} no salieron: el motivo figura en la ficha de cada cliente.`,
          'info',
        );
      }
    },
  });

  return (
    <section className={estilos.tarjeta} aria-labelledby="titulo-whatsapp">
      <h2 id="titulo-whatsapp" className={estilos.tituloTarjeta}>
        <MessageCircle size={24} aria-hidden /> Avisos por WhatsApp
      </h2>
      <p className={estilos.textoAvisos}>
        A los clientes que aceptaron avisos, la app les manda sola:
      </p>
      <ul className={estilos.listaAvisos}>
        <li>El comprobante de cada venta fiada y de cada cobro.</li>
        <li>
          Un recordatorio el día antes de que venza su plazo de pago. Sale desde
          las 10 de la mañana, mientras la app esté funcionando.
        </li>
      </ul>
      {mandar.isError && <MensajeError error={mandar.error} />}
      <Boton
        variante="secundario"
        icono={Send}
        cargando={mandar.isPending}
        onClick={() => mandar.mutate()}
      >
        Mandar los recordatorios ahora
      </Boton>
    </section>
  );
}
