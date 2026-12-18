import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import {
  ChevronLeft,
  ChevronRight,
  Download,
  Hourglass,
  RefreshCw,
  ShoppingBasket,
} from 'lucide-react';
import { api } from '../../api/api';
import type {
  Inventario,
  InventarioDelMes,
  Medida,
  MetodoCosto,
  ProductoDelInventario,
} from '../../api/tipos';
import { clasesBoton } from '../../componentes/Boton';
import { Cargando } from '../../componentes/Cargando';
import { MensajeError } from '../../componentes/MensajeError';
import { useComercio } from '../../sesion/comercio-actual';
import { hoyIso, pesos } from '../../utiles/formato';
import {
  alcanzaPoco,
  cantidadConUnidad,
  detalleTanda,
  dias,
  MOTIVOS_DE_PERDIDA,
  parados,
  paraRotacion,
  textoAlcanza,
  textoParada,
  textoTanda,
} from '../../utiles/inventario';
import { mesAnterior, mesSiguiente, nombreDelMes } from '../../utiles/meses';
import {
  cantidadCorta,
  esPorPeso,
  textoCantidad,
  textoCantidades,
} from '../../utiles/medida';
import { EncabezadoProductos } from './PestanasProductos';
import resumen from '../historial/ResumenDelMes.module.css';
import estilos from './NumerosInventario.module.css';

const METODOS: Record<MetodoCosto, string> = {
  PEPS: 'PEPS',
  PROMEDIO: 'promedio ponderado',
};

/**
 * Productos → Números: lo que pidió el contador. Cuánta plata hay en
 * mercadería, cuánto se compró contra cuánto se vendió en el mes, cuánto
 * tarda en venderse cada cosa y qué está parado. Todo se puede bajar en
 * una planilla de Excel para pasársela.
 */
export function NumerosInventario() {
  const { comercio } = useComercio();
  const mesActual = hoyIso().slice(0, 7);
  const [mes, setMes] = useState(mesActual);
  const hoy = useQuery({
    queryKey: ['inventario', comercio.id],
    queryFn: () => api.inventario.obtener(comercio.id),
  });
  const delMes = useQuery({
    queryKey: ['inventario', comercio.id, 'mes', mes],
    queryFn: () => api.inventario.delMes(comercio.id, mes),
  });

  return (
    <>
      <EncabezadoProductos />
      <div className={estilos.pagina}>
        <section aria-labelledby="titulo-hoy" className={estilos.seccion}>
          <h2 id="titulo-hoy" className={estilos.titulo}>
            La mercadería de hoy
          </h2>
          {hoy.isPending && <Cargando />}
          {hoy.isError && (
            <MensajeError error={hoy.error} reintentar={() => hoy.refetch()} />
          )}
          {hoy.data && <Mercaderia inventario={hoy.data} />}
        </section>

        <section aria-labelledby="titulo-mes" className={estilos.seccion}>
          <div className={estilos.cabeceraMes}>
            <h2 id="titulo-mes" className={estilos.titulo}>
              Compras contra ventas
            </h2>
            <div className={resumen.cabecera}>
              <button
                type="button"
                className={resumen.flecha}
                onClick={() => setMes(mesAnterior(mes))}
                aria-label="Mes anterior"
              >
                <ChevronLeft size={22} />
              </button>
              <p className={resumen.mes} aria-live="polite">
                {nombreDelMes(mes)}
              </p>
              <button
                type="button"
                className={resumen.flecha}
                onClick={() => setMes(mesSiguiente(mes))}
                disabled={mes >= mesActual}
                aria-label="Mes siguiente"
              >
                <ChevronRight size={22} />
              </button>
            </div>
            <a
              className={`${clasesBoton('secundario')} ${estilos.descargar}`}
              href={api.inventario.urlPlanilla(comercio.id, mes)}
              download
            >
              <Download size={18} aria-hidden />
              Planilla para el contador
            </a>
          </div>
          <p className={estilos.bajada}>
            La planilla (Excel) trae todo: la mercadería de hoy y los números de{' '}
            {nombreDelMes(mes).toLowerCase()}.
          </p>
          {delMes.isPending && <Cargando />}
          {delMes.isError && (
            <MensajeError
              error={delMes.error}
              reintentar={() => delMes.refetch()}
            />
          )}
          {delMes.data && <ElMes datos={delMes.data} />}
        </section>

        {hoy.data && <Rotacion inventario={hoy.data} />}
        {hoy.data && <Parada inventario={hoy.data} />}
      </div>
    </>
  );
}

function Cifra({
  titulo,
  valor,
  detalle,
  extra,
}: {
  titulo: string;
  valor: string;
  detalle: string;
  extra?: string;
}) {
  return (
    <article className={resumen.cifra}>
      <h3 className={resumen.tituloCifra}>{titulo}</h3>
      <p className={resumen.valorCifra}>{valor}</p>
      <p className={resumen.detalleCifra}>{detalle}</p>
      {extra && <p className={resumen.detalleCifra}>{extra}</p>}
    </article>
  );
}

/** Cuánto vale lo que hay y cuánto de eso está parado. */
function Mercaderia({ inventario }: { inventario: Inventario }) {
  const otro: MetodoCosto = inventario.metodo === 'PEPS' ? 'PROMEDIO' : 'PEPS';
  const { parada } = inventario;
  return (
    <>
      <div className={estilos.cifrasHoy}>
        <Cifra
          titulo="Plata en mercadería"
          valor={pesos(inventario.valor)}
          detalle={`${textoCantidades(inventario)}, a su costo (${METODOS[inventario.metodo]})`}
          extra={`Con ${METODOS[otro]}: ${pesos(inventario.valorConOtroMetodo)}`}
        />
        <Cifra
          titulo="Mercadería parada"
          valor={pesos(parada.valor)}
          detalle={
            parada.productos === 0
              ? 'Nada: todo se movió en los últimos 30 días'
              : `${parada.productos} ${parada.productos === 1 ? 'producto' : 'productos'} sin ventas hace ${inventario.diasDeVentas} días o más`
          }
        />
      </div>
      {(inventario.sinContar > 0 || inventario.conValorParcial > 0) && (
        <ul className={estilos.avisos}>
          {inventario.sinContar > 0 && (
            <li>
              {inventario.sinContar === 1
                ? '1 producto está sin contar'
                : `${inventario.sinContar} productos están sin contar`}
              : no se sabe cuánto hay, así que no suman. Cargalos desde
              Productos → Stock.
            </li>
          )}
          {inventario.conValorParcial > 0 && (
            <li>
              {inventario.conValorParcial === 1
                ? '1 producto tiene'
                : `${inventario.conValorParcial} productos tienen`}{' '}
              mercadería sin costo: esa no suma.
            </li>
          )}
        </ul>
      )}
    </>
  );
}

/** Lo comprado contra lo vendido en el mes, la ganancia y las pérdidas. */
function ElMes({ datos }: { datos: InventarioDelMes }) {
  const { perdidas, sobrante } = datos;
  return (
    <>
      <div className={estilos.cifrasMes}>
        <Cifra
          titulo="Compraste"
          valor={pesos(datos.compras.total)}
          detalle={`${datos.compras.cantidad} ${datos.compras.cantidad === 1 ? 'compra' : 'compras'}`}
        />
        <Cifra
          titulo="Vendiste"
          valor={pesos(datos.ventas.total)}
          detalle={`${datos.ventas.cantidad} ${datos.ventas.cantidad === 1 ? 'venta' : 'ventas'}`}
        />
        <Cifra
          titulo="Ganancia"
          valor={pesos(datos.ganancia)}
          detalle={`Lo vendido te costó ${pesos(datos.costoDeLoVendido)}`}
          extra={
            datos.renglonesSinCosto > 0
              ? `Sin contar ${datos.renglonesSinCosto} ${datos.renglonesSinCosto === 1 ? 'renglón' : 'renglones'} sin costo`
              : undefined
          }
        />
        <Cifra
          titulo="Pérdidas"
          valor={pesos(perdidas.total)}
          detalle={
            perdidas.porMotivo.length === 0
              ? 'Nada se rompió, venció ni faltó'
              : perdidas.porMotivo
                  .map(
                    (p) =>
                      `${MOTIVOS_DE_PERDIDA[p.motivo]}: ${textoCantidades(p)}`,
                  )
                  .join(' · ')
          }
          extra={
            sobrante.unidades + sobrante.gramos > 0
              ? `Al contar aparecieron ${textoCantidades(sobrante)} (${pesos(sobrante.importe)})`
              : undefined
          }
        />
      </div>

      {datos.productos.length === 0 ? (
        <p className={estilos.vacio}>
          Este mes no se compró, vendió ni perdió ningún producto.
        </p>
      ) : (
        <details className={estilos.desplegable}>
          <summary>Producto por producto ({datos.productos.length})</summary>
          <div className={estilos.marco}>
            <table className={estilos.tabla}>
              <caption className={estilos.oculto}>
                Producto por producto: lo comprado, lo vendido, la ganancia y lo
                perdido en {nombreDelMes(datos.mes).toLowerCase()}
              </caption>
              <thead>
                <tr>
                  <th scope="col">Producto</th>
                  <th scope="col" className={estilos.numero}>
                    Compraste
                  </th>
                  <th scope="col" className={estilos.numero}>
                    Vendiste
                  </th>
                  <th scope="col" className={estilos.numero}>
                    Ganancia
                  </th>
                  <th scope="col" className={estilos.numero}>
                    Se perdió
                  </th>
                </tr>
              </thead>
              <tbody>
                {datos.productos.map((p) => (
                  // Puede venir dos veces: por unidad y por peso.
                  <tr key={`${p.id}-${esPorPeso(p.medida)}`}>
                    <th scope="row" className={estilos.producto}>
                      {p.nombre}
                    </th>
                    <td className={estilos.numero} data-etiqueta="Compraste">
                      <Cantidad
                        cantidad={p.compradas}
                        medida={p.medida}
                        importe={p.comprado}
                      />
                    </td>
                    <td className={estilos.numero} data-etiqueta="Vendiste">
                      <Cantidad
                        cantidad={p.vendidas}
                        medida={p.medida}
                        importe={p.vendido}
                      />
                    </td>
                    <td className={estilos.numero} data-etiqueta="Ganancia">
                      <div>
                        {p.vendidas === 0 ? '—' : pesos(p.ganancia)}
                        {p.sinCosto && (
                          <small className={estilos.nota}>
                            sin contar ventas sin costo
                          </small>
                        )}
                      </div>
                    </td>
                    <td className={estilos.numero} data-etiqueta="Se perdió">
                      <Cantidad
                        cantidad={p.perdidas}
                        medida={p.medida}
                        importe={p.importePerdido}
                      />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </details>
      )}
    </>
  );
}

/** "12 u." o "1,5 kg" con el importe debajo, o una raya si no hubo nada. */
function Cantidad({
  cantidad,
  medida,
  importe,
}: {
  cantidad: number;
  medida: Medida;
  importe: string;
}) {
  if (cantidad === 0) return <>—</>;
  return (
    <div>
      {cantidadConUnidad(cantidad, medida)}
      <small className={estilos.nota}>{pesos(importe)}</small>
    </div>
  );
}

/** Cuánto se vende cada producto y para cuánto alcanza lo que hay. */
function Rotacion({ inventario }: { inventario: Inventario }) {
  const productos = paraRotacion(inventario.productos);
  return (
    <section aria-labelledby="titulo-rotacion" className={estilos.seccion}>
      <h2 id="titulo-rotacion" className={estilos.titulo}>
        <RefreshCw size={22} aria-hidden /> Cuánto rota cada producto
      </h2>
      <p className={estilos.bajada}>
        Lo vendido en los últimos {inventario.diasDeVentas} días, para cuánto te
        alcanza lo que hay a ese ritmo, y cuánto tardaron en venderse las
        últimas tandas que se terminaron.
      </p>
      {productos.length === 0 ? (
        <p className={estilos.vacio}>
          Todavía no hay productos con el stock contado.
        </p>
      ) : (
        <div className={estilos.marco}>
          <table className={estilos.tabla}>
            <caption className={estilos.oculto}>
              Rotación de cada producto
            </caption>
            <thead>
              <tr>
                <th scope="col">Producto</th>
                <th scope="col" className={estilos.numero}>
                  Hay
                </th>
                <th scope="col" className={estilos.numero}>
                  Vendido ({inventario.diasDeVentas} días)
                </th>
                <th scope="col">Te alcanza para</th>
                <th scope="col">Últimas tandas</th>
              </tr>
            </thead>
            <tbody>
              {productos.map((p) => (
                <tr key={p.id}>
                  <th scope="row" className={estilos.producto}>
                    {p.nombre}
                  </th>
                  <td
                    className={`${estilos.numero} ${(p.stock ?? 0) < 0 ? estilos.negativo : ''}`}
                    data-etiqueta="Hay"
                  >
                    {cantidadCorta(p.stock ?? 0, p.medida)}
                  </td>
                  <td className={estilos.numero} data-etiqueta="Vendido">
                    {p.vendidas === 0
                      ? '0'
                      : cantidadCorta(p.vendidas, p.medida)}
                  </td>
                  <td data-etiqueta="Te alcanza para">
                    <span className={alcanzaPoco(p) ? estilos.poco : undefined}>
                      {textoAlcanza(p)}
                    </span>
                  </td>
                  <td data-etiqueta="Últimas tandas">
                    <Tandas producto={p} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {inventario.sinContar > 0 && (
        <p className={estilos.nota}>
          {inventario.sinContar === 1
            ? 'No aparece 1 producto sin contar.'
            : `No aparecen ${inventario.sinContar} productos sin contar.`}
        </p>
      )}
    </section>
  );
}

function Tandas({ producto }: { producto: ProductoDelInventario }) {
  if (producto.tandasTerminadas.length === 0) {
    return <span className={estilos.apagado}>Ninguna terminada</span>;
  }
  return (
    <ul className={estilos.tandas}>
      {producto.tandasTerminadas.map((tanda) => (
        <li key={`${tanda.entro}-${tanda.termino}-${tanda.unidades}`}>
          {textoTanda(tanda, producto.medida)}
          <small className={estilos.nota}>{detalleTanda(tanda)}</small>
        </li>
      ))}
    </ul>
  );
}

/** Lo que tiene stock y no se vende: plata quieta. */
function Parada({ inventario }: { inventario: Inventario }) {
  const productos = parados(inventario.productos);
  return (
    <section aria-labelledby="titulo-parada" className={estilos.seccion}>
      <h2 id="titulo-parada" className={estilos.titulo}>
        <Hourglass size={22} aria-hidden /> Mercadería parada
      </h2>
      <p className={estilos.bajada}>
        Tiene stock y no se vendió en {inventario.diasDeVentas} días o más: es
        plata quieta. ¿Conviene seguir trayéndola?
      </p>
      {productos.length === 0 ? (
        <p className={estilos.vacio}>
          <ShoppingBasket size={18} aria-hidden /> No hay mercadería parada:
          todo lo que tenés se movió en los últimos {inventario.diasDeVentas}{' '}
          días.
        </p>
      ) : (
        <ul className={estilos.parados}>
          {productos.map((p) => (
            <li key={p.id}>
              <span className={estilos.nombreParado}>{p.nombre}</span>
              <span className={estilos.datoParado}>
                {textoCantidad(p.stock ?? 0, p.medida)} ·{' '}
                {p.diasSinVender === null
                  ? ''
                  : `quieta hace ${dias(p.diasSinVender)}`}
                <small className={estilos.nota}>{textoParada(p)}</small>
              </span>
              <span className={estilos.importeParado}>{pesos(p.valor)}</span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
