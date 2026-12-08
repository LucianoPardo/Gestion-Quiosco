import { useId, useState, type FormEvent } from 'react';
import { useMutation } from '@tanstack/react-query';
import { Save } from 'lucide-react';
import { api } from '../../api/api';
import { ErrorApi } from '../../api/cliente-http';
import type { CambiosProducto, Producto } from '../../api/tipos';
import { useAvisos } from '../../componentes/Avisos';
import { Boton } from '../../componentes/Boton';
import { Campo } from '../../componentes/Campo';
import { MensajeError } from '../../componentes/MensajeError';
import { Modal } from '../../componentes/Modal';
import { useComercio } from '../../sesion/comercio-actual';
import { importeParaCampo, leerImporte, pesos } from '../../utiles/formato';
import { useRefrescar } from '../../utiles/useRefrescar';
import {
  gananciaPorUnidad,
  precioConRecargo,
  textoGanancia,
} from '../../utiles/ganancia';
import formularios from '../../componentes/Formulario.module.css';
import estilos from './FormularioProducto.module.css';

/** Hasta cuánto se le puede sumar al costo con la barra. */
const PORCENTAJE_MAXIMO = 150;

/**
 * Agregar un producto, o cambiarle el nombre, el costo o el precio. El
 * precio se escribe a mano o se calcula con la barra: costo + un
 * porcentaje, redondeado a los $10 (y después se puede retocar a mano).
 */
export function FormularioProducto({
  producto,
  alCerrar,
}: {
  /** Sin producto, es uno nuevo. */
  producto?: Producto;
  alCerrar: () => void;
}) {
  const { comercio } = useComercio();
  const avisar = useAvisos();
  const refrescar = useRefrescar();
  const [nombre, setNombre] = useState(producto?.nombre ?? '');
  const [precio, setPrecio] = useState(
    producto ? importeParaCampo(producto.precio) : '',
  );
  const [errorPrecio, setErrorPrecio] = useState<string | null>(null);
  const [costo, setCosto] = useState(
    producto?.costo ? importeParaCampo(producto.costo) : '',
  );
  const [errorCosto, setErrorCosto] = useState<string | null>(null);
  /**
   * El porcentaje elegido con la barra. Si después escribe el precio o el
   * costo a mano, vuelve a null y la barra muestra el que da la cuenta.
   */
  const [porcentajeElegido, setPorcentajeElegido] = useState<number | null>(
    null,
  );
  const idBarra = useId();

  const guardar = useMutation({
    mutationFn: async ({
      precioLeido,
      costoLeido,
    }: {
      precioLeido: string;
      costoLeido: string;
    }): Promise<Producto | null> => {
      if (!producto) {
        return api.productos.crear(comercio.id, {
          nombre: nombre.trim(),
          precio: precioLeido,
          costo: costoLeido,
        });
      }
      const cambios: CambiosProducto = {};
      if (nombre.trim() !== producto.nombre) cambios.nombre = nombre.trim();
      if (precioLeido !== producto.precio) cambios.precio = precioLeido;
      if (costoLeido !== producto.costo) cambios.costo = costoLeido;
      if (Object.keys(cambios).length === 0) return null;
      return api.productos.modificar(comercio.id, producto.id, cambios);
    },
    onSuccess: (guardado) => {
      if (guardado) {
        avisar(
          producto
            ? `${guardado.nombre} quedó en ${pesos(guardado.precio)}.`
            : `${guardado.nombre} se agregó a la lista.`,
        );
        refrescar('productos', 'frecuentes');
      }
      alCerrar();
    },
  });

  const enviar = (evento: FormEvent) => {
    evento.preventDefault();
    // El costo es obligatorio: con él se calcula la ganancia.
    const costoLeido = leerImporte(costo);
    const precioLeido = leerImporte(precio);
    setErrorCosto(
      costoLeido
        ? null
        : costo.trim() === ''
          ? 'Escribí cuánto te cuesta a vos (es obligatorio).'
          : 'Escribí un costo válido, por ejemplo 900 o 900,50.',
    );
    setErrorPrecio(
      precioLeido
        ? null
        : 'Escribí un precio válido, por ejemplo 1500 o 1.500,50.',
    );
    if (!costoLeido || !precioLeido) return;
    guardar.mutate({ precioLeido, costoLeido });
  };

  const porCampo =
    guardar.error instanceof ErrorApi ? guardar.error.porCampo : {};
  const hayErrorGeneral = guardar.isError && Object.keys(porCampo).length === 0;
  const cambioElPrecio =
    producto !== undefined && leerImporte(precio) !== producto.precio;
  // Mientras escribe, cuánto gana por unidad con ese precio y ese costo.
  const precioEscrito = leerImporte(precio);
  const costoEscrito = leerImporte(costo);
  const ganancia =
    precioEscrito && costoEscrito
      ? textoGanancia(precioEscrito, costoEscrito)
      : null;
  // La barra: el porcentaje que eligió, o el que da el precio escrito.
  const porcentajeDelPrecio =
    precioEscrito && costoEscrito
      ? (gananciaPorUnidad(precioEscrito, costoEscrito)?.porcentaje ?? null)
      : null;
  const porcentaje = porcentajeElegido ?? porcentajeDelPrecio;
  const posicionBarra = Math.min(
    Math.max(porcentaje ?? 0, 0),
    PORCENTAJE_MAXIMO,
  );
  const moverBarra = (valor: number) => {
    if (!costoEscrito) return;
    setPorcentajeElegido(valor);
    setPrecio(importeParaCampo(precioConRecargo(costoEscrito, valor)));
    setErrorPrecio(null);
  };

  return (
    <Modal
      titulo={producto ? `Editar ${producto.nombre}` : 'Agregar producto'}
      alCerrar={alCerrar}
    >
      <form className={formularios.formulario} onSubmit={enviar} noValidate>
        <Campo
          etiqueta="Nombre"
          placeholder="Ej.: Alfajor triple"
          maxLength={120}
          value={nombre}
          onChange={(e) => setNombre(e.target.value)}
          error={porCampo.nombre}
          required
          autoFocus
        />
        <div className={formularios.fila}>
          <Campo
            etiqueta="Costo"
            placeholder="Ej.: 900"
            inputMode="decimal"
            autoComplete="off"
            value={costo}
            onChange={(e) => {
              setCosto(e.target.value);
              setErrorCosto(null);
              setPorcentajeElegido(null);
            }}
            error={errorCosto ?? porCampo.costo}
            ayuda={
              ganancia ??
              (producto && producto.costo === null && costo === ''
                ? 'Este producto todavía no tiene costo: cargalo.'
                : 'Lo que te cuesta a vos: con eso se calcula la ganancia.')
            }
            required
          />
          <Campo
            etiqueta="Precio de venta"
            placeholder="Ej.: 1.500"
            inputMode="decimal"
            autoComplete="off"
            value={precio}
            onChange={(e) => {
              setPrecio(e.target.value);
              setErrorPrecio(null);
              setPorcentajeElegido(null);
            }}
            error={errorPrecio ?? porCampo.precio}
            ayuda={
              cambioElPrecio
                ? 'Las ventas ya hechas conservan el precio de ese momento.'
                : undefined
            }
            required
          />
        </div>

        {/* La otra forma de poner el precio: costo + un porcentaje. */}
        <div
          className={`${estilos.porcentaje} ${costoEscrito ? '' : estilos.apagado}`}
        >
          <div className={estilos.encabezado}>
            <label htmlFor={idBarra}>
              Calcular el precio con un porcentaje
            </label>
            <output htmlFor={idBarra} className={estilos.valor}>
              {porcentaje === null ? '—' : `${porcentaje}%`}
            </output>
          </div>
          <input
            id={idBarra}
            type="range"
            className={estilos.barra}
            min={0}
            max={PORCENTAJE_MAXIMO}
            step={1}
            value={posicionBarra}
            disabled={!costoEscrito}
            aria-valuetext={
              porcentaje === null
                ? 'Sin precio'
                : `${porcentaje}% sobre el costo`
            }
            onChange={(e) => moverBarra(Number(e.target.value))}
          />
          <p className={estilos.ayuda}>
            {costoEscrito
              ? 'Mové la barra para sumarle un porcentaje al costo. El precio se redondea a los $10, y lo podés cambiar a mano.'
              : 'Escribí el costo para poder calcular el precio con un porcentaje.'}
          </p>
        </div>
        {hayErrorGeneral && <MensajeError error={guardar.error} />}
        <div className={formularios.botones}>
          <Boton variante="fantasma" onClick={alCerrar}>
            Cancelar
          </Boton>
          <Boton type="submit" icono={Save} cargando={guardar.isPending}>
            {producto ? 'Guardar cambios' : 'Agregar'}
          </Boton>
        </div>
      </form>
    </Modal>
  );
}
