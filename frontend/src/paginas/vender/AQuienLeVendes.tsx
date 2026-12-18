import { useState } from 'react';
import {
  Banknote,
  BookUser,
  CircleCheck,
  TriangleAlert,
  UserPlus,
  type LucideIcon,
} from 'lucide-react';
import type { Cliente, Credito } from '../../api/tipos';
import { Avatar } from '../../componentes/Avatar';
import { SelectorCliente } from '../../componentes/SelectorCliente';
import { useComercio } from '../../sesion/comercio-actual';
import { aCentavos, pesos } from '../../utiles/formato';
import { AgregarCliente } from '../clientes/AgregarCliente';
import estilos from './RegistrarVenta.module.css';

/** Cómo se eligió a quién se le vende (null = todavía no se eligió). */
export type FormaDeVenta = 'consumidor' | 'anotado' | null;

/**
 * Paso 1 de "Registrar venta": a quién se le vende. No viene nada elegido
 * (para que nadie registre sin pensarlo una venta al cliente equivocado):
 * consumidor final, un cliente anotado o uno nuevo, que se agrega acá
 * mismo sin ir a otra pantalla.
 */
export function AQuienLeVendes({
  forma,
  cliente,
  credito,
  alConsumidorFinal,
  alBuscarCliente,
  alElegirCliente,
  alCambiar,
}: {
  forma: FormaDeVenta;
  cliente: Cliente | null;
  /** El crédito del cliente elegido (cuando ya llegó). */
  credito: Credito | undefined;
  alConsumidorFinal: () => void;
  alBuscarCliente: () => void;
  alElegirCliente: (cliente: Cliente) => void;
  /** Sin esto no se puede cambiar (un pedido es de quien lo hizo). */
  alCambiar?: () => void;
}) {
  const { puede, usa } = useComercio();
  const [agregando, setAgregando] = useState(false);

  return (
    <section
      className={`${estilos.tarjeta} ${estilos.pasoCliente}`}
      aria-labelledby="titulo-a-quien"
    >
      <h2 id="titulo-a-quien" className={estilos.tituloTarjeta}>
        <span className={estilos.paso} aria-hidden>
          1
        </span>
        ¿A quién le vendés?
      </h2>

      {forma === null && (
        <div className={estilos.opcionesCliente}>
          <Opcion
            icono={Banknote}
            titulo="Consumidor final"
            detalle="No lo anotás: paga en el momento."
            alElegir={alConsumidorFinal}
          />
          <Opcion
            icono={BookUser}
            titulo="Cliente anotado"
            detalle="Lo buscás en tu lista de clientes."
            alElegir={alBuscarCliente}
          />
          {/* Agregar clientes requiere ese permiso. */}
          {puede('gestionarClientes') && (
            <Opcion
              icono={UserPlus}
              titulo="Cliente nuevo"
              detalle="Lo agregás sin salir de acá."
              alElegir={() => setAgregando(true)}
            />
          )}
        </div>
      )}

      {forma === 'consumidor' && (
        <div className={estilos.elegido}>
          <span className={estilos.iconoOpcion} aria-hidden>
            <Banknote size={24} />
          </span>
          <span className={estilos.datosElegido}>
            <strong>Consumidor final</strong>
            <small>Paga en el momento: la venta es al contado.</small>
          </span>
          {alCambiar && <Cambiar alCambiar={alCambiar} />}
        </div>
      )}

      {forma === 'anotado' && !cliente && (
        <>
          <SelectorCliente
            cliente={null}
            onElegir={(c) => c && alElegirCliente(c)}
          />
          <button type="button" className={estilos.cambiar} onClick={alCambiar}>
            Volver a las opciones
          </button>
        </>
      )}

      {cliente && (
        <div className={estilos.elegido}>
          <Avatar nombre={cliente.nombre} foto={cliente.foto} tamano={48} />
          <span className={estilos.datosElegido}>
            <strong>{cliente.nombre}</strong>
            {/* La deuda y el crédito, solo si el comercio fía. */}
            {usa('usaFiado') && (
              <small>
                {aCentavos(cliente.saldo) > 0
                  ? `Debe ${pesos(cliente.saldo)}`
                  : 'Está al día'}
              </small>
            )}
            {usa('usaFiado') && credito && (
              <small
                className={
                  credito.puedeFiar ? estilos.puedeFiar : estilos.noPuedeFiar
                }
              >
                {credito.puedeFiar ? (
                  <>
                    <CircleCheck size={16} aria-hidden />
                    {credito.disponible === null
                      ? 'Puede fiar sin límite'
                      : `Puede fiar hasta ${pesos(credito.disponible)}`}
                  </>
                ) : (
                  <>
                    <TriangleAlert size={16} aria-hidden />
                    {credito.motivo ?? 'Solo al contado'}
                  </>
                )}
              </small>
            )}
          </span>
          {alCambiar && <Cambiar alCambiar={alCambiar} />}
        </div>
      )}

      {agregando && (
        <AgregarCliente
          alCerrar={() => setAgregando(false)}
          alAgregar={(nuevo) => {
            setAgregando(false);
            alElegirCliente(nuevo);
          }}
        />
      )}
    </section>
  );
}

function Opcion({
  icono: Icono,
  titulo,
  detalle,
  alElegir,
}: {
  icono: LucideIcon;
  titulo: string;
  detalle: string;
  alElegir: () => void;
}) {
  return (
    <button type="button" className={estilos.opcionCliente} onClick={alElegir}>
      <span className={estilos.iconoOpcion} aria-hidden>
        <Icono size={24} />
      </span>
      <span className={estilos.datosElegido}>
        <strong>{titulo}</strong>
        <small>{detalle}</small>
      </span>
    </button>
  );
}

function Cambiar({ alCambiar }: { alCambiar: () => void }) {
  return (
    <button type="button" className={estilos.cambiar} onClick={alCambiar}>
      Cambiar
    </button>
  );
}
