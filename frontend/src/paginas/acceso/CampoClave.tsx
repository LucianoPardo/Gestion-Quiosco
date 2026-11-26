import { useState, type ComponentProps } from 'react';
import { Eye, EyeOff } from 'lucide-react';
import { Campo } from '../../componentes/Campo';
import estilos from './Acceso.module.css';

/** Campo de contraseña con el botón del ojito para verla. */
export function CampoClave(
  props: Omit<ComponentProps<typeof Campo>, 'type' | 'adorno'>,
) {
  const [visible, setVisible] = useState(false);
  const Icono = visible ? EyeOff : Eye;
  return (
    <Campo
      {...props}
      type={visible ? 'text' : 'password'}
      adorno={
        <button
          type="button"
          className={estilos.verClave}
          onClick={() => setVisible((v) => !v)}
          aria-label={visible ? 'Ocultar contraseña' : 'Mostrar contraseña'}
        >
          <Icono size={20} />
        </button>
      }
    />
  );
}
