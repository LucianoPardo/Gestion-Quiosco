import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import { useMutation, useQuery } from '@tanstack/react-query';
import { ArrowLeft, Send, TriangleAlert } from 'lucide-react';
import { api } from '../../api/api';
import { ErrorApi } from '../../api/cliente-http';
import type { CatalogoParaPedir, Codigo, TipoVenta } from '../../api/tipos';
import { useAvisos } from '../../componentes/Avisos';
import { Boton } from '../../componentes/Boton';
import { Buscador } from '../../componentes/Buscador';
import { Campo } from '../../componentes/Campo';
import { Cargando } from '../../componentes/Cargando';
import { MensajeError } from '../../componentes/MensajeError';
import { usePerfil } from '../../sesion/sesion';
import { deCentavos, normalizar, pesos } from '../../utiles/formato';
import {
  elegir,
  estaAbierto,
  motivoParaNoMandar,
  renglonesElegidos,
  totalElegido,
  type Eleccion,
} from '../../utiles/pedidos';
import { useRefrescar } from '../../utiles/useRefrescar';
import { CantidadDelPedido } from './CantidadDelPedido';
import vender from '../vender/RegistrarVenta.module.css';
import cuenta from './MiCuenta.module.css';
import estilos from './HacerPedido.module.css';

/**
 * Hacer un pedido a UN comercio, el de la dirección: se ven solo sus
 * productos y sus precios. Para pedirle a otro hay que volver y elegirlo.
 */
export function HacerPedido() {
  const { comercioRef } = useParams();
  const { data: perfil } = usePerfil();
  const suyo = perfil?.cuentasCliente.find((c) => c.comercioId === comercioRef);

  if (!suyo) {
    return (
      <>
        <Volver a="/mi-cuenta" texto="Mis comercios" />
        <MensajeError error="No tenés una cuenta en ese comercio" />
      </>
    );
  }
  return (
    <>
      <Volver
        a={`/mi-cuenta/comercios/${suyo.comercioId}`}
        texto={suyo.nombre}
      />
      <h1 className={cuenta.titulo}>Tu pedido a {suyo.nombre}</h1>
      {/* key: si cambia de comercio, empieza de cero. */}
      <ArmarPedido
        key={suyo.comercioId}
        comercioId={suyo.comercioId}
        comercio={suyo.nombre}
      />
    </>
  );
}

function Volver({ a, texto }: { a: string; texto: string }) {
  return (
    <Link to={a} className={cuenta.volver}>
      <ArrowLeft size={18} aria-hidden /> {texto}
    </Link>
  );
}

function ArmarPedido({
  comercioId,
  comercio,
}: {
  comercioId: Codigo;
  comercio: string;
}) {
  const catalogo = useQuery({
    queryKey: ['miCuenta', 'productos', comercioId],
    queryFn: () => api.miCuenta.productos(comercioId),
    // Siempre al entrar: los precios y lo que hay cambian.
    staleTime: 0,
  });

  if (catalogo.isPending) return <Cargando />;
  if (!catalogo.data) {
    return (
      <MensajeError
        error={catalogo.error}
        reintentar={() => catalogo.refetch()}
      />
    );
  }
  if (catalogo.data.productos.length === 0) {
    return (
      <p className={cuenta.explicacion}>
        {comercio} todavía no cargó productos para pedir.
      </p>
    );
  }
  return (
    <Formulario
      comercioId={comercioId}
      comercio={comercio}
      catalogo={catalogo.data}
      alFallar={() => void catalogo.refetch()}
    />
  );
}

function Formulario({
  comercioId,
  comercio,
  catalogo: { productos, fiado },
  alFallar,
}: {
  comercioId: Codigo;
  comercio: string;
  catalogo: CatalogoParaPedir;
  /** Si la API no lo tomó: vuelve a pedir los precios y lo que hay. */
  alFallar: () => void;
}) {
  const navegar = useNavigate();
  const avisar = useAvisos();
  const refrescar = useRefrescar();
  const refPedido = useRef<HTMLElement>(null);

  const [eleccion, setEleccion] = useState<Eleccion>({});
  const [tipoElegido, setTipo] = useState<TipoVenta>('CONTADO');
  const [nota, setNota] = useState('');
  const [busqueda, setBusqueda] = useState('');

  // Sus otros pedidos fiados ya descuentan de lo que puede pedir fiado: si
  // tiene alguno, se aclara, porque en su cuenta figura el límite entero.
  const pedidos = useQuery({
    queryKey: ['miCuenta', 'pedidos', comercioId],
    queryFn: () => api.miCuenta.pedidos(comercioId),
  });
  const debeRetirarFiados = pedidos.data?.pedidos.some(
    (p) => estaAbierto(p) && p.tipo === 'CREDITO',
  );

  // La barrita del celular sobra (y tapa el botón) con el pedido a la vista.
  const [pedidoALaVista, setPedidoALaVista] = useState(false);
  useEffect(() => {
    if (!refPedido.current) return;
    const observador = new IntersectionObserver(([entrada]) =>
      setPedidoALaVista(entrada.isIntersecting),
    );
    observador.observe(refPedido.current);
    return () => observador.disconnect();
  }, []);

  const visibles = useMemo(() => {
    const texto = normalizar(busqueda);
    const encontrados = productos.filter((p) =>
      normalizar(p.nombre).includes(texto),
    );
    // Lo que no hay va al final: se ve, pero no estorba.
    return [
      ...encontrados.filter((p) => p.disponible),
      ...encontrados.filter((p) => !p.disponible),
    ];
  }, [productos, busqueda]);

  // Si mientras tanto le sacaron el crédito, paga al retirar.
  const tipo = fiado.puede ? tipoElegido : 'CONTADO';
  const renglones = renglonesElegidos(productos, eleccion);
  const total = deCentavos(totalElegido(renglones));
  const unidades = renglones.reduce((suma, r) => suma + r.cantidad, 0);
  const impedimento = motivoParaNoMandar(renglones, tipo, fiado);

  const mandar = useMutation({
    mutationFn: () =>
      api.miCuenta.hacerPedido(comercioId, {
        tipo,
        total,
        nota: nota.trim() || undefined,
        items: renglones.map((r) => ({
          productoId: r.producto.id,
          cantidad: r.cantidad,
        })),
      }),
    onSuccess: (pedido) => {
      refrescar('miCuenta');
      avisar(`Le mandaste el pedido #${pedido.numero} a ${comercio}.`);
      void navegar(`/mi-cuenta/comercios/${comercioId}`);
    },
    onError: (error) => {
      // Cambió un precio o se agotó algo: se muestra lo de ahora.
      if (error instanceof ErrorApi && error.estado === 409) alFallar();
    },
  });

  const cambiar = (productoId: Codigo, cantidad: number) => {
    setEleccion((actual) => elegir(actual, productoId, cantidad));
    mandar.reset();
  };

  return (
    <>
      <p className={`${cuenta.explicacion} ${estilos.bajada}`}>
        Elegí lo que querés y pasalo a buscar. Estos son los productos y precios
        de {comercio}: pagás el precio que ves ahora.
      </p>

      <div className={estilos.columnas}>
        <section className={estilos.tarjeta} aria-labelledby="titulo-catalogo">
          <h2 id="titulo-catalogo" className={cuenta.tituloTarjeta}>
            Productos
          </h2>
          <Buscador
            valor={busqueda}
            alCambiar={setBusqueda}
            etiqueta="Buscar producto"
            placeholder="Buscar producto…"
          />
          {visibles.length === 0 && (
            <p className={cuenta.explicacion}>No hay nada con ese nombre.</p>
          )}
          <ul className={estilos.productos}>
            {visibles.map((p) => {
              const cantidad = eleccion[p.id] ?? 0;
              return (
                <li
                  key={p.id}
                  className={`${estilos.producto} ${cantidad > 0 ? estilos.elegido : ''} ${p.disponible ? '' : estilos.agotado}`}
                >
                  <span className={estilos.datos}>
                    <span className={estilos.nombre}>{p.nombre}</span>
                    <span className={estilos.precio}>{pesos(p.precio)}</span>
                  </span>
                  {p.disponible || cantidad > 0 ? (
                    <CantidadDelPedido
                      nombre={p.nombre}
                      cantidad={cantidad}
                      alCambiar={(nueva) => cambiar(p.id, nueva)}
                    />
                  ) : (
                    <span className={estilos.noHay}>No hay por ahora</span>
                  )}
                </li>
              );
            })}
          </ul>
        </section>

        <section
          ref={refPedido}
          className={`${estilos.tarjeta} ${estilos.pedido}`}
          aria-labelledby="titulo-pedido"
        >
          <h2 id="titulo-pedido" className={cuenta.tituloTarjeta}>
            Lo que pedís
          </h2>
          {renglones.length === 0 ? (
            <p className={cuenta.explicacion}>
              Tocá “Agregar” en lo que quieras llevar.
            </p>
          ) : (
            <ul className={estilos.renglones}>
              {renglones.map(({ producto, cantidad }) => (
                <li key={producto.id}>
                  <span className={estilos.nombre}>{producto.nombre}</span>
                  <strong>
                    {pesos(deCentavos(totalElegido([{ producto, cantidad }])))}
                  </strong>
                  <CantidadDelPedido
                    nombre={`${producto.nombre} del pedido`}
                    cantidad={cantidad}
                    alCambiar={(nueva) => cambiar(producto.id, nueva)}
                  />
                  <small>{pesos(producto.precio)} c/u</small>
                </li>
              ))}
            </ul>
          )}

          {fiado.puede ? (
            <>
              <p className={vender.etiquetaModalidad}>¿Cómo lo pagás?</p>
              <div
                className={vender.modalidad}
                role="radiogroup"
                aria-label="Cómo lo pagás"
              >
                {(
                  [
                    ['CONTADO', 'Al retirar'],
                    ['CREDITO', 'Fiado'],
                  ] as const
                ).map(([valor, texto]) => (
                  <button
                    key={valor}
                    type="button"
                    role="radio"
                    aria-checked={tipo === valor}
                    className={`${vender.opcion} ${tipo === valor ? vender.opcionActiva : ''}`}
                    onClick={() => {
                      setTipo(valor);
                      mandar.reset();
                    }}
                  >
                    {texto}
                  </button>
                ))}
              </div>
              <p className={estilos.detallePago}>
                {tipo === 'CONTADO'
                  ? 'Lo pagás cuando lo pasás a buscar.'
                  : fiado.disponible === null
                    ? 'Se anota en tu cuenta cuando lo retirás.'
                    : `Podés pedir fiado hasta ${pesos(fiado.disponible)}${
                        debeRetirarFiados
                          ? ', descontando lo fiado que todavía no retiraste'
                          : ''
                      }. Se anota en tu cuenta cuando lo retirás.`}
              </p>
            </>
          ) : (
            <p className={estilos.detallePago}>
              Lo pagás cuando lo pasás a buscar.
            </p>
          )}

          <Campo
            etiqueta="Algo para avisarles (opcional)"
            placeholder="Ej.: paso a las 18"
            maxLength={200}
            value={nota}
            onChange={(e) => setNota(e.target.value)}
          />

          <div className={vender.total}>
            <span>Total</span>
            <span className={vender.importeTotal}>{pesos(total)}</span>
          </div>

          {mandar.isError && <MensajeError error={mandar.error} />}
          {impedimento && !mandar.isError && (
            <p className={vender.estadoCreditoMal}>
              <TriangleAlert size={18} aria-hidden />
              {impedimento}
            </p>
          )}
          <Boton
            tamano="grande"
            anchoCompleto
            icono={Send}
            disabled={renglones.length === 0 || impedimento !== null}
            cargando={mandar.isPending}
            onClick={() => mandar.mutate()}
          >
            Mandar pedido
          </Boton>
        </section>
      </div>

      {/* En el celular lo que pide queda abajo de todo: esta barrita
          muestra el total y lleva hasta ahí. */}
      {renglones.length > 0 && !pedidoALaVista && (
        <div className={estilos.barra}>
          <span>
            {unidades} {unidades === 1 ? 'producto' : 'productos'} ·{' '}
            <strong>{pesos(total)}</strong>
          </span>
          <Boton
            tamano="chico"
            onClick={() =>
              refPedido.current?.scrollIntoView({
                behavior: 'smooth',
                block: 'start',
              })
            }
          >
            Ver pedido
          </Boton>
        </div>
      )}
    </>
  );
}
