import { useState, type FormEvent } from 'react';
import { useMutation } from '@tanstack/react-query';
import { Save, UserPlus } from 'lucide-react';
import { api } from '../../api/api';
import { ErrorApi } from '../../api/cliente-http';
import type { CambiosCliente, Cliente } from '../../api/tipos';
import { useAvisos } from '../../componentes/Avisos';
import { Boton } from '../../componentes/Boton';
import { Campo } from '../../componentes/Campo';
import { MensajeError } from '../../componentes/MensajeError';
import { Modal } from '../../componentes/Modal';
import { useComercio } from '../../sesion/comercio-actual';
import { leerImporte } from '../../utiles/formato';
import { useRefrescar } from '../../utiles/useRefrescar';
import formularios from '../../componentes/Formulario.module.css';

type CampoTexto = 'nombre' | 'telefono' | 'direccion' | 'notas';

/**
 * Agregar un cliente o editar sus datos. Al agregarlo, el dueño puede
 * cargar la deuda que ya tenía anotada en la libreta de papel.
 */
export function FormularioCliente({
  cliente,
  alCerrar,
  alGuardar,
}: {
  /** Sin cliente, es uno nuevo. */
  cliente?: Cliente;
  alCerrar: () => void;
  alGuardar?: (cliente: Cliente) => void;
}) {
  const { comercio, esDueno, usa } = useComercio();
  const avisar = useAvisos();
  const refrescar = useRefrescar();
  const [datos, setDatos] = useState<Record<CampoTexto, string>>({
    nombre: cliente?.nombre ?? '',
    telefono: cliente?.telefono ?? '',
    direccion: cliente?.direccion ?? '',
    notas: cliente?.notas ?? '',
  });
  const [aceptaWhatsapp, setAceptaWhatsapp] = useState(
    cliente?.aceptaWhatsapp ?? false,
  );
  const [deudaLibreta, setDeudaLibreta] = useState('');
  const [errorDeuda, setErrorDeuda] = useState<string | null>(null);

  const guardar = useMutation({
    mutationFn: async (saldoInicial?: string): Promise<Cliente | null> => {
      if (!cliente) {
        return api.clientes.crear(comercio.id, {
          nombre: datos.nombre.trim(),
          telefono: datos.telefono.trim() || undefined,
          direccion: datos.direccion.trim() || undefined,
          notas: datos.notas.trim() || undefined,
          aceptaWhatsapp,
          saldoInicial,
        });
      }
      // Solo se manda lo que cambió ("" borra el dato).
      const cambios: CambiosCliente = {};
      for (const campo of [
        'nombre',
        'telefono',
        'direccion',
        'notas',
      ] as const) {
        const nuevo = datos[campo].trim();
        if (nuevo !== (cliente[campo] ?? '')) cambios[campo] = nuevo;
      }
      if (aceptaWhatsapp !== cliente.aceptaWhatsapp) {
        cambios.aceptaWhatsapp = aceptaWhatsapp;
      }
      if (Object.keys(cambios).length === 0) return null;
      return api.clientes.modificar(comercio.id, cliente.id, cambios);
    },
    onSuccess: (guardado) => {
      if (guardado) {
        avisar(
          cliente
            ? `Se guardaron los datos de ${guardado.nombre}.`
            : `${guardado.nombre} se agregó a tus clientes.`,
        );
        refrescar('clientes', 'cuenta', 'resumen');
        alGuardar?.(guardado);
      }
      alCerrar();
    },
  });

  const enviar = (evento: FormEvent) => {
    evento.preventDefault();
    let saldoInicial: string | undefined;
    if (!cliente && deudaLibreta.trim()) {
      const leido = leerImporte(deudaLibreta);
      if (!leido) {
        return setErrorDeuda(
          'Escribí un importe válido, o dejalo vacío si no debe nada.',
        );
      }
      saldoInicial = leido;
    }
    setErrorDeuda(null);
    guardar.mutate(saldoInicial);
  };

  const cambiar = (campo: CampoTexto) => (e: { target: { value: string } }) =>
    setDatos((d) => ({ ...d, [campo]: e.target.value }));
  const porCampo =
    guardar.error instanceof ErrorApi ? guardar.error.porCampo : {};
  const hayErrorGeneral = guardar.isError && Object.keys(porCampo).length === 0;

  return (
    <Modal
      titulo={cliente ? `Editar a ${cliente.nombre}` : 'Agregar cliente'}
      alCerrar={alCerrar}
    >
      <form className={formularios.formulario} onSubmit={enviar} noValidate>
        <Campo
          etiqueta="Nombre y apellido"
          placeholder="Ej.: Marta Gómez"
          maxLength={120}
          value={datos.nombre}
          onChange={cambiar('nombre')}
          error={porCampo.nombre}
          required
          autoFocus
        />
        <div className={formularios.fila}>
          <Campo
            etiqueta="Teléfono (opcional)"
            type="tel"
            placeholder="Ej.: 11 5555-0101"
            maxLength={30}
            value={datos.telefono}
            onChange={cambiar('telefono')}
            error={porCampo.telefono}
          />
          <Campo
            etiqueta="Dirección (opcional)"
            placeholder="Ej.: Av. San Martín 123"
            maxLength={200}
            value={datos.direccion}
            onChange={cambiar('direccion')}
            error={porCampo.direccion}
          />
        </div>
        {/* Sin los avisos por WhatsApp prendidos, no se pregunta. */}
        {usa('usaWhatsapp') && (
          <label className={formularios.llave}>
            <input
              type="checkbox"
              checked={aceptaWhatsapp}
              onChange={(e) => setAceptaWhatsapp(e.target.checked)}
            />
            <span className={formularios.textoLlave}>
              Acepta avisos por WhatsApp
              <span className={formularios.detalleLlave}>
                {aceptaWhatsapp
                  ? 'Le pueden llegar avisos de deuda y comprobantes a ese teléfono. Necesita el código de área.'
                  : 'No se le manda ningún mensaje. Marcalo solo si el cliente lo aceptó.'}
              </span>
            </span>
          </label>
        )}
        <label className={formularios.areaTexto}>
          Notas (opcional)
          <textarea
            placeholder="Ej.: Vecina del 3°B"
            maxLength={500}
            value={datos.notas}
            onChange={cambiar('notas')}
          />
        </label>
        {!cliente && esDueno && usa('usaFiado') && (
          <Campo
            etiqueta="Deuda que ya tenía en la libreta (opcional)"
            placeholder="Ej.: 12.500"
            inputMode="decimal"
            autoComplete="off"
            value={deudaLibreta}
            onChange={(e) => {
              setDeudaLibreta(e.target.value);
              setErrorDeuda(null);
            }}
            error={errorDeuda ?? porCampo.saldoInicial}
            ayuda="Lo que te debía antes de usar la app. Dejalo vacío si no debe nada."
          />
        )}
        {hayErrorGeneral && <MensajeError error={guardar.error} />}
        <div className={formularios.botones}>
          <Boton variante="fantasma" onClick={alCerrar}>
            Cancelar
          </Boton>
          <Boton
            type="submit"
            icono={cliente ? Save : UserPlus}
            cargando={guardar.isPending}
          >
            {cliente ? 'Guardar cambios' : 'Agregar cliente'}
          </Boton>
        </div>
      </form>
    </Modal>
  );
}
