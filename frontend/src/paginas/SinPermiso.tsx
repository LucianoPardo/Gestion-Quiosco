import { Link } from 'react-router';
import { Lock } from 'lucide-react';
import { clasesBoton } from '../componentes/Boton';
import estilos from './Paginas.module.css';

/** Para un empleado que entra a una sección que el dueño no le habilitó. */
export function SinPermiso() {
  return (
    <div className={estilos.aviso}>
      <Lock size={40} aria-hidden />
      <h1 className={estilos.titulo}>No tenés permiso para esta sección</h1>
      <p>Si la necesitás, pedile al dueño del comercio que te la habilite.</p>
      <Link to="/panel" className={clasesBoton('secundario')}>
        Volver al inicio
      </Link>
    </div>
  );
}
