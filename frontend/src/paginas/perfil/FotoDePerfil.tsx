import {
  useEffect,
  useRef,
  useState,
  type KeyboardEvent,
  type PointerEvent,
  type RefObject,
} from 'react';
import { useMutation } from '@tanstack/react-query';
import { Camera, ImageUp, Save, Trash2, ZoomIn, ZoomOut } from 'lucide-react';
import { api } from '../../api/api';
import { ErrorApi } from '../../api/cliente-http';
import type { Perfil } from '../../api/tipos';
import { useAvisos } from '../../componentes/Avisos';
import { Boton } from '../../componentes/Boton';
import { Cargando } from '../../componentes/Cargando';
import { Confirmar } from '../../componentes/Confirmar';
import { MensajeError } from '../../componentes/MensajeError';
import { Modal } from '../../componentes/Modal';
import { useGuardarPerfil } from '../../sesion/sesion';
import { useRefrescar } from '../../utiles/useRefrescar';
import {
  conZoom,
  encuadreInicial,
  escala,
  LADO_FOTO,
  LADO_VISOR,
  mover,
  recorte,
  ZOOM_MAXIMO,
  type Encuadre,
  type Tamano,
} from './recorte-foto';
import formularios from '../../componentes/Formulario.module.css';
import estilos from './FotoDePerfil.module.css';

/** Lo más que puede pesar la foto: lo mismo que acepta la API. */
const PESO_MAXIMO = 60 * 1024;
/** Cuánto se mueve la foto con cada flecha del teclado. */
const PASO_TECLADO = 10;

/**
 * "Subir foto" / "Cambiar foto" y "Quitar". Al elegir una imagen (de los
 * archivos, o de la galería o la cámara en el celular) se abre la ventana
 * para encuadrarla.
 */
export function BotonesFoto({ perfil }: { perfil: Perfil }) {
  const avisar = useAvisos();
  const guardarPerfil = useGuardarPerfil();
  const refrescar = useRefrescar();
  const entrada = useRef<HTMLInputElement>(null);
  const [archivo, setArchivo] = useState<File | null>(null);
  const [quitando, setQuitando] = useState(false);

  const quitar = useMutation({
    mutationFn: api.auth.quitarFoto,
    onSuccess: (nuevo) => {
      guardarPerfil(nuevo);
      refrescar('empleados', 'clientes');
      setQuitando(false);
      avisar('Se quitó tu foto.');
    },
  });

  return (
    <div className={estilos.botones}>
      <Boton
        variante="suave"
        tamano="chico"
        icono={Camera}
        onClick={() => entrada.current?.click()}
      >
        {perfil.foto ? 'Cambiar foto' : 'Subir foto'}
      </Boton>
      {perfil.foto && (
        <Boton
          variante="fantasma"
          tamano="chico"
          icono={Trash2}
          onClick={() => {
            quitar.reset();
            setQuitando(true);
          }}
        >
          Quitar
        </Boton>
      )}
      <EntradaFoto
        referencia={entrada}
        alElegir={(elegido) => setArchivo(elegido)}
      />

      {archivo && (
        <VentanaFoto archivo={archivo} alCerrar={() => setArchivo(null)} />
      )}
      {quitando && (
        <Confirmar
          titulo="¿Quitar tu foto?"
          textoConfirmar="Quitar foto"
          cargando={quitar.isPending}
          error={quitar.error}
          alConfirmar={() => quitar.mutate()}
          alCerrar={() => setQuitando(false)}
        >
          <p>
            En lugar de tu cara se van a ver tus iniciales. Podés subir otra
            foto cuando quieras.
          </p>
        </Confirmar>
      )}
    </div>
  );
}

/** El selector de archivos del navegador, escondido (lo abre un botón). */
function EntradaFoto({
  referencia,
  alElegir,
}: {
  referencia: RefObject<HTMLInputElement | null>;
  alElegir: (archivo: File) => void;
}) {
  return (
    <input
      ref={referencia}
      type="file"
      // En el celular ofrece la galería y la cámara.
      accept="image/*"
      hidden
      onChange={(evento) => {
        const archivo = evento.target.files?.[0];
        // Así se puede volver a elegir el mismo archivo.
        evento.target.value = '';
        if (archivo) alElegir(archivo);
      }}
    />
  );
}

/** Ventana para encuadrar la foto elegida y guardarla. */
function VentanaFoto({
  archivo,
  alCerrar,
}: {
  archivo: File;
  alCerrar: () => void;
}) {
  const entrada = useRef<HTMLInputElement>(null);
  // "vez" cambia con cada archivo: el encuadre empieza de cero.
  const [elegido, setElegido] = useState({ archivo, vez: 0 });
  return (
    <Modal titulo="Tu foto de perfil" alCerrar={alCerrar}>
      <Encuadrar
        key={elegido.vez}
        archivo={elegido.archivo}
        alElegirOtra={() => entrada.current?.click()}
        alCerrar={alCerrar}
      />
      <EntradaFoto
        referencia={entrada}
        alElegir={(otro) =>
          setElegido((antes) => ({ archivo: otro, vez: antes.vez + 1 }))
        }
      />
    </Modal>
  );
}

interface FotoAbierta {
  elemento: HTMLImageElement;
  url: string;
  tamano: Tamano;
}

function Encuadrar({
  archivo,
  alElegirOtra,
  alCerrar,
}: {
  archivo: File;
  alElegirOtra: () => void;
  alCerrar: () => void;
}) {
  const avisar = useAvisos();
  const guardarPerfil = useGuardarPerfil();
  const refrescar = useRefrescar();
  const [foto, setFoto] = useState<FotoAbierta | null>(null);
  const [encuadre, setEncuadre] = useState<Encuadre | null>(null);
  const [noAbre, setNoAbre] = useState(false);
  // Dónde estaba el dedo (o el mouse) en el último movimiento.
  const arrastre = useRef<{ x: number; y: number } | null>(null);

  // Abre la imagen elegida. Si el navegador no la puede leer (no es una
  // imagen, o es un formato raro como HEIC en la compu), avisa.
  useEffect(() => {
    const url = URL.createObjectURL(archivo);
    const elemento = new Image();
    let vigente = true;
    elemento.onload = () => {
      if (!vigente) return;
      const tamano = {
        ancho: elemento.naturalWidth,
        alto: elemento.naturalHeight,
      };
      setFoto({ elemento, url, tamano });
      setEncuadre(encuadreInicial(tamano));
    };
    elemento.onerror = () => {
      if (vigente) setNoAbre(true);
    };
    elemento.src = url;
    return () => {
      vigente = false;
      URL.revokeObjectURL(url);
    };
  }, [archivo]);

  const guardar = useMutation({
    mutationFn: async () =>
      api.auth.subirFoto(await recortarFoto(foto!, encuadre!)),
    onSuccess: (nuevo) => {
      guardarPerfil(nuevo);
      refrescar('empleados', 'clientes');
      avisar('Se guardó tu foto.');
      alCerrar();
    },
  });

  if (noAbre) {
    return (
      <>
        <MensajeError error="No pudimos abrir ese archivo. Elegí una foto JPG, PNG o WebP." />
        <div className={formularios.botones}>
          <Boton variante="fantasma" onClick={alCerrar}>
            Cancelar
          </Boton>
          <Boton icono={ImageUp} onClick={alElegirOtra}>
            Elegir otra
          </Boton>
        </div>
      </>
    );
  }
  if (!foto || !encuadre) return <Cargando />;

  const moverFoto = (dx: number, dy: number) =>
    setEncuadre((actual) => actual && mover(actual, dx, dy, foto.tamano));
  const acercar = (zoom: number) =>
    setEncuadre((actual) => actual && conZoom(actual, zoom, foto.tamano));

  const alPresionar = (evento: PointerEvent<HTMLDivElement>) => {
    evento.currentTarget.setPointerCapture(evento.pointerId);
    arrastre.current = { x: evento.clientX, y: evento.clientY };
  };
  const alArrastrar = (evento: PointerEvent<HTMLDivElement>) => {
    const antes = arrastre.current;
    if (!antes) return;
    arrastre.current = { x: evento.clientX, y: evento.clientY };
    moverFoto(evento.clientX - antes.x, evento.clientY - antes.y);
  };
  const alSoltar = () => {
    arrastre.current = null;
  };
  const conTeclado = (evento: KeyboardEvent<HTMLDivElement>) => {
    const movimientos: Record<string, [number, number]> = {
      ArrowLeft: [-PASO_TECLADO, 0],
      ArrowRight: [PASO_TECLADO, 0],
      ArrowUp: [0, -PASO_TECLADO],
      ArrowDown: [0, PASO_TECLADO],
    };
    const movimiento = movimientos[evento.key];
    if (movimiento) moverFoto(...movimiento);
    else if (evento.key === '+') acercar(encuadre.zoom + 0.1);
    else if (evento.key === '-') acercar(encuadre.zoom - 0.1);
    else return;
    evento.preventDefault();
  };

  const k = escala(foto.tamano, encuadre.zoom);
  const errorGuardar = guardar.error;

  return (
    <div className={estilos.encuadre}>
      <p className={formularios.ayuda}>
        Arrastrá la foto para moverla y usá la barra para acercarla. Lo que
        queda adentro del círculo es lo que se va a ver.
      </p>
      <div
        className={estilos.visor}
        style={{ width: LADO_VISOR, height: LADO_VISOR }}
        role="group"
        aria-label="Encuadre de la foto. Se mueve con las flechas y se acerca con + y -."
        tabIndex={0}
        onPointerDown={alPresionar}
        onPointerMove={alArrastrar}
        onPointerUp={alSoltar}
        onPointerCancel={alSoltar}
        onKeyDown={conTeclado}
      >
        <img
          src={foto.url}
          alt=""
          draggable={false}
          className={estilos.imagen}
          style={{
            width: foto.tamano.ancho * k,
            height: foto.tamano.alto * k,
            transform: `translate(${encuadre.x}px, ${encuadre.y}px)`,
          }}
        />
      </div>

      <label className={estilos.zoom}>
        <ZoomOut size={20} aria-hidden />
        <span className="solo-lector">Acercar o alejar la foto</span>
        <input
          type="range"
          min={1}
          max={ZOOM_MAXIMO}
          step={0.01}
          value={encuadre.zoom}
          onChange={(evento) => acercar(Number(evento.target.value))}
        />
        <ZoomIn size={20} aria-hidden />
      </label>
      <Boton
        variante="fantasma"
        tamano="chico"
        icono={ImageUp}
        className={estilos.elegirOtra}
        onClick={alElegirOtra}
      >
        Elegir otra foto
      </Boton>

      {errorGuardar && (
        <MensajeError
          error={
            errorGuardar instanceof ErrorApi
              ? errorGuardar
              : errorGuardar.message
          }
        />
      )}
      <div className={formularios.botones}>
        <Boton variante="fantasma" onClick={alCerrar}>
          Cancelar
        </Boton>
        <Boton
          icono={Save}
          cargando={guardar.isPending}
          onClick={() => guardar.mutate()}
        >
          Guardar foto
        </Boton>
      </div>
    </div>
  );
}

/**
 * Dibuja lo que se ve en el círculo en un cuadrado de 256x256 y lo pasa a
 * JPG. Si pesa más de lo que acepta la API, prueba con menos calidad.
 * Devuelve la imagen en base64, como la espera la API.
 */
async function recortarFoto(
  foto: FotoAbierta,
  encuadre: Encuadre,
): Promise<string> {
  const lienzo = document.createElement('canvas');
  lienzo.width = LADO_FOTO;
  lienzo.height = LADO_FOTO;
  const dibujo = lienzo.getContext('2d');
  if (!dibujo) throw new Error('Tu navegador no pudo preparar la foto.');
  // Fondo blanco: un PNG con partes transparentes quedaría negro en JPG.
  dibujo.fillStyle = '#ffffff';
  dibujo.fillRect(0, 0, LADO_FOTO, LADO_FOTO);
  dibujo.imageSmoothingQuality = 'high';
  const parte = recorte(encuadre, foto.tamano);
  dibujo.drawImage(
    foto.elemento,
    parte.x,
    parte.y,
    parte.lado,
    parte.lado,
    0,
    0,
    LADO_FOTO,
    LADO_FOTO,
  );

  for (const calidad of [0.88, 0.75, 0.6]) {
    const imagen = await new Promise<Blob | null>((listo) =>
      lienzo.toBlob(listo, 'image/jpeg', calidad),
    );
    if (imagen && imagen.size <= PESO_MAXIMO) return enBase64(imagen);
  }
  throw new Error('No pudimos achicar la foto lo suficiente. Probá con otra.');
}

/** El contenido de la imagen en base64 (sin el "data:image/jpeg;base64,"). */
function enBase64(imagen: Blob): Promise<string> {
  return new Promise((listo, fallo) => {
    const lector = new FileReader();
    lector.onload = () => listo(String(lector.result).split(',')[1] ?? '');
    lector.onerror = () => fallo(new Error('No pudimos leer la foto.'));
    lector.readAsDataURL(imagen);
  });
}
