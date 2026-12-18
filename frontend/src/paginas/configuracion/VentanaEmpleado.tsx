import { useState, type FormEvent } from 'react';
import { useMutation } from '@tanstack/react-query';
import {
  ArrowLeft,
  ChevronRight,
  KeyRound,
  PencilLine,
  Search,
  UserPlus,
} from 'lucide-react';
import { api } from '../../api/api';
import { ErrorApi } from '../../api/cliente-http';
import type { Permisos } from '../../api/tipos';
import { Avatar } from '../../componentes/Avatar';
import { useAvisos } from '../../componentes/Avisos';
import { Boton } from '../../componentes/Boton';
import { Campo } from '../../componentes/Campo';
import { MensajeError } from '../../componentes/MensajeError';
import { Modal } from '../../componentes/Modal';
import { useComercio } from '../../sesion/comercio-actual';
import { permisosQueSeUsan } from '../../sesion/permisos';
import { primerNombre } from '../../utiles/formato';
import { useRefrescar } from '../../utiles/useRefrescar';
import { CampoClave } from '../acceso/CampoClave';
import formularios from '../../componentes/Formulario.module.css';
import formas from '../clientes/AgregarCliente.module.css';
import estilos from './Configuracion.module.css';

const PERMISOS_INICIALES: Permisos = {
  vender: true,
  cobrar: true,
  anular: false,
  gestionarProductos: false,
  gestionarClientes: false,
};

/**
 * "Agregar empleado": primero se elige cómo, igual que con los clientes.
 * Con el código de su cuenta (si ya usa la app: entra con su propia
 * contraseña, que el dueño nunca conoce) o creándole una cuenta nueva.
 */
export function AgregarEmpleado({ alCerrar }: { alCerrar: () => void }) {
  const [forma, setForma] = useState<'elegir' | 'codigo' | 'nueva'>('elegir');

  if (forma === 'nueva') return <VentanaEmpleado alCerrar={alCerrar} />;
  if (forma === 'codigo') {
    return (
      <ConCodigo alCerrar={alCerrar} alVolver={() => setForma('elegir')} />
    );
  }
  return (
    <Modal titulo="Agregar empleado" alCerrar={alCerrar}>
      <p className={formularios.texto}>¿Ya usa la app?</p>
      <div className={formas.formas}>
        <button
          type="button"
          className={formas.forma}
          onClick={() => setForma('codigo')}
        >
          <span className={formas.iconoForma} aria-hidden>
            <KeyRound size={24} />
          </span>
          <span className={formas.textoForma}>
            <strong>Con el código de su cuenta</strong>
            <small>
              Si ya tiene cuenta (por ejemplo, como cliente): te pasa su código
              y entra con su propia contraseña.
            </small>
          </span>
          <ChevronRight size={20} aria-hidden className={formas.flecha} />
        </button>
        <button
          type="button"
          className={formas.forma}
          onClick={() => setForma('nueva')}
        >
          <span className={formas.iconoForma} aria-hidden>
            <PencilLine size={24} />
          </span>
          <span className={formas.textoForma}>
            <strong>Crearle una cuenta</strong>
            <small>
              Si todavía no usa la app: elegís su email y una contraseña
              inicial.
            </small>
          </span>
          <ChevronRight size={20} aria-hidden className={formas.flecha} />
        </button>
      </div>
    </Modal>
  );
}

/** Qué puede hacer el empleado (las dos formas de agregarlo lo piden). */
function CamposPermisos({
  permisos,
  alCambiar,
}: {
  permisos: Permisos;
  alCambiar: (permisos: Permisos) => void;
}) {
  const { usa } = useComercio();
  return (
    <fieldset className={estilos.permisosFormulario}>
      <legend>Qué puede hacer</legend>
      {permisosQueSeUsan(usa).map(([permiso, nombreCorto, detalle]) => (
        <label key={permiso} className={estilos.permiso}>
          <input
            type="checkbox"
            checked={permisos[permiso]}
            onChange={(e) =>
              alCambiar({ ...permisos, [permiso]: e.target.checked })
            }
          />
          <span>
            {nombreCorto}
            <small>{detalle}</small>
          </span>
        </label>
      ))}
    </fieldset>
  );
}

/** Con el código de su cuenta: se busca de quién es, se confirma y se agrega. */
function ConCodigo({
  alCerrar,
  alVolver,
}: {
  alCerrar: () => void;
  alVolver: () => void;
}) {
  const { comercio } = useComercio();
  const avisar = useAvisos();
  const refrescar = useRefrescar();
  const [codigo, setCodigo] = useState('');
  const [cuenta, setCuenta] = useState<{
    codigo: string;
    nombre: string;
  } | null>(null);
  const [permisos, setPermisos] = useState<Permisos>(PERMISOS_INICIALES);

  const buscar = useMutation({
    mutationFn: () => api.empleados.consultarCodigo(comercio.id, codigo),
    onSuccess: ({ nombre }) => setCuenta({ codigo, nombre }),
  });

  const agregar = useMutation({
    mutationFn: () =>
      api.empleados.agregarConCodigo(comercio.id, {
        codigo: cuenta!.codigo,
        permisos,
      }),
    onSuccess: (empleado) => {
      avisar(
        `${empleado.nombre} ya es parte del comercio: entra con su propia cuenta.`,
      );
      refrescar('empleados');
      alCerrar();
    },
  });

  // ----- Paso 1: el código -----
  if (!cuenta) {
    const porCampo =
      buscar.error instanceof ErrorApi ? buscar.error.porCampo : {};
    const hayErrorGeneral =
      buscar.isError && Object.keys(porCampo).length === 0;
    const enviar = (evento: FormEvent) => {
      evento.preventDefault();
      buscar.mutate();
    };
    return (
      <Modal titulo="Agregar con su código" alCerrar={alCerrar}>
        <form className={formularios.formulario} onSubmit={enviar} noValidate>
          <Campo
            etiqueta="Código de su cuenta"
            placeholder="Ej.: K7M2-QX9P"
            autoComplete="off"
            autoCapitalize="characters"
            spellCheck={false}
            maxLength={12}
            value={codigo}
            onChange={(e) => {
              setCodigo(e.target.value);
              buscar.reset();
            }}
            error={porCampo.codigo}
            ayuda="Lo encuentra en la app, en «Mis compras». Sirve una sola vez y vence a las 24 horas."
            autoFocus
          />
          {hayErrorGeneral && <MensajeError error={buscar.error} />}
          <div className={formularios.botones}>
            <Boton variante="fantasma" icono={ArrowLeft} onClick={alVolver}>
              Volver
            </Boton>
            <Boton
              type="submit"
              icono={Search}
              cargando={buscar.isPending}
              disabled={!codigo.trim()}
            >
              Buscar
            </Boton>
          </div>
        </form>
      </Modal>
    );
  }

  // ----- Paso 2: confirmar y elegir qué puede hacer -----
  const porCampo =
    agregar.error instanceof ErrorApi ? agregar.error.porCampo : {};
  const errorGeneral = agregar.isError
    ? (porCampo.codigo ?? agregar.error)
    : null;
  const enviar = (evento: FormEvent) => {
    evento.preventDefault();
    agregar.mutate();
  };

  return (
    <Modal titulo="Agregar con su código" alCerrar={alCerrar}>
      <form className={formularios.formulario} onSubmit={enviar} noValidate>
        <div className={formas.encontrado}>
          <Avatar nombre={cuenta.nombre} tamano={48} />
          <div className={formas.datosEncontrado}>
            <strong>{cuenta.nombre}</strong>
            <small>Tiene cuenta en la app</small>
          </div>
          <button
            type="button"
            className={formas.enlace}
            onClick={() => {
              setCuenta(null);
              agregar.reset();
            }}
          >
            Cambiar código
          </button>
        </div>
        <CamposPermisos permisos={permisos} alCambiar={setPermisos} />
        {errorGeneral && <MensajeError error={errorGeneral} />}
        <div className={formularios.botones}>
          <Boton variante="fantasma" onClick={alCerrar}>
            Cancelar
          </Boton>
          <Boton type="submit" icono={UserPlus} cargando={agregar.isPending}>
            Agregar a {primerNombre(cuenta.nombre)}
          </Boton>
        </div>
      </form>
    </Modal>
  );
}

/**
 * Crearle una cuenta: con una contraseña inicial que le pasa el dueño (la
 * primera vez que entre, elige una propia).
 */
function VentanaEmpleado({ alCerrar }: { alCerrar: () => void }) {
  const { comercio } = useComercio();
  const avisar = useAvisos();
  const refrescar = useRefrescar();
  const [nombre, setNombre] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [permisos, setPermisos] = useState<Permisos>(PERMISOS_INICIALES);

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
    <Modal titulo="Crearle una cuenta" alCerrar={alCerrar}>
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
          ayuda="Con este email va a iniciar sesión. Mejor el suyo: con la misma cuenta también puede ser cliente de otros comercios."
        />
        <CampoClave
          etiqueta="Contraseña inicial"
          autoComplete="new-password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          error={porCampo.password}
          ayuda="Al menos 8 caracteres. Pasásela vos: la primera vez que entre, va a elegir una propia."
        />
        <CamposPermisos permisos={permisos} alCambiar={setPermisos} />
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
