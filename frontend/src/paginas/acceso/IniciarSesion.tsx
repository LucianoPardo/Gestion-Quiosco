import { useState, type FormEvent } from 'react';
import { Link, useLocation, useNavigate } from 'react-router';
import { ArrowRight } from 'lucide-react';
import { ErrorApi } from '../../api/cliente-http';
import { Boton } from '../../componentes/Boton';
import { Campo } from '../../componentes/Campo';
import { Logo } from '../../componentes/Logo';
import { MensajeError } from '../../componentes/MensajeError';
import { destinoInicial, useIniciarSesion } from '../../sesion/sesion';
import { CampoClave } from './CampoClave';
import estilos from './Acceso.module.css';

export function IniciarSesion() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const iniciar = useIniciarSesion();
  const navegar = useNavigate();
  // Si lo mandaron acá desde otra pantalla, vuelve ahí después.
  const desde = (useLocation().state as { desde?: string } | null)?.desde;

  const enviar = (evento: FormEvent) => {
    evento.preventDefault();
    iniciar.mutate(
      { email, password },
      {
        onSuccess: (perfil) =>
          navegar(desde ?? destinoInicial(perfil), { replace: true }),
      },
    );
  };

  const porCampo =
    iniciar.error instanceof ErrorApi ? iniciar.error.porCampo : {};
  const hayErrorGeneral = iniciar.isError && Object.keys(porCampo).length === 0;

  return (
    <div className={estilos.pagina}>
      <div className={estilos.tarjeta}>
        <div className={estilos.cabecera}>
          <Logo conTexto={false} />
          <h1 className={estilos.titulo}>Iniciar sesión</h1>
          <p className={estilos.bajada}>Qué bueno verte de nuevo</p>
        </div>

        <form className={estilos.formulario} onSubmit={enviar} noValidate>
          {hayErrorGeneral && <MensajeError error={iniciar.error} />}
          <Campo
            etiqueta="Email"
            type="email"
            autoComplete="email"
            placeholder="tu@email.com"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            error={porCampo.email}
            required
            autoFocus
          />
          <CampoClave
            etiqueta="Contraseña"
            autoComplete="current-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            error={porCampo.password}
            required
          />
          <Boton
            type="submit"
            tamano="grande"
            anchoCompleto
            iconoDerecha={ArrowRight}
            cargando={iniciar.isPending}
          >
            Ingresar
          </Boton>
        </form>

        <div className={estilos.pie}>
          <p>
            ¿No tenés cuenta?{' '}
            <Link to="/crear-cuenta" className={estilos.enlace}>
              Crear cuenta
            </Link>
          </p>
          <Link to="/" className={estilos.enlace}>
            Volver al inicio
          </Link>
        </div>
      </div>
    </div>
  );
}
