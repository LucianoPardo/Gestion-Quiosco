import { useState, type FormEvent } from 'react';
import { useMutation } from '@tanstack/react-query';
import { UserPlus } from 'lucide-react';
import { api } from '../../api/api';
import { ErrorApi } from '../../api/cliente-http';
import type { Permisos } from '../../api/tipos';
import { useAvisos } from '../../componentes/Avisos';
import { Boton } from '../../componentes/Boton';
import { Campo } from '../../componentes/Campo';
import { MensajeError } from '../../componentes/MensajeError';
import { Modal } from '../../componentes/Modal';
import { useComercio } from '../../sesion/comercio-actual';
import { useRefrescar } from '../../utiles/useRefrescar';
import { CampoClave } from '../acceso/CampoClave';
import { PERMISOS } from '../../sesion/permisos';
import formularios from '../../componentes/Formulario.module.css';
import estilos from './Configuracion.module.css';

/**
 * Agregar un empleado: se le crea la cuenta con una contraseña inicial
 * que le pasa el dueño (después la puede cambiar).
 */
export function VentanaEmpleado({ alCerrar }: { alCerrar: () => void }) {
  const { comercio } = useComercio();
  const avisar = useAvisos();
  const refrescar = useRefrescar();
  const [nombre, setNombre] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [permisos, setPermisos] = useState<Permisos>({
    vender: true,
    cobrar: true,
    anular: false,
    gestionarProductos: false,
    gestionarClientes: false,
  });

  const crear = useMutation({
    mutationFn: () =>
      api.empleados.crear(comercio.id, { nombre, email, password, permisos }),
    onSuccess: (empleado) => {
      avisar(
        `${empleado.nombre} ya puede entrar con ${empleado.email} y la contraseña que le pusiste.`,
      );
      refrescar('empleados');
      alCerrar();
    },
  });

  const enviar = (evento: FormEvent) => {
    evento.preventDefault();
    crear.mutate();
  };

  const porCampo = crear.error instanceof ErrorApi ? crear.error.porCampo : {};
  const hayErrorGeneral = crear.isError && Object.keys(porCampo).length === 0;

  return (
    <Modal titulo="Agregar empleado" alCerrar={alCerrar}>
      <form className={formularios.formulario} onSubmit={enviar} noValidate>
        <Campo
          etiqueta="Nombre y apellido"
          autoComplete="off"
          maxLength={100}
          value={nombre}
          onChange={(e) => setNombre(e.target.value)}
          error={porCampo.nombre}
          autoFocus
        />
        <Campo
          etiqueta="Email"
          type="email"
          autoComplete="off"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          error={porCampo.email}
          ayuda="Con este email va a iniciar sesión."
        />
        <CampoClave
          etiqueta="Contraseña inicial"
          autoComplete="new-password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          error={porCampo.password}
          ayuda="Al menos 8 caracteres. Pasásela vos: la primera vez que entre, va a elegir una propia."
        />
        <fieldset className={estilos.permisosFormulario}>
          <legend>Qué puede hacer</legend>
          {PERMISOS.map(([permiso, nombreCorto, detalle]) => (
            <label key={permiso} className={estilos.permiso}>
              <input
                type="checkbox"
                checked={permisos[permiso]}
                onChange={(e) =>
                  setPermisos((p) => ({ ...p, [permiso]: e.target.checked }))
                }
              />
              <span>
                {nombreCorto}
                <small>{detalle}</small>
              </span>
            </label>
          ))}
        </fieldset>
        {hayErrorGeneral && <MensajeError error={crear.error} />}
        <div className={formularios.botones}>
          <Boton variante="fantasma" onClick={alCerrar}>
            Cancelar
          </Boton>
          <Boton type="submit" icono={UserPlus} cargando={crear.isPending}>
            Agregar empleado
          </Boton>
        </div>
      </form>
    </Modal>
  );
}
