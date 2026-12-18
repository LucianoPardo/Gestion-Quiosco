import { useState } from 'react';
import { Link } from 'react-router';
import { useQuery } from '@tanstack/react-query';
import {
  ArrowDown,
  ArrowRight,
  ArrowUp,
  CalendarDays,
  CircleCheck,
  CircleDollarSign,
  ClipboardList,
  CreditCard,
  Lightbulb,
  Package,
  PackageOpen,
  ShoppingCart,
  Store,
  Users,
  Zap,
  type LucideIcon,
} from 'lucide-react';
import { api } from '../../api/api';
import type { MovimientoReciente, Resumen } from '../../api/tipos';
import { clasesBoton } from '../../componentes/Boton';
import { Cargando } from '../../componentes/Cargando';
import { Insignia } from '../../componentes/Insignia';
import { MensajeError } from '../../componentes/MensajeError';
import { Encabezado } from '../../diseno/Encabezado';
import { useComercio } from '../../sesion/comercio-actual';
import { usePerfil } from '../../sesion/sesion';
import {
  cuandoFue,
  fechaCorta,
  pesos,
  primerNombre,
  saludo,
} from '../../utiles/formato';
import { textoDePendientes } from '../../utiles/pedidos';
import { textoStock, VARIANTE_STOCK, estadoStock } from '../../utiles/stock';
import { useResumenPedidos } from '../pedidos/useResumenPedidos';
import { tipsPara } from './tips';
import estilos from './Dashboard.module.css';

/** Panel de gestión (Figma: "Panel de gestión"). */
export function Dashboard() {
  const { data: perfil } = usePerfil();
  const { comercio, puede, usa } = useComercio();
  // Lo apagado en Configuración no se muestra.
  const conFiado = usa('usaFiado');
  const resumen = useQuery({
    queryKey: ['resumen', comercio.id],
    queryFn: () => api.resumen(comercio.id),
    // Se actualiza solo cada minuto (por si vende otro empleado).
    refetchInterval: 60_000,
  });

  const nombre = perfil ? primerNombre(perfil.nombre) : '';

  return (
    <>
      <Encabezado
        titulo={`${saludo()}, ${nombre}!`}
        bajada="¿Qué necesitás hacer hoy?"
        derecha={<TarjetaComercio enLinea={!resumen.isError} />}
      />

      <AvisoPedidos />

      {resumen.isPending && <Cargando />}
      {resumen.isError && (
        <MensajeError
          error={resumen.error}
          reintentar={() => resumen.refetch()}
        />
      )}

      {resumen.data && (
        <section className={estilos.indicadores} aria-label="Números de hoy">
          <Indicador
            icono={ShoppingCart}
            titulo="Ventas de hoy"
            valor={pesos(resumen.data.ventasHoy.total)}
            cambio={porcentaje(resumen.data.ventasHoy.variacion, true)}
            color="durazno"
            extra={
              usa('usaCosto')
                ? textoGananciaHoy(resumen.data.gananciaHoy)
                : null
            }
          />
          {conFiado && (
            <>
              <Indicador
                icono={CircleDollarSign}
                titulo="Deuda pendiente"
                valor={pesos(resumen.data.deudaPendiente.total)}
                cambio={porcentaje(
                  resumen.data.deudaPendiente.variacion,
                  false,
                )}
                color="salvia"
              />
              <Indicador
                icono={Users}
                titulo="Clientes con deuda"
                valor={String(resumen.data.clientesConDeuda.cantidad)}
                cambio={diferencia(resumen.data.clientesConDeuda.diferencia)}
                color="durazno"
              />
              <Indicador
                icono={CircleCheck}
                titulo="Pagos recibidos hoy"
                valor={pesos(resumen.data.pagosHoy.total)}
                cambio={porcentaje(resumen.data.pagosHoy.variacion, true)}
                color="salvia"
              />
            </>
          )}
        </section>
      )}

      <div className={estilos.medio}>
        <section className={estilos.tarjeta} aria-labelledby="titulo-acciones">
          <h2 id="titulo-acciones" className={estilos.tituloTarjeta}>
            <Zap size={24} className={estilos.iconoTitulo} aria-hidden />
            Acciones rápidas
          </h2>
          <div className={estilos.acciones}>
            {puede('vender') && (
              <Link
                to="/panel/vender"
                className={`${estilos.accion} ${estilos.accionPrincipal}`}
              >
                <ShoppingCart size={26} aria-hidden />+ Registrar venta
              </Link>
            )}
            {conFiado && puede('cobrar') && (
              <Link to="/panel/pagos" className={estilos.accion}>
                <CreditCard size={26} aria-hidden />
                Registrar pago
              </Link>
            )}
            {(conFiado || usa('recibePedidos')) && (
              <Link to="/panel/clientes" className={estilos.accion}>
                <Users size={26} aria-hidden />
                Clientes
              </Link>
            )}
            <Link to="/panel/productos" className={estilos.accion}>
              <Package size={26} aria-hidden />
              Productos
            </Link>
          </div>
        </section>

        <section
          className={estilos.tarjeta}
          aria-labelledby="titulo-movimientos"
        >
          <div className={estilos.cabeceraTarjeta}>
            <h2 id="titulo-movimientos" className={estilos.tituloTarjeta}>
              <CalendarDays
                size={24}
                className={estilos.iconoTitulo}
                aria-hidden
              />
              Movimientos recientes
            </h2>
            <Link to="/panel/historial" className={estilos.verTodos}>
              Ver todos <ArrowRight size={16} aria-hidden />
            </Link>
          </div>
          {resumen.data &&
            (resumen.data.movimientosRecientes.length === 0 ? (
              <p className={estilos.vacio}>
                {conFiado
                  ? 'Todavía no hay ventas ni pagos.'
                  : 'Todavía no hay ventas.'}
              </p>
            ) : (
              <ul className={estilos.movimientos}>
                {resumen.data.movimientosRecientes.map((m) => (
                  <Movimiento key={`${m.tipo}-${m.id}`} movimiento={m} />
                ))}
              </ul>
            ))}
        </section>
      </div>

      {usa('usaStock') &&
        resumen.data &&
        resumen.data.paraReponer.total > 0 && (
          <ParaReponer {...resumen.data.paraReponer} />
        )}

      <TipDelDia />
    </>
  );
}

/**
 * "2 para preparar y 1 listo para retirar": lleva a los pedidos (en el
 * celular es la única entrada). Si el comercio no los recibe y no quedó
 * ninguno, no aparece.
 */
function AvisoPedidos() {
  const { data } = useResumenPedidos();
  if (!data) return null;
  const hay = data.pendientes + data.listos > 0;
  if (!hay && !data.recibePedidos) return null;
  return (
    <Link
      to="/panel/pedidos"
      className={`${estilos.pedidos} ${hay ? estilos.conPedidos : ''}`}
    >
      <ClipboardList size={26} aria-hidden />
      <span>
        <strong>Pedidos</strong> {textoDePendientes(data)}
      </span>
      <ArrowRight size={20} aria-hidden />
    </Link>
  );
}

/** "Quiosco Esperanza ● En línea | 📅 Lun. 24/11/2025" */
function TarjetaComercio({ enLinea }: { enLinea: boolean }) {
  const { comercio, comercios, elegir } = useComercio();
  return (
    <div className={estilos.tarjetaComercio}>
      <span className={estilos.iconoComercio} aria-hidden>
        <Store size={26} />
      </span>
      <div>
        {comercios.length > 1 ? (
          <select
            className={estilos.selectorComercio}
            value={comercio.id}
            onChange={(e) => elegir(e.target.value)}
            aria-label="Comercio"
          >
            {comercios.map((c) => (
              <option key={c.id} value={c.id}>
                {c.nombre}
              </option>
            ))}
          </select>
        ) : (
          <p className={estilos.nombreComercio}>{comercio.nombre}</p>
        )}
        <p className={enLinea ? estilos.enLinea : estilos.sinConexion}>
          {enLinea ? 'En línea' : 'Sin conexión'}
        </p>
      </div>
      <span className={estilos.separador} aria-hidden />
      <span className={estilos.fecha}>
        <CalendarDays size={20} aria-hidden />
        {fechaCorta(new Date())}
      </span>
    </div>
  );
}

interface Cambio {
  texto: string;
  direccion: 'sube' | 'baja' | 'igual';
  /** ¿Es una buena noticia? (más ventas sí; más deuda no). */
  bueno: boolean;
}

function porcentaje(
  variacion: number | null,
  subirEsBueno: boolean,
): Cambio | null {
  if (variacion === null) return null;
  const direccion = variacion > 0 ? 'sube' : variacion < 0 ? 'baja' : 'igual';
  return {
    texto: `${variacion > 0 ? '+' : ''}${variacion}%`,
    direccion,
    bueno: direccion === 'igual' || (direccion === 'sube') === subirEsBueno,
  };
}

function diferencia(valor: number): Cambio {
  const direccion = valor > 0 ? 'sube' : valor < 0 ? 'baja' : 'igual';
  return {
    texto: `${valor > 0 ? '+' : ''}${valor}`,
    direccion,
    // Que haya menos clientes debiendo es bueno.
    bueno: direccion !== 'sube',
  };
}

function Indicador({
  icono: Icono,
  titulo,
  valor,
  cambio,
  color,
  extra,
}: {
  icono: LucideIcon;
  titulo: string;
  valor: string;
  cambio: Cambio | null;
  color: 'durazno' | 'salvia';
  /** Un dato más, debajo de la comparación con ayer. */
  extra?: string | null;
}) {
  const Flecha = cambio?.direccion === 'baja' ? ArrowDown : ArrowUp;
  return (
    <article className={`${estilos.indicador} ${estilos[color]}`}>
      <span className={estilos.iconoIndicador} aria-hidden>
        <Icono size={28} />
      </span>
      <h3 className={estilos.tituloIndicador}>{titulo}</h3>
      <p className={estilos.valor}>{valor}</p>
      <p
        className={`${estilos.cambio} ${cambio && !cambio.bueno ? estilos.cambioMalo : ''}`}
        title="Comparado con ayer"
      >
        {cambio ? (
          <>
            {cambio.direccion !== 'igual' && <Flecha size={16} aria-hidden />}
            {cambio.texto} <span className={estilos.contraAyer}>vs. ayer</span>
          </>
        ) : (
          <span className={estilos.contraAyer}>Ayer no hubo movimientos</span>
        )}
      </p>
      {extra && <p className={estilos.extra}>{extra}</p>}
    </article>
  );
}

/**
 * "Ganancia: $4.200", y cuántos renglones no se pudieron contar por no
 * tener costo (así se sabe que la ganancia real es mayor).
 */
function textoGananciaHoy(ganancia: {
  total: string;
  renglonesSinCosto: number;
}): string {
  const sinCosto = ganancia.renglonesSinCosto;
  const aclaracion =
    sinCosto === 0
      ? ''
      : ` (sin contar ${sinCosto} ${sinCosto === 1 ? 'renglón' : 'renglones'} sin costo)`;
  return `Ganancia: ${pesos(ganancia.total)}${aclaracion}`;
}

function Movimiento({ movimiento: m }: { movimiento: MovimientoReciente }) {
  const esVenta = m.tipo === 'VENTA';
  const Icono = esVenta ? ShoppingCart : CreditCard;
  const quien = m.cliente ?? 'Cliente ocasional';
  const anulado = m.estado === 'ANULADA';
  return (
    <li className={`${estilos.movimiento} ${anulado ? estilos.anulado : ''}`}>
      <Icono size={20} className={estilos.iconoMovimiento} aria-hidden />
      <span className={estilos.detalleMovimiento}>
        {esVenta ? 'Venta' : 'Pago'} — {quien}
        {esVenta && m.modalidad === 'CREDITO' && (
          <span className={estilos.fiado}> (fiado)</span>
        )}
        {anulado && (
          <>
            {' '}
            <Insignia variante="error">
              {esVenta ? 'Anulada' : 'Anulado'}
            </Insignia>
          </>
        )}
      </span>
      <span className={estilos.importe}>{pesos(m.importe)}</span>
      <span className={estilos.cuando}>{cuandoFue(m.fecha)}</span>
    </li>
  );
}

/**
 * Los productos que se acabaron o llegaron a su mínimo, los más urgentes
 * primero. Solo aparece si hay alguno.
 */
function ParaReponer({ productos, total }: Resumen['paraReponer']) {
  const resto = total - productos.length;
  return (
    <section
      className={`${estilos.tarjeta} ${estilos.reponer}`}
      aria-labelledby="titulo-reponer"
    >
      <div className={estilos.cabeceraTarjeta}>
        <h2 id="titulo-reponer" className={estilos.tituloTarjeta}>
          <PackageOpen size={24} className={estilos.iconoTitulo} aria-hidden />
          Para reponer
        </h2>
        <Link to="/panel/productos?ver=reponer" className={estilos.verTodos}>
          {resto > 0 ? `Ver los ${total}` : 'Ver en productos'}{' '}
          <ArrowRight size={16} aria-hidden />
        </Link>
      </div>
      <ul className={estilos.listaReponer}>
        {productos.map((p) => (
          <li key={p.id} className={estilos.productoReponer}>
            <span className={estilos.nombreReponer}>{p.nombre}</span>
            <Insignia variante={VARIANTE_STOCK[estadoStock(p)]}>
              {textoStock(p)}
            </Insignia>
          </li>
        ))}
      </ul>
      {resto > 0 && (
        <p className={estilos.masReponer}>
          y {resto} {resto === 1 ? 'producto más' : 'productos más'}
        </p>
      )}
    </section>
  );
}

function TipDelDia() {
  const { usa } = useComercio();
  // Solo los consejos de lo que el comercio usa.
  const tips = tipsPara(usa);
  // Un tip distinto cada día; "Ver más consejos" pasa al siguiente.
  const diaDelAnio = Math.floor(Date.now() / 86_400_000);
  const [paso, setPaso] = useState(0);
  const indice = (diaDelAnio + paso) % tips.length;
  return (
    <aside className={estilos.tip}>
      <Lightbulb size={44} className={estilos.iconoTip} aria-hidden />
      <div className={estilos.textoTip}>
        <h2 className={estilos.tituloTip}>Tip del día:</h2>
        <p>{tips[indice]}</p>
      </div>
      <button
        type="button"
        className={clasesBoton('secundario', 'chico')}
        onClick={() => setPaso((p) => p + 1)}
      >
        Ver más consejos <ArrowRight size={16} aria-hidden />
      </button>
    </aside>
  );
}
