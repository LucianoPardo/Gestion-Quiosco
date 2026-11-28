import { useState, type FormEvent } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { KeyRound } from 'lucide-react';
import { api } from '../../api/api';
import { ErrorApi } from '../../api/cliente-http';
import type { Perfil } from '../../api/tipos';
import { useAvisos } from '../../componentes/Avisos';
import { Boton } from '../../componentes/Boton';
import { Logo } from '../../componentes/Logo';
import { MensajeError } from '../../componentes/MensajeError';
import { CLAVE_PERFIL } from '../../sesion/consultas';
import { useCerrarSesion } from '../../sesion/sesion';
import { primerNombre } from '../../utiles/formato';
import { CampoClave } from './CampoClave';
import estilos from './Acceso.module.css';

/**
 * Para quien entra con una contraseña que eligió otra persona (el dueño, al
 * crearlo como empleado o al restablecérsela). Hasta que elija la suya, la
 * app solo le muestra esto (y el servidor no le deja hacer nada más).
 */
export function ElegirPassword({ perfil }: { perfil: Perfil }) {
  const consultas = useQueryClient();
  const avisar = useAvisos();
  const cerrarSesion = useCerrarSesion();
  const [actual, setActual] = useState('');
  const [nueva, setNueva] = useState('');
  const [repetida, setRepetida] = useState('');
  const [noCoinciden, setNoCoinciden] = useState(false);

  const cambiar = useMutation({
    mutationFn: () => api.auth.cambiarPassword(actual, nueva),
    onSuccess: async () => {
      // El perfil nuevo ya no pide cambiarla: se pasa a la app.
      await consultas.invalidateQueries({ queryKey: CLAVE_PERFIL });
      avisar('Listo: ya tenés tu propia contraseña.');
    },
  });

  const enviar = (evento: FormEvent) => {
    evento.preventDefault();
    if (nueva !== repetida) return setNoCoinciden(true);
    setNoCoinciden(false);
    cambiar.mutate();
  };

  const porCampo =
    cambiar.error instanceof ErrorApi ? cambiar.error.porCampo : {};
  const hayErrorGeneral = cambiar.isError && Object.keys(porCampo).length === 0;

  return (
    <div className={estilos.pagina}>
      <div className={estilos.tarjeta}>
        <div className={estilos.cabecera}>
          <Logo conTexto={false} />
          <h1 className={estilos.titulo}>Elegí tu contraseña</h1>
          <p className={estilos.bajada}>
            Hola, {primerNombre(perfil.nombre)}. La contraseña con la que
            entraste la eligió otra persona: elegí una propia, que sepas solo
            vos.
          </p>
        </div>

        <form className={estilos.formulario} onSubmit={enviar} noValidate>
          {hayErrorGeneral && <MensajeError error={cambiar.error} />}
          <CampoClave
            etiqueta="Contraseña con la que entraste"
            autoComplete="current-password"
            value={actual}
            onChange={(e) => setActual(e.target.value)}
            error={porCampo.actual}
            autoFocus
          />
          <CampoClave
            etiqueta="Contraseña nueva"
            autoComplete="new-password"
            ayuda="Al menos 8 caracteres, distinta de la que te dieron"
            value={nueva}
            onChange={(e) => setNueva(e.target.value)}
            error={porCampo.nueva}
          />
          <CampoClave
            etiqueta="Repetí la contraseña nueva"
            autoComplete="new-password"
            value={repetida}
            onChange={(e) => {
              setRepetida(e.target.value);
              setNoCoinciden(false);
            }}
            error={
              noCoinciden ? 'No coincide con la contraseña nueva' : undefined
            }
          />
          <Boton
            type="submit"
            tamano="grande"
            anchoCompleto
            icono={KeyRound}
            cargando={cambiar.isPending}
          >
            Guardar y entrar
          </Boton>
        </form>

        <div className={estilos.pie}>
          <p>
            ¿No sos {primerNombre(perfil.nombre)}?{' '}
            <button
              type="button"
              className={`${estilos.enlace} ${estilos.botonEnlace}`}
              onClick={() => cerrarSesion.mutate()}
            >
              Cerrar sesión
            </button>
          </p>
        </div>
      </div>
    </div>
  );
}
