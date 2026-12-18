import { useState, type FormEvent } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  ArchiveRestore,
  KeyRound,
  Save,
  Settings,
  Store,
  UserPlus,
  Users,
  UserX,
} from 'lucide-react';
import { api } from '../../api/api';
import { ErrorApi } from '../../api/cliente-http';
import type { CambiosComercio, Comercio, Empleado } from '../../api/tipos';
import { Avatar } from '../../componentes/Avatar';
import { useAvisos } from '../../componentes/Avisos';
import { Boton } from '../../componentes/Boton';
import { Campo } from '../../componentes/Campo';
import { Cargando } from '../../componentes/Cargando';
import { Confirmar } from '../../componentes/Confirmar';
import { Insignia } from '../../componentes/Insignia';
import { MensajeError } from '../../componentes/MensajeError';
import { Encabezado } from '../../diseno/Encabezado';
import { useComercio } from '../../sesion/comercio-actual';
import { CLAVE_PERFIL } from '../../sesion/consultas';
import { permisosQueSeUsan } from '../../sesion/permisos';
import { AvisosAutomaticos } from './AvisosAutomaticos';
import { MetodoDeCosto } from './MetodoDeCosto';
import { FuncionesDelComercio } from './FuncionesDelComercio';
import { AgregarEmpleado } from './VentanaEmpleado';
import { VentanaPasswordEmpleado } from './VentanaPasswordEmpleado';
import formularios from '../../componentes/Formulario.module.css';
import estilos from './Configuracion.module.css';

/**
 * Configuración (solo el dueño): los datos del comercio, qué funciones usa,
 * cómo se calcula el costo de lo que se vende, los avisos y los empleados.
 * El método de costo y los avisos aparecen solo si se usan.
 */
export function Configuracion() {
  const { comercio } = useComercio();
  const datos = useQuery({
    queryKey: ['comercio', comercio.id],
    queryFn: () => api.comercio.obtener(comercio.id),
  });

  return (
    <>
      <Encabezado
        icono={Settings}
        titulo="Configuración"
        bajada="Tu comercio y tus empleados"
      />
      <div className={estilos.columnas}>
        <div className={estilos.columnaIzquierda}>
          <section
            className={estilos.tarjeta}
            aria-labelledby="titulo-comercio"
          >
            <h2 id="titulo-comercio" className={estilos.tituloTarjeta}>
              <Store size={24} aria-hidden /> Tu comercio
            </h2>
            {datos.isPending && <Cargando />}
            {datos.isError && (
              <MensajeError
                error={datos.error}
                reintentar={() => datos.refetch()}
              />
            )}
            {datos.data && (
              // key: si se guarda, el formulario arranca con lo guardado.
              <DatosComercio
                key={`${datos.data.nombre}|${datos.data.direccion}`}
                datos={datos.data}
              />
            )}
          </section>
          {datos.data && <FuncionesDelComercio datos={datos.data} />}
          {/* Cuál costo usar importa solo con compras y costos. */}
          {datos.data?.usaStock && datos.data.usaCosto && (
            <MetodoDeCosto datos={datos.data} />
          )}
          {datos.data?.usaWhatsapp && <AvisosAutomaticos />}
        </div>
        <Empleados />
      </div>
    </>
  );
}

function DatosComercio({ datos }: { datos: Comercio }) {
  const { comercio } = useComercio();
  const consultas = useQueryClient();
  const avisar = useAvisos();
  const [nombre, setNombre] = useState(datos.nombre);
  const [direccion, setDireccion] = useState(datos.direccion ?? '');

  const cambios: CambiosComercio = {};
  if (nombre.trim() !== datos.nombre) cambios.nombre = nombre.trim();
  if (direccion.trim() !== (datos.direccion ?? '')) {
    cambios.direccion = direccion.trim();
  }
  const hayCambios = Object.keys(cambios).length > 0;

  const guardar = useMutation({
    mutationFn: () => api.comercio.modificar(comercio.id, cambios),
    onSuccess: (guardado) => {
      avisar('Se guardaron los datos del comercio.');
      consultas.setQueryData(['comercio', comercio.id], guardado);
      // El nombre del comercio también se muestra en el panel.
      void consultas.invalidateQueries({ queryKey: CLAVE_PERFIL });
    },
  });

  const enviar = (evento: FormEvent) => {
    evento.preventDefault();
    guardar.mutate();
  };

  const porCampo =
    guardar.error instanceof ErrorApi ? guardar.error.porCampo : {};
  const hayErrorGeneral = guardar.isError && Object.keys(porCampo).length === 0;

  return (
    <form className={formularios.formulario} onSubmit={enviar} noValidate>
      <Campo
        etiqueta="Nombre del comercio"
        maxLength={120}
        value={nombre}
        onChange={(e) => setNombre(e.target.value)}
        error={porCampo.nombre}
      />
      <Campo
        etiqueta="Dirección (opcional)"
        placeholder="Ej.: Av. San Martín 123"
        maxLength={200}
        value={direccion}
        onChange={(e) => setDireccion(e.target.value)}
        error={porCampo.direccion}
      />
      {hayErrorGeneral && <MensajeError error={guardar.error} />}
      <div className={formularios.botones}>
        <Boton
          type="submit"
          icono={Save}
          disabled={!hayCambios}
          cargando={guardar.isPending}
        >
          Guardar
        </Boton>
      </div>
    </form>
  );
}

function Empleados() {
  const { comercio, usa } = useComercio();
  const avisar = useAvisos();
  const consultas = useQueryClient();
  const [agregando, setAgregando] = useState(false);
  const [conClaveNueva, setConClaveNueva] = useState<Empleado | null>(null);
  const [dandoDeBaja, setDandoDeBaja] = useState<Empleado | null>(null);

  const empleados = useQuery({
    queryKey: ['empleados', comercio.id],
    queryFn: () => api.empleados.listar(comercio.id),
  });

  const modificar = useMutation({
    mutationFn: ({
      empleado,
      cambios,
    }: {
      empleado: Empleado;
      cambios: Parameters<typeof api.empleados.modificar>[2];
    }) => api.empleados.modificar(comercio.id, empleado.id, cambios),
    onSuccess: (guardado, { cambios }) => {
      // Se reemplaza en la lista sin volver a pedirla toda.
      consultas.setQueryData<Empleado[]>(['empleados', comercio.id], (lista) =>
        lista?.map((e) => (e.id === guardado.id ? guardado : e)),
      );
      if (cambios.activo === false) {
        avisar(`${guardado.nombre} se dio de baja: ya no puede entrar.`);
      } else if (cambios.activo === true) {
        avisar(`${guardado.nombre} está activo de nuevo.`);
      } else {
        avisar(`Se guardaron los permisos de ${guardado.nombre}.`, 'info');
      }
      setDandoDeBaja(null);
    },
  });

  return (
    <section className={estilos.tarjeta} aria-labelledby="titulo-empleados">
      <div className={estilos.cabeceraTarjeta}>
        <h2 id="titulo-empleados" className={estilos.tituloTarjeta}>
          <Users size={24} aria-hidden /> Empleados
        </h2>
        <Boton icono={UserPlus} onClick={() => setAgregando(true)}>
          Agregar empleado
        </Boton>
      </div>
      <p className={formularios.ayuda}>
        Elegí qué puede hacer cada uno.
        {usa('usaFiado') &&
          ' El crédito de los clientes y la deuda de la libreta los manejás solo vos.'}
      </p>

      {empleados.isPending && <Cargando />}
      {empleados.isError && (
        <MensajeError
          error={empleados.error}
          reintentar={() => empleados.refetch()}
        />
      )}
      {modificar.isError && !dandoDeBaja && (
        <MensajeError error={modificar.error} />
      )}
      {empleados.data?.length === 0 && (
        <p className={estilos.vacio}>
          Todavía no sumaste empleados. Con “Agregar empleado” lo sumás con el
          código de su cuenta, o le creás una.
        </p>
      )}

      <ul className={estilos.empleados}>
        {empleados.data?.map((empleado) => {
          const guardando =
            modificar.isPending &&
            modificar.variables.empleado.id === empleado.id;
          return (
            <li
              key={empleado.id}
              className={`${estilos.empleado} ${!empleado.activo ? estilos.inactivo : ''}`}
            >
              <div className={estilos.cabeceraEmpleado}>
                <Avatar
                  nombre={empleado.nombre}
                  foto={empleado.foto}
                  tamano={44}
                />
                <div className={estilos.datosEmpleado}>
                  <p className={estilos.nombreEmpleado}>{empleado.nombre}</p>
                  <p className={estilos.emailEmpleado}>{empleado.email}</p>
                </div>
                <Insignia variante={empleado.activo ? 'bien' : 'neutra'}>
                  {empleado.activo ? 'Activo' : 'Dado de baja'}
                </Insignia>
              </div>

              {empleado.activo && (
                <div className={estilos.permisos}>
                  {permisosQueSeUsan(usa).map(([permiso, nombre, detalle]) => (
                    <label
                      key={permiso}
                      className={estilos.permiso}
                      title={detalle}
                    >
                      <input
                        type="checkbox"
                        checked={empleado.permisos[permiso]}
                        disabled={guardando}
                        onChange={(e) =>
                          modificar.mutate({
                            empleado,
                            cambios: {
                              permisos: { [permiso]: e.target.checked },
                            },
                          })
                        }
                      />
                      <span>
                        {nombre}
                        <small>{detalle}</small>
                      </span>
                    </label>
                  ))}
                </div>
              )}

              <div className={estilos.accionesEmpleado}>
                {empleado.activo ? (
                  <>
                    <Boton
                      variante="suave"
                      tamano="chico"
                      icono={KeyRound}
                      onClick={() => setConClaveNueva(empleado)}
                    >
                      Contraseña nueva
                    </Boton>
                    <Boton
                      variante="fantasma"
                      tamano="chico"
                      icono={UserX}
                      onClick={() => {
                        modificar.reset();
                        setDandoDeBaja(empleado);
                      }}
                    >
                      Dar de baja
                    </Boton>
                  </>
                ) : (
                  <Boton
                    variante="secundario"
                    tamano="chico"
                    icono={ArchiveRestore}
                    cargando={guardando}
                    onClick={() =>
                      modificar.mutate({ empleado, cambios: { activo: true } })
                    }
                  >
                    Reactivar
                  </Boton>
                )}
              </div>
            </li>
          );
        })}
      </ul>

      {agregando && <AgregarEmpleado alCerrar={() => setAgregando(false)} />}
      {conClaveNueva && (
        <VentanaPasswordEmpleado
          empleado={conClaveNueva}
          alCerrar={() => setConClaveNueva(null)}
        />
      )}
      {dandoDeBaja && (
        <Confirmar
          titulo={`¿Dar de baja a ${dandoDeBaja.nombre}?`}
          textoConfirmar="Dar de baja"
          cargando={modificar.isPending}
          error={modificar.isError ? modificar.error : undefined}
          alConfirmar={() =>
            modificar.mutate({
              empleado: dandoDeBaja,
              cambios: { activo: false },
            })
          }
          alCerrar={() => setDandoDeBaja(null)}
        >
          <p>
            Ya no va a poder entrar al panel de este comercio. Lo que registró
            queda en el historial, y lo podés reactivar cuando quieras.
          </p>
        </Confirmar>
      )}
    </section>
  );
}
