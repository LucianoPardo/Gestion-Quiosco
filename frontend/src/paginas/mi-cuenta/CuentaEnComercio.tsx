import { useState } from 'react';
import { Link, useParams } from 'react-router';
import { useQuery } from '@tanstack/react-query';
import { ArrowLeft, CircleCheck, TriangleAlert } from 'lucide-react';
import { api } from '../../api/api';
import { Cargando } from '../../componentes/Cargando';
import { FiltroFechas } from '../../componentes/FiltroFechas';
import { MensajeError } from '../../componentes/MensajeError';
import { usePerfil } from '../../sesion/sesion';
import { aCentavos, pesos } from '../../utiles/formato';
import { TablaLibreta } from '../clientes/TablaLibreta';
import { DetalleCompra } from './DetalleCompra';
import { TusPedidos } from './TusPedidos';
import { creditoParaCliente } from './textos-cliente';
import estilos from './MiCuenta.module.css';
import type { Codigo } from '../../api/tipos';

/**
 * La cuenta del cliente en un comercio: cuánto debe, si puede comprar
 * fiado (y hasta cuánto), sus pedidos y su libreta. No ve las notas
 * internas de los pagos ni quién lo atendió.
 */
export function CuentaEnComercio() {
  // En la dirección va el código al azar del comercio (el id que usa la
  // API; un número dejaría contar cuántos comercios hay). Tiene que ser
  // uno de los suyos.
  const { comercioRef } = useParams();
  const { data: perfil } = usePerfil();
  const suyo = perfil?.cuentasCliente.find((c) => c.comercioId === comercioRef);
  const id = suyo?.comercioId ?? '';
  const [fechas, setFechas] = useState({ desde: '', hasta: '' });
  const [compraAbierta, setCompraAbierta] = useState<Codigo | null>(null);
  const filtro = {
    desde: fechas.desde || undefined,
    hasta: fechas.hasta || undefined,
  };

  const cuenta = useQuery({
    queryKey: ['miCuenta', 'cuenta', id, filtro],
    queryFn: () => api.miCuenta.cuenta(id, filtro),
    enabled: id !== '',
    placeholderData: (anterior) => anterior,
  });
  const nombreComercio = suyo?.nombre;
  // Si el comercio no fía, no se le muestra la deuda ni el crédito. Sale
  // de la lista de sus comercios (la misma que el inicio).
  const comercios = useQuery({
    queryKey: ['miCuenta', 'comercios'],
    queryFn: () => api.miCuenta.comercios(),
  });
  const fia =
    comercios.data?.find((c) => c.comercio.id === id)?.usaFiado === true;

  if (!suyo) {
    return (
      <>
        <Volver />
        <MensajeError error="No tenés una cuenta en ese comercio" />
      </>
    );
  }

  const debe = cuenta.data ? aCentavos(cuenta.data.saldo) > 0 : false;
  const credito = cuenta.data ? creditoParaCliente(cuenta.data.credito) : null;

  return (
    <>
      <Volver />
      <h1 className={estilos.titulo}>{nombreComercio}</h1>

      {cuenta.isPending && <Cargando />}
      {cuenta.isError && (
        <MensajeError
          error={cuenta.error}
          reintentar={() => cuenta.refetch()}
        />
      )}

      {cuenta.data && credito && (
        <>
          {fia && (
            <div className={estilos.resumen}>
              <section
                className={`${estilos.saldo} ${debe ? '' : estilos.saldoAlDia}`}
                aria-label="Lo que debés"
              >
                <span>{debe ? 'Debés' : 'Estás al día'}</span>
                <strong>{pesos(cuenta.data.saldo)}</strong>
              </section>
              <section className={estilos.credito} aria-label="Tu crédito">
                <p
                  className={
                    credito.puedeFiar ? estilos.creditoBien : estilos.creditoMal
                  }
                >
                  {credito.puedeFiar ? (
                    <CircleCheck size={18} aria-hidden />
                  ) : (
                    <TriangleAlert size={18} aria-hidden />
                  )}
                  {credito.texto}
                </p>
                {credito.detalles.map((detalle) => (
                  <p key={detalle} className={estilos.detalleCredito}>
                    {detalle}
                  </p>
                ))}
              </section>
            </div>
          )}

          <TusPedidos comercioId={id} alAbrirCompra={setCompraAbierta} />

          <section className={estilos.libreta} aria-labelledby="titulo-libreta">
            <div className={estilos.cabeceraLibreta}>
              <h2 id="titulo-libreta" className={estilos.tituloLibreta}>
                Tus compras y pagos
              </h2>
              <FiltroFechas
                desde={fechas.desde}
                hasta={fechas.hasta}
                alCambiar={setFechas}
              />
            </div>
            <TablaLibreta
              cuenta={cuenta.data}
              filtrada={Boolean(fechas.desde || fechas.hasta)}
              alAbrirVenta={setCompraAbierta}
            />
          </section>
        </>
      )}

      {compraAbierta !== null && (
        <DetalleCompra
          comercioId={id}
          ventaId={compraAbierta}
          alCerrar={() => setCompraAbierta(null)}
        />
      )}
    </>
  );
}

function Volver() {
  return (
    <Link to="/mi-cuenta" className={estilos.volver}>
      <ArrowLeft size={18} aria-hidden /> Mis comercios
    </Link>
  );
}
