import { createContext, useContext, useState, type ReactNode } from 'react';
import type { Codigo, ComercioDelUsuario, Permisos } from '../api/tipos';
import type { ClaveFuncion } from '../utiles/funciones';
import { CLAVE_COMERCIO_GUARDADO as CLAVE_GUARDADA } from './consultas';

interface ComercioActual {
  /** El comercio con el que se está trabajando. */
  comercio: ComercioDelUsuario;
  /** Todos los comercios donde trabaja (para poder cambiar). */
  comercios: ComercioDelUsuario[];
  elegir: (comercioId: Codigo) => void;
  /** ¿Puede hacer esto en el comercio actual? El dueño puede todo. */
  puede: (permiso: keyof Permisos) => boolean;
  /**
   * ¿El comercio usa esta función? Lo que el dueño apagó en Configuración
   * no se muestra (no se borra: vuelve al prenderlo).
   */
  usa: (funcion: ClaveFuncion) => boolean;
  esDueno: boolean;
}

const Contexto = createContext<ComercioActual | null>(null);

/**
 * El código del comercio elegido la última vez. Si quedó guardado un número
 * de antes (cuando la API usaba números), no coincide con ninguno y se
 * vuelve al primero: no hace falta borrarlo.
 */
function leerGuardado(): Codigo | null {
  try {
    return localStorage.getItem(CLAVE_GUARDADA);
  } catch {
    return null;
  }
}

function guardar(comercioId: Codigo): void {
  try {
    localStorage.setItem(CLAVE_GUARDADA, comercioId);
  } catch {
    // Sin almacenamiento (modo privado): se elige de nuevo la próxima vez.
  }
}

/**
 * Recuerda en qué comercio está trabajando el usuario. Casi siempre es
 * uno solo; si trabaja en varios, puede cambiar desde el encabezado.
 */
export function ProveedorComercio({
  comercios,
  children,
}: {
  comercios: ComercioDelUsuario[];
  children: ReactNode;
}) {
  const [elegido, setElegido] = useState<Codigo | null>(leerGuardado);
  const comercio = comercios.find((c) => c.id === elegido) ?? comercios[0];

  const valor: ComercioActual = {
    comercio,
    comercios,
    elegir: (comercioId) => {
      guardar(comercioId);
      setElegido(comercioId);
    },
    puede: (permiso) => comercio.permisos[permiso],
    usa: (funcion) => comercio.funciones[funcion],
    esDueno: comercio.rol === 'DUENO',
  };
  return <Contexto.Provider value={valor}>{children}</Contexto.Provider>;
}

export function useComercio(): ComercioActual {
  const valor = useContext(Contexto);
  if (!valor) {
    throw new Error('useComercio se usa dentro de ProveedorComercio');
  }
  return valor;
}
