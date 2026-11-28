import { useState, type FormEvent } from 'react';
import { useMutation } from '@tanstack/react-query';
import { KeyRound } from 'lucide-react';
import { api } from '../../api/api';
import { ErrorApi } from '../../api/cliente-http';
import type { Empleado } from '../../api/tipos';
import { useAvisos } from '../../componentes/Avisos';
import { Boton } from '../../componentes/Boton';
import { MensajeError } from '../../componentes/MensajeError';
import { Modal } from '../../componentes/Modal';
import { useComercio } from '../../sesion/comercio-actual';
import { CampoClave } from '../acceso/CampoClave';
import formularios from '../../componentes/Formulario.module.css';

/** El dueño le pone una contraseña nueva a un empleado que se la olvidó. */
export function VentanaPasswordEmpleado({
  empleado,
  alCerrar,
}: {
  empleado: Empleado;
  alCerrar: () => void;
}) {
  const { comercio } = useComercio();
  const avisar = useAvisos();
  const [password, setPassword] = useState('');

  const cambiar = useMutation({
    mutationFn: () =>
      api.empleados.restablecerPassword(comercio.id, empleado.id, password),
    onSuccess: () => {
      avisar(`Listo: pasale la contraseña nueva a ${empleado.nombre}.`);
      alCerrar();
    },
  });

  const enviar = (evento: FormEvent) => {
    evento.preventDefault();
    cambiar.mutate();
  };

  const porCampo =
    cambiar.error instanceof ErrorApi ? cambiar.error.porCampo : {};
  const hayErrorGeneral = cambiar.isError && Object.keys(porCampo).length === 0;

  return (
    <Modal
      titulo={`Contraseña nueva para ${empleado.nombre}`}
      alCerrar={alCerrar}
    >
      <form className={formularios.formulario} onSubmit={enviar} noValidate>
        <p className={formularios.ayuda}>
          Para cuando se olvida la suya. Pasásela vos: cuando entre con esta, la
          app le va a pedir que elija una propia.
        </p>
        <CampoClave
          etiqueta="Contraseña nueva"
          autoComplete="new-password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          error={porCampo.password}
          ayuda="Al menos 8 caracteres"
          autoFocus
        />
        {hayErrorGeneral && <MensajeError error={cambiar.error} />}
        <div className={formularios.botones}>
          <Boton variante="fantasma" onClick={alCerrar}>
            Cancelar
          </Boton>
          <Boton type="submit" icono={KeyRound} cargando={cambiar.isPending}>
            Guardar contraseña
          </Boton>
        </div>
      </form>
    </Modal>
  );
}
