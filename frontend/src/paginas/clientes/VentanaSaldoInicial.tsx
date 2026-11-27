import { useState, type FormEvent } from 'react';
import { useMutation } from '@tanstack/react-query';
import { Save } from 'lucide-react';
import { api } from '../../api/api';
import { ErrorApi } from '../../api/cliente-http';
import type { Cliente } from '../../api/tipos';
import { useAvisos } from '../../componentes/Avisos';
import { Boton } from '../../componentes/Boton';
import { Campo } from '../../componentes/Campo';
import { MensajeError } from '../../componentes/MensajeError';
import { Modal } from '../../componentes/Modal';
import { useComercio } from '../../sesion/comercio-actual';
import { importeParaCampo, leerImporte, pesos } from '../../utiles/formato';
import { useRefrescar } from '../../utiles/useRefrescar';
import formularios from '../../componentes/Formulario.module.css';

/**
 * Cargar o corregir la deuda que el cliente traía de la libreta de papel.
 * Solo el dueño. La anterior queda anulada (con el motivo) en el historial.
 */
export function VentanaSaldoInicial({
  cliente,
  actual,
  alCerrar,
}: {
  cliente: Cliente;
  /** La deuda de la libreta que figura hoy, o null si no tiene. */
  actual: string | null;
  alCerrar: () => void;
}) {
  const { comercio } = useComercio();
  const avisar = useAvisos();
  const refrescar = useRefrescar();
  const [monto, setMonto] = useState(actual ? importeParaCampo(actual) : '');
  const [motivo, setMotivo] = useState('');
  const [errorMonto, setErrorMonto] = useState<string | null>(null);

  const guardar = useMutation({
    mutationFn: (importe: string) =>
      api.clientes.fijarSaldoInicial(comercio.id, cliente.id, {
        monto: importe,
        motivo: motivo.trim(),
      }),
    onSuccess: (guardado) => {
      avisar(`Listo: ${guardado.nombre} debe ${pesos(guardado.saldo)}.`);
      refrescar('clientes', 'cuenta', 'credito', 'resumen');
      alCerrar();
    },
  });

  const enviar = (evento: FormEvent) => {
    evento.preventDefault();
    const importe = leerImporte(monto);
    if (!importe) {
      return setErrorMonto('Escribí un importe válido, por ejemplo 12.500.');
    }
    setErrorMonto(null);
    guardar.mutate(importe);
  };

  const porCampo =
    guardar.error instanceof ErrorApi ? guardar.error.porCampo : {};
  const hayErrorGeneral = guardar.isError && Object.keys(porCampo).length === 0;

  return (
    <Modal titulo="Deuda de la libreta" alCerrar={alCerrar}>
      <form className={formularios.formulario} onSubmit={enviar} noValidate>
        <p className={formularios.ayuda}>
          Lo que {cliente.nombre} ya debía, anotado en la libreta de papel,
          antes de usar la app.{' '}
          {actual
            ? `Hoy figura ${pesos(actual)}.`
            : 'Todavía no tiene una cargada.'}
        </p>
        <Campo
          etiqueta={actual ? 'Deuda correcta' : 'Deuda de la libreta'}
          placeholder="Ej.: 12.500"
          inputMode="decimal"
          autoComplete="off"
          value={monto}
          onChange={(e) => {
            setMonto(e.target.value);
            setErrorMonto(null);
          }}
          error={errorMonto ?? porCampo.monto}
          autoFocus
        />
        <Campo
          etiqueta="Motivo"
          placeholder={
            actual
              ? 'Ej.: Se cargó mal: eran $12.000'
              : 'Ej.: Me olvidé de cargarla'
          }
          maxLength={255}
          value={motivo}
          onChange={(e) => setMotivo(e.target.value)}
          error={porCampo.motivo}
          ayuda="Queda guardado en el historial."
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
