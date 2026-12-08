import { useMemo, useState } from 'react';
import { useMutation, useQuery } from '@tanstack/react-query';
import { Archive, ArchiveRestore, Package, Pencil, Plus } from 'lucide-react';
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
import { Encabezado } from '../../diseno/Encabezado';
import { useComercio } from '../../sesion/comercio-actual';
import { normalizar, pesos } from '../../utiles/formato';
import { useRefrescar } from '../../utiles/useRefrescar';
import { FormularioProducto } from './FormularioProducto';
import { textoGanancia } from '../../utiles/ganancia';
import estilos from './Productos.module.css';

type FiltroProductos = 'activos' | 'baja';

/**
 * La lista de precios. Todos la ven; agregar, cambiar precios y dar de
 * baja requiere el permiso "gestionar productos". Un producto no se borra
 * (las ventas viejas lo nombran): se da de baja y deja de aparecer al
 * vender.
 */
export function Productos() {
  const { comercio, puede } = useComercio();
  const avisar = useAvisos();
  const refrescar = useRefrescar();
  const [texto, setTexto] = useState('');
  const [filtro, setFiltro] = useState<FiltroProductos>('activos');
  const [editando, setEditando] = useState<Producto | 'nuevo' | null>(null);
  const [dandoDeBaja, setDandoDeBaja] = useState<Producto | null>(null);
  const puedeGestionar = puede('gestionarProductos');

  const productos = useQuery({
    queryKey: ['productos', comercio.id, { incluirInactivos: true }],
    queryFn: () =>
      api.productos.listar(comercio.id, { incluirInactivos: true }),
  });

  const visibles = useMemo(() => {
    const buscado = normalizar(texto);
    return (productos.data ?? []).filter(
      (p) =>
        p.activo === (filtro === 'activos') &&
        normalizar(p.nombre).includes(buscado),
    );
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
      refrescar('productos', 'frecuentes');
    },
  });

  return (
    <>
      <Encabezado
        icono={Package}
        titulo="Productos"
        bajada="Tu lista de precios"
      />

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
            opciones={[
              ['activos', 'Activos'],
              ['baja', 'Dados de baja'],
            ]}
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
              ? filtro === 'baja'
                ? 'No hay productos dados de baja.'
                : texto
                  ? 'No hay productos con ese nombre.'
                  : 'Todavía no cargaste productos.'
              : `${visibles.length} ${visibles.length === 1 ? 'producto' : 'productos'}`}
          </p>
        )}

        <ul className={estilos.lista}>
          {visibles.map((p) => (
            <li key={p.id} className={estilos.producto}>
              <span className={estilos.nombre}>
                {p.nombre}
                {/* Solo quien maneja los productos ve el costo. */}
                {puedeGestionar && p.costo !== null && (
                  <small className={estilos.ganancia}>
                    {textoGanancia(p.precio, p.costo)}
                  </small>
                )}
              </span>
              {/* Los cargados antes de que el costo fuera obligatorio. */}
              {puedeGestionar && p.activo && p.costo === null && (
                <Insignia variante="atencion">Falta el costo</Insignia>
              )}
              {!p.activo && <Insignia variante="neutra">Dado de baja</Insignia>}
              <span className={estilos.precio}>{pesos(p.precio)}</span>
              {puedeGestionar && (
                <span className={estilos.acciones}>
                  <Boton
                    variante="fantasma"
                    tamano="chico"
                    icono={Pencil}
                    onClick={() => setEditando(p)}
                    aria-label={`Editar ${p.nombre}`}
                  >
                    <span className={estilos.textoAccion}>Editar</span>
                  </Boton>
                  {p.activo ? (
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
                  )}
                </span>
              )}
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
