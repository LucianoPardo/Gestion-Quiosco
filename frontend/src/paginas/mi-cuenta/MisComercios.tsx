import { useState } from 'react';
import { Link } from 'react-router';
import { useQuery } from '@tanstack/react-query';
import { ChevronRight, ShoppingBasket, Store, TicketCheck } from 'lucide-react';
import { api } from '../../api/api';
import { Boton } from '../../componentes/Boton';
import { Cargando } from '../../componentes/Cargando';
import { MensajeError } from '../../componentes/MensajeError';
import { usePerfil } from '../../sesion/sesion';
import { aCentavos, pesos, primerNombre } from '../../utiles/formato';
import { SumarComercio } from './SumarComercio';
import { TuCodigo } from './TuCodigo';
import estilos from './MiCuenta.module.css';

/**
 * Inicio del cliente: los comercios donde compra, con cuánto debe en cada
 * uno, y cómo lo agrega otro comercio. Lo principal es mostrar su código
 * a quien lo atiende; si el comercio le dio un código a él, lo carga
 * abajo.
 *
 * Quien recién crea su cuenta ve primero su código, ya generado: es lo
 * único que tiene que hacer para empezar.
 */
export function MisComercios() {
  const { data: perfil } = usePerfil();
  const comercios = useQuery({
    queryKey: ['miCuenta', 'comercios'],
    queryFn: () => api.miCuenta.comercios(),
  });

  if (!perfil) return null;

  return (
    <div className={estilos.angosto}>
      <h1 className={estilos.saludo}>Hola, {primerNombre(perfil.nombre)}</h1>

      {comercios.isPending && <Cargando />}
      {comercios.isError && (
        <MensajeError
          error={comercios.error}
          reintentar={() => comercios.refetch()}
        />
      )}

      {comercios.data?.length === 0 && (
        <TuCodigo
          titulo="Mostrale este código a quien te atiende"
          explicacion="Así el comercio te agrega como cliente, y vas a ver acá lo que comprás y lo que debés."
          generarSolo
        />
      )}

      {comercios.data && comercios.data.length > 0 && (
        <section className={estilos.tarjeta} aria-labelledby="titulo-comercios">
          <h2 id="titulo-comercios" className={estilos.tituloTarjeta}>
            Tus comercios
          </h2>
          <ul className={estilos.comercios}>
            {comercios.data.map((c) => {
              const debe = aCentavos(c.saldo) > 0;
              return (
                <li key={c.comercio.id}>
                  <Link
                    to={`/mi-cuenta/comercios/${c.comercio.id}`}
                    className={estilos.comercio}
                  >
                    <span className={estilos.iconoComercio} aria-hidden>
                      <Store size={24} />
                    </span>
                    <span className={estilos.datosComercio}>
                      <span className={estilos.nombreComercio}>
                        {c.comercio.nombre}
                      </span>
                      {/* La deuda, solo donde el comercio fía. */}
                      {c.usaFiado && (
                        <>
                          <span className={debe ? estilos.debe : estilos.alDia}>
                            {debe ? `Debés ${pesos(c.saldo)}` : 'Estás al día'}
                          </span>
                          <span className={estilos.estadoFiado}>
                            {c.puedeFiar
                              ? 'Podés comprar fiado'
                              : (c.motivo ?? 'Comprás al contado')}
                          </span>
                        </>
                      )}
                      {c.recibePedidos && (
                        <span className={estilos.recibePedidos}>
                          <ShoppingBasket size={16} aria-hidden /> Podés hacer
                          pedidos
                        </span>
                      )}
                    </span>
                    <ChevronRight
                      size={22}
                      aria-hidden
                      className={estilos.flecha}
                    />
                  </Link>
                </li>
              );
            })}
          </ul>
        </section>
      )}
      {comercios.data && comercios.data.length > 0 && (
        <TuCodigo
          titulo="¿Comprás en otro comercio?"
          explicacion="Mostrale tu código a quien te atiende y te agrega como cliente."
        />
      )}

      {comercios.data && <CodigoQueTeDieron />}
    </div>
  );
}

/**
 * La otra forma: el comercio le dio un código a él (lo generó desde su
 * ficha) y lo carga acá. Va cerrado para no confundir con su propio código.
 */
function CodigoQueTeDieron() {
  const [abierto, setAbierto] = useState(false);
  return (
    <section
      className={`${estilos.tarjeta} ${estilos.tarjetaChica}`}
      aria-labelledby="titulo-codigo-que-te-dieron"
    >
      <h2 id="titulo-codigo-que-te-dieron" className={estilos.tituloChico}>
        ¿En el comercio te dieron un código a vos?
      </h2>
      {abierto ? (
        <SumarComercio
          alSumar={() => setAbierto(false)}
          alCancelar={() => setAbierto(false)}
        />
      ) : (
        <Boton
          variante="secundario"
          icono={TicketCheck}
          onClick={() => setAbierto(true)}
        >
          Cargar un código que me dieron
        </Boton>
      )}
    </section>
  );
}
