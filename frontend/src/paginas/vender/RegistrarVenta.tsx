import {
  useEffect,
  useMemo,
  useReducer,
  useRef,
  useState,
  type FormEvent,
} from 'react';
import { useSearchParams } from 'react-router';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  CircleCheck,
  Minus,
  Plus,
  ShoppingBasket,
  ShoppingCart,
  Star,
  Trash2,
  TriangleAlert,
} from 'lucide-react';
import { api } from '../../api/api';
import type { Cliente, TipoVenta } from '../../api/tipos';
import { useAvisos } from '../../componentes/Avisos';
import { Boton } from '../../componentes/Boton';
import { Buscador } from '../../componentes/Buscador';
import { Cargando } from '../../componentes/Cargando';
import { MensajeError } from '../../componentes/MensajeError';
import { SelectorCliente } from '../../componentes/SelectorCliente';
import { Encabezado } from '../../diseno/Encabezado';
import { useComercio } from '../../sesion/comercio-actual';
import {
  aCentavos,
  deCentavos,
  leerImporte,
  normalizar,
  pesos,
} from '../../utiles/formato';
import {
  aItemsDeVenta,
  CANTIDAD_MAXIMA,
  carritoReducer,
  totalEnCentavos,
} from './carrito';
import estilos from './RegistrarVenta.module.css';

const MAXIMO_VISIBLES = 60;

/**
 * Registrar una venta: se eligen productos (o renglones libres), el
 * cliente y si es al contado o fiado. Al fiar, muestra si el cliente puede
 * y cuánto; la API vuelve a controlar todo al registrar.
 */
export function RegistrarVenta() {
  const { comercio } = useComercio();
  const consultas = useQueryClient();
  const avisar = useAvisos();

  const [renglones, despachar] = useReducer(carritoReducer, []);
  const [cliente, setCliente] = useState<Cliente | null>(null);
  const [tipo, setTipo] = useState<TipoVenta>('CONTADO');
  const [busqueda, setBusqueda] = useState('');

  // "Venderle" desde la ficha de un cliente abre esta pantalla con
  // ?cliente=ID: se trae ese cliente y queda elegido.
  const [parametros, setParametros] = useSearchParams();
  const clienteDeLaUrl = Number(parametros.get('cliente')) || null;
  const clientePedido = useQuery({
    queryKey: ['clientes', comercio.id, clienteDeLaUrl],
    queryFn: () => api.clientes.obtener(comercio.id, clienteDeLaUrl!),
    enabled: clienteDeLaUrl !== null,
  });
  useEffect(() => {
    if (!clientePedido.data) return;
    setCliente(clientePedido.data);
    setParametros({}, { replace: true });
  }, [clientePedido.data, setParametros]);

  const productos = useQuery({
    queryKey: ['productos', comercio.id, {}],
    queryFn: () => api.productos.listar(comercio.id),
  });
  const credito = useQuery({
    queryKey: ['credito', comercio.id, cliente?.id],
    queryFn: () => api.clientes.credito(comercio.id, cliente!.id),
    enabled: cliente !== null,
  });
  const frecuentes = useQuery({
    queryKey: ['frecuentes', comercio.id, cliente?.id],
    queryFn: () => api.clientes.frecuentes(comercio.id, cliente!.id),
    enabled: cliente !== null,
  });

  const filtrados = useMemo(() => {
    const texto = normalizar(busqueda);
    return (productos.data ?? []).filter((p) =>
      normalizar(p.nombre).includes(texto),
    );
  }, [productos.data, busqueda]);

  const total = totalEnCentavos(renglones);
  const cantidadTotal = renglones.reduce((suma, r) => suma + r.cantidad, 0);
  const refVenta = useRef<HTMLElement>(null);
  const fiado = tipo === 'CREDITO';

  // Avisos antes de mandar (la API igual vuelve a controlar todo).
  let impedimento: string | null = null;
  if (fiado && !cliente) impedimento = 'Para fiar, elegí un cliente.';
  else if (fiado && credito.data && !credito.data.puedeFiar) {
    impedimento = credito.data.motivo;
  } else if (
    fiado &&
    credito.data?.disponible != null &&
    total > aCentavos(credito.data.disponible)
  ) {
    impedimento = `Supera lo que puede fiar: hasta ${pesos(credito.data.disponible)}.`;
  }

  const registrar = useMutation({
    mutationFn: () =>
      api.ventas.registrar(comercio.id, {
        tipo,
        clienteId: cliente?.id,
        items: aItemsDeVenta(renglones),
      }),
    onSuccess: (venta) => {
      avisar(
        `Venta registrada: ${pesos(venta.total)}${
          venta.tipo === 'CREDITO' ? ` fiado a ${venta.cliente?.nombre}` : ''
        }`,
      );
      despachar({ tipo: 'vaciar' });
      setCliente(null);
      setTipo('CONTADO');
      // Lo que cambia con una venta: el dashboard, saldos y crédito.
      for (const clave of [
        'resumen',
        'clientes',
        'credito',
        'frecuentes',
        'ventas',
      ]) {
        void consultas.invalidateQueries({ queryKey: [clave] });
      }
    },
  });

  const elegirCliente = (nuevo: Cliente | null) => {
    setCliente(nuevo);
    if (!nuevo) setTipo('CONTADO');
    registrar.reset();
  };

  return (
    <>
      <Encabezado
        icono={ShoppingCart}
        titulo="Registrar venta"
        bajada="Elegí los productos, el cliente y cómo paga"
      />

      <div className={estilos.columnas}>
        {/* ----- Productos ----- */}
        <section className={estilos.tarjeta} aria-labelledby="titulo-productos">
          <h2 id="titulo-productos" className={estilos.tituloTarjeta}>
            Productos
          </h2>

          {cliente && frecuentes.data && frecuentes.data.length > 0 && (
            <div className={estilos.frecuentes}>
              <p className={estilos.tituloFrecuentes}>
                <Star size={18} aria-hidden /> Lo que más compra{' '}
                {cliente.nombre}
              </p>
              <div className={estilos.chips}>
                {frecuentes.data.map((p) => (
                  <button
                    key={p.productoId}
                    type="button"
                    className={estilos.chip}
                    onClick={() =>
                      despachar({
                        tipo: 'agregarProducto',
                        producto: {
                          id: p.productoId,
                          nombre: p.nombre,
                          precio: p.precio,
                        },
                      })
                    }
                  >
                    <Plus size={16} aria-hidden /> {p.nombre}
                  </button>
                ))}
              </div>
            </div>
          )}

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
            <p className={estilos.vacio}>
              {productos.data.length === 0
                ? 'Todavía no hay productos cargados. Podés usar un renglón libre.'
                : 'No hay productos con ese nombre.'}
            </p>
          )}
          <ul className={estilos.grilla}>
            {filtrados.slice(0, MAXIMO_VISIBLES).map((p) => (
              <li key={p.id}>
                <button
                  type="button"
                  className={estilos.producto}
                  onClick={() =>
                    despachar({ tipo: 'agregarProducto', producto: p })
                  }
                >
                  <span className={estilos.nombreProducto}>{p.nombre}</span>
                  <span className={estilos.precioProducto}>
                    {pesos(p.precio)}
                  </span>
                  <span className={estilos.mas} aria-hidden>
                    <Plus size={18} />
                  </span>
                </button>
              </li>
            ))}
          </ul>
          {filtrados.length > MAXIMO_VISIBLES && (
            <p className={estilos.vacio}>
              Se muestran {MAXIMO_VISIBLES} de {filtrados.length}. Escribí para
              encontrar el que buscás.
            </p>
          )}

          <RenglonLibre
            onAgregar={(descripcion, precio) =>
              despachar({ tipo: 'agregarLibre', descripcion, precio })
            }
          />
        </section>

        {/* ----- La venta ----- */}
        <section
          ref={refVenta}
          className={`${estilos.tarjeta} ${estilos.venta}`}
          aria-labelledby="titulo-venta"
        >
          <h2 id="titulo-venta" className={estilos.tituloTarjeta}>
            <ShoppingBasket
              size={24}
              aria-hidden
              className={estilos.iconoTitulo}
            />
            Venta actual
          </h2>

          <SelectorCliente
            cliente={cliente}
            onElegir={elegirCliente}
            placeholder="Buscar cliente… (vacío = consumidor final)"
          />

          <div
            className={estilos.modalidad}
            role="radiogroup"
            aria-label="Cómo paga"
          >
            {(
              [
                ['CONTADO', 'Contado'],
                ['CREDITO', 'Fiado'],
              ] as const
            ).map(([valor, texto]) => (
              <button
                key={valor}
                type="button"
                role="radio"
                aria-checked={tipo === valor}
                className={`${estilos.opcion} ${tipo === valor ? estilos.opcionActiva : ''}`}
                onClick={() => {
                  setTipo(valor);
                  registrar.reset();
                }}
                disabled={valor === 'CREDITO' && !cliente}
                title={
                  valor === 'CREDITO' && !cliente
                    ? 'Elegí un cliente para fiar'
                    : undefined
                }
              >
                {texto}
              </button>
            ))}
          </div>

          {fiado && cliente && credito.data && (
            <p
              className={
                credito.data.puedeFiar
                  ? estilos.estadoCredito
                  : estilos.estadoCreditoMal
              }
            >
              {credito.data.puedeFiar ? (
                <>
                  <CircleCheck size={18} aria-hidden />
                  {credito.data.disponible === null
                    ? 'Puede fiar sin límite'
                    : `Puede fiar hasta ${pesos(credito.data.disponible)}`}
                </>
              ) : (
                <>
                  <TriangleAlert size={18} aria-hidden />
                  {credito.data.motivo}
                </>
              )}
            </p>
          )}

          {renglones.length === 0 ? (
            <p className={estilos.carritoVacio}>
              Tocá un producto para agregarlo.
            </p>
          ) : (
            <ul className={estilos.carrito}>
              {renglones.map((r) => (
                <li key={r.clave} className={estilos.renglon}>
                  <div className={estilos.renglonTexto}>
                    <span className={estilos.renglonNombre}>{r.nombre}</span>
                    <span className={estilos.renglonPrecio}>
                      {pesos(r.precio)} c/u
                    </span>
                  </div>
                  <div className={estilos.cantidad}>
                    <button
                      type="button"
                      className={estilos.botonIcono}
                      onClick={() =>
                        r.cantidad === 1
                          ? despachar({ tipo: 'quitar', clave: r.clave })
                          : despachar({
                              tipo: 'cambiarCantidad',
                              clave: r.clave,
                              cantidad: r.cantidad - 1,
                            })
                      }
                      aria-label={
                        r.cantidad === 1
                          ? `Quitar ${r.nombre}`
                          : `Uno menos de ${r.nombre}`
                      }
                    >
                      {r.cantidad === 1 ? (
                        <Trash2 size={18} />
                      ) : (
                        <Minus size={18} />
                      )}
                    </button>
                    <input
                      type="number"
                      min={1}
                      max={CANTIDAD_MAXIMA}
                      value={r.cantidad}
                      onChange={(e) =>
                        despachar({
                          tipo: 'cambiarCantidad',
                          clave: r.clave,
                          cantidad: Number(e.target.value),
                        })
                      }
                      aria-label={`Cantidad de ${r.nombre}`}
                    />
                    <button
                      type="button"
                      className={estilos.botonIcono}
                      onClick={() =>
                        despachar({
                          tipo: 'cambiarCantidad',
                          clave: r.clave,
                          cantidad: r.cantidad + 1,
                        })
                      }
                      aria-label={`Uno más de ${r.nombre}`}
                    >
                      <Plus size={18} />
                    </button>
                  </div>
                  <span className={estilos.subtotal}>
                    {pesos(deCentavos(aCentavos(r.precio) * r.cantidad))}
                  </span>
                </li>
              ))}
            </ul>
          )}

          <div className={estilos.total}>
            <span>Total</span>
            <span className={estilos.importeTotal}>
              {pesos(deCentavos(total))}
            </span>
          </div>

          {impedimento && !registrar.isError && (
            <p className={estilos.estadoCreditoMal}>
              <TriangleAlert size={18} aria-hidden />
              {impedimento}
            </p>
          )}
          {registrar.isError && <MensajeError error={registrar.error} />}

          <Boton
            tamano="grande"
            anchoCompleto
            icono={ShoppingCart}
            disabled={renglones.length === 0 || impedimento !== null}
            cargando={registrar.isPending}
            onClick={() => registrar.mutate()}
          >
            {fiado ? 'Registrar venta fiada' : 'Registrar venta'}
          </Boton>
          {renglones.length > 0 && (
            <Boton
              variante="fantasma"
              anchoCompleto
              onClick={() => despachar({ tipo: 'vaciar' })}
            >
              Vaciar
            </Boton>
          )}
        </section>
      </div>

      {/* En pantallas chicas la venta queda abajo de los productos: esta
          barrita muestra el total y lleva hasta la venta. */}
      {renglones.length > 0 && (
        <div className={estilos.barraMovil}>
          <span>
            {cantidadTotal} {cantidadTotal === 1 ? 'producto' : 'productos'} ·{' '}
            <strong>{pesos(deCentavos(total))}</strong>
          </span>
          <Boton
            tamano="chico"
            onClick={() =>
              refVenta.current?.scrollIntoView({
                behavior: 'smooth',
                block: 'start',
              })
            }
          >
            Ver venta
          </Boton>
        </div>
      )}
    </>
  );
}

/** Formulario chico para un renglón sin producto ("Varios $1.500"). */
function RenglonLibre({
  onAgregar,
}: {
  onAgregar: (descripcion: string, precio: string) => void;
}) {
  const [descripcion, setDescripcion] = useState('');
  const [precio, setPrecio] = useState('');
  const [error, setError] = useState<string | null>(null);

  const agregar = (evento: FormEvent) => {
    evento.preventDefault();
    const precioLeido = leerImporte(precio);
    if (descripcion.trim().length < 2)
      return setError('Escribí qué es (al menos 2 letras).');
    if (!precioLeido)
      return setError('Escribí un precio válido, por ejemplo 1500 o 1500,50.');
    onAgregar(descripcion.trim(), precioLeido);
    setDescripcion('');
    setPrecio('');
    setError(null);
  };

  return (
    <form className={estilos.libre} onSubmit={agregar}>
      <p className={estilos.tituloLibre}>
        ¿No está en la lista? Agregá un renglón libre
      </p>
      <div className={estilos.filaLibre}>
        <input
          value={descripcion}
          onChange={(e) => setDescripcion(e.target.value)}
          placeholder="Ej.: Varios"
          aria-label="Descripción"
          maxLength={120}
        />
        <input
          value={precio}
          onChange={(e) => setPrecio(e.target.value)}
          placeholder="Precio"
          aria-label="Precio"
          inputMode="decimal"
          className={estilos.precioLibre}
        />
        <Boton type="submit" variante="suave" icono={Plus}>
          Agregar
        </Boton>
      </div>
      {error && <p className={estilos.errorLibre}>{error}</p>}
    </form>
  );
}
