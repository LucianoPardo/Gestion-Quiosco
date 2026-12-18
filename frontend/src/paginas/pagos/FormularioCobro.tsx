import { useState, type FormEvent } from 'react';
import { useMutation } from '@tanstack/react-query';
import { CircleCheck, HandCoins } from 'lucide-react';
import { api } from '../../api/api';
import { ErrorApi } from '../../api/cliente-http';
import type { Cliente, MedioPago, PagoRegistrado } from '../../api/tipos';
import { useAvisos } from '../../componentes/Avisos';
import { Boton } from '../../componentes/Boton';
import { Campo } from '../../componentes/Campo';
import { MensajeError } from '../../componentes/MensajeError';
import { useComercio } from '../../sesion/comercio-actual';
import {
  aCentavos,
  importeParaCampo,
  leerImporte,
  NOMBRE_MEDIO,
  pesos,
} from '../../utiles/formato';
import { useRefrescar } from '../../utiles/useRefrescar';
import formularios from '../../componentes/Formulario.module.css';
import estilos from './Pagos.module.css';

/** Cuánto esperar para mostrar el comprobante de WhatsApp en la ficha. */
const ESPERA_COMPROBANTE_MS = 2000;

const MEDIOS = Object.entries(NOMBRE_MEDIO) as Array<[MedioPago, string]>;

/**
 * Cobrarle a un cliente (pago parcial o total). Se usa en "Pagos y
 * cuentas" y desde la ficha del cliente. No se puede cobrar más de lo que
 * debe: la API lo controla y acá se avisa antes.
 */
export function FormularioCobro({
  cliente,
  alCobrar,
  alCancelar,
}: {
  cliente: Cliente;
  alCobrar?: (pago: PagoRegistrado) => void;
  alCancelar?: () => void;
}) {
  const { comercio, usa } = useComercio();
  const avisar = useAvisos();
  const refrescar = useRefrescar();
  const [monto, setMonto] = useState('');
  const [medio, setMedio] = useState<MedioPago>('EFECTIVO');
  const [nota, setNota] = useState('');
  const [errorMonto, setErrorMonto] = useState<string | null>(null);

  const deuda = aCentavos(cliente.saldo);

  const cobrar = useMutation({
    mutationFn: (importe: string) =>
      api.pagos.registrar(comercio.id, cliente.id, {
        monto: importe,
        medio,
        nota: nota.trim() || undefined,
      }),
    onSuccess: (pago) => {
      const sigueDebiendo = aCentavos(pago.saldoRestante) > 0;
      // Si aceptó avisos (y están prendidos), la app le manda sola el
      // comprobante por WhatsApp.
      const conComprobante = usa('usaWhatsapp') && cliente.aceptaWhatsapp;
      const comprobante = conComprobante
        ? ' Se le manda el comprobante por WhatsApp.'
        : '';
      avisar(
        (sigueDebiendo
          ? `Cobro registrado: ${pesos(pago.monto)}. ${cliente.nombre} sigue debiendo ${pesos(pago.saldoRestante)}.`
          : `Cobro registrado: ${pesos(pago.monto)}. ¡${cliente.nombre} quedó al día!`) +
          comprobante,
      );
      refrescar('clientes', 'cuenta', 'credito', 'pagos', 'resumen');
      // El comprobante sale aparte, un momento después del cobro.
      if (conComprobante) {
        setTimeout(() => refrescar('whatsapp'), ESPERA_COMPROBANTE_MS);
      }
      alCobrar?.(pago);
    },
  });

  if (deuda <= 0) {
    return (
      <p className={estilos.alDia}>
        <CircleCheck size={20} aria-hidden />
        {cliente.nombre} no debe nada: está al día.
      </p>
    );
  }

  const enviar = (evento: FormEvent) => {
    evento.preventDefault();
    const importe = leerImporte(monto);
    if (!importe) {
      return setErrorMonto('Escribí cuánto paga, por ejemplo 5000 o 5.000,50.');
    }
    if (aCentavos(importe) > deuda) {
      return setErrorMonto(
        `Debe ${pesos(cliente.saldo)}: no puede pagar más que eso.`,
      );
    }
    setErrorMonto(null);
    cobrar.mutate(importe);
  };

  const porCampo =
    cobrar.error instanceof ErrorApi ? cobrar.error.porCampo : {};
  const hayErrorGeneral = cobrar.isError && Object.keys(porCampo).length === 0;

  return (
    <form className={formularios.formulario} onSubmit={enviar} noValidate>
      <p className={estilos.debe}>
        Debe <strong>{pesos(cliente.saldo)}</strong>
      </p>

      <Campo
        etiqueta="¿Cuánto paga?"
        inputMode="decimal"
        autoComplete="off"
        placeholder="Ej.: 5.000"
        value={monto}
        onChange={(e) => {
          setMonto(e.target.value);
          setErrorMonto(null);
        }}
        error={errorMonto ?? porCampo.monto}
        adorno={
          <button
            type="button"
            className={estilos.pagaTodo}
            onClick={() => {
              setMonto(importeParaCampo(cliente.saldo));
              setErrorMonto(null);
            }}
          >
            Paga todo
          </button>
        }
      />

      <div className={estilos.medios} role="radiogroup" aria-label="Cómo paga">
        {MEDIOS.map(([valor, texto]) => (
          <button
            key={valor}
            type="button"
            role="radio"
            aria-checked={medio === valor}
            className={`${estilos.medio} ${medio === valor ? estilos.medioElegido : ''}`}
            onClick={() => setMedio(valor)}
          >
            {texto}
          </button>
        ))}
      </div>

      <Campo
        etiqueta="Nota (opcional)"
        placeholder="Ej.: El resto lo paga el viernes"
        maxLength={255}
        value={nota}
        onChange={(e) => setNota(e.target.value)}
        error={porCampo.nota}
        ayuda="Solo la ven ustedes, no el cliente."
      />

      {hayErrorGeneral && <MensajeError error={cobrar.error} />}

      <div className={formularios.botones}>
        {alCancelar && (
          <Boton variante="fantasma" onClick={alCancelar}>
            Cancelar
          </Boton>
        )}
        <Boton type="submit" icono={HandCoins} cargando={cobrar.isPending}>
          Registrar cobro
        </Boton>
      </div>
    </form>
  );
}
