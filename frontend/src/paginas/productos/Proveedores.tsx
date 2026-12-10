import { useMemo, useState } from 'react';
import { useMutation, useQuery } from '@tanstack/react-query';
import { Archive, ArchiveRestore, Pencil, Phone, Plus } from 'lucide-react';
import { api } from '../../api/api';
import type { Proveedor } from '../../api/tipos';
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
import { useRefrescar } from '../../utiles/useRefrescar';
import { EncabezadoProductos } from './PestanasProductos';
import { VentanaProveedor } from './VentanaProveedor';
import estilos from './Productos.module.css';

type Filtro = 'activos' | 'baja';

/**
 * A quién le comprás: nombre, teléfono y una nota. Un proveedor no se
 * borra (sus compras lo nombran): se da de baja y deja de aparecer al
 * cargar una compra.
 */
export function Proveedores() {
  const { comercio } = useComercio();
  const avisar = useAvisos();
  const refrescar = useRefrescar();
  const [texto, setTexto] = useState('');
  const [filtro, setFiltro] = useState<Filtro>('activos');
  const [editando, setEditando] = useState<Proveedor | 'nuevo' | null>(null);
  const [dandoDeBaja, setDandoDeBaja] = useState<Proveedor | null>(null);

  const proveedores = useQuery({
    queryKey: ['proveedores', comercio.id, { incluirInactivos: true }],
    queryFn: () =>
      api.proveedores.listar(comercio.id, { incluirInactivos: true }),
  });

  const visibles = useMemo(() => {
    const buscado = normalizar(texto);
    return (proveedores.data ?? []).filter(
      (p) =>
        p.activo === (filtro === 'activos') &&
        normalizar(p.nombre).includes(buscado),
    );
  }, [proveedores.data, filtro, texto]);

  const cambiarEstado = useMutation({
    mutationFn: (proveedor: Proveedor) =>
      api.proveedores.modificar(comercio.id, proveedor.id, {
        activo: !proveedor.activo,
      }),
    onSuccess: (proveedor) => {
      avisar(
        proveedor.activo
          ? `${proveedor.nombre} volvió a tus proveedores.`
          : `${proveedor.nombre} se dio de baja.`,
      );
      setDandoDeBaja(null);
      refrescar('proveedores');
    },
  });

  return (
    <>
      <EncabezadoProductos />

      <section className={estilos.tarjeta} aria-label="Proveedores">
        <div className={estilos.barra}>
          <Buscador
            className={estilos.buscador}
            valor={texto}
            alCambiar={setTexto}
            etiqueta="Buscar proveedor"
            placeholder="Buscar proveedor por nombre…"
          />
          <Desplegable
            etiqueta="Filtrar proveedores"
            valor={filtro}
            alCambiar={setFiltro}
            opciones={[
              ['activos', 'Activos'],
              ['baja', 'Dados de baja'],
            ]}
          />
          <Boton icono={Plus} onClick={() => setEditando('nuevo')}>
            Agregar proveedor
          </Boton>
        </div>

        {proveedores.isPending && <Cargando />}
        {proveedores.isError && (
          <MensajeError
            error={proveedores.error}
            reintentar={() => proveedores.refetch()}
          />
        )}
        {cambiarEstado.isError && !dandoDeBaja && (
          <MensajeError error={cambiarEstado.error} />
        )}

        {proveedores.data && (
          <p className={estilos.cuenta}>
            {visibles.length === 0
              ? texto
                ? 'No hay proveedores con ese nombre.'
                : filtro === 'activos'
                  ? 'Todavía no cargaste proveedores. Agregalos para saber a quién le compraste cada cosa (también podés cargar compras sin proveedor).'
                  : 'No hay proveedores dados de baja.'
              : `${visibles.length} ${visibles.length === 1 ? 'proveedor' : 'proveedores'}`}
          </p>
        )}

        <ul className={estilos.lista}>
          {visibles.map((p) => (
            <li key={p.id} className={estilos.producto}>
              <span className={estilos.nombre}>
                {p.nombre}
                {p.telefono && (
                  <small className={estilos.detalleProveedor}>
                    <Phone size={14} aria-hidden /> {p.telefono}
                  </small>
                )}
                {p.nota && (
                  <small className={estilos.detalleProveedor}>{p.nota}</small>
                )}
              </span>
              {!p.activo && <Insignia variante="neutra">Dado de baja</Insignia>}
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
            </li>
          ))}
        </ul>
      </section>

      {editando && (
        <VentanaProveedor
          proveedor={editando === 'nuevo' ? undefined : editando}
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
            Deja de aparecer al cargar una compra. Las compras que ya cargaste
            no cambian, y lo podés reactivar cuando quieras.
          </p>
        </Confirmar>
      )}
    </>
  );
}
