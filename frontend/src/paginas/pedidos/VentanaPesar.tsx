import { useState, type FormEvent } from 'react';
import { PackageCheck } from 'lucide-react';
import type {
  Codigo,
  PedidoDelComercio,
  RenglonPedidoDelComercio,
} from '../../api/tipos';
import { Boton } from '../../componentes/Boton';
import { MensajeError } from '../../componentes/MensajeError';
import { Modal } from '../../componentes/Modal';
import { aCentavos, deCentavos, pesos } from '../../utiles/formato';
import { textoPrecio } from '../../utiles/medida';
import { faltaPesar, loPedido } from '../../utiles/pedidos';
import {
  AvisoSoloElPeso,
  CampoBalanza,
  ElegirModo,
} from '../vender/CampoBalanza';
import {
  guardarModo,
  leerModo,
  leerPesada,
  soloElPeso,
  type ModoBalanza,
} from '../vender/pesaje';
import { useMarcarListo } from './useMarcarListo';
import formularios from '../../componentes/Formulario.module.css';
import estilos from './Pedidos.module.css';

/**
 * Antes de avisar que está listo se pesa todo lo que va por peso: se copia
 * lo que marcó la balanza de cada cosa, y el cliente ya ve cuánto va a pagar.
 */
export function VentanaPesar({
  pedido,
  alCerrar,
}: {
  pedido: PedidoDelComercio;
  alCerrar: () => void;
}) {
  const marcarListo = useMarcarListo(pedido);
  const [modoElegido, setModo] = useState<ModoBalanza>(leerModo);
  const [textos, setTextos] = useState<Record<Codigo, string>>({});
  // Los errores se muestran recién al mandar, no mientras escribe.
  const [revisar, setRevisar] = useState(false);

  const porPesar = pedido.items.filter(faltaPesar).map((item) => {
    const datos = {
      precio: item.precioUnitario,
      precioDeHoy: item.precioDeHoy,
    };
    const soloPeso = soloElPeso(datos);
    const modo = soloPeso ? 'gramos' : modoElegido;
    const texto = textos[item.productoId] ?? '';
    return {
      item,
      soloPeso,
      modo,
      texto,
      leida: leerPesada(texto, modo, item.precioUnitario),
    };
  });
  const faltan = porPesar.filter((p) => typeof p.leida === 'string').length;
  const total = totalConLoPesado(
    pedido.items,
    porPesar.map((p) => (typeof p.leida === 'string' ? null : p.leida.importe)),
  );

  const enviar = (evento: FormEvent) => {
    evento.preventDefault();
    if (faltan > 0) return setRevisar(true);
    if (porPesar.some((p) => !p.soloPeso)) guardarModo(modoElegido);
    marcarListo.mutate(
      porPesar.flatMap(({ item: { productoId }, modo, leida }) => {
        if (typeof leida === 'string') return [];
        return modo === 'importe'
          ? { productoId, importe: leida.importe }
          : { productoId, gramos: leida.gramos };
      }),
      { onSuccess: alCerrar },
    );
  };

  return (
    <Modal titulo={`Pesá el pedido #${pedido.numero}`} alCerrar={alCerrar}>
      <form className={formularios.formulario} onSubmit={enviar} noValidate>
        <p>
          Copiá lo que marca la balanza. {pedido.cliente.nombre} va a ver el
          total antes de venir a buscarlo.
        </p>
        {porPesar.some((p) => !p.soloPeso) && (
          <ElegirModo
            modo={modoElegido}
            alCambiar={(nuevo) => {
              setModo(nuevo);
              setRevisar(false);
            }}
          />
        )}
        {porPesar.map(({ item, soloPeso, modo, texto, leida }, indice) => (
          <fieldset key={item.productoId} className={estilos.aPesar}>
            <legend>{item.descripcion}</legend>
            <p className={estilos.dato}>
              Pidió {loPedido(item)} ·{' '}
              {textoPrecio(item.precioUnitario, item.medida)}
            </p>
            {soloPeso && (
              <AvisoSoloElPeso
                precio={item.precioUnitario}
                precioDeHoy={item.precioDeHoy}
              />
            )}
            <CampoBalanza
              modo={modo}
              texto={texto}
              precio={item.precioUnitario}
              error={revisar && typeof leida === 'string' ? leida : undefined}
              alCambiar={(nuevo) => {
                setTextos((actual) => ({
                  ...actual,
                  [item.productoId]: nuevo,
                }));
                marcarListo.reset();
              }}
              conFoco={indice === 0}
            />
          </fieldset>
        ))}
        <p className={estilos.total}>
          <span>Total</span>
          {faltan > 0
            ? `Falta pesar ${faltan === 1 ? 'una cosa' : `${faltan} cosas`}`
            : pesos(total)}
        </p>
        {marcarListo.isError && <MensajeError error={marcarListo.error} />}
        <div className={formularios.botones}>
          <Boton variante="fantasma" onClick={alCerrar}>
            Volver
          </Boton>
          <Boton
            type="submit"
            icono={PackageCheck}
            cargando={marcarListo.isPending}
          >
            Ya está listo
          </Boton>
        </div>
      </form>
    </Modal>
  );
}

/** Lo que no va por peso, más lo que se lleva pesado hasta ahora. */
function totalConLoPesado(
  items: RenglonPedidoDelComercio[],
  pesados: Array<string | null>,
): string {
  const porUnidad = items
    .filter((item) => !faltaPesar(item))
    .map((item) => item.subtotal);
  return deCentavos(
    [...porUnidad, ...pesados].reduce(
      (suma, importe) => suma + aCentavos(importe ?? '0'),
      0,
    ),
  );
}
