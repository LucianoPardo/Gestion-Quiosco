import type { Dispatch } from 'react';
import { Minus, Plus, Trash2 } from 'lucide-react';
import { aCentavos, deCentavos, pesos } from '../../utiles/formato';
import { CANTIDAD_MAXIMA, type AccionCarrito, type Renglon } from './carrito';
import estilos from './RegistrarVenta.module.css';

/**
 * Los renglones del carrito, con botones para sumar, restar o quitar. Se
 * usa al vender y al corregir una venta.
 */
export function ListaRenglones({
  renglones,
  despachar,
}: {
  renglones: Renglon[];
  despachar: Dispatch<AccionCarrito>;
}) {
  return renglones.length === 0 ? (
    <p className={estilos.carritoVacio}>Tocá un producto para agregarlo.</p>
  ) : (
    <ul className={estilos.carrito}>
      {renglones.map((r) => (
        <li key={r.clave} className={estilos.renglon}>
          <div className={estilos.renglonTexto}>
            <span className={estilos.renglonNombre}>{r.nombre}</span>
            <span className={estilos.renglonPrecio}>{pesos(r.precio)} c/u</span>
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
              {r.cantidad === 1 ? <Trash2 size={18} /> : <Minus size={18} />}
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
  );
}
