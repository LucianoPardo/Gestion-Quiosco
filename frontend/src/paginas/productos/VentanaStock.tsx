import { useState, type FormEvent } from 'react';
import { useMutation, useQuery } from '@tanstack/react-query';
import { ChevronLeft, ChevronRight, Save } from 'lucide-react';
import { api } from '../../api/api';
import { ErrorApi } from '../../api/cliente-http';
import type {
  AjusteStock,
  CostosDeProducto,
  Medida,
  MovimientoStock,
  Producto,
  Tanda,
} from '../../api/tipos';
import { useAvisos } from '../../componentes/Avisos';
import { Boton } from '../../componentes/Boton';
import { Campo } from '../../componentes/Campo';
import { Cargando } from '../../componentes/Cargando';
import { Desplegable } from '../../componentes/Desplegable';
import { Insignia } from '../../componentes/Insignia';
import { MensajeError } from '../../componentes/MensajeError';
import { Modal } from '../../componentes/Modal';
import { useComercio } from '../../sesion/comercio-actual';
import { fechaYHora, pesos } from '../../utiles/formato';
import { cantidadCorta, esPorPeso, textoCosto } from '../../utiles/medida';
import {
  errorDeCantidad,
  estadoStock,
  leerCantidad,
  textoStock,
  VARIANTE_STOCK,
} from '../../utiles/stock';
import { useRefrescar } from '../../utiles/useRefrescar';
import formularios from '../../componentes/Formulario.module.css';
import estilos from './VentanaStock.module.css';

type Motivo = AjusteStock['motivo'];

type Motivos = Record<Motivo, { opcion: string; pregunta: string }>;

/** Cómo se ofrece cada motivo en la lista, y qué se pregunta. */
const MOTIVOS: Motivos = {
  CONTEO: { opcion: 'Conté cuántos hay', pregunta: '¿Cuántos hay?' },
  ROTURA: { opcion: 'Se rompió', pregunta: '¿Cuántos se rompieron?' },
  VENCIDO: { opcion: 'Se venció', pregunta: '¿Cuántos se vencieron?' },
  FALTANTE: {
    opcion: 'Falta (no aparece)',
    pregunta: '¿Cuántos faltan?',
  },
};

/** Lo mismo, para lo que se pesa. */
const MOTIVOS_POR_PESO: Motivos = {
  CONTEO: { opcion: 'Pesé lo que hay', pregunta: '¿Cuántos kilos hay?' },
  ROTURA: {
    opcion: 'Se arruinó',
    pregunta: '¿Cuántos kilos se arruinaron?',
  },
  VENCIDO: {
    opcion: 'Se venció',
    pregunta: '¿Cuántos kilos se vencieron?',
  },
  FALTANTE: {
    opcion: 'Falta (no aparece)',
    pregunta: '¿Cuántos kilos faltan?',
  },
};

function motivosDe(medida: Medida): Motivos {
  return esPorPeso(medida) ? MOTIVOS_POR_PESO : MOTIVOS;
}

/**
 * El stock de un producto: cuántos hay, un formulario para contarlo o
 * sacar lo que se rompió o venció (solo con el permiso "gestionar
 * productos") y el libro con cada movimiento. El stock nunca se escribe
 * a mano sin dejar rastro: cada cambio queda anotado con quién y por qué.
 *
 * Quien maneja los productos ve además lo que cuesta: el de la última
 * compra, el promedio y el de lo próximo que sale (las tandas).
 */
export function VentanaStock({
  producto: inicial,
  alCerrar,
}: {
  producto: Producto;
  alCerrar: () => void;
}) {
  const { comercio, puede } = useComercio();
  // Después de un ajuste, el producto que devolvió la API (la lista de
  // atrás se refresca sola, pero esta ventana sigue abierta).
  const [producto, setProducto] = useState(inicial);
  const [pagina, setPagina] = useState(1);
  // Cuántos ajustes se guardaron: al cambiar, el formulario vuelve a cero.
  const [ajustes, setAjustes] = useState(0);

  const movimientos = useQuery({
    queryKey: ['movimientosStock', comercio.id, producto.id, pagina],
    queryFn: () => api.productos.movimientos(comercio.id, producto.id, pagina),
  });

  return (
    <Modal
      titulo={`Stock de ${producto.nombre}`}
      alCerrar={alCerrar}
      ancho="ancho"
    >
      <div className={estilos.contenido}>
        <div className={estilos.estado}>
          <Insignia variante={VARIANTE_STOCK[estadoStock(producto)]}>
            {textoStock(producto)}
          </Insignia>
          <p className={estilos.detalleEstado}>{explicacionEstado(producto)}</p>
        </div>

        {puede('gestionarProductos') && <Costos producto={producto} />}

        {puede('gestionarProductos') && (
          <FormularioAjuste
            key={ajustes}
            producto={producto}
            alGuardar={(actualizado) => {
              setProducto(actualizado);
              setAjustes((n) => n + 1);
              setPagina(1);
            }}
          />
        )}

        <section aria-labelledby="titulo-movimientos-stock">
          <h3 id="titulo-movimientos-stock" className={estilos.subtitulo}>
            Movimientos
          </h3>
          {movimientos.isPending && <Cargando />}
          {movimientos.isError && (
            <MensajeError
              error={movimientos.error}
              reintentar={() => movimientos.refetch()}
            />
          )}
          {movimientos.data &&
            (movimientos.data.total === 0 ? (
              <p className={estilos.vacio}>
                Todavía no hay movimientos: se anotan al contar, al vender, al
                cargar una compra y al sacar lo que se rompió o venció.
              </p>
            ) : (
              <>
                <ul className={estilos.movimientos}>
                  {movimientos.data.resultados.map((m, i) => (
                    <Movimiento key={`${m.creadoEn}-${i}`} movimiento={m} />
                  ))}
                </ul>
                {movimientos.data.totalPaginas > 1 && (
                  <nav className={estilos.paginador} aria-label="Páginas">
                    <Boton
                      variante="suave"
                      tamano="chico"
                      icono={ChevronLeft}
                      disabled={pagina <= 1}
                      onClick={() => setPagina(pagina - 1)}
                    >
                      Más nuevos
                    </Boton>
                    <span>
                      Página {pagina} de {movimientos.data.totalPaginas}
                    </span>
                    <Boton
                      variante="suave"
                      tamano="chico"
                      iconoDerecha={ChevronRight}
                      disabled={pagina >= movimientos.data.totalPaginas}
                      onClick={() => setPagina(pagina + 1)}
                    >
                      Más viejos
                    </Boton>
                  </nav>
                )}
              </>
            ))}
        </section>
      </div>
    </Modal>
  );
}

/** La frase debajo de la etiqueta del stock. */
function explicacionEstado(producto: Producto): string {
  const { medida } = producto;
  if (producto.stock === null) {
    return esPorPeso(medida)
      ? 'Todavía no cargaste cuánto hay. Pesalo y anotalo acá: desde ahí, cada venta lo va descontando.'
      : 'Todavía no cargaste cuántos hay. Contalos y anotalo acá: desde ahí, cada venta los va descontando.';
  }
  const aviso =
    producto.stockMinimo === null
      ? 'No tiene aviso de "queda poco" (lo podés poner en Editar).'
      : `Avisa cuando quedan ${cantidadCorta(producto.stockMinimo, medida)} o menos.`;
  if (producto.stock < 0) {
    return esPorPeso(medida)
      ? `Se vendió más de lo que figuraba: seguro falta cargar una compra, o hay que volver a pesar. ${aviso}`
      : `Se vendieron más de los que figuraban: seguro falta cargar una compra, o hay que volver a contar. ${aviso}`;
  }
  return aviso;
}

function FormularioAjuste({
  producto,
  alGuardar,
}: {
  producto: Producto;
  alGuardar: (producto: Producto) => void;
}) {
  const { comercio } = useComercio();
  const avisar = useAvisos();
  const refrescar = useRefrescar();
  const { medida } = producto;
  const porPeso = esPorPeso(medida);
  const motivos = motivosDe(medida);
  const sinContar = producto.stock === null;
  const [motivo, setMotivo] = useState<Motivo>('CONTEO');
  const [cantidad, setCantidad] = useState('');
  const [errorCantidad, setErrorCantidad] = useState<string | null>(null);
  const [nota, setNota] = useState('');

  const guardar = useMutation({
    mutationFn: (ajuste: AjusteStock) =>
      api.productos.ajustarStock(comercio.id, producto.id, ajuste),
    onSuccess: (actualizado) => {
      avisar(
        `${actualizado.nombre}: ${textoStock(actualizado).toLowerCase()}.`,
      );
      refrescar(
        'productos',
        'movimientosStock',
        'costos',
        'inventario',
        'resumen',
      );
      alGuardar(actualizado);
    },
  });

  const leida = leerCantidad(cantidad, medida);
  const enviar = (evento: FormEvent) => {
    evento.preventDefault();
    if (leida === null) {
      setErrorCantidad(
        cantidad.trim() === ''
          ? porPeso
            ? 'Escribí el peso.'
            : 'Escribí la cantidad.'
          : errorDeCantidad(medida),
      );
      return;
    }
    if (motivo !== 'CONTEO' && leida === 0) {
      setErrorCantidad(
        porPeso ? 'Tiene que ser más que cero.' : 'Tiene que ser al menos 1.',
      );
      return;
    }
    const textoNota = nota.trim();
    guardar.mutate({
      motivo,
      ...(porPeso ? { gramos: leida } : { cantidad: leida }),
      ...(textoNota ? { nota: textoNota } : {}),
    });
  };

  // Cómo va a quedar, mientras escribe.
  let vistaPrevia: string | null = null;
  if (leida !== null && !(motivo !== 'CONTEO' && leida === 0)) {
    const despues = motivo === 'CONTEO' ? leida : (producto.stock ?? 0) - leida;
    const diferencia = despues - (producto.stock ?? 0);
    vistaPrevia =
      producto.stock === null
        ? `Va a quedar en ${cantidadCorta(despues, medida)}.`
        : diferencia === 0
          ? 'Coincide con lo que figuraba: se anota el conteo igual.'
          : `Va a quedar en ${cantidadCorta(despues, medida)} (${diferencia > 0 ? '+' : ''}${cantidadCorta(diferencia, medida)}).`;
  } else if (porPeso && cantidad.trim() === '') {
    vistaPrevia = 'En kilos: medio kilo es 0,5. También vale “350 g”.';
  }

  const porCampo =
    guardar.error instanceof ErrorApi ? guardar.error.porCampo : {};
  const hayErrorGeneral = guardar.isError && Object.keys(porCampo).length === 0;

  return (
    <form
      className={`${formularios.formulario} ${estilos.ajuste}`}
      onSubmit={enviar}
      noValidate
    >
      {sinContar ? (
        <p className={estilos.subtitulo}>
          {porPeso ? 'Pesá lo que hay' : 'Contá cuántos hay'}
        </p>
      ) : (
        <div className={estilos.motivo}>
          <span className={estilos.subtitulo} aria-hidden>
            ¿Qué pasó?
          </span>
          <Desplegable
            etiqueta="Qué pasó con el stock"
            valor={motivo}
            alCambiar={(nuevo) => {
              setMotivo(nuevo);
              setErrorCantidad(null);
            }}
            opciones={(Object.keys(motivos) as Motivo[]).map(
              (clave) => [clave, motivos[clave].opcion] as const,
            )}
          />
        </div>
      )}
      <Campo
        etiqueta={motivos[motivo].pregunta}
        placeholder={porPeso ? 'Ej.: 3,4' : 'Ej.: 12'}
        inputMode={porPeso ? 'decimal' : 'numeric'}
        autoComplete="off"
        value={cantidad}
        onChange={(e) => {
          setCantidad(e.target.value);
          setErrorCantidad(null);
        }}
        error={errorCantidad ?? porCampo.cantidad ?? porCampo.gramos}
        ayuda={vistaPrevia ?? undefined}
        required
      />
      <label className={formularios.areaTexto}>
        Nota (opcional)
        <textarea
          placeholder={
            motivo === 'CONTEO'
              ? 'Ej.: Conteo de fin de mes'
              : porPeso
                ? 'Ej.: Quedó duro'
                : 'Ej.: Se cayó la caja al acomodar'
          }
          maxLength={200}
          value={nota}
          onChange={(e) => setNota(e.target.value)}
        />
      </label>
      {porCampo.nota && <p className={estilos.error}>{porCampo.nota}</p>}
      {hayErrorGeneral && <MensajeError error={guardar.error} />}
      <div className={formularios.botones}>
        <Boton type="submit" icono={Save} cargando={guardar.isPending}>
          {motivo === 'CONTEO' ? 'Guardar conteo' : 'Sacar del stock'}
        </Boton>
      </div>
    </form>
  );
}

/** Qué dice cada renglón del libro. */
function descripcion(m: MovimientoStock): string {
  const numero = m.venta?.numero ? ` #${m.venta.numero}` : '';
  const compra = m.compra ? ` #${m.compra.numero}` : '';
  switch (m.tipo) {
    case 'VENTA':
      return `Venta${numero}`;
    case 'ANULACION_VENTA':
      return `Anulación de la venta${numero}`;
    case 'COMPRA':
      return `Compra${compra}`;
    case 'ANULACION_COMPRA':
      return `Anulación de la compra${compra}`;
    case 'PRIMER_CONTEO':
      return 'Primer conteo';
    case 'CONTEO':
      return 'Conteo';
    case 'ROTURA':
      return 'Rotura';
    case 'VENCIDO':
      return 'Vencido';
    case 'FALTANTE':
      return 'Faltante';
    case 'CAMBIO_DE_MEDIDA':
      return 'Cambió cómo se vende';
  }
}

function Movimiento({ movimiento: m }: { movimiento: MovimientoStock }) {
  const clase =
    m.cantidad > 0 ? estilos.entra : m.cantidad < 0 ? estilos.sale : '';
  return (
    <li className={estilos.movimiento}>
      <span className={estilos.descripcion}>
        {descripcion(m)}
        <small className={estilos.quien}>
          {fechaYHora(m.creadoEn)} · {m.creadoPor.nombre}
        </small>
        {m.nota && <small className={estilos.nota}>“{m.nota}”</small>}
      </span>
      <span className={`${estilos.cantidad} ${clase}`}>
        {m.cantidad > 0 ? '+' : ''}
        {cantidadCorta(m.cantidad, m.medida)}
      </span>
      <span className={estilos.quedan}>
        {m.stockResultante === null
          ? 'sin contar'
          : `quedan ${cantidadCorta(m.stockResultante, m.medida)}`}
      </span>
    </li>
  );
}

/** Cómo se llama cada método, para la ventana. */
const NOMBRE_METODO = {
  PEPS: 'PEPS (lo primero que entra es lo primero que sale)',
  PROMEDIO: 'promedio ponderado',
} as const;

/**
 * Los tres costos del producto y sus tandas. El que usa el comercio para
 * sus ventas va marcado.
 */
function Costos({
  producto: { id: productoId, medida },
}: {
  producto: Producto;
}) {
  const { comercio } = useComercio();
  const porPeso = esPorPeso(medida);
  const costos = useQuery({
    queryKey: ['costos', comercio.id, productoId],
    queryFn: () => api.productos.costos(comercio.id, productoId),
  });

  if (costos.isPending) return <Cargando />;
  if (costos.isError) {
    return (
      <MensajeError error={costos.error} reintentar={() => costos.refetch()} />
    );
  }
  const datos: CostosDeProducto = costos.data;
  const valores = [
    ['Última compra', datos.costoUltimaCompra, false],
    ['Promedio', datos.costoPromedio, datos.metodo === 'PROMEDIO'],
    ['Lo próximo que sale', datos.costoProximaSalida, datos.metodo === 'PEPS'],
  ] as const;

  return (
    <section aria-labelledby="titulo-costos" className={estilos.costos}>
      <h3 id="titulo-costos" className={estilos.subtitulo}>
        Lo que te cuesta {porPeso ? 'el kilo' : 'cada uno'}
      </h3>
      <dl className={estilos.valoresCosto}>
        {valores.map(([nombre, valor, usado]) => (
          <div
            key={nombre}
            className={`${estilos.valorCosto} ${usado ? estilos.usado : ''}`}
          >
            <dt>{nombre}</dt>
            <dd>{valor === null ? '—' : pesos(valor)}</dd>
          </div>
        ))}
      </dl>
      <p className={estilos.detalleEstado}>
        Tus ventas usan el {NOMBRE_METODO[datos.metodo]}: es el marcado. El de
        la última compra es lo que te sale reponerlo (sirve para poner el
        precio). El método se cambia en Configuración.
      </p>
      {datos.tandas.length > 0 && (
        <>
          <p className={estilos.subtituloChico}>
            Lo que hay, de lo más viejo a lo más nuevo
          </p>
          <ul className={estilos.tandas}>
            {datos.tandas.map((tanda, i) => (
              <li key={`${tanda.creadoEn}-${i}`} className={estilos.tanda}>
                <span>
                  {origenDeTanda(tanda)}
                  <small className={estilos.quien}>
                    {fechaYHora(tanda.creadoEn)}
                  </small>
                </span>
                <span className={estilos.quedanTanda}>
                  quedan {cantidadCorta(tanda.restante, medida)} de{' '}
                  {cantidadCorta(tanda.cantidad, medida)}
                </span>
                <span className={estilos.costoTanda}>
                  {tanda.costoUnitario === null
                    ? 'sin costo'
                    : porPeso
                      ? textoCosto(tanda.costoUnitario, medida)
                      : `${pesos(tanda.costoUnitario)} c/u`}
                </span>
              </li>
            ))}
          </ul>
        </>
      )}
    </section>
  );
}

/** De dónde vino cada tanda. */
function origenDeTanda(tanda: Tanda): string {
  if (tanda.compra) {
    return `Compra #${tanda.compra.numero}${tanda.compra.proveedor ? ` · ${tanda.compra.proveedor}` : ''}`;
  }
  switch (tanda.origen) {
    case 'INICIAL':
      return 'Lo que había al empezar';
    case 'CONTEO':
      return 'Encontrado al contar';
    default:
      return 'Acomodo del stock';
  }
}
