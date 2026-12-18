import { useId, useState, type FormEvent } from 'react';
import { useMutation } from '@tanstack/react-query';
import { Save, TriangleAlert } from 'lucide-react';
import { api } from '../../api/api';
import { ErrorApi } from '../../api/cliente-http';
import type { CambiosProducto, Medida, Producto } from '../../api/tipos';
import { useAvisos } from '../../componentes/Avisos';
import { Boton } from '../../componentes/Boton';
import { Campo } from '../../componentes/Campo';
import { MensajeError } from '../../componentes/MensajeError';
import { Modal } from '../../componentes/Modal';
import { useComercio } from '../../sesion/comercio-actual';
import { importeParaCampo, leerImporte } from '../../utiles/formato';
import {
  cantidadCorta,
  esPorPeso,
  MEDIDAS,
  precioParaLaApi,
  precioQueSeVe,
  textoPrecio,
} from '../../utiles/medida';
import {
  cantidadParaCampo,
  errorDeCantidad,
  leerCantidad,
} from '../../utiles/stock';
import { useRefrescar } from '../../utiles/useRefrescar';
import {
  gananciaPorUnidad,
  precioConRecargo,
  textoGanancia,
} from '../../utiles/ganancia';
import formularios from '../../componentes/Formulario.module.css';
import vender from '../vender/RegistrarVenta.module.css';
import estilos from './FormularioProducto.module.css';

/** Hasta cuánto se le puede sumar al costo con la barra. */
const PORCENTAJE_MAXIMO = 150;

/**
 * Agregar un producto, o cambiarle el nombre, el costo o el precio. El
 * precio se escribe a mano o se calcula con la barra: costo + un
 * porcentaje, redondeado a los $10 (y después se puede retocar a mano).
 *
 * Al agregarlo se puede cargar cuántos hay; después, el stock solo cambia
 * con las ventas, las compras o desde "Stock" (así queda anotado quién y
 * por qué).
 *
 * También se elige cómo se vende: por unidad, por kilo o cada 100 gramos.
 * Lo que va por peso tiene el costo siempre por kilo, como se compra, y su
 * stock se escribe en kilos.
 */
export function FormularioProducto({
  producto,
  alCerrar,
}: {
  /** Sin producto, es uno nuevo. */
  producto?: Producto;
  alCerrar: () => void;
}) {
  const { comercio, usa } = useComercio();
  const avisar = useAvisos();
  const refrescar = useRefrescar();
  // Lo que el dueño apagó en Configuración no se pide.
  const conCosto = usa('usaCosto');
  const conStock = usa('usaStock');
  const [nombre, setNombre] = useState(producto?.nombre ?? '');
  const [medida, setMedida] = useState<Medida>(producto?.medida ?? 'UNIDAD');
  const [precio, setPrecio] = useState(
    producto
      ? importeParaCampo(precioQueSeVe(producto.precio, producto.medida))
      : '',
  );
  const [errorPrecio, setErrorPrecio] = useState<string | null>(null);
  const [costo, setCosto] = useState(
    producto?.costo ? importeParaCampo(producto.costo) : '',
  );
  const [errorCosto, setErrorCosto] = useState<string | null>(null);
  const [stock, setStock] = useState('');
  const [errorStock, setErrorStock] = useState<string | null>(null);
  const [minimo, setMinimo] = useState(
    producto?.stockMinimo != null
      ? cantidadParaCampo(producto.stockMinimo, producto.medida)
      : '',
  );
  const [errorMinimo, setErrorMinimo] = useState<string | null>(null);
  /**
   * El porcentaje elegido con la barra. Si después escribe el precio o el
   * costo a mano, vuelve a null y la barra muestra el que da la cuenta.
   */
  const [porcentajeElegido, setPorcentajeElegido] = useState<number | null>(
    null,
  );
  const idBarra = useId();
  const idMedida = useId();
  const porPeso = esPorPeso(medida);
  // De unidad a peso (o al revés): el precio y el costo son otra cosa.
  const cambiaDeForma =
    producto !== undefined && esPorPeso(producto.medida) !== porPeso;

  const guardar = useMutation({
    mutationFn: async ({
      precioLeido,
      costoLeido,
      stockLeido,
      minimoLeido,
    }: {
      precioLeido: string;
      /** null: no se pide (el comercio no usa costos). */
      costoLeido: string | null;
      /** undefined: no se cargó (queda "sin contar"). */
      stockLeido: number | undefined;
      /** null: sin aviso de "queda poco". */
      minimoLeido: number | null;
    }): Promise<Producto | null> => {
      if (!producto) {
        return api.productos.crear(comercio.id, {
          nombre: nombre.trim(),
          medida,
          precio: precioLeido,
          ...(costoLeido === null ? {} : { costo: costoLeido }),
          ...(stockLeido === undefined ? {} : { stock: stockLeido }),
          ...(minimoLeido === null ? {} : { stockMinimo: minimoLeido }),
        });
      }
      const cambios: CambiosProducto = {};
      if (nombre.trim() !== producto.nombre) cambios.nombre = nombre.trim();
      if (medida !== producto.medida) cambios.medida = medida;
      if (cambiaDeForma || precioLeido !== producto.precio) {
        cambios.precio = precioLeido;
      }
      if (
        costoLeido !== null &&
        (cambiaDeForma || costoLeido !== producto.costo)
      ) {
        cambios.costo = costoLeido;
      }
      // Al cambiar de forma, el mínimo de antes ya se borra solo.
      const minimoDeAntes = cambiaDeForma ? null : producto.stockMinimo;
      if (minimoLeido !== minimoDeAntes) {
        cambios.stockMinimo = minimoLeido;
      }
      if (Object.keys(cambios).length === 0) return null;
      return api.productos.modificar(comercio.id, producto.id, cambios);
    },
    onSuccess: (guardado) => {
      if (guardado) {
        avisar(
          producto
            ? `${guardado.nombre} quedó en ${textoPrecio(guardado.precio, guardado.medida)}.`
            : `${guardado.nombre} se agregó a la lista.`,
        );
        refrescar(
          'productos',
          'frecuentes',
          'resumen',
          'inventario',
          'movimientosStock',
          'costos',
        );
      }
      alCerrar();
    },
  });

  const cambiarMedida = (nueva: Medida) => {
    if (nueva === medida) return;
    if (esPorPeso(nueva) === porPeso) {
      // De "el kilo" a "los 100 g": es el mismo precio, dicho de otra forma.
      const escrito = leerImporte(precio);
      if (escrito) {
        setPrecio(
          importeParaCampo(
            precioQueSeVe(precioParaLaApi(escrito, medida), nueva),
          ),
        );
      }
    } else {
      // Lo que había era de la otra forma (24 unidades no son 24 kilos): se
      // escribe de nuevo, o vuelve si se arrepintió.
      const deAntes =
        producto && esPorPeso(producto.medida) === esPorPeso(nueva)
          ? producto
          : null;
      setStock('');
      setErrorStock(null);
      setMinimo(
        deAntes && deAntes.stockMinimo !== null
          ? cantidadParaCampo(deAntes.stockMinimo, nueva)
          : '',
      );
      setErrorMinimo(null);
      if (producto) {
        setPrecio(
          deAntes ? importeParaCampo(precioQueSeVe(deAntes.precio, nueva)) : '',
        );
        setCosto(deAntes?.costo ? importeParaCampo(deAntes.costo) : '');
      }
    }
    setMedida(nueva);
    setPorcentajeElegido(null);
    setErrorPrecio(null);
    setErrorCosto(null);
    guardar.reset();
  };

  const enviar = (evento: FormEvent) => {
    evento.preventDefault();
    // El costo es obligatorio para quien usa costos: con él se calcula la
    // ganancia. Si no los usa, ni se pide.
    const costoLeido = conCosto ? leerImporte(costo) : null;
    const precioLeido = leerPrecio(precio, medida);
    setErrorCosto(
      !conCosto || costoLeido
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
    // Las cantidades son opcionales: vacío es "no lo cargo".
    const stockLeido =
      stock.trim() === '' ? undefined : leerCantidad(stock, medida);
    const minimoLeido =
      minimo.trim() === '' ? null : leerCantidad(minimo, medida);
    setErrorStock(stockLeido === null ? errorDeCantidad(medida) : null);
    setErrorMinimo(
      minimoLeido === null && minimo.trim() !== ''
        ? errorDeCantidad(medida)
        : null,
    );
    if ((conCosto && !costoLeido) || !precioLeido) return;
    if (stockLeido === null) return;
    if (minimoLeido === null && minimo.trim() !== '') return;
    guardar.mutate({ precioLeido, costoLeido, stockLeido, minimoLeido });
  };

  const porCampo =
    guardar.error instanceof ErrorApi ? guardar.error.porCampo : {};
  const hayErrorGeneral = guardar.isError && Object.keys(porCampo).length === 0;
  const cambioElPrecio =
    producto !== undefined && leerPrecio(precio, medida) !== producto.precio;
  // Mientras escribe, cuánto gana (por unidad o por kilo) con ese precio y
  // ese costo.
  const precioEscrito = leerPrecio(precio, medida);
  const costoEscrito = leerImporte(costo);
  const ganancia =
    precioEscrito && costoEscrito
      ? textoGanancia(precioEscrito, costoEscrito, medida)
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
    setPrecio(
      importeParaCampo(
        precioQueSeVe(precioConRecargo(costoEscrito, valor, medida), medida),
      ),
    );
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

        {/* Con la venta por peso apagada, todo va por unidad (salvo para
            editar uno que ya era por peso, para poder pasarlo a unidad). */}
        {(usa('vendePorPeso') ||
          (producto !== undefined && esPorPeso(producto.medida))) && (
          <div className={estilos.comoSeVende}>
            <p id={idMedida} className={estilos.pregunta}>
              ¿Cómo se vende?
            </p>
            <div
              className={`${vender.modalidad} ${estilos.medidas}`}
              role="radiogroup"
              aria-labelledby={idMedida}
            >
              {MEDIDAS.map(([valor, texto]) => (
                <button
                  key={valor}
                  type="button"
                  role="radio"
                  aria-checked={medida === valor}
                  className={`${vender.opcion} ${medida === valor ? vender.opcionActiva : ''}`}
                  onClick={() => cambiarMedida(valor)}
                >
                  {texto}
                </button>
              ))}
            </div>
            <p className={estilos.ayuda}>
              {porPeso
                ? 'Se pesa al venderlo, y se cobra lo que marca la balanza.'
                : 'Si se pesa (pan, fiambre, queso), elegí por kilo o cada 100 g.'}
            </p>
          </div>
        )}
        {cambiaDeForma && (
          <p className={estilos.aviso}>
            <TriangleAlert size={18} aria-hidden />
            <span>
              {conCosto
                ? 'Escribí el costo y el precio de nuevo'
                : 'Escribí el precio de nuevo'}
              , ahora {porPeso ? 'por kilo o cada 100 g' : 'de cada unidad'}.
              {conStock &&
                producto.stock !== null &&
                ` El stock queda “sin contar” (figuran ${cantidadCorta(producto.stock, producto.medida)}).`}{' '}
              Las ventas ya hechas no cambian.
            </span>
          </p>
        )}

        <div className={formularios.fila}>
          {conCosto && (
            <Campo
              etiqueta={porPeso ? 'Costo por kilo' : 'Costo'}
              placeholder={porPeso ? 'Ej.: 1.500' : 'Ej.: 900'}
              inputMode="decimal"
              autoComplete="off"
              value={costo}
              onChange={(e) => {
                setCosto(e.target.value);
                setErrorCosto(null);
                setPorcentajeElegido(null);
              }}
              error={errorCosto ?? porCampo.costo}
              ayuda={ganancia ?? ayudaCosto(costo, porPeso, producto)}
              required
            />
          )}
          <Campo
            etiqueta={ETIQUETA_PRECIO[medida]}
            placeholder={medida === 'KILO' ? 'Ej.: 2.500' : 'Ej.: 1.500'}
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
              cambioElPrecio && !cambiaDeForma
                ? 'Las ventas ya hechas conservan el precio de ese momento.'
                : undefined
            }
            required
          />
        </div>

        {/* La otra forma de poner el precio: costo + un porcentaje. */}
        {conCosto && (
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
        )}

        {/* El stock: al agregarlo, cuántos hay; siempre, desde cuándo avisar. */}
        {conStock && (
          <div className={producto ? undefined : formularios.fila}>
            {!producto && (
              <Campo
                etiqueta={
                  porPeso
                    ? '¿Cuántos kilos tenés? (opcional)'
                    : '¿Cuántos tenés ahora? (opcional)'
                }
                placeholder={porPeso ? 'Ej.: 3,5' : 'Ej.: 24'}
                inputMode={porPeso ? 'decimal' : 'numeric'}
                autoComplete="off"
                value={stock}
                onChange={(e) => {
                  setStock(e.target.value);
                  setErrorStock(null);
                }}
                error={errorStock ?? porCampo.stock}
                ayuda={ayudaStock(stock, medida)}
              />
            )}
            <Campo
              etiqueta={
                porPeso
                  ? 'Avisar cuando queden (kilos, opcional)'
                  : 'Avisar cuando queden (opcional)'
              }
              placeholder={porPeso ? 'Ej.: 1,5' : 'Ej.: 5'}
              inputMode={porPeso ? 'decimal' : 'numeric'}
              autoComplete="off"
              value={minimo}
              onChange={(e) => {
                setMinimo(e.target.value);
                setErrorMinimo(null);
              }}
              error={errorMinimo ?? porCampo.stockMinimo}
              ayuda={ayudaMinimo(minimo, medida, producto)}
            />
          </div>
        )}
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

const ETIQUETA_PRECIO: Record<Medida, string> = {
  UNIDAD: 'Precio de venta',
  KILO: 'Precio por kilo',
  CIEN_GRAMOS: 'Precio cada 100 g',
};

/** El precio escrito, como lo espera la API (por kilo, si va por peso). */
function leerPrecio(texto: string, medida: Medida): string | null {
  const leido = leerImporte(texto);
  return leido && precioParaLaApi(leido, medida);
}

/** La ayuda del campo del costo, mientras no hay una cuenta que mostrar. */
function ayudaCosto(
  costo: string,
  porPeso: boolean,
  producto?: Producto,
): string {
  if (producto && producto.costo === null && costo === '') {
    return 'Este producto todavía no tiene costo: cargalo.';
  }
  const queEs = `Lo que te cuesta a vos${porPeso ? ' el kilo' : ''}`;
  return producto
    ? `${queEs}. Se actualiza solo con cada compra que cargás.`
    : `${queEs}: con eso se calcula la ganancia.`;
}

/** La ayuda del stock: por peso, cómo se entendió lo escrito. */
function ayudaStock(stock: string, medida: Medida): string {
  const leido = leerCantidad(stock, medida);
  return esPorPeso(medida) && leido !== null
    ? `Son ${cantidadCorta(leido, medida)}.`
    : 'Si lo dejás vacío, queda “sin contar” y lo cargás después.';
}

/** La ayuda del campo "Avisar cuando queden". */
function ayudaMinimo(
  minimo: string,
  medida: Medida,
  producto?: Producto,
): string {
  const leido = leerCantidad(minimo, medida);
  const aviso =
    leido === null
      ? minimo.trim() === ''
        ? 'Vacío: sin aviso de “queda poco”.'
        : errorDeCantidad(medida)
      : `Va a figurar en “Para reponer” con ${cantidadCorta(leido, medida)} o menos.`;
  // Al editar, cómo se cambia el stock.
  return producto
    ? `${aviso} Para cambiar ${esPorPeso(medida) ? 'cuánto' : 'cuántos'} hay, usá el botón “Stock”.`
    : aviso;
}
