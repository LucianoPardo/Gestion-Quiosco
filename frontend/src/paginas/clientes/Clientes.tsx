import { useMemo, useState } from 'react';
import { NavLink, Outlet, useNavigate, useParams } from 'react-router';
import { useQuery } from '@tanstack/react-query';
import { ChevronRight, MousePointerClick, UserPlus, Users } from 'lucide-react';
import { api } from '../../api/api';
import { Avatar } from '../../componentes/Avatar';
import { Boton } from '../../componentes/Boton';
import { Buscador } from '../../componentes/Buscador';
import { Cargando } from '../../componentes/Cargando';
import { Desplegable } from '../../componentes/Desplegable';
import { Insignia } from '../../componentes/Insignia';
import { MensajeError } from '../../componentes/MensajeError';
import { Encabezado } from '../../diseno/Encabezado';
import { useComercio } from '../../sesion/comercio-actual';
import { pesos } from '../../utiles/formato';
import {
  filtrarClientes,
  OPCIONES_FILTRO,
  OPCIONES_SIN_FIADO,
  type FiltroClientes,
} from './filtro-clientes';
import { AgregarCliente } from './AgregarCliente';
import estilos from './Clientes.module.css';

/**
 * Clientes: la lista a la izquierda y la ficha del cliente elegido a la
 * derecha (la ficha es una ruta hija: /panel/clientes/:clienteRef). En el
 * celular se ve una cosa por vez.
 */
export function Clientes() {
  const { clienteRef } = useParams();
  return (
    <>
      <Encabezado
        icono={Users}
        titulo="Clientes"
        bajada="Gestioná la información de tus clientes"
      />
      <div
        className={`${estilos.columnas} ${clienteRef ? estilos.conFicha : ''}`}
      >
        <ListaClientes />
        <div className={estilos.columnaFicha}>
          <Outlet />
        </div>
      </div>
    </>
  );
}

function ListaClientes() {
  const { comercio, puede, usa } = useComercio();
  // Sin fiado no hay deudas que mostrar ni por las que filtrar.
  const conFiado = usa('usaFiado');
  const navegar = useNavigate();
  const [texto, setTexto] = useState('');
  const [filtro, setFiltro] = useState<FiltroClientes>('activos');
  const [creando, setCreando] = useState(false);

  const clientes = useQuery({
    queryKey: ['clientes', comercio.id, { incluirInactivos: true }],
    queryFn: () => api.clientes.listar(comercio.id, { incluirInactivos: true }),
  });
  const visibles = useMemo(
    () => filtrarClientes(clientes.data ?? [], filtro, texto),
    [clientes.data, filtro, texto],
  );

  return (
    <section
      className={`${estilos.tarjeta} ${estilos.columnaLista}`}
      aria-label="Lista de clientes"
    >
      <div className={estilos.barra}>
        <Buscador
          className={estilos.buscador}
          valor={texto}
          alCambiar={setTexto}
          etiqueta="Buscar cliente"
          placeholder="Buscar por nombre…"
        />
        <Desplegable
          etiqueta="Filtrar clientes"
          valor={filtro}
          alCambiar={setFiltro}
          opciones={conFiado ? OPCIONES_FILTRO : OPCIONES_SIN_FIADO}
        />
      </div>

      {clientes.isPending && <Cargando />}
      {clientes.isError && (
        <MensajeError
          error={clientes.error}
          reintentar={() => clientes.refetch()}
        />
      )}
      {clientes.data && visibles.length === 0 && (
        <p className={estilos.vacio}>
          {clientes.data.length === 0
            ? 'Todavía no cargaste clientes.'
            : 'No hay clientes con ese nombre o filtro.'}
        </p>
      )}

      <ul className={estilos.lista}>
        {visibles.map((c) => (
          <li key={c.id}>
            <NavLink
              to={`/panel/clientes/${c.id}`}
              className={({ isActive }) =>
                `${estilos.item} ${isActive ? estilos.itemElegido : ''}`
              }
            >
              <Avatar nombre={c.nombre} foto={c.foto} tamano={46} />
              <span className={estilos.datosItem}>
                <span className={estilos.nombreItem}>{c.nombre}</span>
                <Insignia variante={c.activo ? 'bien' : 'neutra'}>
                  {c.activo ? 'Activo' : 'Inactivo'}
                </Insignia>
              </span>
              {conFiado && (
                <span className={estilos.saldoItem}>
                  <strong>{pesos(c.saldo)}</strong>
                  <small>Saldo pendiente</small>
                </span>
              )}
              <ChevronRight size={20} aria-hidden className={estilos.flecha} />
            </NavLink>
          </li>
        ))}
      </ul>

      {puede('gestionarClientes') && (
        <Boton
          variante="suave"
          icono={UserPlus}
          className={estilos.agregar}
          onClick={() => setCreando(true)}
        >
          Agregar cliente
        </Boton>
      )}

      {creando && (
        <AgregarCliente
          alCerrar={() => setCreando(false)}
          alAgregar={(nuevo) => {
            setCreando(false);
            setFiltro('activos');
            setTexto('');
            navegar(`/panel/clientes/${nuevo.id}`);
          }}
        />
      )}
    </section>
  );
}

/** Lo que se ve a la derecha antes de elegir un cliente. */
export function SinClienteElegido() {
  return (
    <div className={`${estilos.tarjeta} ${estilos.sinElegir}`}>
      <MousePointerClick size={40} aria-hidden />
      <p>Elegí un cliente de la lista para ver su ficha.</p>
    </div>
  );
}
