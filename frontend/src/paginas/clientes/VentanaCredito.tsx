import { useState, type FormEvent } from 'react';
import { useMutation } from '@tanstack/react-query';
import { Save } from 'lucide-react';
import { api } from '../../api/api';
import { ErrorApi } from '../../api/cliente-http';
import type { Cliente, Credito } from '../../api/tipos';
import { useAvisos } from '../../componentes/Avisos';
import { Boton } from '../../componentes/Boton';
import { Campo } from '../../componentes/Campo';
import { MensajeError } from '../../componentes/MensajeError';
import { Modal } from '../../componentes/Modal';
import { useComercio } from '../../sesion/comercio-actual';
import { hoyIso } from '../../utiles/formato';
import { useRefrescar } from '../../utiles/useRefrescar';
import {
  aFijarCredito,
  formularioDesde,
  type FormularioCredito,
} from './formulario-credito';
import formularios from '../../componentes/Formulario.module.css';

/**
 * El dueño decide si el cliente puede comprar fiado, hasta cuánto y si
 * tiene una fecha para pagar (regla 4).
 */
export function VentanaCredito({
  cliente,
  credito,
  alCerrar,
}: {
  cliente: Cliente;
  credito: Credito;
  alCerrar: () => void;
}) {
  const { comercio } = useComercio();
  const avisar = useAvisos();
  const refrescar = useRefrescar();
  const [formulario, setFormulario] = useState(() => formularioDesde(credito));
  const [errores, setErrores] = useState<
    Partial<Record<keyof FormularioCredito, string>>
  >({});

  const guardar = useMutation({
    mutationFn: (datos: Parameters<typeof api.clientes.fijarCredito>[2]) =>
      api.clientes.fijarCredito(comercio.id, cliente.id, datos),
    onSuccess: () => {
      avisar(`Se guardó el crédito de ${cliente.nombre}.`);
      refrescar('credito', 'cuenta', 'clientes');
      alCerrar();
    },
  });

  const cambiar = <K extends keyof FormularioCredito>(
    campo: K,
    valor: FormularioCredito[K],
  ) => {
    setFormulario((f) => ({ ...f, [campo]: valor }));
    setErrores((e) => ({ ...e, [campo]: undefined }));
  };

  const enviar = (evento: FormEvent) => {
    evento.preventDefault();
    const resultado = aFijarCredito(formulario);
    if (!resultado.ok) return setErrores(resultado.errores);
    setErrores({});
    guardar.mutate(resultado.datos);
  };

  // Los errores de la API vienen con el nombre del campo de la API.
  const porCampo =
    guardar.error instanceof ErrorApi ? guardar.error.porCampo : {};
  const hayErrorGeneral = guardar.isError && Object.keys(porCampo).length === 0;

  return (
    <Modal titulo={`Crédito de ${cliente.nombre}`} alCerrar={alCerrar}>
      <form className={formularios.formulario} onSubmit={enviar} noValidate>
        <label className={formularios.llave}>
          <input
            type="checkbox"
            checked={formulario.habilitado}
            onChange={(e) => cambiar('habilitado', e.target.checked)}
          />
          <span className={formularios.textoLlave}>
            Puede comprar fiado
            <span className={formularios.detalleLlave}>
              {formulario.habilitado
                ? 'Se le puede anotar en la cuenta.'
                : 'Solo compra al contado.'}
            </span>
          </span>
        </label>

        {formulario.habilitado && (
          <>
            <Campo
              etiqueta="Límite de deuda"
              placeholder="Sin límite"
              inputMode="decimal"
              autoComplete="off"
              value={formulario.limite}
              onChange={(e) => cambiar('limite', e.target.value)}
              error={errores.limite ?? porCampo.limiteMonto}
              ayuda="Hasta cuánto puede deber. Vacío = sin límite."
            />

            <label className={formularios.llave}>
              <input
                type="checkbox"
                checked={formulario.conPlazo}
                onChange={(e) => cambiar('conPlazo', e.target.checked)}
              />
              <span className={formularios.textoLlave}>
                Tiene fecha para pagar
                <span className={formularios.detalleLlave}>
                  Si llega la fecha sin pagar ese monto, no se le fía hasta que
                  lo complete. El último día todavía está a tiempo.
                </span>
              </span>
            </label>

            {formulario.conPlazo && (
              <div className={formularios.fila}>
                <Campo
                  etiqueta="Pagar hasta el"
                  type="date"
                  min={hoyIso()}
                  value={formulario.fechaPlazo}
                  onChange={(e) => cambiar('fechaPlazo', e.target.value)}
                  error={errores.fechaPlazo ?? porCampo['plazo.fecha']}
                />
                <Campo
                  etiqueta="Cuánto tiene que pagar"
                  placeholder="Ej.: 20.000"
                  inputMode="decimal"
                  autoComplete="off"
                  value={formulario.montoPlazo}
                  onChange={(e) => cambiar('montoPlazo', e.target.value)}
                  error={errores.montoPlazo ?? porCampo['plazo.monto']}
                />
              </div>
            )}
          </>
        )}

        {hayErrorGeneral && <MensajeError error={guardar.error} />}
        <div className={formularios.botones}>
          <Boton variante="fantasma" onClick={alCerrar}>
            Cancelar
          </Boton>
          <Boton type="submit" icono={Save} cargando={guardar.isPending}>
            Guardar crédito
          </Boton>
        </div>
      </form>
    </Modal>
  );
}
