import type { Credito } from '../../api/tipos';
import { fechaDeDia, pesos } from '../../utiles/formato';

/**
 * El crédito contado al cliente, en segunda persona ("Podés comprar
 * fiado..."). El comercio ve los mismos datos, pero escritos para él.
 */
export function creditoParaCliente(credito: Credito): {
  puedeFiar: boolean;
  texto: string;
  detalles: string[];
} {
  if (!credito.habilitado) {
    return {
      puedeFiar: false,
      texto: 'En este comercio comprás al contado.',
      detalles: [],
    };
  }

  const detalles: string[] = [];
  if (credito.limiteMonto) {
    detalles.push(`Tu límite: ${pesos(credito.limiteMonto)}.`);
  }
  const plazo = credito.plazo;
  if (plazo) {
    const base = `Tenés que pagar ${pesos(plazo.monto)} hasta el ${fechaDeDia(plazo.fecha)}`;
    if (plazo.estado === 'CUMPLIDO')
      detalles.push(`${base}: ¡ya lo cumpliste!`);
    else if (plazo.estado === 'VENCIDO')
      detalles.push(`${base}: venció y te faltan ${pesos(plazo.falta)}.`);
    else
      detalles.push(
        `${base}: pagaste ${pesos(plazo.pagado)} y te faltan ${pesos(plazo.falta)}.`,
      );
  }

  if (!credito.puedeFiar) {
    return {
      puedeFiar: false,
      texto: `Por ahora no podés comprar fiado. ${credito.motivo ?? ''}`.trim(),
      detalles,
    };
  }
  return {
    puedeFiar: true,
    texto:
      credito.disponible === null
        ? 'Podés comprar fiado, sin límite.'
        : `Podés comprar fiado hasta ${pesos(credito.disponible)} más.`,
    detalles,
  };
}
