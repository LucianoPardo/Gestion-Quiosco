import { hoyIso } from '../utiles/formato';
import { Boton } from './Boton';
import { Campo } from './Campo';
import estilos from './FiltroFechas.module.css';

/** "Desde" y "Hasta" (sin pasar de hoy), con "Ver todo" para limpiarlos. */
export function FiltroFechas({
  desde,
  hasta,
  alCambiar,
}: {
  desde: string;
  hasta: string;
  alCambiar: (fechas: { desde: string; hasta: string }) => void;
}) {
  return (
    <div className={estilos.fechas}>
      <Campo
        etiqueta="Desde"
        type="date"
        max={hasta || hoyIso()}
        value={desde}
        onChange={(e) => alCambiar({ desde: e.target.value, hasta })}
      />
      <Campo
        etiqueta="Hasta"
        type="date"
        min={desde || undefined}
        max={hoyIso()}
        value={hasta}
        onChange={(e) => alCambiar({ desde, hasta: e.target.value })}
      />
      {(desde || hasta) && (
        <Boton
          variante="fantasma"
          onClick={() => alCambiar({ desde: '', hasta: '' })}
        >
          Ver todo
        </Boton>
      )}
    </div>
  );
}
