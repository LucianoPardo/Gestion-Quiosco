import {
  Boxes,
  ClipboardList,
  HandCoins,
  MessageCircle,
  Scale,
  TrendingUp,
  type LucideIcon,
} from 'lucide-react';
import type { FuncionesComercio } from '../api/tipos';

/**
 * Las funciones que cada comercio elige usar ("Qué usás en tu comercio").
 * Son como las llaves del tablero de luces de una casa (el patrón Feature
 * Toggle): la instalación está siempre, y cada dueño prende lo que usa.
 * Apagar una solo la oculta: no se borra ningún dato.
 */
export type Funciones = FuncionesComercio;
export type ClaveFuncion = keyof Funciones;

export interface Funcion {
  clave: ClaveFuncion;
  nombre: string;
  /** Con su artículo, para las frases: "¿Apagar el fiado?". */
  elNombre: string;
  icono: LucideIcon;
  /** Cómo se pregunta al registrar el comercio (se contesta sí o no). */
  pregunta: string;
  /** Una línea que cuenta para qué sirve. */
  detalle: string;
  /** Qué aparece al prenderla. */
  alPrender: string;
  /** Qué se oculta al apagarla. */
  alApagar: string;
  /** Otra función que tiene que estar prendida para poder prender esta. */
  necesita?: ClaveFuncion;
}

/** En el orden en que se muestran. */
export const FUNCIONES: readonly Funcion[] = [
  {
    clave: 'usaFiado',
    nombre: 'Fiado y cuentas de clientes',
    elNombre: 'el fiado',
    icono: HandCoins,
    pregunta: '¿Les fiás a tus clientes?',
    detalle: 'Anotá lo que te deben tus clientes y hasta cuánto les fiás.',
    alPrender:
      'Vas a poder vender fiado, y en el menú aparecen Clientes y Pagos y cuentas.',
    alApagar:
      'Se ocultan las cuentas de los clientes y solo se vende al contado.',
  },
  {
    clave: 'usaWhatsapp',
    nombre: 'Avisos por WhatsApp',
    elNombre: 'los avisos por WhatsApp',
    icono: MessageCircle,
    pregunta: '¿Querés recordarles las deudas por WhatsApp?',
    detalle:
      'Mandales a tus clientes lo que deben y avisales antes de que venza el plazo.',
    alPrender:
      'Vas a poder mandarles avisos de deuda, y la app recuerda sola los plazos que vencen.',
    alApagar: 'No se mandan más avisos de deuda ni recordatorios de plazo.',
    necesita: 'usaFiado',
  },
  {
    clave: 'usaStock',
    nombre: 'Stock y compras',
    elNombre: 'el stock y las compras',
    icono: Boxes,
    pregunta: '¿Querés llevar la cuenta del stock y las compras?',
    detalle:
      'Sabé cuánto te queda de cada cosa y cargá lo que les comprás a tus proveedores.',
    alPrender:
      'Vas a ver cuánto hay de cada producto, las compras, los proveedores y los números para el contador.',
    alApagar:
      'Se ocultan las cantidades, las compras y los números para el contador. La app sigue contando por detrás: si lo volvés a prender, te conviene contar lo que tenés para ponerlo al día.',
  },
  {
    clave: 'usaCosto',
    nombre: 'Costo y ganancia',
    elNombre: 'el costo y la ganancia',
    icono: TrendingUp,
    pregunta: '¿Querés anotar los costos y ver cuánto ganás?',
    detalle:
      'Anotá cuánto te cuesta cada producto y mirá cuánto ganás con lo que vendés.',
    alPrender:
      'Al cargar un producto se pide cuánto te cuesta, y en el Inicio ves la ganancia del día.',
    alApagar:
      'El costo pasa a ser opcional al cargar un producto y la ganancia deja de mostrarse.',
  },
  {
    clave: 'vendePorPeso',
    nombre: 'Venta por peso',
    elNombre: 'la venta por peso',
    icono: Scale,
    pregunta: '¿Vendés cosas por peso, como pan, queso o fiambre?',
    detalle: 'Pan, queso, fiambre: copiás el importe que marca la balanza.',
    alPrender:
      'Al cargar un producto vas a poder elegir que se venda por kilo o cada 100 g.',
    alApagar: 'Se oculta la opción de vender por kilo al cargar un producto.',
  },
  {
    clave: 'recibePedidos',
    nombre: 'Pedidos de clientes',
    elNombre: 'los pedidos de clientes',
    icono: ClipboardList,
    pregunta: '¿Querés que tus clientes te encarguen desde el celular?',
    detalle: 'Te encargan desde su celular y lo pasan a buscar.',
    alPrender:
      'Tus clientes te van a poder pedir desde su cuenta. Ven tus productos con el precio y si hay o no, nunca cuántos te quedan ni cuánto te cuestan. Te llegan a Pedidos.',
    alApagar: 'No entran pedidos nuevos. Los que ya tenés los podés terminar.',
  },
];

/** Para que el dueño esté tranquilo antes de apagar o prender algo. */
export const TRANQUILO_AL_APAGAR =
  'Podés volver a prender esta función cuando quieras. No se borra ningún dato: todo queda guardado.';
export const TRANQUILO_AL_PRENDER =
  'Si después no la usás, la apagás cuando quieras, y no se borra ningún dato.';

/** Las dos que a veces no se pueden apagar (ver impedimentos en la API). */
export function puedeTenerImpedimento(
  clave: ClaveFuncion,
): clave is 'usaFiado' | 'vendePorPeso' {
  return clave === 'usaFiado' || clave === 'vendePorPeso';
}

/**
 * Las que se apagan solas junto con esta: las que la necesitan y hoy están
 * prendidas (apagar el fiado apaga los avisos por WhatsApp).
 */
export function seApaganConEsta(
  funciones: Funciones,
  clave: ClaveFuncion,
): Funcion[] {
  return FUNCIONES.filter((f) => f.necesita === clave && funciones[f.clave]);
}

/** Al registrar el comercio, todas las preguntas arrancan en "no". */
export const NINGUNA: Funciones = {
  usaFiado: false,
  usaWhatsapp: false,
  usaStock: false,
  usaCosto: false,
  vendePorPeso: false,
  recibePedidos: false,
};

/**
 * Contestar una pregunta del registro. Decir que no al fiado también
 * apaga los avisos por WhatsApp, que lo necesitan.
 */
export function responder(
  funciones: Funciones,
  clave: ClaveFuncion,
  si: boolean,
): Funciones {
  const nuevas = { ...funciones, [clave]: si };
  if (!si) {
    for (const otra of seApaganConEsta(funciones, clave)) {
      nuevas[otra.clave] = false;
    }
  }
  return nuevas;
}

/** La función que falta prender para poder prender esta, si falta alguna. */
export function faltaPrender(
  funciones: Funciones,
  funcion: Funcion,
): Funcion | null {
  if (!funcion.necesita || funciones[funcion.necesita]) return null;
  return FUNCIONES.find((f) => f.clave === funcion.necesita) ?? null;
}
