import { QueryCache, QueryClient } from '@tanstack/react-query';
import { ErrorApi } from '../api/cliente-http';

/** Clave con la que se guarda el perfil del usuario con sesión. */
export const CLAVE_PERFIL = ['perfil'] as const;

/**
 * Cliente de TanStack Query: guarda lo que se trajo de la API para no
 * pedirlo de nuevo a cada rato, y lo refresca cuando hace falta.
 *
 * Si cualquier pedido responde 401 (la sesión venció), se borra el perfil
 * y las rutas protegidas mandan al usuario a iniciar sesión.
 */
export const clienteConsultas: QueryClient = new QueryClient({
  queryCache: new QueryCache({
    onError: (error, consulta) => {
      const esElPerfil = consulta.queryKey[0] === CLAVE_PERFIL[0];
      if (error instanceof ErrorApi && error.estado === 401 && !esElPerfil) {
        clienteConsultas.setQueryData(CLAVE_PERFIL, null);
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
