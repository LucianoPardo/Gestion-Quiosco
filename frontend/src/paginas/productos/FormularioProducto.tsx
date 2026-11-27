import { useState, type FormEvent } from 'react';
import { useMutation } from '@tanstack/react-query';
import { Save } from 'lucide-react';
import { api } from '../../api/api';
import { ErrorApi } from '../../api/cliente-http';
import type { CambiosProducto, Producto } from '../../api/tipos';
import { useAvisos } from '../../componentes/Avisos';
import { Boton } from '../../componentes/Boton';
import { Campo } from '../../componentes/Campo';
import { MensajeError } from '../../componentes/MensajeError';
import { Modal } from '../../componentes/Modal';
import { useComercio } from '../../sesion/comercio-actual';
import { importeParaCampo, leerImporte, pesos } from '../../utiles/formato';
import { useRefrescar } from '../../utiles/useRefrescar';
import formularios from '../../componentes/Formulario.module.css';

/** Agregar un producto, o cambiarle el nombre o el precio. */
export function FormularioProducto({
  producto,
  alCerrar,
}: {
  /** Sin producto, es uno nuevo. */
  producto?: Producto;
  alCerrar: () => void;
}) {
  const { comercio } = useComercio();
  const avisar = useAvisos();
  const refrescar = useRefrescar();
  const [nombre, setNombre] = useState(producto?.nombre ?? '');
  const [precio, setPrecio] = useState(
    producto ? importeParaCampo(producto.precio) : '',
  );
  const [errorPrecio, setErrorPrecio] = useState<string | null>(null);

  const guardar = useMutation({
    mutationFn: async (precioLeido: string): Promise<Producto | null> => {
      if (!producto) {
        return api.productos.crear(comercio.id, {
          nombre: nombre.trim(),
          precio: precioLeido,
        });
      }
      const cambios: CambiosProducto = {};
      if (nombre.trim() !== producto.nombre) cambios.nombre = nombre.trim();
      if (precioLeido !== producto.precio) cambios.precio = precioLeido;
      if (Object.keys(cambios).length === 0) return null;
      return api.productos.modificar(comercio.id, producto.id, cambios);
    },
    onSuccess: (guardado) => {
      if (guardado) {
        avisar(
          producto
            ? `${guardado.nombre} quedó en ${pesos(guardado.precio)}.`
            : `${guardado.nombre} se agregó a la lista.`,
        );
        refrescar('productos', 'frecuentes');
      }
      alCerrar();
    },
  });

  const enviar = (evento: FormEvent) => {
    evento.preventDefault();
    const precioLeido = leerImporte(precio);
    if (!precioLeido) {
      return setErrorPrecio(
        'Escribí un precio válido, por ejemplo 1500 o 1.500,50.',
      );
    }
    setErrorPrecio(null);
    guardar.mutate(precioLeido);
  };

  const porCampo =
    guardar.error instanceof ErrorApi ? guardar.error.porCampo : {};
  const hayErrorGeneral = guardar.isError && Object.keys(porCampo).length === 0;
  const cambioElPrecio =
    producto !== undefined && leerImporte(precio) !== producto.precio;

  return (
    <Modal
      titulo={producto ? `Editar ${producto.nombre}` : 'Agregar producto'}
      alCerrar={alCerrar}
    >
      <form className={formularios.formulario} onSubmit={enviar} noValidate>
        <Campo
          etiqueta="Nombre"
          placeholder="Ej.: Alfajor triple"
          maxLength={120}
          value={nombre}
          onChange={(e) => setNombre(e.target.value)}
          error={porCampo.nombre}
          required
          autoFocus
        />
        <Campo
          etiqueta="Precio"
          placeholder="Ej.: 1.500"
          inputMode="decimal"
          autoComplete="off"
          value={precio}
          onChange={(e) => {
            setPrecio(e.target.value);
            setErrorPrecio(null);
          }}
          error={errorPrecio ?? porCampo.precio}
          ayuda={
            cambioElPrecio
              ? 'Las ventas ya hechas conservan el precio de ese momento.'
              : undefined
          }
          required
        />
        {hayErrorGeneral && <MensajeError error={guardar.error} />}
        <div className={formularios.botones}>
          <Boton variante="fantasma" onClick={alCerrar}>
            Cancelar
          </Boton>
          <Boton type="submit" icono={Save} cargando={guardar.isPending}>
            {producto ? 'Guardar cambios' : 'Agregar'}
          </Boton>
        </div>
      </form>
    </Modal>
  );
}
