import { useQuery } from '@tanstack/react-query';
import { MessageCircle } from 'lucide-react';
import { api } from '../../api/api';
import type { Cliente } from '../../api/tipos';
import { Cargando } from '../../componentes/Cargando';
import { Insignia } from '../../componentes/Insignia';
import { MensajeError } from '../../componentes/MensajeError';
import { useComercio } from '../../sesion/comercio-actual';
import { fechaYHora } from '../../utiles/formato';
import { NOMBRE_MENSAJE } from '../../utiles/mensajes-whatsapp';
import estilos from './Clientes.module.css';

/**
 * Los últimos WhatsApp que se le intentaron mandar al cliente: cuándo, qué,
 * quién y si salieron. Si no salió, dice por qué.
 */
export function AvisosWhatsapp({ cliente }: { cliente: Cliente }) {
  const { comercio } = useComercio();
  const mensajes = useQuery({
    queryKey: ['whatsapp', comercio.id, cliente.id],
    queryFn: () => api.whatsapp.historial(comercio.id, cliente.id),
  });

  // Si nunca aceptó ni se le mandó nada, la sección no aporta.
  if (!cliente.aceptaWhatsapp && !mensajes.data?.length) return null;

  return (
    <section aria-labelledby="titulo-whatsapp">
      <div className={estilos.cabeceraSeccion}>
        <h3 id="titulo-whatsapp" className={estilos.tituloSeccion}>
          <MessageCircle size={22} aria-hidden /> Avisos por WhatsApp
        </h3>
      </div>
      {mensajes.isPending && <Cargando />}
      {mensajes.isError && (
        <MensajeError
          error={mensajes.error}
          reintentar={() => mensajes.refetch()}
        />
      )}
      {mensajes.data?.length === 0 && (
        <p className={estilos.vacio}>Todavía no se le mandó ningún aviso.</p>
      )}
      {mensajes.data && mensajes.data.length > 0 && (
        <ul className={estilos.avisos}>
          {mensajes.data.map((m, indice) => (
            <li key={indice} className={estilos.aviso}>
              <span className={estilos.fechaAviso}>
                {fechaYHora(m.creadoEn)}
              </span>
              <span className={estilos.datosAviso}>
                <strong>{NOMBRE_MENSAJE[m.tipo]}</strong>
                <small>
                  {m.enviadoPor
                    ? `lo mandó ${m.enviadoPor}`
                    : 'lo mandó la app sola'}
                </small>
                {m.error && (
                  <small className={estilos.errorAviso}>{m.error}</small>
                )}
              </span>
              <Insignia variante={m.estado === 'ENVIADO' ? 'bien' : 'error'}>
                {m.estado === 'ENVIADO' ? 'Enviado' : 'No salió'}
              </Insignia>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
