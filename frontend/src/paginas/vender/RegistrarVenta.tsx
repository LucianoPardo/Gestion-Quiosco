import { useEffect, useMemo, useReducer, useRef, useState } from 'react';
import { useSearchParams } from 'react-router';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  CircleCheck,
  Plus,
  ShoppingCart,
  Star,
  TriangleAlert,
} from 'lucide-react';
import { api } from '../../api/api';
import type { Cliente, Producto, TipoVenta } from '../../api/tipos';
import { useAvisos } from '../../componentes/Avisos';
import { Boton } from '../../componentes/Boton';
import { Buscador } from '../../componentes/Buscador';
import { Cargando } from '../../componentes/Cargando';
import { MensajeError } from '../../componentes/MensajeError';
import { Encabezado } from '../../diseno/Encabezado';
import { useComercio } from '../../sesion/comercio-actual';
import { aCentavos, deCentavos, normalizar, pesos } from '../../utiles/formato';
import { estadoStock, textoStock } from '../../utiles/stock';
import { AQuienLeVendes, type FormaDeVenta } from './AQuienLeVendes';
import { aItemsDeVenta, carritoReducer, totalEnCentavos } from './carrito';
import { ListaRenglones } from './ListaRenglones';
import { RenglonLibre } from './RenglonLibre';
import estilos from './RegistrarVenta.module.css';

/** Cuánto esperar para mostrar el comprobante de WhatsApp en la ficha. */
const ESPERA_COMPROBANTE_MS = 2000;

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
  // Paso 1: a quién se le vende. Empieza sin nada elegido.
  const [forma, setForma] = useState<FormaDeVenta>(null);
  const [cliente, setCliente] = useState<Cliente | null>(null);
  const [tipo, setTipo] = useState<TipoVenta>('CONTADO');
  const [busqueda, setBusqueda] = useState('');

  // "Venderle" desde la ficha de un cliente abre esta pantalla con
  // ?cliente=<su código al azar>: se trae ese cliente y queda elegido.
  const [parametros, setParametros] = useSearchParams();
  const clienteDeLaUrl = parametros.get('cliente');
  const clientePedido = useQuery({
    queryKey: ['clientes', comercio.id, clienteDeLaUrl],
    queryFn: () => api.clientes.obtener(comercio.id, clienteDeLaUrl!),
    enabled: Boolean(clienteDeLaUrl),
  });
  useEffect(() => {
    if (!clientePedido.data) return;
    setCliente(clientePedido.data);
    setForma('anotado');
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
  if (forma === null) {
    impedimento = 'Primero elegí a quién le vendés (paso 1).';
  } else if (forma === 'anotado' && !cliente) {
    impedimento = 'Buscá y elegí al cliente (paso 1).';
  } else if (fiado && !cliente) impedimento = 'Para fiar, elegí un cliente.';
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
      // A un fiado, si el cliente aceptó avisos, la app le manda sola el
      // comprobante por WhatsApp (ver el backend: comun/eventos.ts).
      const conComprobante =
        venta.tipo === 'CREDITO' && cliente?.aceptaWhatsapp === true;
      avisar(
        `Venta registrada: ${pesos(venta.total)}${
          venta.tipo === 'CREDITO' ? ` fiado a ${venta.cliente?.nombre}` : ''
        }${conComprobante ? '. Se le manda el comprobante por WhatsApp.' : ''}`,
      );
      despachar({ tipo: 'vaciar' });
      // La próxima venta empieza de nuevo sin nada elegido.
      setForma(null);
      setCliente(null);
      setTipo('CONTADO');
      // Lo que cambia con una venta: el dashboard, saldos, crédito y stock.
      for (const clave of [
        'resumen',
        'clientes',
        'credito',
        'frecuentes',
        'ventas',
        'productos',
        'movimientosStock',
        'costos',
        'inventario',
      ]) {
        void consultas.invalidateQueries({ queryKey: [clave] });
      }
      // El comprobante sale aparte, un momento después de la venta.
      if (conComprobante) {
        setTimeout(() => {
          void consultas.invalidateQueries({ queryKey: ['whatsapp'] });
        }, ESPERA_COMPROBANTE_MS);
      }
    },
  });

  const elegirCliente = (nuevo: Cliente) => {
    setForma('anotado');
    setCliente(nuevo);
    registrar.reset();
  };
  const consumidorFinal = () => {
    setForma('consumidor');
    setCliente(null);
    setTipo('CONTADO');
    registrar.reset();
  };
  const cambiarCliente = () => {
    setForma(null);
    setCliente(null);
    setTipo('CONTADO');
    registrar.reset();
  };

  return (
    <>
      <Encabezado
        icono={ShoppingCart}
        titulo="Registrar venta"
        bajada="Elegí a quién le vendés, los productos y cómo paga"
      />

      <AQuienLeVendes
        forma={forma}
        cliente={cliente}
        credito={cliente ? credito.data : undefined}
        alConsumidorFinal={consumidorFinal}
        alBuscarCliente={() => setForma('anotado')}
        alElegirCliente={elegirCliente}
        alCambiar={cambiarCliente}
      />

      <div className={estilos.columnas}>
        {/* ----- Productos ----- */}
        <section className={estilos.tarjeta} aria-labelledby="titulo-productos">
          <h2 id="titulo-productos" className={estilos.tituloTarjeta}>
            <span className={estilos.paso} aria-hidden>
              2
            </span>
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
                  <AvisoStock producto={p} />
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
            <span className={estilos.paso} aria-hidden>
              3
            </span>
            Venta actual
          </h2>

          <ListaRenglones renglones={renglones} despachar={despachar} />

          <p className={estilos.etiquetaModalidad}>¿Cómo paga?</p>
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
                    ? 'Para fiar, elegí un cliente anotado o nuevo'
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

/**
 * "Quedan 2" o "Sin stock" en la tarjeta del producto. Solo avisa: se
 * puede vender igual (el stock queda en negativo, para revisarlo).
 */
function AvisoStock({ producto }: { producto: Producto }) {
  const estado = estadoStock(producto);
  if (estado !== 'poco' && estado !== 'sin-stock') return null;
  return (
    <span
      className={`${estilos.stockProducto} ${estado === 'poco' ? estilos.stockPoco : estilos.stockAgotado}`}
    >
      {textoStock(producto)}
    </span>
  );
}
