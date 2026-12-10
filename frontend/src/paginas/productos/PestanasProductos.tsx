import { NavLink } from 'react-router';
import { Package } from 'lucide-react';
import { Encabezado } from '../../diseno/Encabezado';
import { useComercio } from '../../sesion/comercio-actual';
import estilos from './PestanasProductos.module.css';

const PESTANAS = [
  ['/panel/productos', 'Productos'],
  ['/panel/productos/compras', 'Compras'],
  ['/panel/productos/proveedores', 'Proveedores'],
  ['/panel/productos/numeros', 'Números'],
] as const;

/**
 * El encabezado de la sección Productos, con sus pestañas: la lista,
 * las compras de mercadería, los proveedores y los números del
 * inventario. Esas tres muestran lo que cuesta cada cosa: solo las ve
 * quien maneja los productos (a los demás no les aparecen las pestañas).
 */
export function EncabezadoProductos() {
  const { puede } = useComercio();
  const conCompras = puede('gestionarProductos');
  return (
    <>
      <Encabezado
        icono={Package}
        titulo="Productos"
        bajada={
          conCompras
            ? 'Tu lista de precios, el stock y lo que comprás'
            : 'Tu lista de precios y el stock'
        }
      />
      {conCompras && (
        <nav className={estilos.pestanas} aria-label="Secciones de productos">
          {PESTANAS.map(([ruta, texto]) => (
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
