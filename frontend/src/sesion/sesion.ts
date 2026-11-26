import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '../api/api';
import { ErrorApi } from '../api/cliente-http';
import type { Perfil } from '../api/tipos';
import { CLAVE_PERFIL } from './consultas';

/**
 * El usuario con sesión iniciada, o null si no hay sesión. La sesión vive
 * en una cookie que el navegador manda sola: para saber si hay sesión se
 * le pregunta a la API (GET /auth/yo).
 */
export function usePerfil() {
  return useQuery({
    queryKey: CLAVE_PERFIL,
    queryFn: async (): Promise<Perfil | null> => {
      try {
        return await api.auth.yo();
      } catch (error) {
        if (error instanceof ErrorApi && error.estado === 401) return null;
        throw error;
      }
    },
    staleTime: 5 * 60_000,
  });
}

/** Dónde empieza cada usuario: el panel del comercio o el del cliente. */
export function destinoInicial(perfil: Perfil): string {
  return perfil.comercios.length > 0 ? '/panel' : '/mi-cuenta';
}

/** Guarda el perfil recién obtenido (al iniciar sesión o registrarse). */
export function useGuardarPerfil() {
  const consultas = useQueryClient();
  return (perfil: Perfil) => consultas.setQueryData(CLAVE_PERFIL, perfil);
}

export function useIniciarSesion() {
  const guardarPerfil = useGuardarPerfil();
  return useMutation({
    mutationFn: (datos: { email: string; password: string }) =>
      api.auth.ingresar(datos.email, datos.password),
    onSuccess: guardarPerfil,
  });
}

export function useCerrarSesion() {
  const consultas = useQueryClient();
  return useMutation({
    mutationFn: () => api.auth.salir(),
    onSettled: () => {
      // Se olvida todo lo que se había traído con esta sesión.
      consultas.clear();
      consultas.setQueryData(CLAVE_PERFIL, null);
    },
  });
}
