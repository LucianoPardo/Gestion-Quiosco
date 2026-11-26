import type { ReactNode } from 'react';
import { CalendarDays, Moon, Sun, type LucideIcon } from 'lucide-react';
import { diaDeLaSemana, fechaCorta } from '../utiles/formato';
import estilos from './Encabezado.module.css';

/**
 * Encabezado de cada sección: ícono, título y bajada a la izquierda; a la
 * derecha, la fecha de hoy (o lo que se le pase en `derecha`).
 */
export function Encabezado({
  titulo,
  bajada,
  icono: Icono,
  derecha,
}: {
  titulo: ReactNode;
  bajada?: ReactNode;
  icono?: LucideIcon;
  derecha?: ReactNode;
}) {
  return (
    <header className={estilos.encabezado}>
      <div className={estilos.titulos}>
        {Icono && (
          <span className={estilos.icono} aria-hidden>
            <Icono size={40} strokeWidth={2} />
          </span>
        )}
        <div>
          <h1 className={estilos.titulo}>{titulo}</h1>
          {bajada && <p className={estilos.bajada}>{bajada}</p>}
        </div>
      </div>
      {derecha ?? <TarjetaFecha />}
    </header>
  );
}

/** "📅 Lun. 24/11/2025 | ☀ Hoy es Lunes" */
export function TarjetaFecha() {
  const ahora = new Date();
  const esDeNoche = ahora.getHours() >= 20 || ahora.getHours() < 6;
  const IconoDia = esDeNoche ? Moon : Sun;
  return (
    <div className={estilos.tarjeta}>
      <span className={estilos.dato}>
        <CalendarDays size={20} aria-hidden className={estilos.iconoDato} />
        {fechaCorta(ahora)}
      </span>
      <span className={estilos.separador} aria-hidden />
      <span className={estilos.dato}>
        <IconoDia size={20} aria-hidden className={estilos.iconoDato} />
        Hoy es {diaDeLaSemana(ahora)}
      </span>
    </div>
  );
}
