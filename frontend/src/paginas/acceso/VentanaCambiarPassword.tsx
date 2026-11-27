import { useState, type FormEvent } from 'react';
import { useMutation } from '@tanstack/react-query';
import { KeyRound } from 'lucide-react';
import { api } from '../../api/api';
import { ErrorApi } from '../../api/cliente-http';
import { useAvisos } from '../../componentes/Avisos';
import { Boton } from '../../componentes/Boton';
import { MensajeError } from '../../componentes/MensajeError';
import { Modal } from '../../componentes/Modal';
import { CampoClave } from './CampoClave';
import formularios from '../../componentes/Formulario.module.css';

/** Cambiar la contraseña propia (pide la actual, para confirmar). */
export function VentanaCambiarPassword({ alCerrar }: { alCerrar: () => void }) {
  const avisar = useAvisos();
  const [actual, setActual] = useState('');
  const [nueva, setNueva] = useState('');
  const [repetida, setRepetida] = useState('');
  const [noCoinciden, setNoCoinciden] = useState(false);

  const cambiar = useMutation({
    mutationFn: () => api.auth.cambiarPassword(actual, nueva),
    onSuccess: () => {
      avisar('Listo: cambiaste tu contraseña.');
      alCerrar();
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
    <Modal titulo="Cambiar contraseña" alCerrar={alCerrar}>
      <form className={formularios.formulario} onSubmit={enviar} noValidate>
        <CampoClave
          etiqueta="Contraseña actual"
          autoComplete="current-password"
          value={actual}
          onChange={(e) => setActual(e.target.value)}
          error={porCampo.actual}
          autoFocus
        />
        <CampoClave
          etiqueta="Contraseña nueva"
          autoComplete="new-password"
          ayuda="Al menos 8 caracteres"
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
        {hayErrorGeneral && <MensajeError error={cambiar.error} />}
        <div className={formularios.botones}>
          <Boton variante="fantasma" onClick={alCerrar}>
            Cancelar
          </Boton>
          <Boton type="submit" icono={KeyRound} cargando={cambiar.isPending}>
            Cambiar contraseña
          </Boton>
        </div>
      </form>
    </Modal>
  );
}
