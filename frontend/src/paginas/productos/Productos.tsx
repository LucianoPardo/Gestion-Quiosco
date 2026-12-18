import { useMemo, useState } from 'react';
import { useSearchParams } from 'react-router';
import { useMutation, useQuery } from '@tanstack/react-query';
import { Archive, ArchiveRestore, Boxes, Pencil, Plus } from 'lucide-react';
import { api } from '../../api/api';
import type { Producto } from '../../api/tipos';
import { useAvisos } from '../../componentes/Avisos';
import { Boton } from '../../componentes/Boton';
import { Buscador } from '../../componentes/Buscador';
import { Cargando } from '../../componentes/Cargando';
import { Confirmar } from '../../componentes/Confirmar';
import { Desplegable } from '../../componentes/Desplegable';
import { Insignia } from '../../componentes/Insignia';
import { MensajeError } from '../../componentes/MensajeError';
import { useComercio } from '../../sesion/comercio-actual';
import { normalizar } from '../../utiles/formato';
import { textoPrecio } from '../../utiles/medida';
import { useRefrescar } from '../../utiles/useRefrescar';
import { FormularioProducto } from './FormularioProducto';
import { EncabezadoProductos } from './PestanasProductos';
import { textoGanancia } from '../../utiles/ganancia';
import {
  estadoStock,
  ordenarParaReponer,
  textoStock,
  VARIANTE_STOCK,
} from '../../utiles/stock';
import { VentanaStock } from './VentanaStock';
import estilos from './Productos.module.css';

type FiltroProductos = 'activos' | 'reponer' | 'sin-contar' | 'baja';

/** Qué productos entran en cada filtro. */
function entraEnFiltro(p: Producto, filtro: FiltroProductos): boolean {
  if (filtro === 'baja') return !p.activo;
  if (!p.activo) return false;
  const estado = estadoStock(p);
  if (filtro === 'reponer') return estado === 'sin-stock' || estado === 'poco';
  if (filtro === 'sin-contar') return estado === 'sin-contar';
  return true;
}

const SIN_RESULTADOS: Record<FiltroProductos, string> = {
  activos: 'Todavía no cargaste productos.',
  reponer:
    'No hay nada para reponer: ningún producto se acabó ni llegó a su mínimo.',
  'sin-contar': 'Todos los productos tienen el stock contado.',
  baja: 'No hay productos dados de baja.',
};

/**
 * La lista de precios y el stock. Todos la ven; agregar, cambiar precios,
 * ajustar el stock y dar de baja requiere el permiso "gestionar
 * productos". Un producto no se borra (las ventas viejas lo nombran): se
 * da de baja y deja de aparecer al vender.
 */
export function Productos() {
  const { comercio, puede, usa } = useComercio();
  const avisar = useAvisos();
  const refrescar = useRefrescar();
  const [texto, setTexto] = useState('');
  // Lo que el dueño apagó en Configuración no se muestra.
  const conStock = usa('usaStock');
  const conCosto = usa('usaCosto');
  // "Para reponer" de Inicio trae ?ver=reponer.
  const [parametros] = useSearchParams();
  const [filtro, setFiltro] = useState<FiltroProductos>(() =>
    parametros.get('ver') === 'reponer' && conStock ? 'reponer' : 'activos',
  );
  const [editando, setEditando] = useState<Producto | 'nuevo' | null>(null);
  const [viendoStock, setViendoStock] = useState<Producto | null>(null);
  const [dandoDeBaja, setDandoDeBaja] = useState<Producto | null>(null);
  const puedeGestionar = puede('gestionarProductos');

  const productos = useQuery({
    queryKey: ['productos', comercio.id, { incluirInactivos: true }],
    queryFn: () =>
      api.productos.listar(comercio.id, { incluirInactivos: true }),
  });

  const visibles = useMemo(() => {
    const buscado = normalizar(texto);
    const filtrados = (productos.data ?? []).filter(
      (p) => entraEnFiltro(p, filtro) && normalizar(p.nombre).includes(buscado),
    );
    return filtro === 'reponer' ? ordenarParaReponer(filtrados) : filtrados;
  }, [productos.data, filtro, texto]);

  const cambiarEstado = useMutation({
    mutationFn: (producto: Producto) =>
      api.productos.modificar(comercio.id, producto.id, {
        activo: !producto.activo,
      }),
    onSuccess: (producto) => {
      avisar(
        producto.activo
          ? `${producto.nombre} volvió a la lista.`
          : `${producto.nombre} se dio de baja.`,
      );
      setDandoDeBaja(null);
      refrescar('productos', 'frecuentes', 'inventario');
    },
  });

  return (
    <>
      <EncabezadoProductos />

      <section className={estilos.tarjeta} aria-label="Lista de productos">
        <div className={estilos.barra}>
          <Buscador
            className={estilos.buscador}
            valor={texto}
            alCambiar={setTexto}
            etiqueta="Buscar producto"
            placeholder="Buscar producto por nombre…"
          />
          <Desplegable
            etiqueta="Filtrar productos"
            valor={filtro}
            alCambiar={setFiltro}
            opciones={
              conStock
                ? [
                    ['activos', 'Activos'],
                    ['reponer', 'Para reponer'],
                    ['sin-contar', 'Sin contar'],
                    ['baja', 'Dados de baja'],
                  ]
                : [
                    ['activos', 'Activos'],
                    ['baja', 'Dados de baja'],
                  ]
            }
          />
          {puedeGestionar && (
            <Boton icono={Plus} onClick={() => setEditando('nuevo')}>
              Agregar producto
            </Boton>
          )}
        </div>

        {productos.isPending && <Cargando />}
        {productos.isError && (
          <MensajeError
            error={productos.error}
            reintentar={() => productos.refetch()}
          />
        )}
        {cambiarEstado.isError && !dandoDeBaja && (
          <MensajeError error={cambiarEstado.error} />
        )}

        {productos.data && (
          <p className={estilos.cuenta}>
            {visibles.length === 0
              ? texto
                ? 'No hay productos con ese nombre.'
                : SIN_RESULTADOS[filtro]
              : `${visibles.length} ${visibles.length === 1 ? 'producto' : 'productos'}`}
          </p>
        )}

        <ul className={estilos.lista}>
          {visibles.map((p) => (
            <li key={p.id} className={estilos.producto}>
              <span className={estilos.nombre}>
                {p.nombre}
                {/* Solo quien maneja los productos ve el costo. */}
                {puedeGestionar && conCosto && p.costo !== null && (
                  <small className={estilos.ganancia}>
                    {textoGanancia(p.precio, p.costo, p.medida)}
                  </small>
                )}
              </span>
              {/* Los cargados antes de que el costo fuera obligatorio. */}
              {puedeGestionar && conCosto && p.activo && p.costo === null && (
                <Insignia variante="atencion">Falta el costo</Insignia>
              )}
              {!p.activo ? (
                <Insignia variante="neutra">Dado de baja</Insignia>
              ) : (
                conStock && (
                  <Insignia variante={VARIANTE_STOCK[estadoStock(p)]}>
                    {textoStock(p)}
                  </Insignia>
                )
              )}
              <span className={estilos.precio}>
                {textoPrecio(p.precio, p.medida)}
              </span>
              <span className={estilos.acciones}>
                {conStock && (
                  <Boton
                    variante="fantasma"
                    tamano="chico"
                    icono={Boxes}
                    onClick={() => setViendoStock(p)}
                    aria-label={`Stock de ${p.nombre}`}
                  >
                    <span className={estilos.textoAccion}>Stock</span>
                  </Boton>
                )}
                {puedeGestionar && (
                  <Boton
                    variante="fantasma"
                    tamano="chico"
                    icono={Pencil}
                    onClick={() => setEditando(p)}
                    aria-label={`Editar ${p.nombre}`}
                  >
                    <span className={estilos.textoAccion}>Editar</span>
                  </Boton>
                )}
                {puedeGestionar &&
                  (p.activo ? (
                    <Boton
                      variante="fantasma"
                      tamano="chico"
                      icono={Archive}
                      onClick={() => {
                        cambiarEstado.reset();
                        setDandoDeBaja(p);
                      }}
                      aria-label={`Dar de baja ${p.nombre}`}
                    >
                      <span className={estilos.textoAccion}>Dar de baja</span>
                    </Boton>
                  ) : (
                    <Boton
                      variante="suave"
                      tamano="chico"
                      icono={ArchiveRestore}
                      cargando={
                        cambiarEstado.isPending &&
                        cambiarEstado.variables.id === p.id
                      }
                      onClick={() => cambiarEstado.mutate(p)}
                    >
                      Reactivar
                    </Boton>
                  ))}
              </span>
            </li>
          ))}
        </ul>
      </section>

      {editando && (
        <FormularioProducto
          producto={editando === 'nuevo' ? undefined : editando}
          alCerrar={() => setEditando(null)}
        />
      )}

      {viendoStock && (
        <VentanaStock
          producto={viendoStock}
          alCerrar={() => setViendoStock(null)}
        />
      )}

      {dandoDeBaja && (
        <Confirmar
          titulo={`¿Dar de baja ${dandoDeBaja.nombre}?`}
          textoConfirmar="Dar de baja"
          cargando={cambiarEstado.isPending}
          error={cambiarEstado.isError ? cambiarEstado.error : undefined}
          alConfirmar={() => cambiarEstado.mutate(dandoDeBaja)}
          alCerrar={() => setDandoDeBaja(null)}
        >
          <p>
            Deja de aparecer al vender. Las ventas que ya se hicieron no
            cambian, y lo podés reactivar cuando quieras.
          </p>
        </Confirmar>
      )}
    </>
  );
}
