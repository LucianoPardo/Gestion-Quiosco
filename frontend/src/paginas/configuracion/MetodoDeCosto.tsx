import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Calculator } from 'lucide-react';
import { api } from '../../api/api';
import type { Comercio, MetodoCosto } from '../../api/tipos';
import { useAvisos } from '../../componentes/Avisos';
import { MensajeError } from '../../componentes/MensajeError';
import { useComercio } from '../../sesion/comercio-actual';
import { useRefrescar } from '../../utiles/useRefrescar';
import estilos from './Configuracion.module.css';

const METODOS: ReadonlyArray<{
  valor: MetodoCosto;
  nombre: string;
  explicacion: string;
}> = [
  {
    valor: 'PEPS',
    nombre: 'PEPS: lo primero que entra es lo primero que sale',
    explicacion:
      'Los primeros 10 que vendas cuentan a $500 y los siguientes a $700. Es el más exacto, y el más usado.',
  },
  {
    valor: 'PROMEDIO',
    nombre: 'Promedio ponderado',
    explicacion:
      'Todos cuentan a $600, el promedio de lo que pagaste por los que hay.',
  },
];

/**
 * Cómo se calcula el costo (y con él la ganancia) de lo que se vende,
 * cuando la misma mercadería entró a distintos precios. Las dos cuentas
 * se llevan siempre: cambiar es instantáneo, y las ventas ya hechas no
 * cambian (cada una guardó su costo).
 */
export function MetodoDeCosto({ datos }: { datos: Comercio }) {
  const { comercio } = useComercio();
  const consultas = useQueryClient();
  const avisar = useAvisos();
  const refrescar = useRefrescar();

  const cambiar = useMutation({
    mutationFn: (metodoCosto: MetodoCosto) =>
      api.comercio.modificar(comercio.id, { metodoCosto }),
    onSuccess: (guardado) => {
      consultas.setQueryData(['comercio', comercio.id], guardado);
      refrescar('costos', 'inventario');
      avisar(
        guardado.metodoCosto === 'PEPS'
          ? 'Desde ahora, las ventas usan PEPS.'
          : 'Desde ahora, las ventas usan el promedio ponderado.',
      );
    },
  });
  const elegido = cambiar.isPending ? cambiar.variables : datos.metodoCosto;

  return (
    <section className={estilos.tarjeta} aria-labelledby="titulo-costo">
      <h2 id="titulo-costo" className={estilos.tituloTarjeta}>
        <Calculator size={24} aria-hidden /> Costo de lo que vendés
      </h2>
      <p className={estilos.textoAvisos}>
        Si tenías 10 alfajores que te costaron $500 y comprás 10 más a $700,
        ¿cuánto te costó cada uno que vendés? Eso decide la ganancia que ves.
      </p>
      <div
        className={estilos.metodos}
        role="radiogroup"
        aria-labelledby="titulo-costo"
      >
        {METODOS.map((metodo) => (
          <label
            key={metodo.valor}
            className={`${estilos.metodo} ${elegido === metodo.valor ? estilos.metodoElegido : ''}`}
          >
            <input
              type="radio"
              name="metodo-costo"
              value={metodo.valor}
              checked={elegido === metodo.valor}
              disabled={cambiar.isPending}
              onChange={() => cambiar.mutate(metodo.valor)}
            />
            <span>
              <strong>{metodo.nombre}</strong>
              <small>{metodo.explicacion}</small>
            </span>
          </label>
        ))}
      </div>
      <p className={estilos.notaMetodo}>
        Lo podés cambiar cuando quieras: rige desde ese momento, y las ventas ya
        hechas conservan su costo.
      </p>
      {cambiar.isError && <MensajeError error={cambiar.error} />}
    </section>
  );
}
