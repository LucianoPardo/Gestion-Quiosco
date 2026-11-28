import { useState } from 'react';
import { useMutation } from '@tanstack/react-query';
import { Ban } from 'lucide-react';
import { api } from '../../api/api';
import { ErrorApi } from '../../api/cliente-http';
import type { Pago } from '../../api/tipos';
import { useAvisos } from '../../componentes/Avisos';
import { Boton } from '../../componentes/Boton';
import { Campo } from '../../componentes/Campo';
import { Insignia } from '../../componentes/Insignia';
import { MensajeError } from '../../componentes/MensajeError';
import { Modal } from '../../componentes/Modal';
import { useComercio } from '../../sesion/comercio-actual';
import { fechaYHora, NOMBRE_MEDIO, pesos } from '../../utiles/formato';
import { useRefrescar } from '../../utiles/useRefrescar';
import formularios from '../../componentes/Formulario.module.css';
import estilos from './Historial.module.css';

/** Detalle de un pago, con la opción de anularlo (con motivo). */
export function DetallePago({
  pago: inicial,
  alCerrar,
}: {
  pago: Pago;
  alCerrar: () => void;
}) {
  const { comercio, puede } = useComercio();
  const avisar = useAvisos();
  const refrescar = useRefrescar();
  const [pago, setPago] = useState(inicial);
  const [anulando, setAnulando] = useState(false);
  const [motivo, setMotivo] = useState('');

  const anular = useMutation({
    mutationFn: () => api.pagos.anular(comercio.id, pago.id, motivo.trim()),
    onSuccess: (anulado) => {
      avisar(
        `Pago anulado. ${anulado.cliente.nombre} ahora debe ${pesos(anulado.saldoCliente)}.`,
      );
      setPago(anulado);
      setAnulando(false);
      refrescar('pagos', 'clientes', 'cuenta', 'credito', 'resumen');
    },
  });

  const activo = pago.estado === 'ACTIVA';
  const porCampo =
    anular.error instanceof ErrorApi ? anular.error.porCampo : {};
  const hayErrorGeneral = anular.isError && Object.keys(porCampo).length === 0;

  return (
    <Modal titulo={`Pago #${pago.numero}`} alCerrar={alCerrar}>
      <p className={estilos.montoPago}>
        <span className={!activo ? estilos.tachado : ''}>
          {pesos(pago.monto)}
        </span>
        {!activo && <Insignia variante="error">Anulado</Insignia>}
      </p>
      <div className={estilos.datosVenta}>
        <p>
          <span>Fecha</span>
          {fechaYHora(pago.creadoEn)}
        </p>
        <p>
          <span>Cliente</span>
          {pago.cliente.nombre}
        </p>
        <p>
          <span>Medio</span>
          {NOMBRE_MEDIO[pago.medio]}
        </p>
        <p>
          <span>Cobró</span>
          {pago.cobradoPor.nombre}
        </p>
        {pago.nota && (
          <p className={estilos.nota}>
            <span>Nota</span>
            {pago.nota}
          </p>
        )}
      </div>

      {pago.anulacion && (
        <div className={estilos.anulacion}>
          <p>
            <strong>Anulado</strong> el {fechaYHora(pago.anulacion.anuladaEn)}{' '}
            por {pago.anulacion.anuladaPor.nombre}.
          </p>
          {pago.anulacion.motivo && <p>Motivo: {pago.anulacion.motivo}</p>}
        </div>
      )}

      {activo && anulando && (
        <div className={formularios.formulario}>
          <Campo
            etiqueta="¿Por qué se anula?"
            placeholder="Ej.: Se cargó a otro cliente"
            maxLength={255}
            value={motivo}
            onChange={(e) => setMotivo(e.target.value)}
            error={porCampo.motivo}
            ayuda="El cliente vuelve a deber ese monto."
            autoFocus
          />
          {hayErrorGeneral && <MensajeError error={anular.error} />}
          <div className={formularios.botones}>
            <Boton variante="fantasma" onClick={() => setAnulando(false)}>
              Cancelar
            </Boton>
            <Boton
              variante="peligro"
              icono={Ban}
              cargando={anular.isPending}
              onClick={() => anular.mutate()}
            >
              Anular pago
            </Boton>
          </div>
        </div>
      )}

      {activo && !anulando && puede('anular') && (
        <div className={formularios.botones}>
          <Boton
            variante="peligro"
            icono={Ban}
            onClick={() => {
              anular.reset();
              setAnulando(true);
            }}
          >
            Anular
          </Boton>
        </div>
      )}
    </Modal>
  );
}
