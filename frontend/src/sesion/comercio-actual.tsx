import { createContext, useContext, useState, type ReactNode } from 'react';
import type { ComercioDelUsuario, Permisos } from '../api/tipos';
import { CLAVE_COMERCIO_GUARDADO as CLAVE_GUARDADA } from './consultas';

interface ComercioActual {
  /** El comercio con el que se está trabajando. */
  comercio: ComercioDelUsuario;
  /** Todos los comercios donde trabaja (para poder cambiar). */
  comercios: ComercioDelUsuario[];
  elegir: (comercioId: number) => void;
  /** ¿Puede hacer esto en el comercio actual? El dueño puede todo. */
  puede: (permiso: keyof Permisos) => boolean;
  esDueno: boolean;
}

const Contexto = createContext<ComercioActual | null>(null);

function leerGuardado(): number | null {
  try {
    const valor = localStorage.getItem(CLAVE_GUARDADA);
    return valor ? Number(valor) : null;
  } catch {
    return null;
  }
}

function guardar(comercioId: number): void {
  try {
    localStorage.setItem(CLAVE_GUARDADA, String(comercioId));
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
  const [elegido, setElegido] = useState<number | null>(leerGuardado);
  const comercio = comercios.find((c) => c.id === elegido) ?? comercios[0];

  const valor: ComercioActual = {
    comercio,
    comercios,
    elegir: (comercioId) => {
      guardar(comercioId);
      setElegido(comercioId);
    },
    puede: (permiso) => comercio.permisos[permiso],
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
