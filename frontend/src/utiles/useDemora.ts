import { useEffect, useState } from 'react';

/**
 * Devuelve el valor recién cuando dejó de cambiar por un rato. Sirve para
 * buscar mientras se escribe sin mandar un pedido por cada letra.
 */
export function useDemora<T>(valor: T, milisegundos = 250): T {
  const [demorado, setDemorado] = useState(valor);
  useEffect(() => {
    const temporizador = setTimeout(() => setDemorado(valor), milisegundos);
    return () => clearTimeout(temporizador);
  }, [valor, milisegundos]);
  return demorado;
}
