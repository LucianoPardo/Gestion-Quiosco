import type { Credito } from '../../api/tipos';
import { fechaDeDia, pesos } from '../../utiles/formato';

/** "Puede fiar hasta $X", "Sin crédito: ..." o por qué no puede fiar. */
export function resumenCredito(credito: Credito): {
  puedeFiar: boolean;
  texto: string;
} {
  if (!credito.habilitado) {
    return { puedeFiar: false, texto: 'Sin crédito: compra solo al contado.' };
  }
  if (!credito.puedeFiar) {
    return { puedeFiar: false, texto: credito.motivo ?? 'No puede fiar.' };
  }
  return {
    puedeFiar: true,
    texto:
      credito.disponible === null
        ? 'Puede fiar sin límite.'
        : `Puede fiar hasta ${pesos(credito.disponible)} más.`,
  };
}

/** "Pagar $20.000 hasta el 15/12/2026 · Pagó $5.000, le faltan $15.000" */
export function textoPlazo(plazo: NonNullable<Credito['plazo']>): string {
  const base = `Pagar ${pesos(plazo.monto)} hasta el ${fechaDeDia(plazo.fecha)}`;
  switch (plazo.estado) {
    case 'CUMPLIDO':
      return `${base} · Cumplido`;
    case 'VENCIDO':
      return `${base} · Venció: le faltan ${pesos(plazo.falta)}`;
    case 'EN_CURSO':
      return `${base} · Pagó ${pesos(plazo.pagado)}, le faltan ${pesos(plazo.falta)}`;
  }
}
