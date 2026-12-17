import { useState, type FormEvent } from 'react';
import { Check, Plus } from 'lucide-react';
import { Boton } from '../../componentes/Boton';
import { Campo } from '../../componentes/Campo';
import { Modal } from '../../componentes/Modal';
import { importeParaCampo, leerImporte, pesos } from '../../utiles/formato';
import {
  GRAMOS_MAXIMOS,
  leerGramos,
  textoPeso,
  textoPrecio,
} from '../../utiles/medida';
import {
  pesadaPorGramos,
  pesadaPorImporte,
  type Pesada,
  type ProductoElegido,
} from './carrito';
import formularios from '../../componentes/Formulario.module.css';
import vender from './RegistrarVenta.module.css';
import estilos from './VentanaPeso.module.css';

type Modo = 'importe' | 'gramos';

const CLAVE_MODO = 'gq.balanza';

/** Cómo lo cargó la última vez: en cada negocio se hace siempre igual. */
function leerModo(): Modo {
  try {
    return localStorage.getItem(CLAVE_MODO) === 'gramos' ? 'gramos' : 'importe';
  } catch {
    return 'importe';
  }
}

function guardarModo(modo: Modo): void {
  try {
    localStorage.setItem(CLAVE_MODO, modo);
  } catch {
    // Sin almacenamiento (modo privado): vuelve a empezar por el importe.
  }
}

/** Lo que va escrito en el campo para una pesada que ya estaba. */
function textoInicial(pesada: Pesada, modo: Modo): string {
  return modo === 'importe'
    ? importeParaCampo(pesada.importe)
    : String(pesada.gramos);
}

/**
 * "¿Cuánto marca la balanza?": para lo que se vende por peso. Se copia el
 * importe que ya calculó la balanza y la app muestra cuántos gramos serían,
 * así se nota si el precio por kilo de la balanza no es el de la lista. Con
 * una balanza sin precio, se escribe el peso y la app calcula el importe.
 */
export function VentanaPeso({
  producto,
  pesada: inicial,
  alListo,
  alCerrar,
}: {
  producto: Omit<ProductoElegido, 'id'>;
  /** La que ya estaba en la venta, si se la está cambiando. */
  pesada?: Pesada;
  alListo: (pesada: Pesada) => void;
  alCerrar: () => void;
}) {
  const [modo, setModo] = useState<Modo>(() =>
    inicial?.segun === 'gramos' ? 'gramos' : inicial ? 'importe' : leerModo(),
  );
  const [texto, setTexto] = useState(() =>
    inicial ? textoInicial(inicial, modo) : '',
  );
  const [error, setError] = useState<string | null>(null);

  const leida = leerPesada(texto, modo, producto.precio);
  const pasada = leida !== null && leida.gramos > GRAMOS_MAXIMOS;

  const cambiarModo = (nuevo: Modo) => {
    if (nuevo === modo) return;
    setModo(nuevo);
    setError(null);
    // Si no tocó nada de lo que ya estaba, se muestra lo mismo de la otra
    // forma. Si escribió algo, se deja: capaz que había empezado al revés.
    if (inicial && texto === textoInicial(inicial, modo)) {
      setTexto(textoInicial(inicial, nuevo));
    }
  };

  const enviar = (evento: FormEvent) => {
    evento.preventDefault();
    if (!leida) {
      return setError(
        modo === 'importe'
          ? 'Escribí el importe, por ejemplo 1850 o 1.850,50.'
          : 'Escribí el peso en gramos (740) o en kilos con coma (0,740).',
      );
    }
    if (pasada) {
      return setError(
        `Serían ${textoPeso(leida.gramos)}: fijate si no sobra un cero.`,
      );
    }
    guardarModo(modo);
    alListo(leida);
  };

  return (
    <Modal titulo={producto.nombre} alCerrar={alCerrar}>
      <form className={formularios.formulario} onSubmit={enviar} noValidate>
        <p className={estilos.precio}>
          {textoPrecio(producto.precio, producto.medida)}
        </p>
        <div
          className={vender.modalidad}
          role="radiogroup"
          aria-label="Qué vas a escribir"
        >
          {(
            [
              ['importe', 'El importe'],
              ['gramos', 'El peso'],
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
        <Campo
          // Al cambiar de importe a peso es otro campo: el foco va ahí.
          key={modo}
          className={estilos.campo}
          etiqueta={
            modo === 'importe'
              ? '¿Cuánto marca la balanza? ($)'
              : '¿Cuánto pesa? (en gramos)'
          }
          placeholder={modo === 'importe' ? 'Ej.: 1850' : 'Ej.: 740'}
          inputMode="decimal"
          autoComplete="off"
          value={texto}
          onChange={(e) => {
            setTexto(e.target.value);
            setError(null);
          }}
          onFocus={(e) => e.target.select()}
          error={error ?? undefined}
          autoFocus
        />
        <p className={estilos.cuenta} aria-live="polite">
          {leida === null || pasada ? (
            <span className={estilos.espera}>
              {modo === 'importe'
                ? 'Acá vas a ver cuánto pesa, para comparar con la balanza.'
                : 'Acá vas a ver cuánto es.'}
            </span>
          ) : modo === 'importe' ? (
            <>
              Son unos <strong>{textoPeso(leida.gramos)}</strong>
            </>
          ) : (
            <>
              {textoPeso(leida.gramos)} son{' '}
              <strong>{pesos(leida.importe)}</strong>
            </>
          )}
        </p>
        <div className={formularios.botones}>
          <Boton variante="fantasma" onClick={alCerrar}>
            Cancelar
          </Boton>
          <Boton type="submit" icono={inicial ? Check : Plus}>
            {inicial ? 'Guardar' : 'Agregar a la venta'}
          </Boton>
        </div>
      </form>
    </Modal>
  );
}

/** Lo escrito, con su cuenta hecha; null si todavía no se entiende. */
function leerPesada(texto: string, modo: Modo, precio: string): Pesada | null {
  if (modo === 'importe') {
    const importe = leerImporte(texto);
    return importe === null ? null : pesadaPorImporte(importe, precio);
  }
  const gramos = leerGramos(texto);
  return gramos === null ? null : pesadaPorGramos(gramos, precio);
}
