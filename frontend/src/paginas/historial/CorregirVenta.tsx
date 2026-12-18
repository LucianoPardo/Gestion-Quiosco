import { useMemo, useReducer, useState } from 'react';
import { useMutation, useQuery } from '@tanstack/react-query';
import { Plus, Save, Scale, TriangleAlert } from 'lucide-react';
import { api } from '../../api/api';
import { ErrorApi } from '../../api/cliente-http';
import type {
  Cliente,
  Producto,
  TipoVenta,
  VentaDetalle,
} from '../../api/tipos';
import { useAvisos } from '../../componentes/Avisos';
import { Boton } from '../../componentes/Boton';
import { Buscador } from '../../componentes/Buscador';
import { Campo } from '../../componentes/Campo';
import { Cargando } from '../../componentes/Cargando';
import { MensajeError } from '../../componentes/MensajeError';
import { Modal } from '../../componentes/Modal';
import { SelectorCliente } from '../../componentes/SelectorCliente';
import { useComercio } from '../../sesion/comercio-actual';
import { deCentavos, normalizar, pesos } from '../../utiles/formato';
import { esPorPeso, textoPrecio } from '../../utiles/medida';
import { useRefrescar } from '../../utiles/useRefrescar';
import {
  aItemsDeVenta,
  carritoReducer,
  totalEnCentavos,
} from '../vender/carrito';
import { ListaRenglones } from '../vender/ListaRenglones';
import { RenglonLibre } from '../vender/RenglonLibre';
import { VentanaPeso } from '../vender/VentanaPeso';
import { avisosDeCorreccion, renglonesDeVenta } from './corregir-venta';
import formularios from '../../componentes/Formulario.module.css';
import vender from '../vender/RegistrarVenta.module.css';
import estilos from './Historial.module.css';

/**
 * Corregir una venta: arranca con todo lo de la original (productos,
 * cantidades, contado o fiado, cliente) y se puede cambiar cualquier cosa.
 * Al guardar, la API anula la original y registra la correcta enlazada, en
 * una sola operación.
 */
export function CorregirVenta({
  venta,
  alCancelar,
  alCorregir,
}: {
  venta: VentaDetalle;
  alCancelar: () => void;
  alCorregir: (nueva: VentaDetalle) => void;
}) {
  const { comercio } = useComercio();
  const productos = useQuery({
    queryKey: ['productos', comercio.id, { incluirInactivos: true }],
    queryFn: () =>
      api.productos.listar(comercio.id, { incluirInactivos: true }),
  });
  const clienteId = venta.cliente?.id ?? null;
  const cliente = useQuery({
    queryKey: ['clientes', comercio.id, clienteId],
    queryFn: () => api.clientes.obtener(comercio.id, clienteId!),
    enabled: clienteId !== null,
  });
  const listo =
    productos.data !== undefined &&
    (clienteId === null || cliente.data !== undefined);
  const error = productos.error ?? cliente.error;

  return (
    <Modal
      titulo={`Corregir la venta #${venta.numero}`}
      alCerrar={alCancelar}
      ancho="muyAncho"
    >
      {error ? (
        <MensajeError error={error} />
      ) : listo ? (
        <Formulario
          venta={venta}
          productos={productos.data!}
          clienteOriginal={cliente.data ?? null}
          alCancelar={alCancelar}
          alCorregir={alCorregir}
        />
      ) : (
        <Cargando />
      )}
    </Modal>
  );
}

function Formulario({
  venta,
  productos,
  clienteOriginal,
  alCancelar,
  alCorregir,
}: {
  venta: VentaDetalle;
  productos: Producto[];
  clienteOriginal: Cliente | null;
  alCancelar: () => void;
  alCorregir: (nueva: VentaDetalle) => void;
}) {
  const { comercio, usa } = useComercio();
  // Sin fiado, la venta queda al contado. Si era fiada (de antes de
  // apagarlo), se muestra la opción para poder pasarla a contado.
  const conFiado = usa('usaFiado');
  const verComoPago = conFiado || venta.tipo === 'CREDITO';
  const avisar = useAvisos();
  const refrescar = useRefrescar();
  const [renglones, despachar] = useReducer(carritoReducer, null, () =>
    renglonesDeVenta(venta.items, productos),
  );
  const [tipo, setTipo] = useState<TipoVenta>(venta.tipo);
  const [cliente, setCliente] = useState<Cliente | null>(clienteOriginal);
  const [busqueda, setBusqueda] = useState('');
  const [motivo, setMotivo] = useState('');
  // El producto por peso que se está agregando.
  const [pesando, setPesando] = useState<Producto | null>(null);

  const encontrados = useMemo(() => {
    const texto = normalizar(busqueda);
    if (!texto) return [];
    return productos
      .filter((p) => p.activo && normalizar(p.nombre).includes(texto))
      .slice(0, 6);
  }, [productos, busqueda]);
  const avisos = avisosDeCorreccion(renglones, productos, venta.items);
  const total = totalEnCentavos(renglones);

  const corregir = useMutation({
    mutationFn: () =>
      api.ventas.corregir(comercio.id, venta.id, {
        tipo,
        clienteId: cliente?.id,
        items: aItemsDeVenta(renglones),
        motivo: motivo.trim(),
      }),
    onSuccess: (nueva) => {
      avisar(
        `Venta corregida: la #${nueva.numero} reemplaza a la #${venta.numero}.`,
      );
      refrescar(
        'ventas',
        'clientes',
        'cuenta',
        'credito',
        'frecuentes',
        'resumen',
        'productos',
        'movimientosStock',
        'costos',
        'inventario',
      );
      alCorregir(nueva);
    },
  });

  let impedimento: string | null = null;
  if (renglones.length === 0) impedimento = 'La venta tiene que tener algo.';
  else if (tipo === 'CREDITO' && !cliente)
    impedimento = 'Para fiar, elegí un cliente.';
  else if (tipo === 'CREDITO' && !conFiado)
    impedimento =
      'El fiado está apagado en este comercio: pasala a contado para corregirla.';

  const porCampo =
    corregir.error instanceof ErrorApi ? corregir.error.porCampo : {};
  const hayErrorGeneral = corregir.isError && !porCampo.motivo;

  return (
    <div className={estilos.correccion}>
      <div className={estilos.columnasCorreccion}>
        <div className={formularios.formulario}>
          <SelectorCliente
            cliente={cliente}
            onElegir={(nuevo) => {
              setCliente(nuevo);
              if (!nuevo) setTipo('CONTADO');
            }}
            placeholder="Cliente (vacío = consumidor final)"
          />
          {verComoPago && (
            <div
              className={vender.modalidad}
              role="radiogroup"
              aria-label="Cómo pagó"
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
                  className={`${vender.opcion} ${tipo === valor ? vender.opcionActiva : ''}`}
                  onClick={() => setTipo(valor)}
                  disabled={valor === 'CREDITO' && (!cliente || !conFiado)}
                >
                  {texto}
                </button>
              ))}
            </div>
          )}

          <div className={estilos.agregarProducto}>
            <Buscador
              valor={busqueda}
              alCambiar={setBusqueda}
              etiqueta="Agregar producto"
              placeholder="Agregar producto…"
            />
            {encontrados.length > 0 && (
              <ul className={estilos.encontrados}>
                {encontrados.map((p) => (
                  <li key={p.id}>
                    <button
                      type="button"
                      onClick={() => {
                        if (esPorPeso(p.medida)) setPesando(p);
                        else
                          despachar({ tipo: 'agregarProducto', producto: p });
                        setBusqueda('');
                      }}
                    >
                      {esPorPeso(p.medida) ? (
                        <Scale size={16} aria-hidden />
                      ) : (
                        <Plus size={16} aria-hidden />
                      )}
                      <span>{p.nombre}</span>
                      <strong>{textoPrecio(p.precio, p.medida)}</strong>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
          <RenglonLibre
            onAgregar={(descripcion, precio) =>
              despachar({ tipo: 'agregarLibre', descripcion, precio })
            }
          />
        </div>

        <div className={formularios.formulario}>
          <ListaRenglones renglones={renglones} despachar={despachar} />
          <div className={vender.total}>
            <span>Total corregido</span>
            <span className={vender.importeTotal}>
              {pesos(deCentavos(total))}
            </span>
          </div>
          <p className={formularios.ayuda}>Antes: {pesos(venta.total)}</p>
        </div>
      </div>

      {avisos.map((aviso) => (
        <p key={aviso} className={vender.estadoCreditoMal}>
          <TriangleAlert size={18} aria-hidden />
          {aviso}
        </p>
      ))}

      <Campo
        etiqueta="¿Qué se corrige?"
        placeholder="Ej.: Eran 3 alfajores, no 2"
        maxLength={255}
        value={motivo}
        onChange={(e) => setMotivo(e.target.value)}
        error={porCampo.motivo}
        ayuda="Queda guardado en el historial, junto a la venta original."
      />
      {impedimento && <p className={formularios.ayuda}>{impedimento}</p>}
      {hayErrorGeneral && <MensajeError error={corregir.error} />}

      <div className={formularios.botones}>
        <Boton variante="fantasma" onClick={alCancelar}>
          Volver
        </Boton>
        <Boton
          icono={Save}
          cargando={corregir.isPending}
          disabled={impedimento !== null}
          onClick={() => corregir.mutate()}
        >
          Guardar corrección
        </Boton>
      </div>

      {pesando && (
        <VentanaPeso
          producto={pesando}
          alListo={(pesada) => {
            despachar({ tipo: 'agregarPesada', producto: pesando, pesada });
            setPesando(null);
          }}
          alCerrar={() => setPesando(null)}
        />
      )}
    </div>
  );
}
