import { useState, type Dispatch } from 'react';
import { Minus, Pencil, Plus, Scale, Trash2 } from 'lucide-react';
import { Boton } from '../../componentes/Boton';
import { deCentavos, pesos } from '../../utiles/formato';
import { textoPeso, textoPrecio } from '../../utiles/medida';
import {
  CANTIDAD_MAXIMA,
  subtotalEnCentavos,
  type AccionCarrito,
  type Renglon,
  type RenglonPeso,
} from './carrito';
import { VentanaPeso } from './VentanaPeso';
import estilos from './RegistrarVenta.module.css';

/**
 * Los renglones del carrito, con botones para sumar, restar o quitar (o
 * para volver a pesar, si va por peso). Se usa al vender y al corregir una
 * venta.
 */
export function ListaRenglones({
  renglones,
  despachar,
}: {
  renglones: Renglon[];
  despachar: Dispatch<AccionCarrito>;
}) {
  const [pesando, setPesando] = useState<RenglonPeso | null>(null);
  if (renglones.length === 0) {
    return (
      <p className={estilos.carritoVacio}>Tocá un producto para agregarlo.</p>
    );
  }
  return (
    <>
      <ul className={estilos.carrito}>
        {renglones.map((r) => (
          <li key={r.clave} className={estilos.renglon}>
            <div className={estilos.renglonTexto}>
              <span className={estilos.renglonNombre}>{r.nombre}</span>
              <span className={estilos.renglonPrecio}>
                {r.tipo === 'peso'
                  ? `${
                      r.pesada ? textoPeso(r.pesada.gramos) : `Pidió ${r.pidio}`
                    } · ${textoPrecio(r.precio, r.medida)}`
                  : `${pesos(r.precio)} c/u`}
              </span>
            </div>
            {r.tipo === 'peso' ? (
              <div
                className={`${estilos.cantidad} ${r.pesada ? '' : estilos.porPesar}`}
              >
                <button
                  type="button"
                  className={estilos.botonIcono}
                  onClick={() => despachar({ tipo: 'quitar', clave: r.clave })}
                  aria-label={`Quitar ${r.nombre}`}
                >
                  <Trash2 size={18} />
                </button>
                {r.pesada ? (
                  <button
                    type="button"
                    className={estilos.botonIcono}
                    onClick={() => setPesando(r)}
                    aria-label={`Cambiar el importe o el peso de ${r.nombre}`}
                  >
                    <Pencil size={18} />
                  </button>
                ) : (
                  <Boton
                    tamano="chico"
                    icono={Scale}
                    onClick={() => setPesando(r)}
                    aria-label={`Pesar ${r.nombre}`}
                  >
                    Pesar
                  </Boton>
                )}
              </div>
            ) : (
              <Cantidad renglon={r} despachar={despachar} />
            )}
            {/* Sin pesar no hay importe: en su lugar va el botón. */}
            {(r.tipo !== 'peso' || r.pesada) && (
              <span className={estilos.subtotal}>
                {pesos(deCentavos(subtotalEnCentavos(r)))}
              </span>
            )}
          </li>
        ))}
      </ul>
      {pesando && (
        <VentanaPeso
          producto={pesando}
          pidio={pesando.pidio}
          pesada={pesando.pesada ?? undefined}
          alListo={(pesada) => {
            despachar({ tipo: 'cambiarPesada', clave: pesando.clave, pesada });
            setPesando(null);
          }}
          alCerrar={() => setPesando(null)}
        />
      )}
    </>
  );
}

/** Los botones de menos y más, con la cantidad en el medio. */
function Cantidad({
  renglon: r,
  despachar,
}: {
  renglon: Exclude<Renglon, RenglonPeso>;
  despachar: Dispatch<AccionCarrito>;
}) {
  return (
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
          r.cantidad === 1 ? `Quitar ${r.nombre}` : `Uno menos de ${r.nombre}`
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
  );
}
