import { useState, type FormEvent } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router';
import { useMutation } from '@tanstack/react-query';
import {
  ArrowRight,
  ChevronRight,
  ShoppingBag,
  Store,
  UserPlus,
  type LucideIcon,
} from 'lucide-react';
import { api } from '../../api/api';
import { ErrorApi } from '../../api/cliente-http';
import { Boton } from '../../componentes/Boton';
import { Campo } from '../../componentes/Campo';
import { Logo } from '../../componentes/Logo';
import { MensajeError } from '../../componentes/MensajeError';
import { destinoInicial, useEmpezarSesion } from '../../sesion/sesion';
import { NINGUNA, type Funciones } from '../../utiles/funciones';
import { CampoClave } from './CampoClave';
import { ElegirFunciones } from './ElegirFunciones';
import { erroresDeDatos, type DatosRegistro } from './registro';
import estilos from './Acceso.module.css';

type TipoCuenta = 'comercio' | 'cliente';

/** Las dos formas de usar la app, como se ofrecen en el primer paso. */
const TIPOS: Array<{
  tipo: TipoCuenta;
  icono: LucideIcon;
  titulo: string;
  detalle: string;
}> = [
  {
    tipo: 'comercio',
    icono: Store,
    titulo: 'Tengo un comercio',
    detalle: 'Para anotar las ventas, los fiados y los pagos de mis clientes.',
  },
  {
    tipo: 'cliente',
    icono: ShoppingBag,
    titulo: 'Soy cliente de un comercio',
    detalle: 'Para ver lo que compré y lo que debo.',
  },
];

function leerTipo(valor: string | null): TipoCuenta | null {
  return valor === 'comercio' || valor === 'cliente' ? valor : null;
}

/**
 * Crear cuenta. Primero se elige para qué se va a usar la app (nada viene
 * elegido: así nadie crea, sin darse cuenta, la cuenta equivocada).
 * Después, el formulario: el cliente crea solo su cuenta, y el comercio lo
 * agrega después. El dueño crea su cuenta y la de su comercio, y en un
 * paso más contesta qué va a usar ("¿Les fiás a tus clientes?", etc.):
 * la app le muestra solo eso.
 */
export function CrearCuenta() {
  const [parametros, setParametros] = useSearchParams();
  const tipo = leerTipo(parametros.get('tipo'));
  const [datos, setDatos] = useState<DatosRegistro>({
    nombre: '',
    email: '',
    password: '',
    nombreComercio: '',
  });
  const [funciones, setFunciones] = useState<Funciones>(NINGUNA);
  // Los errores que se ven al tocar "Seguir" (antes de las preguntas).
  const [errores, setErrores] = useState<ReturnType<typeof erroresDeDatos>>({});
  const empezarSesion = useEmpezarSesion();
  const navegar = useNavigate();

  // El paso de las preguntas va en la dirección, así "atrás" vuelve a los
  // datos. Si se recarga ahí y los datos ya no están, se vuelve a ellos.
  const enPreguntas =
    tipo === 'comercio' &&
    parametros.get('paso') === 'funciones' &&
    Object.keys(erroresDeDatos(datos)).length === 0;

  const registrar = useMutation({
    mutationFn: () =>
      tipo === 'comercio'
        ? api.auth.registrarDueno({ ...datos, funciones })
        : api.auth.registrarCliente({
            nombre: datos.nombre,
            email: datos.email,
            password: datos.password,
          }),
    onSuccess: (perfil) => {
      empezarSesion(perfil);
      navegar(destinoInicial(perfil), { replace: true });
    },
    // Si algo falló (por ej.: el email ya tiene cuenta), es de los datos:
    // se vuelve a ellos para mostrarlo. Las respuestas quedan guardadas.
    onError: () => {
      if (tipo === 'comercio') setParametros({ tipo }, { replace: true });
    },
  });

  const cambiar =
    (campo: keyof DatosRegistro) => (e: { target: { value: string } }) => {
      setDatos((d) => ({ ...d, [campo]: e.target.value }));
      // Al corregir un campo, su error se va.
      setErrores((actuales) => ({ ...actuales, [campo]: undefined }));
    };

  // Elegir queda en el historial: "atrás" vuelve a la pregunta.
  const elegirTipo = (nuevo: TipoCuenta | null) => {
    registrar.reset();
    setParametros(nuevo ? { tipo: nuevo } : {});
  };

  const enviar = (evento: FormEvent) => {
    evento.preventDefault();
    if (tipo === 'comercio' && !enPreguntas) {
      // Primero los datos; si están bien, a las preguntas.
      const encontrados = erroresDeDatos(datos);
      setErrores(encontrados);
      if (Object.keys(encontrados).length > 0) return;
      registrar.reset();
      setParametros({ tipo, paso: 'funciones' });
      return;
    }
    registrar.mutate();
  };

  const deLaApi =
    registrar.error instanceof ErrorApi ? registrar.error.porCampo : {};
  const porCampo: Partial<Record<string, string>> = { ...errores, ...deLaApi };
  const hayErrorGeneral =
    registrar.isError && Object.keys(deLaApi).length === 0;

  if (!tipo) {
    return (
      <div className={estilos.pagina}>
        <div className={estilos.tarjeta}>
          <div className={estilos.cabecera}>
            <Logo conTexto={false} />
            <h1 className={estilos.titulo}>Crear cuenta</h1>
            <p className={estilos.pregunta}>¿Cómo vas a usar la app?</p>
          </div>

          <div className={estilos.opciones}>
            {TIPOS.map(({ tipo: valor, icono: Icono, titulo, detalle }) => (
              <button
                key={valor}
                type="button"
                className={estilos.opcion}
                onClick={() => elegirTipo(valor)}
              >
                <span className={estilos.iconoOpcion} aria-hidden>
                  <Icono size={26} />
                </span>
                <span className={estilos.textoOpcion}>
                  <strong>{titulo}</strong>
                  <small>{detalle}</small>
                </span>
                <ChevronRight
                  size={22}
                  aria-hidden
                  className={estilos.flechaOpcion}
                />
              </button>
            ))}
          </div>

          <Pie />
        </div>
      </div>
    );
  }

  const elegido = TIPOS.find((t) => t.tipo === tipo)!;
  const Icono = elegido.icono;

  if (enPreguntas) {
    return (
      <div className={estilos.pagina}>
        <div className={estilos.tarjeta}>
          <div className={estilos.cabecera}>
            <Logo conTexto={false} />
            <h1 className={estilos.titulo}>¿Qué vas a usar?</h1>
            <p className={estilos.pregunta}>En {datos.nombreComercio.trim()}</p>
          </div>
          <p className={estilos.bajada}>
            Contestá estas preguntas y la app te muestra solo lo que necesitás.
            Vender y anotar tus productos lo vas a poder hacer siempre.
          </p>

          <form className={estilos.formulario} onSubmit={enviar} noValidate>
            <ElegirFunciones funciones={funciones} alCambiar={setFunciones} />
            <div className={estilos.botonesPaso}>
              <Boton
                variante="fantasma"
                tamano="grande"
                onClick={() => setParametros({ tipo })}
              >
                Volver
              </Boton>
              <Boton
                type="submit"
                tamano="grande"
                icono={UserPlus}
                cargando={registrar.isPending}
              >
                Crear mi cuenta
              </Boton>
            </div>
          </form>
        </div>
      </div>
    );
  }

  return (
    <div className={estilos.pagina}>
      <div className={estilos.tarjeta}>
        <div className={estilos.cabecera}>
          <Logo conTexto={false} />
          <h1 className={estilos.titulo}>Crear cuenta</h1>
        </div>

        <div className={estilos.tipoElegido}>
          <Icono size={22} aria-hidden />
          <strong>
            {tipo === 'comercio'
              ? 'Cuenta para tu comercio'
              : 'Cuenta de cliente'}
          </strong>
          <button
            type="button"
            className={estilos.cambiarTipo}
            onClick={() => elegirTipo(null)}
          >
            Cambiar
          </button>
        </div>

        {tipo === 'comercio' ? (
          <p className={estilos.bajada}>
            Vas a poder anotar tus ventas y elegir qué más querés usar: fiado,
            stock, pedidos y más. Después podés agregar a tus empleados.
          </p>
        ) : (
          <>
            <p className={estilos.bajada}>
              Vas a poder ver lo que comprás y lo que debés en el quiosco o
              almacén donde comprás.
            </p>
            <div className={estilos.comoSigue}>
              <strong>¿Y cómo te conecto con el comercio?</strong>
              <p>
                Cuando termines, la app te va a mostrar un código. Mostráselo a
                quien te atiende y te agrega como cliente.
              </p>
            </div>
          </>
        )}

        <form className={estilos.formulario} onSubmit={enviar} noValidate>
          {hayErrorGeneral && <MensajeError error={registrar.error} />}
          <Campo
            etiqueta="Tu nombre"
            autoComplete="name"
            value={datos.nombre}
            onChange={cambiar('nombre')}
            error={porCampo.nombre}
            required
            autoFocus
          />
          {tipo === 'comercio' && (
            <Campo
              etiqueta="Nombre del comercio"
              placeholder="Ej.: Quiosco Esperanza"
              value={datos.nombreComercio}
              onChange={cambiar('nombreComercio')}
              error={porCampo.nombreComercio}
              required
            />
          )}
          <Campo
            etiqueta="Email"
            type="email"
            autoComplete="email"
            value={datos.email}
            onChange={cambiar('email')}
            error={porCampo.email}
            required
          />
          <CampoClave
            etiqueta="Contraseña"
            autoComplete="new-password"
            ayuda="Al menos 8 caracteres"
            value={datos.password}
            onChange={cambiar('password')}
            error={porCampo.password}
            required
          />
          {tipo === 'comercio' ? (
            // Falta un paso: qué va a usar.
            <Boton type="submit" tamano="grande" anchoCompleto>
              Seguir <ArrowRight size={20} aria-hidden />
            </Boton>
          ) : (
            <Boton
              type="submit"
              tamano="grande"
              anchoCompleto
              icono={UserPlus}
              cargando={registrar.isPending}
            >
              Crear mi cuenta
            </Boton>
          )}
        </form>

        <Pie />
      </div>
    </div>
  );
}

function Pie() {
  return (
    <div className={estilos.pie}>
      <p>
        ¿Ya tenés cuenta?{' '}
        <Link to="/ingresar" className={estilos.enlace}>
          Iniciar sesión
        </Link>
      </p>
    </div>
  );
}
