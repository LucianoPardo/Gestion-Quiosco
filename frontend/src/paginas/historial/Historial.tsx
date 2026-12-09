import { useState } from 'react';
import { useSearchParams } from 'react-router';
import { useQuery } from '@tanstack/react-query';
import { ChevronLeft, ChevronRight, History } from 'lucide-react';
import { api } from '../../api/api';
import type {
  Cliente,
  Codigo,
  EstadoOperacion,
  MedioPago,
  Pago,
  TipoVenta,
} from '../../api/tipos';
import { Boton } from '../../componentes/Boton';
import { Campo } from '../../componentes/Campo';
import { Cargando } from '../../componentes/Cargando';
import { Desplegable } from '../../componentes/Desplegable';
import { Insignia } from '../../componentes/Insignia';
import { MensajeError } from '../../componentes/MensajeError';
import { SelectorCliente } from '../../componentes/SelectorCliente';
import { Encabezado } from '../../diseno/Encabezado';
import { useComercio } from '../../sesion/comercio-actual';
import { fechaYHora, hoyIso, NOMBRE_MEDIO, pesos } from '../../utiles/formato';
import { DetallePago } from './DetallePago';
import { DetalleVenta } from './DetalleVenta';
import { ResumenDelMes } from './ResumenDelMes';
import estilos from './Historial.module.css';

type Vista = 'ventas' | 'pagos' | 'mes';
const POR_PAGINA = 20;

interface Filtros {
  desde: string;
  hasta: string;
  cliente: Cliente | null;
  tipo: 'TODOS' | TipoVenta;
  medio: 'TODOS' | MedioPago;
  estado: 'TODOS' | EstadoOperacion;
}

const SIN_FILTROS: Filtros = {
  desde: '',
  hasta: '',
  cliente: null,
  tipo: 'TODOS',
  medio: 'TODOS',
  estado: 'TODOS',
};

/**
 * Historial: la sección para buscar ventas y pagos viejos (la pantalla
 * rápida es el Dashboard). Desde el detalle se anula o se corrige.
 */
export function Historial() {
  const [parametros, setParametros] = useSearchParams();
  const ver = parametros.get('ver');
  const vista: Vista = ver === 'pagos' || ver === 'mes' ? ver : 'ventas';
  const [filtros, setFiltros] = useState<Filtros>(SIN_FILTROS);
  const [pagina, setPagina] = useState(1);

  const cambiarVista = (nueva: Vista) => {
    setParametros(nueva === 'ventas' ? {} : { ver: nueva }, { replace: true });
    setPagina(1);
  };
  const filtrar = (cambios: Partial<Filtros>) => {
    setFiltros((f) => ({ ...f, ...cambios }));
    setPagina(1);
  };
  const hayFiltros =
    filtros.desde !== '' ||
    filtros.hasta !== '' ||
    filtros.cliente !== null ||
    filtros.tipo !== 'TODOS' ||
    filtros.medio !== 'TODOS' ||
    filtros.estado !== 'TODOS';

  return (
    <>
      <Encabezado
        icono={History}
        titulo="Historial"
        bajada="Buscá ventas y pagos anteriores"
      />

      <div className={estilos.pestanas} role="tablist" aria-label="Qué buscar">
        {(
          [
            ['ventas', 'Ventas'],
            ['pagos', 'Pagos'],
            ['mes', 'Resumen del mes'],
          ] as const
        ).map(([valor, texto]) => (
          <button
            key={valor}
            type="button"
            role="tab"
            aria-selected={vista === valor}
            className={`${estilos.pestana} ${vista === valor ? estilos.pestanaActiva : ''}`}
            onClick={() => cambiarVista(valor)}
          >
            {texto}
          </button>
        ))}
      </div>

      {vista === 'mes' && <ResumenDelMes />}

      {vista !== 'mes' && (
        <section className={estilos.filtros} aria-label="Filtros">
          <div className={estilos.fechas}>
            <Campo
              etiqueta="Desde"
              type="date"
              max={filtros.hasta || hoyIso()}
              value={filtros.desde}
              onChange={(e) => filtrar({ desde: e.target.value })}
            />
            <Campo
              etiqueta="Hasta"
              type="date"
              min={filtros.desde || undefined}
              max={hoyIso()}
              value={filtros.hasta}
              onChange={(e) => filtrar({ hasta: e.target.value })}
            />
          </div>
          <div className={estilos.cliente}>
            <SelectorCliente
              cliente={filtros.cliente}
              onElegir={(cliente) => filtrar({ cliente })}
              placeholder="Cliente (todos)"
              incluirInactivos
            />
          </div>
          {vista === 'ventas' ? (
            <Desplegable
              etiqueta="Contado o fiado"
              valor={filtros.tipo}
              alCambiar={(tipo) => filtrar({ tipo })}
              opciones={[
                ['TODOS', 'Contado y fiado'],
                ['CONTADO', 'Contado'],
                ['CREDITO', 'Fiado'],
              ]}
            />
          ) : (
            <Desplegable
              etiqueta="Medio de pago"
              valor={filtros.medio}
              alCambiar={(medio) => filtrar({ medio })}
              opciones={[
                ['TODOS', 'Todos los medios'],
                ...(Object.entries(NOMBRE_MEDIO) as Array<[MedioPago, string]>),
              ]}
            />
          )}
          <Desplegable
            etiqueta="Estado"
            valor={filtros.estado}
            alCambiar={(estado) => filtrar({ estado })}
            opciones={[
              ['TODOS', 'Activas y anuladas'],
              ['ACTIVA', 'Solo activas'],
              ['ANULADA', 'Solo anuladas'],
            ]}
          />
          {hayFiltros && (
            <Boton
              variante="fantasma"
              onClick={() => {
                setFiltros(SIN_FILTROS);
                setPagina(1);
              }}
            >
              Limpiar filtros
            </Boton>
          )}
        </section>
      )}

      {vista === 'ventas' && (
        <ResultadosVentas
          filtros={filtros}
          pagina={pagina}
          setPagina={setPagina}
        />
      )}
      {vista === 'pagos' && (
        <ResultadosPagos
          filtros={filtros}
          pagina={pagina}
          setPagina={setPagina}
        />
      )}
    </>
  );
}

interface PropsResultados {
  filtros: Filtros;
  pagina: number;
  setPagina: (pagina: number) => void;
}

/** Lo común a los dos listados, como lo espera la API. */
function filtroComun(filtros: Filtros, pagina: number) {
  return {
    desde: filtros.desde || undefined,
    hasta: filtros.hasta || undefined,
    clienteId: filtros.cliente?.id,
    estado: filtros.estado === 'TODOS' ? undefined : filtros.estado,
    pagina,
    porPagina: POR_PAGINA,
  };
}

function ResultadosVentas({ filtros, pagina, setPagina }: PropsResultados) {
  const { comercio } = useComercio();
  const [abierta, setAbierta] = useState<Codigo | null>(null);
  const filtro = {
    ...filtroComun(filtros, pagina),
    tipo: filtros.tipo === 'TODOS' ? undefined : filtros.tipo,
  };
  const ventas = useQuery({
    queryKey: ['ventas', comercio.id, 'historial', filtro],
    queryFn: () => api.ventas.listar(comercio.id, filtro),
    placeholderData: (anterior) => anterior,
  });

  return (
    <section className={estilos.resultados} aria-label="Ventas">
      {ventas.isPending && <Cargando />}
      {ventas.isError && (
        <MensajeError
          error={ventas.error}
          reintentar={() => ventas.refetch()}
        />
      )}
      {ventas.data?.total === 0 && (
        <p className={estilos.vacio}>No hay ventas con esos filtros.</p>
      )}
      <ul className={estilos.lista}>
        {ventas.data?.resultados.map((v) => (
          <li key={v.id}>
            <button
              type="button"
              className={`${estilos.fila} ${v.estado === 'ANULADA' ? estilos.anulada : ''}`}
              onClick={() => setAbierta(v.id)}
            >
              <span className={estilos.cuando}>
                {fechaYHora(v.creadoEn)}
                <small>#{v.numero}</small>
              </span>
              <span className={estilos.detalle}>
                <strong>{v.descripcion}</strong>
                <span>
                  {v.cliente?.nombre ?? 'Consumidor final'} · vendió{' '}
                  {v.vendidoPor.nombre}
                </span>
              </span>
              <span className={estilos.insignias}>
                {v.estado === 'ANULADA' ? (
                  <Insignia variante="error">Anulada</Insignia>
                ) : (
                  <Insignia
                    variante={v.tipo === 'CREDITO' ? 'atencion' : 'neutra'}
                  >
                    {v.tipo === 'CREDITO' ? 'Fiado' : 'Contado'}
                  </Insignia>
                )}
              </span>
              <span className={estilos.importe}>{pesos(v.total)}</span>
              <ChevronRight size={18} aria-hidden className={estilos.flecha} />
            </button>
          </li>
        ))}
      </ul>
      {ventas.data && (
        <Paginador
          pagina={ventas.data.pagina}
          totalPaginas={ventas.data.totalPaginas}
          total={ventas.data.total}
          alCambiar={setPagina}
        />
      )}
      {abierta !== null && (
        <DetalleVenta
          ventaId={abierta}
          alAbrir={setAbierta}
          alCerrar={() => setAbierta(null)}
        />
      )}
    </section>
  );
}

function ResultadosPagos({ filtros, pagina, setPagina }: PropsResultados) {
  const { comercio } = useComercio();
  const [abierto, setAbierto] = useState<Pago | null>(null);
  const filtro = {
    ...filtroComun(filtros, pagina),
    medio: filtros.medio === 'TODOS' ? undefined : filtros.medio,
  };
  const pagos = useQuery({
    queryKey: ['pagos', comercio.id, 'historial', filtro],
    queryFn: () => api.pagos.listar(comercio.id, filtro),
    placeholderData: (anterior) => anterior,
  });

  return (
    <section className={estilos.resultados} aria-label="Pagos">
      {pagos.isPending && <Cargando />}
      {pagos.isError && (
        <MensajeError error={pagos.error} reintentar={() => pagos.refetch()} />
      )}
      {pagos.data?.total === 0 && (
        <p className={estilos.vacio}>No hay pagos con esos filtros.</p>
      )}
      <ul className={estilos.lista}>
        {pagos.data?.resultados.map((p) => (
          <li key={p.id}>
            <button
              type="button"
              className={`${estilos.fila} ${p.estado === 'ANULADA' ? estilos.anulada : ''}`}
              onClick={() => setAbierto(p)}
            >
              <span className={estilos.cuando}>
                {fechaYHora(p.creadoEn)}
                <small>#{p.numero}</small>
              </span>
              <span className={estilos.detalle}>
                <strong>{p.cliente.nombre}</strong>
                <span>
                  {NOMBRE_MEDIO[p.medio]} · cobró {p.cobradoPor.nombre}
                  {p.nota ? ` · ${p.nota}` : ''}
                </span>
              </span>
              <span className={estilos.insignias}>
                {p.estado === 'ANULADA' && (
                  <Insignia variante="error">Anulado</Insignia>
                )}
              </span>
              <span className={`${estilos.importe} ${estilos.pago}`}>
                {pesos(p.monto)}
              </span>
              <ChevronRight size={18} aria-hidden className={estilos.flecha} />
            </button>
          </li>
        ))}
      </ul>
      {pagos.data && (
        <Paginador
          pagina={pagos.data.pagina}
          totalPaginas={pagos.data.totalPaginas}
          total={pagos.data.total}
          alCambiar={setPagina}
        />
      )}
      {abierto && (
        <DetallePago pago={abierto} alCerrar={() => setAbierto(null)} />
      )}
    </section>
  );
}

function Paginador({
  pagina,
  totalPaginas,
  total,
  alCambiar,
}: {
  pagina: number;
  totalPaginas: number;
  total: number;
  alCambiar: (pagina: number) => void;
}) {
  if (total === 0) return null;
  return (
    <nav className={estilos.paginador} aria-label="Páginas">
      <Boton
        variante="suave"
        tamano="chico"
        icono={ChevronLeft}
        disabled={pagina <= 1}
        onClick={() => alCambiar(pagina - 1)}
      >
        Anterior
      </Boton>
      <span>
        Página {pagina} de {Math.max(totalPaginas, 1)} · {total}{' '}
        {total === 1 ? 'resultado' : 'resultados'}
      </span>
      <Boton
        variante="suave"
        tamano="chico"
        iconoDerecha={ChevronRight}
        disabled={pagina >= totalPaginas}
        onClick={() => alCambiar(pagina + 1)}
      >
        Siguiente
      </Boton>
    </nav>
  );
}
