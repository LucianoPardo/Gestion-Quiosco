import { useState, type FormEvent } from 'react';
import { Check, Plus } from 'lucide-react';
import type { ProductoParaPedir } from '../../api/tipos';
import { Boton } from '../../componentes/Boton';
import { Campo } from '../../componentes/Campo';
import { Modal } from '../../componentes/Modal';
import { pesos } from '../../utiles/formato';
import {
  importePorGramos,
  leerGramos,
  textoPeso,
  textoPrecio,
} from '../../utiles/medida';
import {
  GRAMOS_MAXIMOS_DEL_PEDIDO,
  GRAMOS_MINIMOS_DEL_PEDIDO,
  MAXIMO_POR_PRODUCTO,
  type Cuanto,
} from '../../utiles/pedidos';
import formularios from '../../componentes/Formulario.module.css';
import vender from '../vender/RegistrarVenta.module.css';
import peso from '../vender/VentanaPeso.module.css';

type Modo = 'gramos' | 'piezas';

/** Lo que más se pide en el mostrador. */
const PESOS_COMUNES: Array<[string, number]> = [
  ['100 g', 100],
  ['¼ kilo', 250],
  ['½ kilo', 500],
  ['1 kilo', 1000],
];

/**
 * "¿Cuánto querés?", de algo que se pesa: como se pide en el mostrador, por
 * peso ("medio kilo") o por cantidad ("5 bollitos"). El importe exacto sale
 * de la balanza, así que acá se dice que el total se confirma después.
 */
export function VentanaCuanto({
  producto,
  cuanto: inicial,
  alListo,
  alCerrar,
}: {
  producto: ProductoParaPedir;
  /** Lo que ya había elegido, si lo está cambiando. */
  cuanto?: Cuanto;
  alListo: (cuanto: Cuanto) => void;
  alCerrar: () => void;
}) {
  const [modo, setModo] = useState<Modo>(
    inicial && 'piezas' in inicial ? 'piezas' : 'gramos',
  );
  const [texto, setTexto] = useState(() => {
    if (!inicial) return '';
    return String('gramos' in inicial ? inicial.gramos : piezasDe(inicial));
  });
  const [error, setError] = useState<string | null>(null);

  const leido = leerCuanto(texto, modo);

  const escribir = (nuevo: string) => {
    setTexto(nuevo);
    setError(null);
  };
  const cambiarModo = (nuevo: Modo) => {
    if (nuevo === modo) return;
    setModo(nuevo);
    // "500" gramos no son 500 bollitos: empieza de nuevo.
    escribir('');
  };
  const enviar = (evento: FormEvent) => {
    evento.preventDefault();
    if (typeof leido === 'string') return setError(leido);
    alListo(leido);
  };

  return (
    <Modal titulo={`¿Cuánto querés de ${producto.nombre}?`} alCerrar={alCerrar}>
      <form className={formularios.formulario} onSubmit={enviar} noValidate>
        <p className={peso.precio}>
          {textoPrecio(producto.precio, producto.medida)}
        </p>
        <div
          className={vender.modalidad}
          role="radiogroup"
          aria-label="Cómo lo querés pedir"
        >
          {(
            [
              ['gramos', 'Por peso'],
              ['piezas', 'Por cantidad'],
            ] as const
          ).map(([valor, nombre]) => (
            <button
              key={valor}
              type="button"
              role="radio"
              aria-checked={modo === valor}
              className={`${vender.opcion} ${modo === valor ? vender.opcionActiva : ''}`}
              onClick={() => cambiarModo(valor)}
            >
              {nombre}
            </button>
          ))}
        </div>
        {modo === 'gramos' && (
          <div className={vender.chips}>
            {PESOS_COMUNES.map(([nombre, gramos]) => (
              <button
                key={gramos}
                type="button"
                className={vender.chip}
                onClick={() => escribir(String(gramos))}
              >
                {nombre}
              </button>
            ))}
          </div>
        )}
        <Campo
          // Al cambiar de peso a cantidad es otro campo: el foco va ahí.
          key={modo}
          className={peso.campo}
          etiqueta={modo === 'gramos' ? 'Peso (en gramos)' : '¿Cuántos?'}
          placeholder={modo === 'gramos' ? 'Ej.: 300' : 'Ej.: 5'}
          inputMode={modo === 'gramos' ? 'decimal' : 'numeric'}
          autoComplete="off"
          value={texto}
          onChange={(e) => escribir(e.target.value)}
          onFocus={(e) => e.target.select()}
          error={error ?? undefined}
          autoFocus
        />
        <p className={peso.cuenta} aria-live="polite">
          {modo === 'piezas' ? (
            <span className={peso.espera}>
              Los pesan al preparar tu pedido, y ahí vas a ver cuánto es.
            </span>
          ) : typeof leido !== 'string' && 'gramos' in leido ? (
            <>
              {textoPeso(leido.gramos)} son unos{' '}
              <strong>
                {pesos(importePorGramos(leido.gramos, producto.precio))}
              </strong>
              <br />
              <span className={peso.espera}>
                Puede pesar un poquito más o menos: se confirma al pesarlo.
              </span>
            </>
          ) : (
            <span className={peso.espera}>
              Acá vas a ver más o menos cuánto es.
            </span>
          )}
        </p>
        <div className={formularios.botones}>
          <Boton variante="fantasma" onClick={alCerrar}>
            Cancelar
          </Boton>
          <Boton type="submit" icono={inicial ? Check : Plus}>
            {inicial ? 'Guardar' : 'Agregar al pedido'}
          </Boton>
        </div>
      </form>
    </Modal>
  );
}

function piezasDe(cuanto: Cuanto): number | '' {
  return 'piezas' in cuanto ? cuanto.piezas : '';
}

/** Lo escrito; o qué hay que corregir, para mostrarlo. */
function leerCuanto(texto: string, modo: Modo): Cuanto | string {
  if (modo === 'piezas') {
    const piezas = /^\d+$/.test(texto.trim()) ? Number(texto) : 0;
    return piezas >= 1 && piezas <= MAXIMO_POR_PRODUCTO
      ? { piezas }
      : `Escribí cuántos querés, de 1 a ${MAXIMO_POR_PRODUCTO}.`;
  }
  const gramos = leerGramos(texto);
  if (gramos === null) {
    return 'Escribí el peso en gramos (300) o en kilos con coma (1,5).';
  }
  if (gramos < GRAMOS_MINIMOS_DEL_PEDIDO) {
    return `Lo mínimo son ${textoPeso(GRAMOS_MINIMOS_DEL_PEDIDO)}.`;
  }
  if (gramos > GRAMOS_MAXIMOS_DEL_PEDIDO) {
    return `Podés pedir hasta ${textoPeso(GRAMOS_MAXIMOS_DEL_PEDIDO)} de cada producto.`;
  }
  return { gramos };
}
