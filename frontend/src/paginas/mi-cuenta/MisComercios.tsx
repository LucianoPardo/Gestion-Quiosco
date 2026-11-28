import { useState } from 'react';
import { Link } from 'react-router';
import { useQuery } from '@tanstack/react-query';
import { ChevronRight, Plus, Store } from 'lucide-react';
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
 * uno, y las dos formas de sumar otro: cargar el código que le dio el
 * comercio, o mostrarle el suyo para que lo agreguen.
 */
export function MisComercios() {
  const { data: perfil } = usePerfil();
  const [sumandoOtro, setSumandoOtro] = useState(false);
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
        <section className={estilos.tarjeta}>
          <span className={estilos.iconoGrande} aria-hidden>
            <Store size={34} />
          </span>
          <h2 className={estilos.tituloTarjeta}>
            Todavía no sumaste ningún comercio
          </h2>
          <p className={estilos.explicacion}>
            Si el comercio donde comprás te dio un código, cargalo acá. Así vas
            a ver tus compras y lo que debés. Podés sumar todos los comercios
            que quieras.
          </p>
          <SumarComercio />
        </section>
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
                      <span className={debe ? estilos.debe : estilos.alDia}>
                        {debe ? `Debés ${pesos(c.saldo)}` : 'Estás al día'}
                      </span>
                      <span className={estilos.estadoFiado}>
                        {c.puedeFiar
                          ? 'Podés comprar fiado'
                          : (c.motivo ?? 'Comprás al contado')}
                      </span>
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
          {sumandoOtro ? (
            <SumarComercio
              alSumar={() => setSumandoOtro(false)}
              alCancelar={() => setSumandoOtro(false)}
            />
          ) : (
            <Boton
              variante="secundario"
              icono={Plus}
              onClick={() => setSumandoOtro(true)}
            >
              Sumar otro comercio
            </Boton>
          )}
        </section>
      )}

      <TuCodigo />
    </div>
  );
}
