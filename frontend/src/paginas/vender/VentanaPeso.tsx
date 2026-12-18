import { useState, type FormEvent } from 'react';
import { Check, Plus } from 'lucide-react';
import { Boton } from '../../componentes/Boton';
import { Modal } from '../../componentes/Modal';
import { textoPrecio } from '../../utiles/medida';
import { AvisoSoloElPeso, CampoBalanza, ElegirModo } from './CampoBalanza';
import type { Pesada, ProductoElegido } from './carrito';
import {
  guardarModo,
  leerModo,
  leerPesada,
  soloElPeso,
  textoInicial,
  type ModoBalanza,
} from './pesaje';
import formularios from '../../componentes/Formulario.module.css';
import estilos from './VentanaPeso.module.css';

/**
 * "¿Cuánto marca la balanza?": para lo que se vende por peso. Se copia el
 * importe que ya calculó la balanza y la app muestra cuántos gramos serían,
 * así se nota si el precio por kilo de la balanza no es el de la lista. Con
 * una balanza sin precio, se escribe el peso y la app calcula el importe.
 */
export function VentanaPeso({
  producto,
  pidio,
  pesada: inicial,
  alListo,
  alCerrar,
}: {
  producto: Omit<ProductoElegido, 'id'>;
  /** Si es de un pedido, lo que pidió: "5" o "500 g". */
  pidio?: string;
  /** La que ya estaba en la venta, si se la está cambiando. */
  pesada?: Pesada;
  alListo: (pesada: Pesada) => void;
  alCerrar: () => void;
}) {
  const soloPeso = soloElPeso(producto);
  const [modo, setModo] = useState<ModoBalanza>(() => {
    if (soloPeso || inicial?.segun === 'gramos') return 'gramos';
    return inicial ? 'importe' : leerModo();
  });
  const [texto, setTexto] = useState(() =>
    inicial ? textoInicial(inicial, modo) : '',
  );
  const [error, setError] = useState<string | null>(null);

  const cambiarModo = (nuevo: ModoBalanza) => {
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
    const leida = leerPesada(texto, modo, producto.precio);
    if (typeof leida === 'string') return setError(leida);
    if (!soloPeso) guardarModo(modo);
    alListo(leida);
  };

  return (
    <Modal titulo={producto.nombre} alCerrar={alCerrar}>
      <form className={formularios.formulario} onSubmit={enviar} noValidate>
        <p className={estilos.precio}>
          {pidio && `Pidió ${pidio} · `}
          {textoPrecio(producto.precio, producto.medida)}
        </p>
        {soloPeso ? (
          <AvisoSoloElPeso
            precio={producto.precio}
            precioDeHoy={producto.precioDeHoy!}
          />
        ) : (
          <ElegirModo modo={modo} alCambiar={cambiarModo} />
        )}
        <CampoBalanza
          modo={modo}
          texto={texto}
          precio={producto.precio}
          error={error ?? undefined}
          alCambiar={(nuevo) => {
            setTexto(nuevo);
            setError(null);
          }}
          conFoco
        />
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
