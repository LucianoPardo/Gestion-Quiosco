import { useMemo, useRef, useState } from 'react';
import { Link } from 'react-router';
import { useQuery } from '@tanstack/react-query';
import {
  ArrowRight,
  HandCoins,
  MessageCircle,
  NotebookPen,
  ReceiptText,
  Wallet,
} from 'lucide-react';
import { api } from '../../api/api';
import type { Cliente } from '../../api/tipos';
import { Avatar } from '../../componentes/Avatar';
import { Boton } from '../../componentes/Boton';
import { Cargando } from '../../componentes/Cargando';
import { Insignia } from '../../componentes/Insignia';
import { MensajeError } from '../../componentes/MensajeError';
import { SelectorCliente } from '../../componentes/SelectorCliente';
import { Encabezado } from '../../diseno/Encabezado';
import { useComercio } from '../../sesion/comercio-actual';
import {
  aCentavos,
  cuandoFue,
  deCentavos,
  NOMBRE_MEDIO,
  pesos,
} from '../../utiles/formato';
import { deudores } from '../clientes/filtro-clientes';
import { VentanaAvisoDeuda } from '../clientes/VentanaAvisoDeuda';
import { FormularioCobro } from './FormularioCobro';
import estilos from './Pagos.module.css';

/**
 * Pagos y cuentas: cobrar, ver quiénes deben (de mayor a menor) y los
 * últimos cobros. La búsqueda de cobros viejos y las anulaciones están en
 * Historial.
 */
export function PagosYCuentas() {
  const { comercio, puede, usa } = useComercio();
  const [cliente, setCliente] = useState<Cliente | null>(null);
  /** A quién se le está por mandar el aviso de deuda por WhatsApp. */
  const [avisarA, setAvisarA] = useState<Cliente | null>(null);
  const refCobrar = useRef<HTMLElement>(null);

  const clientes = useQuery({
    queryKey: ['clientes', comercio.id, { incluirInactivos: true }],
    queryFn: () => api.clientes.listar(comercio.id, { incluirInactivos: true }),
  });
  const ultimos = useQuery({
    queryKey: ['pagos', comercio.id, { porPagina: 10 }],
    queryFn: () => api.pagos.listar(comercio.id, { porPagina: 10 }),
  });

  const conDeuda = useMemo(
    () => deudores(clientes.data ?? []),
    [clientes.data],
  );
  const deudaTotal = conDeuda.reduce((suma, c) => suma + aCentavos(c.saldo), 0);
  const puedeCobrar = puede('cobrar');

  const cobrarA = (elegido: Cliente) => {
    setCliente(elegido);
    refCobrar.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  return (
    <>
      <Encabezado
        icono={Wallet}
        titulo="Pagos y cuentas"
        bajada="Cobrá y revisá lo que deben tus clientes"
      />

      <div className={estilos.columnas}>
        {puedeCobrar && (
          <section
            ref={refCobrar}
            className={`${estilos.tarjeta} ${estilos.cobrar}`}
            aria-labelledby="titulo-cobrar"
          >
            <h2 id="titulo-cobrar" className={estilos.tituloTarjeta}>
              <HandCoins
                size={24}
                aria-hidden
                className={estilos.iconoTitulo}
              />
              Cobrar
            </h2>
            <SelectorCliente
              cliente={cliente}
              onElegir={setCliente}
              placeholder="¿Quién viene a pagar?"
              incluirInactivos
            />
            {cliente ? (
              <FormularioCobro
                key={cliente.id}
                cliente={cliente}
                alCobrar={() => setCliente(null)}
              />
            ) : (
              <p className={estilos.vacio}>
                Buscá al cliente o tocá “Cobrar” en la lista de los que deben.
              </p>
            )}
          </section>
        )}

        <section className={estilos.tarjeta} aria-labelledby="titulo-deben">
          <div className={estilos.cabeceraTarjeta}>
            <h2 id="titulo-deben" className={estilos.tituloTarjeta}>
              <NotebookPen
                size={24}
                aria-hidden
                className={estilos.iconoTitulo}
              />
              Clientes con deuda
            </h2>
            {conDeuda.length > 0 && (
              <p className={estilos.totalDeuda}>
                {pesos(deCentavos(deudaTotal))}
                <span>
                  entre {conDeuda.length}{' '}
                  {conDeuda.length === 1 ? 'cliente' : 'clientes'}
                </span>
              </p>
            )}
          </div>

          {clientes.isPending && <Cargando />}
          {clientes.isError && (
            <MensajeError
              error={clientes.error}
              reintentar={() => clientes.refetch()}
            />
          )}
          {clientes.data && conDeuda.length === 0 && (
            <p className={estilos.vacio}>Nadie debe nada. ¡Todos al día!</p>
          )}
          <ul className={estilos.deudores}>
            {conDeuda.map((c) => (
              <li key={c.id} className={estilos.deudor}>
                <Avatar nombre={c.nombre} foto={c.foto} tamano={40} />
                {/* "Inactivo" va debajo del nombre: al lado, en un celular
                    chico, lo aplastaba. */}
                <span className={estilos.datosDeudor}>
                  <Link
                    to={`/panel/clientes/${c.id}`}
                    className={estilos.nombreDeudor}
                  >
                    {c.nombre}
                  </Link>
                  {!c.activo && <Insignia variante="neutra">Inactivo</Insignia>}
                </span>
                <span className={estilos.saldoDeudor}>{pesos(c.saldo)}</span>
                {puedeCobrar && (
                  <span className={estilos.accionesDeudor}>
                    {usa('usaWhatsapp') && c.aceptaWhatsapp && (
                      <Boton
                        variante="suave"
                        tamano="chico"
                        icono={MessageCircle}
                        onClick={() => setAvisarA(c)}
                        aria-label={`Avisar por WhatsApp a ${c.nombre}`}
                        title="Avisar por WhatsApp"
                      />
                    )}
                    <Boton
                      variante="suave"
                      tamano="chico"
                      onClick={() => cobrarA(c)}
                      aria-label={`Cobrar a ${c.nombre}`}
                    >
                      Cobrar
                    </Boton>
                  </span>
                )}
              </li>
            ))}
          </ul>
        </section>
      </div>

      <section
        className={`${estilos.tarjeta} ${estilos.ultimos}`}
        aria-labelledby="titulo-ultimos"
      >
        <div className={estilos.cabeceraTarjeta}>
          <h2 id="titulo-ultimos" className={estilos.tituloTarjeta}>
            <ReceiptText
              size={24}
              aria-hidden
              className={estilos.iconoTitulo}
            />
            Últimos cobros
          </h2>
          <Link to="/panel/historial" className={estilos.verTodos}>
            Buscar más en Historial <ArrowRight size={18} aria-hidden />
          </Link>
        </div>
        {ultimos.isPending && <Cargando />}
        {ultimos.isError && (
          <MensajeError
            error={ultimos.error}
            reintentar={() => ultimos.refetch()}
          />
        )}
        {ultimos.data?.resultados.length === 0 && (
          <p className={estilos.vacio}>Todavía no hay cobros.</p>
        )}
        {ultimos.data && ultimos.data.resultados.length > 0 && (
          <ul className={estilos.cobros}>
            {ultimos.data.resultados.map((pago) => (
              <li
                key={pago.id}
                className={`${estilos.cobro} ${pago.estado === 'ANULADA' ? estilos.anulado : ''}`}
              >
                <span className={estilos.cuando}>
                  {cuandoFue(pago.creadoEn)}
                </span>
                <span className={estilos.detalleCobro}>
                  <strong>{pago.cliente.nombre}</strong>
                  <span>
                    {NOMBRE_MEDIO[pago.medio]} · cobró {pago.cobradoPor.nombre}
                  </span>
                </span>
                {pago.estado === 'ANULADA' && (
                  <Insignia variante="error">Anulado</Insignia>
                )}
                <span className={estilos.montoCobro}>{pesos(pago.monto)}</span>
              </li>
            ))}
          </ul>
        )}
      </section>

      {avisarA && (
        <VentanaAvisoDeuda
          cliente={avisarA}
          alCerrar={() => setAvisarA(null)}
        />
      )}
    </>
  );
}
