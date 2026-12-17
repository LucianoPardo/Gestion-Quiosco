import { useQueryClient } from '@tanstack/react-query';

/**
 * Lo que se trajo de la API y cambia cuando se registra algo. Después de
 * guardar, se marcan como viejos y se vuelven a pedir los que estén en
 * pantalla.
 */
export type Datos =
  | 'clientes'
  | 'cuenta'
  | 'credito'
  | 'frecuentes'
  | 'productos'
  | 'movimientosStock'
  | 'costos'
  | 'inventario'
  | 'compras'
  | 'proveedores'
  | 'pagos'
  | 'empleados'
  | 'miCuenta'
  | 'ventas'
  | 'resumen'
  | 'pedidos'
  | 'whatsapp';

export function useRefrescar() {
  const consultas = useQueryClient();
  return (...datos: Datos[]) => {
    for (const clave of datos) {
      void consultas.invalidateQueries({ queryKey: [clave] });
    }
  };
}
