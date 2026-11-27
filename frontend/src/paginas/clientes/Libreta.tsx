import { useMemo, useState } from 'react';
import { Link, useParams } from 'react-router';
import { useQuery } from '@tanstack/react-query';
import { ArrowLeft, BookOpen } from 'lucide-react';
import { api } from '../../api/api';
import { Boton } from '../../componentes/Boton';
import { Campo } from '../../componentes/Campo';
import { Cargando } from '../../componentes/Cargando';
import { Insignia } from '../../componentes/Insignia';
import { MensajeError } from '../../componentes/MensajeError';
import { Encabezado } from '../../diseno/Encabezado';
import { useComercio } from '../../sesion/comercio-actual';
import { fechaYHora, hoyIso, pesos } from '../../utiles/formato';
import { armarLibreta } from './armar-libreta';
import estilos from './Libreta.module.css';

/**
 * La libreta del cliente, como la de papel: todo lo que compró y pagó,
 * con lo que quedó debiendo después de cada cosa. Se puede filtrar por
 * fechas (y entonces empieza con lo que debía antes).
 */
export function Libreta() {
  const { clienteId } = useParams();
  const id = Number(clienteId);
  const { comercio } = useComercio();
  const [desde, setDesde] = useState('');
  const [hasta, setHasta] = useState('');
  const filtro = { desde: desde || undefined, hasta: hasta || undefined };

  const cuenta = useQuery({
    queryKey: ['cuenta', comercio.id, id, filtro],
    queryFn: () => api.clientes.cuenta(comercio.id, id, filtro),
    enabled: Number.isInteger(id) && id > 0,
    // Al cambiar las fechas se sigue viendo la libreta anterior mientras
    // llega la nueva (sin parpadeo).
    placeholderData: (anterior) => anterior,
  });
  const renglones = useMemo(
    () => (cuenta.data ? armarLibreta(cuenta.data) : []),
    [cuenta.data],
  );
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
          <Link to={`/panel/clientes/${id}`} className={estilos.volver}>
            <ArrowLeft size={18} aria-hidden /> Volver a la ficha
          </Link>
          <div className={estilos.fechas}>
            <Campo
              etiqueta="Desde"
              type="date"
              max={hasta || hoyIso()}
              value={desde}
              onChange={(e) => setDesde(e.target.value)}
            />
            <Campo
              etiqueta="Hasta"
              type="date"
              min={desde || undefined}
              max={hoyIso()}
              value={hasta}
              onChange={(e) => setHasta(e.target.value)}
            />
            {(desde || hasta) && (
              <Boton
                variante="fantasma"
                onClick={() => {
                  setDesde('');
                  setHasta('');
                }}
              >
                Ver todo
              </Boton>
            )}
          </div>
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

        {cuenta.data && renglones.length === 0 && (
          <p className={estilos.vacio}>
            {desde || hasta
              ? 'No hay movimientos en esas fechas.'
              : 'Todavía no hay movimientos.'}
          </p>
        )}

        {renglones.length > 0 && (
          <table className={estilos.tabla}>
            <thead>
              <tr>
                <th scope="col">Fecha</th>
                <th scope="col">Detalle</th>
                <th scope="col" className={estilos.numero}>
                  Compró
                </th>
                <th scope="col" className={estilos.numero}>
                  Pagó
                </th>
                <th scope="col" className={estilos.numero}>
                  Saldo
                </th>
              </tr>
            </thead>
            <tbody>
              {renglones.map((r) => (
                <tr
                  key={r.clave}
                  className={[
                    r.anulado ? estilos.anulado : '',
                    r.fecha === null ? estilos.anterior : '',
                    r.etiqueta === 'Contado' ? estilos.contado : '',
                  ].join(' ')}
                >
                  <td className={estilos.fecha}>
                    {r.fecha ? fechaYHora(r.fecha) : ''}
                  </td>
                  <td className={estilos.detalle}>
                    <span className={estilos.textoDetalle}>{r.detalle}</span>
                    {r.etiqueta && (
                      <Insignia variante={r.anulado ? 'error' : 'neutra'}>
                        {r.etiqueta}
                      </Insignia>
                    )}
                  </td>
                  <td
                    className={`${estilos.numero} ${estilos.compro}`}
                    data-titulo="Compró"
                  >
                    {r.compro ? pesos(r.compro) : ''}
                  </td>
                  <td
                    className={`${estilos.numero} ${estilos.pago}`}
                    data-titulo="Pagó"
                  >
                    {r.pago ? pesos(r.pago) : ''}
                  </td>
                  <td
                    className={`${estilos.numero} ${estilos.saldo}`}
                    data-titulo="Saldo"
                  >
                    {r.saldo !== null ? pesos(r.saldo) : '—'}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}

        {renglones.length > 0 && (
          <p className={estilos.nota}>
            Las compras al contado se muestran, pero no cambian el saldo: se
            pagaron en el momento. Lo anulado queda tachado.
          </p>
        )}
      </section>
    </>
  );
}
