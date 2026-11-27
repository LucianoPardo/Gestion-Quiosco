import type { Credito, FijarCredito } from '../../api/tipos';
import { importeParaCampo, leerImporte } from '../../utiles/formato';

/** Lo que se escribe en el formulario de crédito (todo como texto). */
export interface FormularioCredito {
  habilitado: boolean;
  /** Vacío = sin límite. */
  limite: string;
  conPlazo: boolean;
  /** "2026-12-15" */
  fechaPlazo: string;
  montoPlazo: string;
}

/** El formulario arranca con el crédito que tiene hoy. */
export function formularioDesde(credito: Credito): FormularioCredito {
  return {
    habilitado: credito.habilitado,
    limite: credito.limiteMonto ? importeParaCampo(credito.limiteMonto) : '',
    conPlazo: credito.plazo !== null,
    fechaPlazo: credito.plazo?.fecha ?? '',
    montoPlazo: credito.plazo ? importeParaCampo(credito.plazo.monto) : '',
  };
}

export type ResultadoCredito =
  | { ok: true; datos: FijarCredito }
  | { ok: false; errores: Partial<Record<keyof FormularioCredito, string>> };

/**
 * Convierte el formulario en lo que espera la API. Sin crédito, el límite
 * y el plazo no se mandan. La API vuelve a controlar todo (por ejemplo,
 * que el plazo no sea una fecha pasada).
 */
export function aFijarCredito(formulario: FormularioCredito): ResultadoCredito {
  if (!formulario.habilitado) {
    return {
      ok: true,
      datos: { habilitado: false, limiteMonto: null, plazo: null },
    };
  }

  const errores: Partial<Record<keyof FormularioCredito, string>> = {};
  let limiteMonto: string | null = null;
  if (formulario.limite.trim()) {
    limiteMonto = leerImporte(formulario.limite);
    if (!limiteMonto) {
      errores.limite =
        'Escribí un importe válido, o dejalo vacío (sin límite).';
    }
  }

  let plazo: FijarCredito['plazo'] = null;
  if (formulario.conPlazo) {
    const monto = leerImporte(formulario.montoPlazo);
    if (!formulario.fechaPlazo) errores.fechaPlazo = 'Elegí hasta qué día.';
    if (!monto) errores.montoPlazo = 'Escribí cuánto tiene que pagar.';
    if (formulario.fechaPlazo && monto) {
      plazo = { fecha: formulario.fechaPlazo, monto };
    }
  }

  if (Object.keys(errores).length > 0) return { ok: false, errores };
  return { ok: true, datos: { habilitado: true, limiteMonto, plazo } };
}
