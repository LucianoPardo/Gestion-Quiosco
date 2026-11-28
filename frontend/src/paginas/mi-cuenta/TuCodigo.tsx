import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Copy, KeyRound, RefreshCw } from 'lucide-react';
import { api } from '../../api/api';
import type { CodigoPersonal } from '../../api/tipos';
import { useAvisos } from '../../componentes/Avisos';
import { Boton } from '../../componentes/Boton';
import { Cargando } from '../../componentes/Cargando';
import { MensajeError } from '../../componentes/MensajeError';
import { CLAVE_PERFIL } from '../../sesion/consultas';
import { fechaYHora } from '../../utiles/formato';
import estilos from './MiCuenta.module.css';

const CLAVE_CODIGO = ['miCuenta', 'codigo'] as const;

/**
 * El código del cliente para que un comercio lo agregue sin llenar sus
 * datos. Sirve una sola vez y vence a las 24 horas.
 */
export function TuCodigo() {
  const consultas = useQueryClient();
  const avisar = useAvisos();

  const codigo = useQuery({
    queryKey: CLAVE_CODIGO,
    queryFn: async () => {
      const nuevo = await api.miCuenta.codigo();
      const antes = consultas.getQueryData<CodigoPersonal>(CLAVE_CODIGO);
      // Si el código que se veía ya no está, puede ser que un comercio lo
      // usó para agregarlo: se actualizan sus comercios y su perfil.
      if (antes?.codigo && !nuevo.codigo) {
        void consultas.invalidateQueries({
          queryKey: ['miCuenta', 'comercios'],
        });
        void consultas.invalidateQueries({ queryKey: CLAVE_PERFIL });
      }
      return nuevo;
    },
    // Mientras se muestra un código, cada 10 segundos se fija si ya lo
    // usaron: así el comercio nuevo aparece solo, sin recargar.
    refetchInterval: (consulta) =>
      consulta.state.data?.codigo ? 10_000 : false,
  });

  const generar = useMutation({
    mutationFn: api.miCuenta.generarCodigo,
    onSuccess: (nuevo) => consultas.setQueryData(CLAVE_CODIGO, nuevo),
  });

  const copiar = async (texto: string) => {
    try {
      await navigator.clipboard.writeText(texto);
      avisar('Código copiado.', 'info');
    } catch {
      avisar('No se pudo copiar: anotalo a mano.', 'info');
    }
  };

  const actual = codigo.data?.codigo ? codigo.data : null;

  return (
    <section className={estilos.tarjeta} aria-labelledby="titulo-tu-codigo">
      <h2 id="titulo-tu-codigo" className={estilos.tituloTarjeta}>
        Tu código para que un comercio te agregue
      </h2>
      <p className={estilos.explicacion}>
        Si comprás en un comercio que todavía no te tiene en la app (o te tiene
        anotado en la libreta), mostrales este código. Te agregan con tus datos
        y vas a ver tus compras acá.
      </p>

      {codigo.isPending && <Cargando />}
      {codigo.isError && (
        <MensajeError
          error={codigo.error}
          reintentar={() => codigo.refetch()}
        />
      )}
      {actual && (
        <>
          <p
            className={estilos.codigoPersonal}
            aria-label={`Tu código: ${actual.codigo}`}
          >
            {actual.codigo}
          </p>
          <p className={estilos.venceCodigo}>
            Sirve una sola vez. Vence el {fechaYHora(actual.venceEn!)}.
          </p>
        </>
      )}
      {generar.isError && <MensajeError error={generar.error} />}
      {codigo.data && (
        <div className={estilos.botonesFormulario}>
          {actual ? (
            <>
              <Boton
                variante="fantasma"
                icono={RefreshCw}
                cargando={generar.isPending}
                onClick={() => generar.mutate()}
              >
                Generar otro
              </Boton>
              <Boton
                variante="secundario"
                icono={Copy}
                onClick={() => copiar(actual.codigo!)}
              >
                Copiar
              </Boton>
            </>
          ) : (
            <Boton
              icono={KeyRound}
              cargando={generar.isPending}
              onClick={() => generar.mutate()}
            >
              Mostrar mi código
            </Boton>
          )}
        </div>
      )}
    </section>
  );
}
