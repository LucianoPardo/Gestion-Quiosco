import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '../api/api';
import { ErrorApi } from '../api/cliente-http';
import type { Perfil } from '../api/tipos';
import { useAvisos } from '../componentes/Avisos';
import {
  CLAVE_PERFIL,
  olvidarComercioGuardado,
  olvidarDatosDeLaSesion,
} from './consultas';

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
        if (error instanceof ErrorApi && error.estado === 401) {
          // Sin sesión (o venció): no queda nada de la anterior.
          olvidarDatosDeLaSesion();
          return null;
        }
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

/**
 * Actualiza el perfil de la MISMA sesión (después de cambiar el nombre o
 * la foto). Para una sesión nueva, `useEmpezarSesion`.
 */
export function useGuardarPerfil() {
  const consultas = useQueryClient();
  return (perfil: Perfil) => consultas.setQueryData(CLAVE_PERFIL, perfil);
}

/**
 * Al iniciar sesión o registrarse: se empieza de cero, sin nada de la
 * cuenta que se usó antes en este navegador.
 */
export function useEmpezarSesion() {
  const consultas = useQueryClient();
  return (perfil: Perfil) => {
    olvidarDatosDeLaSesion();
    consultas.setQueryData(CLAVE_PERFIL, perfil);
  };
}

export function useIniciarSesion() {
  const empezarSesion = useEmpezarSesion();
  return useMutation({
    mutationFn: (datos: { email: string; password: string }) =>
      api.auth.ingresar(datos.email, datos.password),
    onSuccess: empezarSesion,
  });
}

/**
 * Cierra la sesión. Se olvida todo SOLO si el servidor confirmó: si no
 * hubo conexión, la sesión sigue abierta, y mostrar la pantalla de
 * "sesión cerrada" sería un engaño (otra persona podría recargar y entrar
 * con esta cuenta). Se avisa para que pruebe de nuevo.
 */
export function useCerrarSesion() {
  const avisar = useAvisos();
  return useMutation({
    mutationFn: () => api.auth.salir(),
    onSuccess: () => {
      // La app se vuelve a abrir desde cero en la bienvenida: así no queda
      // NADA de esta sesión en la memoria del navegador (por si otra
      // persona usa el mismo celular). Lo único guardado aparte, el
      // comercio elegido, se borra antes.
      olvidarComercioGuardado();
      window.location.replace('/');
    },
    onError: () =>
      avisar(
        'No se pudo cerrar la sesión: revisá la conexión y probá de nuevo.',
        'info',
      ),
  });
}
