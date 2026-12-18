import { Campo } from '../../componentes/Campo';
import { pesos } from '../../utiles/formato';
import { textoPeso } from '../../utiles/medida';
import { leerPesada, MODOS_BALANZA, type ModoBalanza } from './pesaje';
import vender from './RegistrarVenta.module.css';
import estilos from './VentanaPeso.module.css';

/** "El importe" o "El peso": qué se va a copiar de la balanza. */
export function ElegirModo({
  modo,
  alCambiar,
}: {
  modo: ModoBalanza;
  alCambiar: (modo: ModoBalanza) => void;
}) {
  return (
    <div
      className={vender.modalidad}
      role="radiogroup"
      aria-label="Qué vas a escribir"
    >
      {MODOS_BALANZA.map(([valor, nombre]) => (
        <button
          key={valor}
          type="button"
          role="radio"
          aria-checked={modo === valor}
          className={`${vender.opcion} ${modo === valor ? vender.opcionActiva : ''}`}
          onClick={() => {
            if (valor !== modo) alCambiar(valor);
          }}
        >
          {nombre}
        </button>
      ))}
    </div>
  );
}

/**
 * El número de la balanza y, abajo, la cuenta hecha: con el importe, cuántos
 * gramos serían (así se nota si el precio de la balanza no es el de la
 * lista); con el peso, cuánto es.
 */
export function CampoBalanza({
  modo,
  texto,
  precio,
  error,
  alCambiar,
  conFoco,
}: {
  modo: ModoBalanza;
  texto: string;
  /** Por kilo. */
  precio: string;
  error: string | undefined;
  alCambiar: (texto: string) => void;
  conFoco: boolean;
}) {
  const leida = leerPesada(texto, modo, precio);
  return (
    <>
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
        onChange={(e) => alCambiar(e.target.value)}
        onFocus={(e) => e.target.select()}
        error={error}
        autoFocus={conFoco}
      />
      <p className={estilos.cuenta} aria-live="polite">
        {typeof leida === 'string' ? (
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
    </>
  );
}

/** Por qué hay que copiar el peso y no el importe: ver soloElPeso. */
export function AvisoSoloElPeso({
  precio,
  precioDeHoy,
}: {
  precio: string;
  precioDeHoy: string;
}) {
  return (
    <p className={estilos.avisoPrecio}>
      Lo pidió a {pesos(precio)} el kilo y hoy está a {pesos(precioDeHoy)}.
      Copiá el peso, no el importe: se cobra al precio que vio.
    </p>
  );
}
