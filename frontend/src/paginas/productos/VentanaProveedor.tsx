import { useState, type FormEvent } from 'react';
import { useMutation } from '@tanstack/react-query';
import { Save } from 'lucide-react';
import { api } from '../../api/api';
import { ErrorApi } from '../../api/cliente-http';
import type { CambiosProveedor, Proveedor } from '../../api/tipos';
import { useAvisos } from '../../componentes/Avisos';
import { Boton } from '../../componentes/Boton';
import { Campo } from '../../componentes/Campo';
import { MensajeError } from '../../componentes/MensajeError';
import { Modal } from '../../componentes/Modal';
import { useComercio } from '../../sesion/comercio-actual';
import { useRefrescar } from '../../utiles/useRefrescar';
import formularios from '../../componentes/Formulario.module.css';

/**
 * Agregar un proveedor o cambiar sus datos: nombre, teléfono y una nota
 * ("pasa los martes"). Al guardar, devuelve el proveedor (así, al cargar
 * una compra, el nuevo queda elegido).
 */
export function VentanaProveedor({
  proveedor,
  alCerrar,
  alGuardar,
}: {
  /** Sin proveedor, es uno nuevo. */
  proveedor?: Proveedor;
  alCerrar: () => void;
  alGuardar?: (proveedor: Proveedor) => void;
}) {
  const { comercio } = useComercio();
  const avisar = useAvisos();
  const refrescar = useRefrescar();
  const [nombre, setNombre] = useState(proveedor?.nombre ?? '');
  const [telefono, setTelefono] = useState(proveedor?.telefono ?? '');
  const [nota, setNota] = useState(proveedor?.nota ?? '');

  const guardar = useMutation({
    mutationFn: async (): Promise<Proveedor | null> => {
      const datos = {
        nombre: nombre.trim(),
        telefono: telefono.trim() || null,
        nota: nota.trim() || null,
      };
      if (!proveedor) return api.proveedores.crear(comercio.id, datos);
      const cambios: CambiosProveedor = {};
      if (datos.nombre !== proveedor.nombre) cambios.nombre = datos.nombre;
      if (datos.telefono !== proveedor.telefono) {
        cambios.telefono = datos.telefono;
      }
      if (datos.nota !== proveedor.nota) cambios.nota = datos.nota;
      if (Object.keys(cambios).length === 0) return null;
      return api.proveedores.modificar(comercio.id, proveedor.id, cambios);
    },
    onSuccess: (guardado) => {
      if (guardado) {
        avisar(
          proveedor
            ? `Se guardaron los datos de ${guardado.nombre}.`
            : `${guardado.nombre} se agregó a tus proveedores.`,
        );
        refrescar('proveedores', 'compras');
        alGuardar?.(guardado);
      }
      alCerrar();
    },
  });

  const enviar = (evento: FormEvent) => {
    evento.preventDefault();
    guardar.mutate();
  };

  const porCampo =
    guardar.error instanceof ErrorApi ? guardar.error.porCampo : {};
  const hayErrorGeneral = guardar.isError && Object.keys(porCampo).length === 0;

  return (
    <Modal
      titulo={proveedor ? `Editar ${proveedor.nombre}` : 'Agregar proveedor'}
      alCerrar={alCerrar}
    >
      <form className={formularios.formulario} onSubmit={enviar} noValidate>
        <Campo
          etiqueta="Nombre"
          placeholder="Ej.: Distribuidora Norte"
          maxLength={120}
          value={nombre}
          onChange={(e) => setNombre(e.target.value)}
          error={porCampo.nombre}
          autoFocus
          required
        />
        <Campo
          etiqueta="Teléfono (opcional)"
          placeholder="Ej.: 11 4555-0101"
          inputMode="tel"
          maxLength={30}
          value={telefono}
          onChange={(e) => setTelefono(e.target.value)}
          error={porCampo.telefono}
        />
        <Campo
          etiqueta="Nota (opcional)"
          placeholder="Ej.: Pasa los martes a la mañana"
          maxLength={200}
          value={nota}
          onChange={(e) => setNota(e.target.value)}
          error={porCampo.nota}
        />
        {hayErrorGeneral && <MensajeError error={guardar.error} />}
        <div className={formularios.botones}>
          <Boton variante="fantasma" onClick={alCerrar}>
            Cancelar
          </Boton>
          <Boton type="submit" icono={Save} cargando={guardar.isPending}>
            Guardar
          </Boton>
        </div>
      </form>
    </Modal>
  );
}
