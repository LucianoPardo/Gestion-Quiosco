import { Link } from 'react-router';
import { MapPin } from 'lucide-react';
import { clasesBoton } from '../componentes/Boton';
import estilos from './Paginas.module.css';

export function NoEncontrada() {
  return (
    <div className={`${estilos.aviso} ${estilos.pantallaCompleta}`}>
      <MapPin size={40} aria-hidden />
      <h1 className={estilos.titulo}>Esta página no existe</h1>
      <Link to="/" className={clasesBoton('primario')}>
        Ir al inicio
      </Link>
    </div>
  );
}
