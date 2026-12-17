import { useId, useMemo, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router';
import { useMutation, useQuery } from '@tanstack/react-query';
import {
  ArrowLeft,
  PackagePlus,
  Plus,
  TrendingDown,
  TrendingUp,
  Trash2,
  TriangleAlert,
  UserPlus,
} from 'lucide-react';
import { api } from '../../api/api';
import type { PresentacionCompra, Producto } from '../../api/tipos';
import { useAvisos } from '../../componentes/Avisos';
import { Boton } from '../../componentes/Boton';
import { Buscador } from '../../componentes/Buscador';
import { Campo } from '../../componentes/Campo';
import { Cargando } from '../../componentes/Cargando';
import { MensajeError } from '../../componentes/MensajeError';
import { Encabezado } from '../../diseno/Encabezado';
import { useComercio } from '../../sesion/comercio-actual';
import {
  aItemsDeCompra,
  avisoDeGanancia,
  costoDeReferencia,
  leerRenglon,
  renglonNuevo,
  stockDespuesDeComprar,
  totalDeCompra,
  type AvisoGanancia,
  type CampoRenglon,
  type RenglonEnCarga,
} from '../../utiles/compra';
import { deCentavos, hoyIso, normalizar, pesos } from '../../utiles/formato';
import {
  esPorPeso,
  textoCantidad,
  textoCosto,
  textoPrecio,
} from '../../utiles/medida';
import { textoStock } from '../../utiles/stock';
import { useRefrescar } from '../../utiles/useRefrescar';
import { VentanaProveedor } from './VentanaProveedor';
import ventas from '../vender/RegistrarVenta.module.css';
import estilos from './CargarCompra.module.css';

const MAXIMO_VISIBLES = 60;

/** Las palabras de cada renglón: cambian si el producto se cuenta o se pesa. */
interface Palabras {
  opciones: Array<[PresentacionCompra, string]>;
  /** Suelto (por unidad o por kilo) y en cajas (o bolsas y hormas). */
  cantidad: Record<PresentacionCompra, string>;
  unidadesPorCaja: string;
  costo: Record<PresentacionCompra, string>;
  /** Qué se avisa de un campo que quedó vacío al querer guardar. */
  falta: Record<CampoRenglon, string>;
}

const POR_UNIDAD: Palabras = {
  opciones: [
    ['UNIDAD', 'Por unidad'],
    ['CAJA', 'Por caja'],
  ],
  cantidad: { UNIDAD: 'Unidades', CAJA: 'Cajas' },
  unidadesPorCaja: 'Trae cada caja',
  costo: { UNIDAD: 'Costo de cada una', CAJA: 'Costo de cada caja' },
  falta: {
    cantidad: 'Escribí la cantidad.',
    unidadesPorCaja: 'Escribí cuántas trae cada caja.',
    costo: 'Escribí cuánto pagaste.',
  },
};

const POR_PESO: Palabras = {
  opciones: [
    ['UNIDAD', 'Por kilo'],
    ['CAJA', 'Por bolsa u horma'],
  ],
  cantidad: { UNIDAD: 'Kilos', CAJA: '¿Cuántas?' },
  unidadesPorCaja: 'Kilos de cada una',
  costo: { UNIDAD: 'Costo del kilo', CAJA: 'Costo de cada una' },
  falta: {
    cantidad: 'Escribí la cantidad.',
    unidadesPorCaja: 'Escribí cuánto pesa cada una.',
    costo: 'Escribí cuánto pagaste.',
  },
};

/**
 * Cargar una compra de mercadería: los datos de la factura, y cada
 * producto con cuánto entró (en unidades o en cajas; por peso, en kilos o
 * por bolsa u horma) y a cuánto. Al
 * guardar, suma al stock, cada renglón queda como una tanda y el costo de
 * cada producto pasa a ser el de esta compra. Si el costo sube, avisa
 * cuánto se gana ahora y ofrece subir el precio.
 */
export function CargarCompra() {
  const { comercio } = useComercio();
  const avisar = useAvisos();
  const refrescar = useRefrescar();
  const navegar = useNavigate();
  const idProveedor = useId();

  const [proveedorId, setProveedorId] = useState('');
  const [agregandoProveedor, setAgregandoProveedor] = useState(false);
  const [fecha, setFecha] = useState(hoyIso());
  const [factura, setFactura] = useState('');
  const [nota, setNota] = useState('');
  const [renglones, setRenglones] = useState<RenglonEnCarga[]>([]);
  const [busqueda, setBusqueda] = useState('');
  // Después de querer guardar, se marcan también los campos vacíos.
  const [intentoGuardar, setIntentoGuardar] = useState(false);
  const refCompra = useRef<HTMLElement>(null);

  const productos = useQuery({
    queryKey: ['productos', comercio.id, {}],
    queryFn: () => api.productos.listar(comercio.id),
  });
  const proveedores = useQuery({
    queryKey: ['proveedores', comercio.id, {}],
    queryFn: () => api.proveedores.listar(comercio.id),
  });

  const filtrados = useMemo(() => {
    const texto = normalizar(busqueda);
    return (productos.data ?? []).filter((p) =>
      normalizar(p.nombre).includes(texto),
    );
  }, [productos.data, busqueda]);

  const total = totalDeCompra(renglones);
  const items = aItemsDeCompra(renglones);

  const registrar = useMutation({
    mutationFn: () =>
      api.compras.registrar(comercio.id, {
        proveedorId: proveedorId || null,
        fecha,
        ...(factura.trim() ? { numeroFactura: factura.trim() } : {}),
        ...(nota.trim() ? { nota: nota.trim() } : {}),
        items: items ?? [],
      }),
    onSuccess: (compra) => {
      avisar(
        `Compra #${compra.numero} cargada (${pesos(compra.total)}): ya suma al stock.`,
      );
      refrescar(
        'compras',
        'productos',
        'movimientosStock',
        'costos',
        'inventario',
        'resumen',
        'frecuentes',
      );
      void navegar('/panel/productos/compras');
    },
  });

  const agregar = (producto: Producto) => {
    registrar.reset();
    if (renglones.some((r) => r.producto.id === producto.id)) {
      avisar(`${producto.nombre} ya está en la compra.`, 'info');
      return;
    }
    setRenglones((lista) => [...lista, renglonNuevo(producto)]);
  };
  const cambiar = (indice: number, cambios: Partial<RenglonEnCarga>) => {
    registrar.reset();
    setRenglones((lista) =>
      lista.map((r, i) => (i === indice ? { ...r, ...cambios } : r)),
    );
  };
  const quitar = (indice: number) => {
    registrar.reset();
    setRenglones((lista) => lista.filter((_, i) => i !== indice));
  };
  const guardar = () => {
    setIntentoGuardar(true);
    if (items) registrar.mutate();
  };

  return (
    <>
      <Encabezado
        icono={PackagePlus}
        titulo="Cargar compra"
        bajada="Lo que llegó de mercadería: suma al stock y actualiza los costos"
        derecha={
          <Link to="/panel/productos/compras" className={estilos.volver}>
            <ArrowLeft size={18} aria-hidden /> Volver a las compras
          </Link>
        }
      />

      {/* ----- 1. La factura ----- */}
      <section
        className={`${ventas.tarjeta} ${estilos.factura}`}
        aria-labelledby="titulo-factura"
      >
        <h2 id="titulo-factura" className={ventas.tituloTarjeta}>
          <span className={ventas.paso} aria-hidden>
            1
          </span>
          La factura
        </h2>
        <div className={estilos.camposFactura}>
          <div className={estilos.selector}>
            <label htmlFor={idProveedor}>Proveedor</label>
            <div className={estilos.conBoton}>
              <select
                id={idProveedor}
                value={proveedorId}
                onChange={(e) => setProveedorId(e.target.value)}
              >
                <option value="">Sin proveedor (súper, mayorista…)</option>
                {proveedores.data?.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.nombre}
                  </option>
                ))}
              </select>
              <Boton
                variante="suave"
                icono={UserPlus}
                onClick={() => setAgregandoProveedor(true)}
                aria-label="Agregar un proveedor nuevo"
                title="Agregar un proveedor nuevo"
              >
                <span className={estilos.textoBoton}>Nuevo</span>
              </Boton>
            </div>
          </div>
          <Campo
            etiqueta="Fecha de la factura"
            type="date"
            max={hoyIso()}
            value={fecha}
            onChange={(e) => setFecha(e.target.value || hoyIso())}
          />
          <Campo
            etiqueta="Número de factura (opcional)"
            placeholder="Ej.: 0003-00012345"
            maxLength={40}
            value={factura}
            onChange={(e) => setFactura(e.target.value)}
          />
          <Campo
            etiqueta="Nota (opcional)"
            placeholder="Ej.: Faltó una caja, la traen el lunes"
            maxLength={200}
            value={nota}
            onChange={(e) => setNota(e.target.value)}
          />
        </div>
      </section>

      <div className={ventas.columnas}>
        {/* ----- 2. Los productos ----- */}
        <section className={ventas.tarjeta} aria-labelledby="titulo-productos">
          <h2 id="titulo-productos" className={ventas.tituloTarjeta}>
            <span className={ventas.paso} aria-hidden>
              2
            </span>
            ¿Qué llegó?
          </h2>
          <Buscador
            valor={busqueda}
            alCambiar={setBusqueda}
            etiqueta="Buscar producto"
            placeholder="Buscar producto por nombre…"
          />
          {productos.isPending && <Cargando />}
          {productos.isError && (
            <MensajeError
              error={productos.error}
              reintentar={() => productos.refetch()}
            />
          )}
          {productos.data && filtrados.length === 0 && (
            <p className={ventas.vacio}>
              {productos.data.length === 0 ? (
                <>
                  Todavía no hay productos. Agregalos en{' '}
                  <Link to="/panel/productos">Productos</Link> y volvé.
                </>
              ) : (
                'No hay productos con ese nombre. Si es nuevo, agregalo primero en Productos.'
              )}
            </p>
          )}
          <ul className={ventas.grilla}>
            {filtrados.slice(0, MAXIMO_VISIBLES).map((p) => (
              <li key={p.id}>
                <button
                  type="button"
                  className={ventas.producto}
                  onClick={() => agregar(p)}
                >
                  <span className={ventas.nombreProducto}>{p.nombre}</span>
                  <span className={ventas.stockProducto}>{textoStock(p)}</span>
                  <span className={ventas.precioProducto}>
                    {p.costo === null
                      ? 'Sin costo'
                      : `Costo ${textoCosto(p.costo, p.medida)}`}
                  </span>
                  <span className={ventas.mas} aria-hidden>
                    <Plus size={18} />
                  </span>
                </button>
              </li>
            ))}
          </ul>
          {filtrados.length > MAXIMO_VISIBLES && (
            <p className={ventas.vacio}>
              Se muestran {MAXIMO_VISIBLES} de {filtrados.length}. Escribí para
              encontrar el que buscás.
            </p>
          )}
        </section>

        {/* ----- 3. La compra ----- */}
        <section
          ref={refCompra}
          className={`${ventas.tarjeta} ${ventas.venta}`}
          aria-labelledby="titulo-compra"
        >
          <h2 id="titulo-compra" className={ventas.tituloTarjeta}>
            <span className={ventas.paso} aria-hidden>
              3
            </span>
            Cuánto y a cuánto
          </h2>

          {renglones.length === 0 ? (
            <p className={ventas.carritoVacio}>
              Tocá cada producto que llegó para agregarlo.
            </p>
          ) : (
            <ul className={estilos.renglones}>
              {renglones.map((r, i) => (
                <RenglonDeCompra
                  key={r.producto.id}
                  renglon={r}
                  marcarVacios={intentoGuardar}
                  alCambiar={(cambios) => cambiar(i, cambios)}
                  alQuitar={() => quitar(i)}
                />
              ))}
            </ul>
          )}

          <div className={ventas.total}>
            <span>Total</span>
            <span className={ventas.importeTotal}>
              {pesos(deCentavos(total))}
            </span>
          </div>

          {intentoGuardar && renglones.length > 0 && !items && (
            <p className={ventas.estadoCreditoMal}>
              <TriangleAlert size={18} aria-hidden />
              Completá los datos marcados en rojo.
            </p>
          )}
          {registrar.isError && <MensajeError error={registrar.error} />}

          <Boton
            tamano="grande"
            anchoCompleto
            icono={PackagePlus}
            disabled={renglones.length === 0}
            cargando={registrar.isPending}
            onClick={guardar}
          >
            Guardar compra
          </Boton>
        </section>
      </div>

      {renglones.length > 0 && (
        <div className={ventas.barraMovil}>
          <span>
            {renglones.length}{' '}
            {renglones.length === 1 ? 'producto' : 'productos'} ·{' '}
            <strong>{pesos(deCentavos(total))}</strong>
          </span>
          <Boton
            tamano="chico"
            onClick={() =>
              refCompra.current?.scrollIntoView({
                behavior: 'smooth',
                block: 'start',
              })
            }
          >
            Ver compra
          </Boton>
        </div>
      )}

      {agregandoProveedor && (
        <VentanaProveedor
          alCerrar={() => setAgregandoProveedor(false)}
          alGuardar={(nuevo) => setProveedorId(nuevo.id)}
        />
      )}
    </>
  );
}

/** Un producto de la compra: cuánto entró, en qué y a cuánto. */
function RenglonDeCompra({
  renglon,
  marcarVacios,
  alCambiar,
  alQuitar,
}: {
  renglon: RenglonEnCarga;
  marcarVacios: boolean;
  alCambiar: (cambios: Partial<RenglonEnCarga>) => void;
  alQuitar: () => void;
}) {
  const { producto } = renglon;
  const { leido, errores, vacios } = leerRenglon(renglon);
  const { presentacion } = renglon;
  const enCajas = presentacion === 'CAJA';
  const porPeso = esPorPeso(producto.medida);
  const palabras = porPeso ? POR_PESO : POR_UNIDAD;
  const error = (campo: CampoRenglon) =>
    errores[campo] ??
    (marcarVacios && vacios.includes(campo)
      ? palabras.falta[campo]
      : undefined);
  const aviso = leido ? avisoDeGanancia(producto, leido.costoUnitario) : null;

  return (
    <li className={estilos.renglon}>
      <div className={estilos.cabeceraRenglon}>
        <strong>{producto.nombre}</strong>
        <button
          type="button"
          className={ventas.botonIcono}
          onClick={alQuitar}
          aria-label={`Quitar ${producto.nombre}`}
        >
          <Trash2 size={18} />
        </button>
      </div>

      <div
        className={estilos.presentacion}
        role="radiogroup"
        aria-label={`Cómo vino ${producto.nombre}`}
      >
        {palabras.opciones.map(([valor, texto]) => (
          <button
            key={valor}
            type="button"
            role="radio"
            aria-checked={presentacion === valor}
            className={`${ventas.opcion} ${presentacion === valor ? ventas.opcionActiva : ''}`}
            onClick={() => alCambiar({ presentacion: valor })}
          >
            {texto}
          </button>
        ))}
      </div>

      <div
        className={`${estilos.camposRenglon} ${enCajas ? estilos.tresCampos : ''}`}
      >
        <Campo
          etiqueta={palabras.cantidad[presentacion]}
          placeholder={porPeso && !enCajas ? 'Ej.: 3,4' : 'Ej.: 2'}
          inputMode={porPeso && !enCajas ? 'decimal' : 'numeric'}
          autoComplete="off"
          value={renglon.cantidad}
          onChange={(e) => alCambiar({ cantidad: e.target.value })}
          error={error('cantidad')}
        />
        {enCajas && (
          <Campo
            etiqueta={palabras.unidadesPorCaja}
            placeholder={porPeso ? 'Ej.: 4,2' : 'Ej.: 12'}
            inputMode={porPeso ? 'decimal' : 'numeric'}
            autoComplete="off"
            value={renglon.unidadesPorCaja}
            onChange={(e) => alCambiar({ unidadesPorCaja: e.target.value })}
            error={error('unidadesPorCaja')}
          />
        )}
        <Campo
          etiqueta={palabras.costo[presentacion]}
          placeholder={costoDeReferencia(renglon) ?? 'Ej.: 6000'}
          inputMode="decimal"
          autoComplete="off"
          value={renglon.costo}
          onChange={(e) => alCambiar({ costo: e.target.value })}
          error={error('costo')}
        />
      </div>

      {leido && (
        <p className={estilos.cuenta}>
          {/* Por peso, siempre: así se ve cómo se entendieron los kilos. */}
          {(enCajas || porPeso) &&
            `${textoCantidad(leido.unidades, producto.medida)} a ${textoCosto(deCentavos(leido.costoUnitario), producto.medida)}${porPeso ? '' : ' c/u'} · `}
          Subtotal <strong>{pesos(deCentavos(leido.subtotal))}</strong>
          <small>{stockDespuesDeComprar(producto, leido.unidades)}</small>
        </p>
      )}

      {aviso && (
        <AvisoDeGanancia
          aviso={aviso}
          producto={producto}
          subirPrecio={renglon.subirPrecio}
          alCambiar={(subirPrecio) => alCambiar({ subirPrecio })}
        />
      )}
    </li>
  );
}

/**
 * "Te costaba $500 y ahora $700: con el precio de $800 ganás 14% (antes
 * 60%)", y la casilla para subir el precio y seguir ganando lo mismo.
 */
function AvisoDeGanancia({
  aviso,
  producto: { precio, medida },
  subirPrecio,
  alCambiar,
}: {
  aviso: AvisoGanancia;
  producto: Producto;
  subirPrecio: boolean;
  alCambiar: (subirPrecio: boolean) => void;
}) {
  const subio = aviso.porcentajeAhora < aviso.porcentajeAntes;
  const ganancia = (porcentaje: number) =>
    porcentaje >= 0 ? `ganás ${porcentaje}%` : `perdés ${-porcentaje}%`;
  const Icono = subio ? TrendingDown : TrendingUp;
  return (
    <div className={subio ? estilos.avisoBaja : estilos.avisoSube}>
      <p>
        <Icono size={18} aria-hidden />
        <span>
          Te costaba {textoCosto(aviso.costoAntes, medida)} y ahora{' '}
          {textoCosto(aviso.costoAhora, medida)}: con el precio de{' '}
          {textoPrecio(precio, medida)} {ganancia(aviso.porcentajeAhora)} (antes{' '}
          {aviso.porcentajeAntes}%).
        </span>
      </p>
      {aviso.precioSugerido && (
        <label className={estilos.subirPrecio}>
          <input
            type="checkbox"
            checked={subirPrecio}
            onChange={(e) => alCambiar(e.target.checked)}
          />
          Subir el precio a {textoPrecio(aviso.precioSugerido, medida)} para
          seguir ganando {aviso.porcentajeAntes}%
        </label>
      )}
    </div>
  );
}
