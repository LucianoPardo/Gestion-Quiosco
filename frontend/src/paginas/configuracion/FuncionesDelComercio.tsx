import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ShieldCheck, SlidersHorizontal } from 'lucide-react';
import { api } from '../../api/api';
import type { Comercio } from '../../api/tipos';
import { useAvisos } from '../../componentes/Avisos';
import { Boton } from '../../componentes/Boton';
import { Cargando } from '../../componentes/Cargando';
import { Confirmar } from '../../componentes/Confirmar';
import { MensajeError } from '../../componentes/MensajeError';
import { Modal } from '../../componentes/Modal';
import { useComercio } from '../../sesion/comercio-actual';
import { CLAVE_PERFIL } from '../../sesion/consultas';
import {
  faltaPrender,
  FUNCIONES,
  puedeTenerImpedimento,
  seApaganConEsta,
  TRANQUILO_AL_APAGAR,
  TRANQUILO_AL_PRENDER,
  type Funcion,
} from '../../utiles/funciones';
import { useRefrescar } from '../../utiles/useRefrescar';
import formularios from '../../componentes/Formulario.module.css';
import estilos from './Configuracion.module.css';

/**
 * "Qué usás en tu comercio": una llave por función. Tocar una no la cambia
 * enseguida: primero se abre un aviso que cuenta qué aparece o qué se
 * oculta, y que no se borra ningún dato.
 */
export function FuncionesDelComercio({ datos }: { datos: Comercio }) {
  const [tocada, setTocada] = useState<{
    funcion: Funcion;
    prender: boolean;
  } | null>(null);

  return (
    <section className={estilos.tarjeta} aria-labelledby="titulo-funciones">
      <h2 id="titulo-funciones" className={estilos.tituloTarjeta}>
        <SlidersHorizontal size={24} aria-hidden /> Qué usás en tu comercio
      </h2>
      <p className={estilos.textoAvisos}>
        Prendé solo lo que necesitás. Apagar algo no borra nada: lo volvés a
        prender cuando quieras.
      </p>
      <div className={estilos.funciones}>
        {FUNCIONES.map((funcion) => {
          const falta = faltaPrender(datos, funcion);
          const Icono = funcion.icono;
          return (
            <label
              key={funcion.clave}
              className={`${formularios.llave} ${estilos.funcion}`}
            >
              <input
                type="checkbox"
                checked={datos[funcion.clave]}
                disabled={falta !== null}
                onChange={(e) =>
                  setTocada({ funcion, prender: e.target.checked })
                }
              />
              <Icono size={22} aria-hidden className={estilos.iconoFuncion} />
              <span className={formularios.textoLlave}>
                {funcion.nombre}
                <span className={formularios.detalleLlave}>
                  {falta
                    ? `Para usarlos, primero prendé ${falta.elNombre}.`
                    : funcion.detalle}
                </span>
              </span>
            </label>
          );
        })}
      </div>
      {tocada && (
        <VentanaFuncion
          {...tocada}
          datos={datos}
          alCerrar={() => setTocada(null)}
        />
      )}
    </section>
  );
}

/**
 * El aviso antes de prender o apagar. Si es el fiado o la venta por peso,
 * antes de ofrecer apagarlo pregunta si hoy se puede: con deudas o con
 * productos por kilo, avisa por qué no y no deja seguir.
 */
function VentanaFuncion({
  funcion,
  prender,
  datos,
  alCerrar,
}: {
  funcion: Funcion;
  prender: boolean;
  datos: Comercio;
  alCerrar: () => void;
}) {
  const { comercio } = useComercio();
  const consultas = useQueryClient();
  const avisar = useAvisos();
  const refrescar = useRefrescar();
  const revisar = !prender && puedeTenerImpedimento(funcion.clave);

  const impedimentos = useQuery({
    queryKey: ['impedimentos', comercio.id],
    queryFn: () => api.comercio.impedimentos(comercio.id),
    enabled: revisar,
    // Siempre lo de ahora: una deuda se puede haber cobrado recién.
    staleTime: 0,
    gcTime: 0,
  });

  const cambiar = useMutation({
    mutationFn: () =>
      api.comercio.modificar(comercio.id, { [funcion.clave]: prender }),
    onSuccess: (guardado) => {
      consultas.setQueryData(['comercio', comercio.id], guardado);
      // El menú y las pantallas se acomodan a lo que está prendido.
      void consultas.invalidateQueries({ queryKey: CLAVE_PERFIL });
      if (funcion.clave === 'recibePedidos') refrescar('pedidos', 'miCuenta');
      avisar(
        `Listo: ${prender ? 'prendiste' : 'apagaste'} ${funcion.elNombre}.`,
      );
      alCerrar();
    },
  });

  if (revisar && impedimentos.isPending) {
    return (
      <Modal titulo={`Apagar ${funcion.elNombre}`} alCerrar={alCerrar}>
        <Cargando />
      </Modal>
    );
  }
  if (revisar && impedimentos.isError) {
    return (
      <Modal titulo={`Apagar ${funcion.elNombre}`} alCerrar={alCerrar}>
        <MensajeError
          error={impedimentos.error}
          reintentar={() => impedimentos.refetch()}
        />
      </Modal>
    );
  }
  const impedimento =
    revisar && puedeTenerImpedimento(funcion.clave)
      ? impedimentos.data?.[funcion.clave]
      : null;
  if (impedimento) {
    return (
      <Modal
        titulo={`No se puede apagar ${funcion.elNombre}`}
        alCerrar={alCerrar}
      >
        <div className={formularios.texto}>
          <p>{impedimento}</p>
        </div>
        <div className={formularios.botones}>
          <Boton onClick={alCerrar} data-foco-inicial>
            Entendido
          </Boton>
        </div>
      </Modal>
    );
  }

  const tambien = prender ? [] : seApaganConEsta(datos, funcion.clave);
  return (
    <Confirmar
      titulo={`¿${prender ? 'Prender' : 'Apagar'} ${funcion.elNombre}?`}
      textoConfirmar={prender ? 'Sí, prender' : 'Sí, apagar'}
      variante="primario"
      cargando={cambiar.isPending}
      error={cambiar.isError ? cambiar.error : undefined}
      alConfirmar={() => cambiar.mutate()}
      alCerrar={alCerrar}
    >
      <p>{prender ? funcion.alPrender : funcion.alApagar}</p>
      {tambien.map((f) => (
        <p key={f.clave}>
          También se apagan {f.elNombre}, porque necesitan {funcion.elNombre}.
        </p>
      ))}
      <p className={estilos.tranquilo}>
        <ShieldCheck size={22} aria-hidden />
        {prender ? TRANQUILO_AL_PRENDER : TRANQUILO_AL_APAGAR}
      </p>
    </Confirmar>
  );
}
