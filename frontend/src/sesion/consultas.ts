import { QueryCache, QueryClient } from '@tanstack/react-query';
import { ErrorApi } from '../api/cliente-http';

/** Clave con la que se guarda el perfil del usuario con sesión. */
export const CLAVE_PERFIL = ['perfil'] as const;

/** Dónde se recuerda el comercio elegido (ver comercio-actual.tsx). */
export const CLAVE_COMERCIO_GUARDADO = 'gq.comercio';

/**
 * Olvida lo que se trajo de la API con la sesión que terminó (menos el
 * perfil) y el comercio elegido. Se usa cada vez que cambia la cuenta:
 * así, si otra persona entra en el mismo navegador (un celular
 * compartido), no ve nada de la anterior, ni por un instante.
 */
export function olvidarDatosDeLaSesion(): void {
  clienteConsultas.removeQueries({
    predicate: (consulta) => consulta.queryKey[0] !== CLAVE_PERFIL[0],
  });
  olvidarComercioGuardado();
}

/** Lo único que la app guarda en el navegador: el comercio elegido. */
export function olvidarComercioGuardado(): void {
  try {
    localStorage.removeItem(CLAVE_COMERCIO_GUARDADO);
  } catch {
    // Sin almacenamiento (modo privado): no había nada guardado.
  }
}

/** La sesión terminó (cerró sesión o venció): se olvida todo. */
export function olvidarSesion(): void {
  olvidarDatosDeLaSesion();
  clienteConsultas.setQueryData(CLAVE_PERFIL, null);
}

/**
 * Cliente de TanStack Query: guarda lo que se trajo de la API para no
 * pedirlo de nuevo a cada rato, y lo refresca cuando hace falta.
 *
 * Si cualquier pedido responde 401 (la sesión venció), se olvida todo lo
 * de esa sesión y las rutas protegidas mandan a iniciar sesión.
 */
export const clienteConsultas: QueryClient = new QueryClient({
  queryCache: new QueryCache({
    onError: (error, consulta) => {
      const esElPerfil = consulta.queryKey[0] === CLAVE_PERFIL[0];
      if (error instanceof ErrorApi && error.estado === 401 && !esElPerfil) {
        olvidarSesion();
      }
    },
  }),
  defaultOptions: {
    queries: {
      // Un error 4xx no se arregla reintentando.
      retry: (intentos, error) =>
        !(
          error instanceof ErrorApi &&
          error.estado >= 400 &&
          error.estado < 500
        ) && intentos < 2,
      refetchOnWindowFocus: true,
      staleTime: 30_000,
    },
  },
});
