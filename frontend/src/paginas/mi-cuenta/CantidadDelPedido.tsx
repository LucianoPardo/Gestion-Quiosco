import { Minus, Plus, Trash2 } from 'lucide-react';
import { Boton } from '../../componentes/Boton';
import { MAXIMO_POR_PRODUCTO } from '../../utiles/pedidos';
import vender from '../vender/RegistrarVenta.module.css';

/**
 * Cuántos lleva de un producto: "Agregar" si no lo eligió; si no, los
 * botones de más y menos con el número en el medio.
 */
export function CantidadDelPedido({
  nombre,
  cantidad,
  alCambiar,
}: {
  nombre: string;
  cantidad: number;
  alCambiar: (cantidad: number) => void;
}) {
  if (cantidad === 0) {
    return (
      <Boton
        variante="secundario"
        tamano="chico"
        icono={Plus}
        onClick={() => alCambiar(1)}
        aria-label={`Agregar ${nombre}`}
      >
        Agregar
      </Boton>
    );
  }
  return (
    <div className={vender.cantidad}>
      <button
        type="button"
        className={vender.botonIcono}
        onClick={() => alCambiar(cantidad - 1)}
        aria-label={
          cantidad === 1 ? `Quitar ${nombre}` : `Uno menos de ${nombre}`
        }
      >
        {cantidad === 1 ? <Trash2 size={18} /> : <Minus size={18} />}
      </button>
      <input
        type="number"
        inputMode="numeric"
        min={1}
        max={MAXIMO_POR_PRODUCTO}
        value={cantidad}
        // Borrar el número para escribir otro no tiene que sacar el
        // producto: para eso está el tacho.
        onChange={(e) => alCambiar(Math.max(1, Number(e.target.value)))}
        aria-label={`Cantidad de ${nombre}`}
      />
      <button
        type="button"
        className={vender.botonIcono}
        onClick={() => alCambiar(cantidad + 1)}
        disabled={cantidad >= MAXIMO_POR_PRODUCTO}
        aria-label={`Uno más de ${nombre}`}
      >
        <Plus size={18} />
      </button>
    </div>
  );
}
