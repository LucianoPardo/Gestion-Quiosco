import { Minus, Pencil, Plus, Trash2 } from 'lucide-react';
import { Boton } from '../../componentes/Boton';
import {
  MAXIMO_POR_PRODUCTO,
  textoCuanto,
  type Cuanto,
} from '../../utiles/pedidos';
import vender from '../vender/RegistrarVenta.module.css';
import estilos from './HacerPedido.module.css';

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
    return <Agregar nombre={nombre} alTocar={() => alCambiar(1)} />;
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

/**
 * Lo mismo para algo que va por peso: no se suma de a uno, se dice cuánto
 * ("500 g", "5 unidades") en una ventana aparte.
 */
export function CuantoPorPeso({
  nombre,
  cuanto,
  alElegir,
  alQuitar,
}: {
  nombre: string;
  /** undefined = todavía no lo eligió. */
  cuanto: Cuanto | undefined;
  /** Abre la ventana para decir (o cambiar) cuánto. */
  alElegir: () => void;
  alQuitar: () => void;
}) {
  if (!cuanto) return <Agregar nombre={nombre} alTocar={alElegir} />;
  return (
    <div className={vender.cantidad}>
      <button
        type="button"
        className={vender.botonIcono}
        onClick={alQuitar}
        aria-label={`Quitar ${nombre}`}
      >
        <Trash2 size={18} />
      </button>
      <span className={estilos.cuanto}>{textoCuanto(cuanto)}</span>
      <button
        type="button"
        className={vender.botonIcono}
        onClick={alElegir}
        aria-label={`Cambiar cuánto de ${nombre}`}
      >
        <Pencil size={18} />
      </button>
    </div>
  );
}

function Agregar({ nombre, alTocar }: { nombre: string; alTocar: () => void }) {
  return (
    <Boton
      variante="secundario"
      tamano="chico"
      icono={Plus}
      onClick={alTocar}
      aria-label={`Agregar ${nombre}`}
    >
      Agregar
    </Boton>
  );
}
