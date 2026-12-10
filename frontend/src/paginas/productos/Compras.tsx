import { useState } from 'react';
import { Link } from 'react-router';
import { useQuery } from '@tanstack/react-query';
import { ChevronRight, PackagePlus } from 'lucide-react';
import { api } from '../../api/api';
import type { Codigo, EstadoOperacion } from '../../api/tipos';
import { Boton, clasesBoton } from '../../componentes/Boton';
import { Campo } from '../../componentes/Campo';
import { Cargando } from '../../componentes/Cargando';
import { Desplegable } from '../../componentes/Desplegable';
import { Insignia } from '../../componentes/Insignia';
import { MensajeError } from '../../componentes/MensajeError';
import { Paginador } from '../../componentes/Paginador';
import { useComercio } from '../../sesion/comercio-actual';
import { fechaDeDia, hoyIso, pesos } from '../../utiles/formato';
import { DetalleCompra } from './DetalleCompra';
import { EncabezadoProductos } from './PestanasProductos';
import historial from '../historial/Historial.module.css';
import estilos from './Compras.module.css';

const POR_PAGINA = 20;
/** En el filtro: todos los proveedores, o las compras sin proveedor. */
const TODOS = 'todos';

interface Filtros {
  desde: string;
  hasta: string;
  proveedor: string;
  estado: 'TODOS' | EstadoOperacion;
}

const SIN_FILTROS: Filtros = {
  desde: '',
  hasta: '',
  proveedor: TODOS,
  estado: 'TODOS',
};

/**
 * Las compras de mercadería: qué entró, a quién se le compró y a cuánto.
 * Cada una sumó al stock; desde el detalle se puede anular (por si se
 * cargó mal).
 */
export function Compras() {
  const { comercio } = useComercio();
  const [filtros, setFiltros] = useState<Filtros>(SIN_FILTROS);
  const [pagina, setPagina] = useState(1);
  const [abierta, setAbierta] = useState<Codigo | null>(null);

  const proveedores = useQuery({
    queryKey: ['proveedores', comercio.id, { incluirInactivos: true }],
    queryFn: () =>
      api.proveedores.listar(comercio.id, { incluirInactivos: true }),
  });

  const filtro = {
    desde: filtros.desde || undefined,
    hasta: filtros.hasta || undefined,
    proveedorId: filtros.proveedor === TODOS ? undefined : filtros.proveedor,
    estado: filtros.estado === 'TODOS' ? undefined : filtros.estado,
    pagina,
    porPagina: POR_PAGINA,
  };
  const compras = useQuery({
    queryKey: ['compras', comercio.id, filtro],
    queryFn: () => api.compras.listar(comercio.id, filtro),
    placeholderData: (anterior) => anterior,
  });

  const filtrar = (cambios: Partial<Filtros>) => {
    setFiltros((f) => ({ ...f, ...cambios }));
    setPagina(1);
  };
  const hayFiltros =
    filtros.desde !== '' ||
    filtros.hasta !== '' ||
    filtros.proveedor !== TODOS ||
    filtros.estado !== 'TODOS';

  return (
    <>
      <EncabezadoProductos />

      <div className={estilos.acciones}>
        <Link
          to="/panel/productos/compras/nueva"
          className={clasesBoton('primario')}
        >
          <PackagePlus size={20} aria-hidden /> Cargar compra
        </Link>
        <p className={estilos.ayuda}>
          Cargá cada factura cuando llega la mercadería: suma al stock y
          actualiza lo que te cuesta cada producto.
        </p>
      </div>

      <section className={historial.filtros} aria-label="Filtros">
        <div className={historial.fechas}>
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
        <Desplegable
          etiqueta="Proveedor"
          valor={filtros.proveedor}
          alCambiar={(proveedor) => filtrar({ proveedor })}
          opciones={[
            [TODOS, 'Todos los proveedores'],
            ...(proveedores.data ?? []).map((p) => [p.id, p.nombre] as const),
          ]}
        />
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

      <section className={historial.resultados} aria-label="Compras">
        {compras.isPending && <Cargando />}
        {compras.isError && (
          <MensajeError
            error={compras.error}
            reintentar={() => compras.refetch()}
          />
        )}
        {compras.data?.total === 0 && (
          <p className={historial.vacio}>
            {hayFiltros
              ? 'No hay compras con esos filtros.'
              : 'Todavía no cargaste compras.'}
          </p>
        )}
        <ul className={historial.lista}>
          {compras.data?.resultados.map((c) => (
            <li key={c.id}>
              <button
                type="button"
                className={`${historial.fila} ${c.estado === 'ANULADA' ? historial.anulada : ''}`}
                onClick={() => setAbierta(c.id)}
              >
                <span className={historial.cuando}>
                  {fechaDeDia(c.fecha)}
                  <small>Compra #{c.numero}</small>
                </span>
                <span className={historial.detalle}>
                  <strong>{c.descripcion}</strong>
                  <span>
                    {c.proveedor?.nombre ?? 'Sin proveedor'}
                    {c.numeroFactura ? ` · factura ${c.numeroFactura}` : ''} ·
                    cargó {c.cargadaPor.nombre}
                  </span>
                </span>
                <span className={historial.insignias}>
                  {c.estado === 'ANULADA' && (
                    <Insignia variante="error">Anulada</Insignia>
                  )}
                </span>
                <span className={historial.importe}>{pesos(c.total)}</span>
                <ChevronRight
                  size={18}
                  aria-hidden
                  className={historial.flecha}
                />
              </button>
            </li>
          ))}
        </ul>
        {compras.data && (
          <Paginador
            pagina={compras.data.pagina}
            totalPaginas={compras.data.totalPaginas}
            total={compras.data.total}
            alCambiar={setPagina}
          />
        )}
      </section>

      {abierta !== null && (
        <DetalleCompra compraId={abierta} alCerrar={() => setAbierta(null)} />
      )}
    </>
  );
}
