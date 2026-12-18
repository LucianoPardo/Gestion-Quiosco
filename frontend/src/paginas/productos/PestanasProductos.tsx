import { NavLink } from 'react-router';
import { Package } from 'lucide-react';
import { Encabezado } from '../../diseno/Encabezado';
import { useComercio } from '../../sesion/comercio-actual';
import type { ClaveFuncion } from '../../utiles/funciones';
import estilos from './PestanasProductos.module.css';

/** Cada pestaña, con las funciones que necesita prendidas. */
const PESTANAS: ReadonlyArray<
  readonly [ruta: string, texto: string, necesita: readonly ClaveFuncion[]]
> = [
  ['/panel/productos', 'Productos', []],
  ['/panel/productos/compras', 'Compras', ['usaStock']],
  ['/panel/productos/proveedores', 'Proveedores', ['usaStock']],
  ['/panel/productos/numeros', 'Números', ['usaStock', 'usaCosto']],
];

/**
 * El encabezado de la sección Productos, con sus pestañas: la lista,
 * las compras de mercadería, los proveedores y los números del
 * inventario. Esas tres muestran lo que cuesta cada cosa: solo las ve
 * quien maneja los productos (a los demás no les aparecen las pestañas).
 * Sin el stock (apagado en Configuración), no hay compras ni números: solo
 * queda la lista, sin pestañas.
 */
export function EncabezadoProductos() {
  const { puede, usa } = useComercio();
  const pestanas = puede('gestionarProductos')
    ? PESTANAS.filter(([, , necesita]) => necesita.every(usa))
    : [];
  const conCompras = pestanas.length > 1;
  return (
    <>
      <Encabezado
        icono={Package}
        titulo="Productos"
        bajada={
          conCompras
            ? 'Tu lista de precios, el stock y lo que comprás'
            : usa('usaStock')
              ? 'Tu lista de precios y el stock'
              : 'Tu lista de precios'
        }
      />
      {conCompras && (
        <nav className={estilos.pestanas} aria-label="Secciones de productos">
          {pestanas.map(([ruta, texto]) => (
            <NavLink
              key={ruta}
              to={ruta}
              end={ruta === '/panel/productos'}
              className={({ isActive }) =>
                `${estilos.pestana} ${isActive ? estilos.pestanaActiva : ''}`
              }
            >
              {texto}
            </NavLink>
          ))}
        </nav>
      )}
    </>
  );
}
