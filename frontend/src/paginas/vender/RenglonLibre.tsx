import { useState, type FormEvent } from 'react';
import { Plus } from 'lucide-react';
import { Boton } from '../../componentes/Boton';
import { leerImporte } from '../../utiles/formato';
import estilos from './RegistrarVenta.module.css';

/** Formulario chico para un renglón sin producto ("Varios $1.500"). */
export function RenglonLibre({
  onAgregar,
}: {
  onAgregar: (descripcion: string, precio: string) => void;
}) {
  const [descripcion, setDescripcion] = useState('');
  const [precio, setPrecio] = useState('');
  const [error, setError] = useState<string | null>(null);

  const agregar = (evento: FormEvent) => {
    evento.preventDefault();
    const precioLeido = leerImporte(precio);
    if (descripcion.trim().length < 2)
      return setError('Escribí qué es (al menos 2 letras).');
    if (!precioLeido)
      return setError('Escribí un precio válido, por ejemplo 1500 o 1500,50.');
    onAgregar(descripcion.trim(), precioLeido);
    setDescripcion('');
    setPrecio('');
    setError(null);
  };

  return (
    <form className={estilos.libre} onSubmit={agregar}>
      <p className={estilos.tituloLibre}>
        ¿No está en la lista? Agregá un renglón libre
      </p>
      <div className={estilos.filaLibre}>
        <input
          value={descripcion}
          onChange={(e) => setDescripcion(e.target.value)}
          placeholder="Ej.: Varios"
          aria-label="Descripción"
          maxLength={120}
        />
        <input
          value={precio}
          onChange={(e) => setPrecio(e.target.value)}
          placeholder="Precio"
          aria-label="Precio"
          inputMode="decimal"
          className={estilos.precioLibre}
        />
        <Boton type="submit" variante="suave" icono={Plus}>
          Agregar
        </Boton>
      </div>
      {error && <p className={estilos.errorLibre}>{error}</p>}
    </form>
  );
}
