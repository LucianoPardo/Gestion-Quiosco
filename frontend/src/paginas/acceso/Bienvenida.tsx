import { Link } from 'react-router';
import {
  ArrowRight,
  ChartColumnIncreasing,
  ShieldCheck,
  ShoppingCart,
  User,
  UserPlus,
  Users,
  type LucideIcon,
} from 'lucide-react';
import { clasesBoton } from '../../componentes/Boton';
import { Logo } from '../../componentes/Logo';
import { IlustracionKiosco } from './IlustracionKiosco';
import estilos from './Bienvenida.module.css';

const BENEFICIOS: Array<{ icono: LucideIcon; texto: string; verde?: boolean }> =
  [
    { icono: ShoppingCart, texto: 'Registrá ventas' },
    { icono: Users, texto: 'Gestioná tus clientes' },
    { icono: ChartColumnIncreasing, texto: 'Consultá tus reportes' },
    { icono: ShieldCheck, texto: 'Todo en un solo lugar', verde: true },
  ];

/** Pantalla de bienvenida (Figma: "Bienvenida - Escritorio"). */
export function Bienvenida() {
  return (
    <div className={estilos.pagina}>
      <section className={estilos.izquierda}>
        <IlustracionKiosco />
      </section>

      <section className={estilos.derecha}>
        <h1 className="solo-lector">Gestión Quiosco</h1>
        <Logo tamano="grande" />
        <p className={estilos.lema}>
          Organizá tus ventas, controlá tus cuentas y hacé crecer tu comercio.
        </p>

        <ul className={estilos.beneficios}>
          {BENEFICIOS.map(({ icono: Icono, texto, verde }) => (
            <li key={texto}>
              <span
                className={`${estilos.circulo} ${verde ? estilos.verde : ''}`}
              >
                <Icono size={28} aria-hidden />
              </span>
              {texto}
            </li>
          ))}
        </ul>

        <div className={estilos.botones}>
          <Link
            to="/ingresar"
            className={clasesBoton('primario', 'grande', true)}
          >
            <User size={22} aria-hidden />
            Iniciar sesión
            <ArrowRight size={22} aria-hidden />
          </Link>
          <Link
            to="/crear-cuenta"
            className={clasesBoton('secundario', 'grande', true)}
          >
            <UserPlus size={22} aria-hidden />
            Crear cuenta
          </Link>
        </div>
      </section>

      <svg
        className={estilos.ola}
        viewBox="0 0 1440 160"
        preserveAspectRatio="none"
        aria-hidden
      >
        <path d="M0 90 C 300 20, 520 150, 820 90 S 1250 30, 1440 80 L1440 160 L0 160 Z" />
      </svg>
    </div>
  );
}
