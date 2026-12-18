import { useState, type FormEvent } from 'react';
import { Link } from 'react-router';
import { useMutation } from '@tanstack/react-query';
import {
  ArrowRight,
  CircleCheck,
  CircleX,
  KeyRound,
  Mail,
  Save,
  ShoppingBag,
  Store,
  UserRound,
} from 'lucide-react';
import { api } from '../../api/api';
import { ErrorApi } from '../../api/cliente-http';
import type {
  ComercioDelUsuario,
  Perfil as DatosPerfil,
} from '../../api/tipos';
import { Avatar } from '../../componentes/Avatar';
import { useAvisos } from '../../componentes/Avisos';
import { Boton } from '../../componentes/Boton';
import { Campo } from '../../componentes/Campo';
import { Insignia } from '../../componentes/Insignia';
import { MensajeError } from '../../componentes/MensajeError';
import { Encabezado } from '../../diseno/Encabezado';
import { permisosQueSeUsan } from '../../sesion/permisos';
import { useGuardarPerfil, usePerfil } from '../../sesion/sesion';
import { useRefrescar } from '../../utiles/useRefrescar';
import { VentanaCambiarPassword } from '../acceso/VentanaCambiarPassword';
import { BotonesFoto } from './FotoDePerfil';
import formularios from '../../componentes/Formulario.module.css';
import estilos from './Perfil.module.css';

/**
 * Mi perfil, para los tres tipos de usuario: sus datos, la contraseña y
 * lo que es en cada comercio. Un empleado ve qué permisos tiene; un
 * cliente, los comercios donde compra. Si es las dos cosas, ve las dos.
 */
export function Perfil() {
  const { data: perfil } = usePerfil();
  if (!perfil) return null;
  const esCliente = perfil.cuentasCliente.length > 0;
  const trabaja = perfil.comercios.length > 0;

  return (
    <>
      <Encabezado
        icono={UserRound}
        titulo="Mi perfil"
        bajada="Tus datos y lo que podés hacer en cada comercio"
      />
      <div className={estilos.columnas}>
        <TusDatos key={perfil.nombre} perfil={perfil} />
        <div className={estilos.columna}>
          {trabaja && (
            <section
              className={estilos.tarjeta}
              aria-labelledby="titulo-trabajo"
            >
              <h2 id="titulo-trabajo" className={estilos.titulo}>
                <Store size={22} aria-hidden /> Dónde trabajás
              </h2>
              {perfil.comercios.map((comercio) => (
                <LoQuePodes key={comercio.id} comercio={comercio} />
              ))}
            </section>
          )}
          {/* Siempre, también para quien trabaja en un comercio: así
              encuentra su código para ser cliente de otro. */}
          <section className={estilos.tarjeta} aria-labelledby="titulo-compras">
            <h2 id="titulo-compras" className={estilos.titulo}>
              <ShoppingBag size={22} aria-hidden /> Dónde comprás
            </h2>
            {esCliente ? (
              <ul className={estilos.comercios}>
                {perfil.cuentasCliente.map((c) => (
                  <li key={c.comercioId}>
                    <Link
                      to={`/mi-cuenta/comercios/${c.comercioId}`}
                      className={estilos.comercio}
                    >
                      <Store size={20} aria-hidden />
                      <span>{c.nombre}</span>
                      <span className={estilos.verCompras}>
                        Ver mis compras <ArrowRight size={16} aria-hidden />
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            ) : (
              <p className={formularios.ayuda}>
                Todavía ningún comercio te agregó como cliente.{' '}
                <Link to="/mi-cuenta">Ver mi código para mostrarlo</Link>.
              </p>
            )}
          </section>
        </div>
      </div>
    </>
  );
}

function TusDatos({ perfil }: { perfil: DatosPerfil }) {
  const avisar = useAvisos();
  const guardarPerfil = useGuardarPerfil();
  const refrescar = useRefrescar();
  const [nombre, setNombre] = useState(perfil.nombre);
  const [cambiandoClave, setCambiandoClave] = useState(false);

  const guardar = useMutation({
    mutationFn: () => api.auth.cambiarNombre(nombre.trim()),
    onSuccess: (nuevo) => {
      guardarPerfil(nuevo);
      refrescar('empleados');
      avisar('Se guardó tu nombre.');
    },
  });

  const enviar = (evento: FormEvent) => {
    evento.preventDefault();
    guardar.mutate();
  };

  const porCampo =
    guardar.error instanceof ErrorApi ? guardar.error.porCampo : {};
  const hayErrorGeneral = guardar.isError && Object.keys(porCampo).length === 0;
  const cambio = nombre.trim() !== perfil.nombre;

  return (
    <section className={estilos.tarjeta} aria-labelledby="titulo-datos">
      <div className={estilos.cabecera}>
        <Avatar nombre={perfil.nombre} foto={perfil.foto} tamano={88} />
        <div>
          <h2 id="titulo-datos" className={estilos.nombre}>
            {perfil.nombre}
          </h2>
          <p className={estilos.email}>
            <Mail size={16} aria-hidden /> {perfil.email}
          </p>
          <BotonesFoto perfil={perfil} />
        </div>
      </div>

      <form className={formularios.formulario} onSubmit={enviar} noValidate>
        <Campo
          etiqueta="Tu nombre"
          autoComplete="name"
          maxLength={100}
          value={nombre}
          onChange={(e) => setNombre(e.target.value)}
          error={porCampo.nombre}
        />
        <p className={formularios.ayuda}>
          Tu email es con lo que entrás a la app: no se puede cambiar.
        </p>
        {hayErrorGeneral && <MensajeError error={guardar.error} />}
        <div className={formularios.botones}>
          <Boton
            variante="secundario"
            icono={KeyRound}
            onClick={() => setCambiandoClave(true)}
          >
            Cambiar contraseña
          </Boton>
          <Boton
            type="submit"
            icono={Save}
            disabled={!cambio}
            cargando={guardar.isPending}
          >
            Guardar nombre
          </Boton>
        </div>
      </form>

      {cambiandoClave && (
        <VentanaCambiarPassword alCerrar={() => setCambiandoClave(false)} />
      )}
    </section>
  );
}

/** Lo que puede hacer en un comercio: todo (dueño) o sus permisos. */
function LoQuePodes({ comercio }: { comercio: ComercioDelUsuario }) {
  const esDueno = comercio.rol === 'DUENO';
  return (
    <div className={estilos.comercioTrabajo}>
      <div className={estilos.cabeceraComercio}>
        <strong>{comercio.nombre}</strong>
        <Insignia variante={esDueno ? 'atencion' : 'neutra'}>
          {esDueno ? 'Dueño' : 'Empleado'}
        </Insignia>
      </div>
      {esDueno ? (
        <p className={formularios.ayuda}>
          Como dueño, podés hacer todo: vender, cobrar, anular, manejar
          productos y clientes, decidir el crédito de cada cliente y configurar
          el comercio y los empleados.
        </p>
      ) : (
        <>
          <ul className={estilos.permisos}>
            {permisosQueSeUsan((f) => comercio.funciones[f]).map(
              ([permiso, nombre, detalle]) => {
                const tiene = comercio.permisos[permiso];
                const Icono = tiene ? CircleCheck : CircleX;
                return (
                  <li
                    key={permiso}
                    className={tiene ? estilos.tiene : estilos.noTiene}
                  >
                    <Icono size={20} aria-hidden />
                    <span>
                      <strong>
                        {nombre}
                        <span className="solo-lector">
                          {tiene ? ': podés' : ': no podés'}
                        </span>
                      </strong>
                      <small>{detalle}</small>
                    </span>
                  </li>
                );
              },
            )}
          </ul>
          <p className={formularios.ayuda}>
            Si necesitás otro permiso, pedíselo al dueño.
          </p>
        </>
      )}
    </div>
  );
}
