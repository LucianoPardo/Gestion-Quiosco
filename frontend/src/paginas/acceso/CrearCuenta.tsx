import { useState, type FormEvent } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router';
import { useMutation } from '@tanstack/react-query';
import { UserPlus } from 'lucide-react';
import { api } from '../../api/api';
import { ErrorApi } from '../../api/cliente-http';
import { Boton } from '../../componentes/Boton';
import { Campo } from '../../componentes/Campo';
import { Logo } from '../../componentes/Logo';
import { MensajeError } from '../../componentes/MensajeError';
import { destinoInicial, useGuardarPerfil } from '../../sesion/sesion';
import { CampoClave } from './CampoClave';
import estilos from './Acceso.module.css';

type TipoCuenta = 'comercio' | 'cliente';

/**
 * Crear cuenta: como dueño de un comercio (crea la cuenta y el comercio)
 * o como cliente, con el código que le dio el comercio.
 */
export function CrearCuenta() {
  const [parametros, setParametros] = useSearchParams();
  const tipo: TipoCuenta =
    parametros.get('tipo') === 'cliente' ? 'cliente' : 'comercio';
  const [datos, setDatos] = useState({
    nombre: '',
    email: '',
    password: '',
    nombreComercio: '',
    codigo: '',
  });
  const guardarPerfil = useGuardarPerfil();
  const navegar = useNavigate();

  const registrar = useMutation({
    mutationFn: () =>
      tipo === 'comercio'
        ? api.auth.registrarDueno({
            nombre: datos.nombre,
            email: datos.email,
            password: datos.password,
            nombreComercio: datos.nombreComercio,
          })
        : api.auth.registrarCliente({
            nombre: datos.nombre,
            email: datos.email,
            password: datos.password,
            codigo: datos.codigo,
          }),
    onSuccess: (perfil) => {
      guardarPerfil(perfil);
      navegar(destinoInicial(perfil), { replace: true });
    },
  });

  const cambiar =
    (campo: keyof typeof datos) => (e: { target: { value: string } }) =>
      setDatos((d) => ({ ...d, [campo]: e.target.value }));

  const elegirTipo = (nuevo: TipoCuenta) => {
    registrar.reset();
    setParametros(nuevo === 'cliente' ? { tipo: 'cliente' } : {}, {
      replace: true,
    });
  };

  const enviar = (evento: FormEvent) => {
    evento.preventDefault();
    registrar.mutate();
  };

  const porCampo =
    registrar.error instanceof ErrorApi ? registrar.error.porCampo : {};
  const hayErrorGeneral =
    registrar.isError && Object.keys(porCampo).length === 0;

  return (
    <div className={estilos.pagina}>
      <div className={estilos.tarjeta}>
        <div className={estilos.cabecera}>
          <Logo conTexto={false} />
          <h1 className={estilos.titulo}>Crear cuenta</h1>
        </div>

        <div
          className={estilos.pestanas}
          role="tablist"
          aria-label="Tipo de cuenta"
        >
          {(
            [
              ['comercio', 'Tengo un comercio'],
              ['cliente', 'Soy cliente'],
            ] as const
          ).map(([valor, texto]) => (
            <button
              key={valor}
              type="button"
              role="tab"
              aria-selected={tipo === valor}
              className={`${estilos.pestana} ${tipo === valor ? estilos.pestanaActiva : ''}`}
              onClick={() => elegirTipo(valor)}
            >
              {texto}
            </button>
          ))}
        </div>

        <p className={estilos.bajada}>
          {tipo === 'comercio'
            ? 'Creá tu cuenta y la de tu comercio. Después vas a poder sumar empleados.'
            : 'Usá el código que te dieron en el comercio para ver tus compras y tu saldo.'}
        </p>

        <form className={estilos.formulario} onSubmit={enviar} noValidate>
          {hayErrorGeneral && <MensajeError error={registrar.error} />}
          <Campo
            etiqueta="Tu nombre"
            autoComplete="name"
            value={datos.nombre}
            onChange={cambiar('nombre')}
            error={porCampo.nombre}
            required
          />
          {tipo === 'comercio' ? (
            <Campo
              etiqueta="Nombre del comercio"
              placeholder="Ej.: Quiosco Esperanza"
              value={datos.nombreComercio}
              onChange={cambiar('nombreComercio')}
              error={porCampo.nombreComercio}
              required
            />
          ) : (
            <Campo
              etiqueta="Código del comercio"
              placeholder="Ej.: K7M2-QX9P"
              autoComplete="off"
              value={datos.codigo}
              onChange={cambiar('codigo')}
              error={porCampo.codigo}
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
          <Boton
            type="submit"
            tamano="grande"
            anchoCompleto
            icono={UserPlus}
            cargando={registrar.isPending}
          >
            Crear cuenta
          </Boton>
        </form>

        <div className={estilos.pie}>
          <p>
            ¿Ya tenés cuenta?{' '}
            <Link to="/ingresar" className={estilos.enlace}>
              Iniciar sesión
            </Link>
          </p>
        </div>
      </div>
    </div>
  );
}
