import { useState } from 'react';
import { Link, useParams } from 'react-router';
import { useQuery } from '@tanstack/react-query';
import { ArrowLeft, BookOpen } from 'lucide-react';
import { api } from '../../api/api';
import { Cargando } from '../../componentes/Cargando';
import { FiltroFechas } from '../../componentes/FiltroFechas';
import { MensajeError } from '../../componentes/MensajeError';
import { Encabezado } from '../../diseno/Encabezado';
import { useComercio } from '../../sesion/comercio-actual';
import { pesos } from '../../utiles/formato';
import { DetalleVenta } from '../historial/DetalleVenta';
import { TablaLibreta } from './TablaLibreta';
import estilos from './Libreta.module.css';
import type { Codigo } from '../../api/tipos';

/**
 * La libreta del cliente, como la de papel: todo lo que compró y pagó,
 * con lo que quedó debiendo después de cada cosa. Se puede filtrar por
 * fechas (y entonces empieza con lo que debía antes). Tocando una compra
 * se abre su detalle, desde donde se puede anular o corregir.
 */
export function Libreta() {
  // En la dirección va el código al azar del cliente, el mismo que usa la
  // API: con eso se pide su cuenta directamente.
  const { clienteRef = '' } = useParams();
  const { comercio } = useComercio();
  const [fechas, setFechas] = useState({ desde: '', hasta: '' });
  const [ventaAbierta, setVentaAbierta] = useState<Codigo | null>(null);
  const filtro = {
    desde: fechas.desde || undefined,
    hasta: fechas.hasta || undefined,
  };

  const cuenta = useQuery({
    queryKey: ['cuenta', comercio.id, clienteRef, filtro],
    queryFn: () => api.clientes.cuenta(comercio.id, clienteRef, filtro),
    enabled: clienteRef !== '',
    // Al cambiar las fechas se sigue viendo la libreta anterior mientras
    // llega la nueva (sin parpadeo).
    placeholderData: (anterior) => anterior,
  });
  const nombre = cuenta.data?.cliente.nombre;

  return (
    <>
      <Encabezado
        icono={BookOpen}
        titulo={nombre ? `Libreta de ${nombre}` : 'Libreta'}
        bajada="Compras y pagos, con lo que quedó debiendo después de cada uno"
      />

      <section className={estilos.tarjeta} aria-label="Libreta">
        <div className={estilos.barra}>
          <Link to={`/panel/clientes/${clienteRef}`} className={estilos.volver}>
            <ArrowLeft size={18} aria-hidden /> Volver a la ficha
          </Link>
          <FiltroFechas
            desde={fechas.desde}
            hasta={fechas.hasta}
            alCambiar={setFechas}
          />
          {cuenta.data && (
            <p className={estilos.debeHoy}>
              Debe hoy <strong>{pesos(cuenta.data.saldo)}</strong>
            </p>
          )}
        </div>

        {cuenta.isPending && <Cargando />}
        {cuenta.isError && (
          <MensajeError
            error={cuenta.error}
            reintentar={() => cuenta.refetch()}
          />
        )}
        {cuenta.data && (
          <TablaLibreta
            cuenta={cuenta.data}
            filtrada={Boolean(fechas.desde || fechas.hasta)}
            alAbrirVenta={setVentaAbierta}
          />
        )}
      </section>

      {ventaAbierta !== null && (
        <DetalleVenta
          ventaId={ventaAbierta}
          alAbrir={setVentaAbierta}
          alCerrar={() => setVentaAbierta(null)}
        />
      )}
    </>
  );
}
