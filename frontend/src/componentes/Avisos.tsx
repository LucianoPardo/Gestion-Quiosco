import {
  createContext,
  useCallback,
  useContext,
  useState,
  type ReactNode,
} from 'react';
import { CircleCheck, Info, X } from 'lucide-react';
import estilos from './Avisos.module.css';

type TipoAviso = 'exito' | 'info';
interface Aviso {
  id: number;
  texto: string;
  tipo: TipoAviso;
}

const Contexto = createContext<
  ((texto: string, tipo?: TipoAviso) => void) | null
>(null);

let siguienteId = 1;

/** Avisos que aparecen un rato abajo a la derecha ("Venta registrada"). */
export function ProveedorAvisos({ children }: { children: ReactNode }) {
  const [avisos, setAvisos] = useState<Aviso[]>([]);

  const cerrar = useCallback((id: number) => {
    setAvisos((actuales) => actuales.filter((a) => a.id !== id));
  }, []);

  const mostrar = useCallback(
    (texto: string, tipo: TipoAviso = 'exito') => {
      const id = siguienteId++;
      setAvisos((actuales) => [...actuales, { id, texto, tipo }]);
      setTimeout(() => cerrar(id), 4500);
    },
    [cerrar],
  );

  return (
    <Contexto.Provider value={mostrar}>
      {children}
      <div className={estilos.contenedor} aria-live="polite">
        {avisos.map((aviso) => (
          <div
            key={aviso.id}
            className={`${estilos.aviso} ${estilos[aviso.tipo]}`}
          >
            {aviso.tipo === 'exito' ? (
              <CircleCheck size={20} aria-hidden />
            ) : (
              <Info size={20} aria-hidden />
            )}
            <span>{aviso.texto}</span>
            <button
              type="button"
              className={estilos.cerrar}
              onClick={() => cerrar(aviso.id)}
              aria-label="Cerrar aviso"
            >
              <X size={16} />
            </button>
          </div>
        ))}
      </div>
    </Contexto.Provider>
  );
}

export function useAvisos() {
  const mostrar = useContext(Contexto);
  if (!mostrar) throw new Error('useAvisos se usa dentro de ProveedorAvisos');
  return mostrar;
}
