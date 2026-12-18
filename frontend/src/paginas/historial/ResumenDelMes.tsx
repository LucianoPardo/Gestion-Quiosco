import { useState, type CSSProperties } from 'react';
import { Link } from 'react-router';
import { useQuery } from '@tanstack/react-query';
import { ChevronLeft, ChevronRight, Crown, Package } from 'lucide-react';
import { api } from '../../api/api';
import type { ResumenDelMes as Resumen, VentasDelDia } from '../../api/tipos';
import { Cargando } from '../../componentes/Cargando';
import { MensajeError } from '../../componentes/MensajeError';
import { useComercio } from '../../sesion/comercio-actual';
import { aCentavos, fechaCorta, hoyIso, pesos } from '../../utiles/formato';
import { textoCantidad } from '../../utiles/medida';
import {
  mesAnterior,
  mesSiguiente,
  nombreDelMes,
  topeRedondo,
} from '../../utiles/meses';
import estilos from './ResumenDelMes.module.css';

/**
 * Resumen de un mes: lo vendido, lo cobrado y la ganancia, las ventas de
 * cada día en un gráfico de barras, y lo más vendido y los que más
 * compraron. Se pasa de mes con las flechas.
 */
export function ResumenDelMes() {
  const { comercio } = useComercio();
  const mesActual = hoyIso().slice(0, 7);
  const [mes, setMes] = useState(mesActual);
  const resumen = useQuery({
    queryKey: ['resumen', comercio.id, 'mes', mes],
    queryFn: () => api.resumenDelMes(comercio.id, mes),
  });

  return (
    <section className={estilos.resumen} aria-labelledby="titulo-mes">
      <div className={estilos.cabecera}>
        <button
          type="button"
          className={estilos.flecha}
          onClick={() => setMes(mesAnterior(mes))}
          aria-label="Mes anterior"
        >
          <ChevronLeft size={22} />
        </button>
        <h2 id="titulo-mes" className={estilos.mes}>
          {nombreDelMes(mes)}
        </h2>
        <button
          type="button"
          className={estilos.flecha}
          onClick={() => setMes(mesSiguiente(mes))}
          disabled={mes >= mesActual}
          aria-label="Mes siguiente"
        >
          <ChevronRight size={22} />
        </button>
      </div>

      {resumen.isPending && <Cargando />}
      {resumen.isError && (
        <MensajeError
          error={resumen.error}
          reintentar={() => resumen.refetch()}
        />
      )}
      {resumen.data && <Contenido resumen={resumen.data} />}
    </section>
  );
}

function Contenido({ resumen }: { resumen: Resumen }) {
  const { usa } = useComercio();
  const sinCosto = resumen.ganancia.renglonesSinCosto;
  // Lo fiado y lo cobrado, si el comercio fía o si ese mes hubo (los
  // datos de antes de apagarlo no se esconden). La ganancia, si usa costos.
  const verFiado =
    usa('usaFiado') ||
    aCentavos(resumen.fiado) > 0 ||
    aCentavos(resumen.cobrado) > 0;
  const verGanancia = usa('usaCosto');
  const ventas = `${resumen.cantidadVentas} ${resumen.cantidadVentas === 1 ? 'venta' : 'ventas'}`;
  return (
    <>
      <div
        className={estilos.cifras}
        style={
          {
            '--columnas': 1 + Number(verFiado) + Number(verGanancia),
          } as CSSProperties
        }
      >
        <Cifra
          titulo="Vendido"
          valor={pesos(resumen.vendido)}
          detalle={
            verFiado ? `${ventas} · ${pesos(resumen.fiado)} fiado` : ventas
          }
        />
        {verFiado && (
          <Cifra
            titulo="Cobrado"
            valor={pesos(resumen.cobrado)}
            detalle={`${resumen.cantidadCobros} ${resumen.cantidadCobros === 1 ? 'cobro' : 'cobros'}`}
          />
        )}
        {verGanancia && (
          <Cifra
            titulo="Ganancia"
            valor={pesos(resumen.ganancia.total)}
            detalle={
              sinCosto === 0
                ? 'Precio de venta − costo'
                : `Sin contar ${sinCosto} ${sinCosto === 1 ? 'renglón' : 'renglones'} sin costo`
            }
          />
        )}
      </div>

      <GraficoPorDia dias={resumen.porDia} conFiado={verFiado} />

      <div className={estilos.rankings}>
        <article className={estilos.ranking}>
          <h3 className={estilos.tituloRanking}>
            <Package size={20} aria-hidden /> Lo más vendido
          </h3>
          {resumen.productos.length === 0 ? (
            <p className={estilos.vacio}>
              Todavía no se vendió ningún producto.
            </p>
          ) : (
            <ol className={estilos.lista}>
              {resumen.productos.map((p) => (
                // Puede salir dos veces: por unidad y por peso.
                <li key={`${p.nombre}-${p.medida}`}>
                  <span className={estilos.nombre}>{p.nombre}</span>
                  <span className={estilos.dato}>
                    {textoCantidad(p.cantidad, p.medida)}
                  </span>
                  <span className={estilos.importe}>{pesos(p.importe)}</span>
                </li>
              ))}
            </ol>
          )}
        </article>
        <article className={estilos.ranking}>
          <h3 className={estilos.tituloRanking}>
            <Crown size={20} aria-hidden /> Los que más compraron
          </h3>
          {resumen.clientes.length === 0 ? (
            <p className={estilos.vacio}>
              Todavía no le vendiste a ningún cliente anotado.
            </p>
          ) : (
            <ol className={estilos.lista}>
              {resumen.clientes.map((c) => (
                <li key={c.id}>
                  <Link
                    to={`/panel/clientes/${c.id}`}
                    className={estilos.nombre}
                  >
                    {c.nombre}
                  </Link>
                  <span className={estilos.dato}>
                    {c.compras} {c.compras === 1 ? 'compra' : 'compras'}
                  </span>
                  <span className={estilos.importe}>{pesos(c.importe)}</span>
                </li>
              ))}
            </ol>
          )}
        </article>
      </div>
    </>
  );
}

function Cifra({
  titulo,
  valor,
  detalle,
}: {
  titulo: string;
  valor: string;
  detalle: string;
}) {
  return (
    <article className={estilos.cifra}>
      <h3 className={estilos.tituloCifra}>{titulo}</h3>
      <p className={estilos.valorCifra}>{valor}</p>
      <p className={estilos.detalleCifra}>{detalle}</p>
    </article>
  );
}

/** "Jue. 03/12/2026" para un día "2026-12-03". */
function nombreDelDia(dia: string): string {
  return fechaCorta(new Date(`${dia}T12:00:00-03:00`));
}

/**
 * Ventas de cada día, en barras. Una sola serie (el título la nombra, no
 * hace falta leyenda). Al pasar el mouse o tocar una barra, el detalle del
 * día aparece arriba; el día de más ventas lleva su importe escrito. Debajo,
 * la misma información como tabla.
 */
function GraficoPorDia({
  dias,
  conFiado,
}: {
  dias: VentasDelDia[];
  /** Si se separa lo de contado y lo fiado. */
  conFiado: boolean;
}) {
  const [elegido, setElegido] = useState<number | null>(null);
  const totales = dias.map((d) => Number(d.total));
  const maximo = Math.max(0, ...totales);
  const tope = topeRedondo(maximo);
  const mejorDia = maximo > 0 ? totales.indexOf(maximo) : -1;
  const conVentas = dias.filter((d) => d.cantidad > 0);

  if (dias.length === 0) {
    return <p className={estilos.vacio}>Este mes todavía no empezó.</p>;
  }

  const detalle = elegido !== null ? dias[elegido] : null;

  return (
    <article className={estilos.grafico}>
      <div className={estilos.cabeceraGrafico}>
        <h3 className={estilos.tituloRanking}>Ventas de cada día</h3>
        <p className={estilos.detalleDia} aria-live="polite">
          {detalle
            ? `${nombreDelDia(detalle.dia)}: ${pesos(detalle.total)} en ${detalle.cantidad} ${detalle.cantidad === 1 ? 'venta' : 'ventas'}${conFiado ? ` (${pesos(detalle.contado)} contado, ${pesos(detalle.fiado)} fiado)` : ''}`
            : 'Pasá el mouse o tocá una barra para ver el día.'}
        </p>
      </div>

      <div className={estilos.area}>
        {/* Eje: tres líneas suaves con su importe. */}
        <div className={estilos.eje} aria-hidden>
          {[tope, tope / 2, 0].map((valor) => (
            <div key={valor} className={estilos.lineaEje}>
              <span>{pesos(valor)}</span>
            </div>
          ))}
        </div>
        <div className={estilos.barras} onMouseLeave={() => setElegido(null)}>
          {dias.map((d, i) => {
            const alto = (Number(d.total) / tope) * 100;
            return (
              <button
                key={d.dia}
                type="button"
                className={`${estilos.columna} ${elegido === i ? estilos.columnaElegida : ''}`}
                onMouseEnter={() => setElegido(i)}
                onFocus={() => setElegido(i)}
                onClick={() => setElegido(i)}
                aria-label={`${nombreDelDia(d.dia)}: ${pesos(d.total)}`}
              >
                {i === mejorDia && (
                  <span
                    className={estilos.etiquetaMejor}
                    style={{ bottom: `${alto}%` }}
                  >
                    {pesos(d.total)}
                  </span>
                )}
                <span
                  className={estilos.barra}
                  style={{ height: `${alto}%` }}
                />
              </button>
            );
          })}
        </div>
      </div>
      {/* Números de día, solo algunos para que no se encimen. */}
      <div className={estilos.dias} aria-hidden>
        {dias.map((d, i) => {
          const numero = Number(d.dia.slice(8, 10));
          const mostrar =
            numero === 1 || numero % 5 === 0 || i === dias.length - 1;
          return <span key={d.dia}>{mostrar ? numero : ''}</span>;
        })}
      </div>

      <details className={estilos.tabla}>
        <summary>Ver como tabla</summary>
        {conVentas.length === 0 ? (
          <p className={estilos.vacio}>No hubo ventas este mes.</p>
        ) : (
          <table>
            <thead>
              <tr>
                <th scope="col">Día</th>
                <th scope="col">Ventas</th>
                {conFiado && <th scope="col">Contado</th>}
                {conFiado && <th scope="col">Fiado</th>}
                <th scope="col">Total</th>
              </tr>
            </thead>
            <tbody>
              {conVentas.map((d) => (
                <tr key={d.dia}>
                  <td>{nombreDelDia(d.dia)}</td>
                  <td>{d.cantidad}</td>
                  {conFiado && <td>{pesos(d.contado)}</td>}
                  {conFiado && <td>{pesos(d.fiado)}</td>}
                  <td>{pesos(d.total)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </details>
    </article>
  );
}
