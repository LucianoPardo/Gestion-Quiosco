import { Leaf, Smile, Sprout, Store } from 'lucide-react';
import estilos from './IlustracionKiosco.module.css';

/**
 * Ilustración de la bienvenida. Es provisoria, hecha con íconos: cuando
 * estén las ilustraciones exportadas de Figma, se reemplaza todo esto por
 * <img src="/ilustraciones/kiosco.png" alt="" />.
 */
export function IlustracionKiosco() {
  return (
    <div className={estilos.ilustracion} aria-hidden>
      <div className={estilos.fondo} />
      <Leaf className={estilos.hoja} size={90} strokeWidth={1.4} />
      <div className={estilos.kiosco}>
        <Store size={210} strokeWidth={1.3} />
      </div>
      <div className={estilos.pizarra}>
        <span>Tu quiosco,</span>
        <span>más simple</span>
        <Smile size={26} strokeWidth={1.8} />
      </div>
      <Sprout className={estilos.planta} size={92} strokeWidth={1.4} />
      <p className={estilos.lema}>
        Gestioná tu quiosco,
        <br />
        de forma fácil y rápida
      </p>
    </div>
  );
}
