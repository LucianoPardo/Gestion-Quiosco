import type { ClaveFuncion } from '../../utiles/funciones';

interface Tip {
  texto: string;
  /** Solo se muestra si el comercio usa todas estas funciones. */
  necesita?: ClaveFuncion[];
  /** Solo se muestra si el comercio NO usa esta función (para sugerirla). */
  sinUsar?: ClaveFuncion;
}

/** Consejos que muestra el dashboard, uno por día. */
const TODOS: Tip[] = [
  { texto: 'Las compras frecuentes te ayudan a registrar ventas más rápido.' },
  {
    texto: 'Revisá cada semana los clientes con deuda y recordales su saldo.',
    necesita: ['usaFiado'],
  },
  {
    texto:
      'Fijá un plazo de pago a quien más debe: si no cumple, el sistema no le deja fiar hasta que pague.',
    necesita: ['usaFiado'],
  },
  {
    texto:
      'Si te equivocaste en una venta, corregila: queda todo registrado y los números se ajustan solos.',
  },
  {
    texto:
      'Dale a cada cliente su código para que vea sus compras y su saldo desde el celular.',
    necesita: ['usaFiado'],
  },
  {
    texto:
      'Prendé los pedidos en Configuración: tus clientes te encargan desde el celular y pasan a buscarlo.',
    sinUsar: 'recibePedidos',
  },
  {
    texto:
      'Mantené los precios al día: las ventas nuevas toman el precio de la lista.',
  },
  {
    texto:
      'Dale a cada empleado solo los permisos que necesita. Lo podés cambiar cuando quieras.',
  },
  {
    texto:
      'En Configuración elegís qué usás: lo que apagás deja de aparecer, y lo podés volver a prender cuando quieras.',
  },
];

/** Los consejos que tienen sentido con lo que usa el comercio. */
export function tipsPara(usa: (funcion: ClaveFuncion) => boolean): string[] {
  return TODOS.filter(
    (t) =>
      (t.necesita ?? []).every(usa) &&
      (t.sinUsar === undefined || !usa(t.sinUsar)),
  ).map((t) => t.texto);
}
