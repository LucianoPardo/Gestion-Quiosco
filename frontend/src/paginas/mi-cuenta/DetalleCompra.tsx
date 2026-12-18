import { useQuery } from '@tanstack/react-query';
import { api } from '../../api/api';
import type { Codigo } from '../../api/tipos';
import { Cargando } from '../../componentes/Cargando';
import { Insignia } from '../../componentes/Insignia';
import { MensajeError } from '../../componentes/MensajeError';
import { Modal } from '../../componentes/Modal';
import { fechaYHora, pesos } from '../../utiles/formato';
import { cantidadCorta, textoPrecio } from '../../utiles/medida';
import estilos from './MiCuenta.module.css';

/** El detalle de una compra, como lo ve el cliente. */
export function DetalleCompra({
  comercioId,
  ventaId,
  alCerrar,
}: {
  comercioId: Codigo;
  ventaId: Codigo;
  alCerrar: () => void;
}) {
  const compra = useQuery({
    queryKey: ['miCuenta', 'compra', comercioId, ventaId],
    queryFn: () => api.miCuenta.compra(comercioId, ventaId),
  });
  const c = compra.data;

  return (
    <Modal
      titulo={c?.esSaldoInicial ? 'Deuda de la libreta' : 'Tu compra'}
      alCerrar={alCerrar}
    >
      {compra.isPending && <Cargando />}
      {compra.isError && <MensajeError error={compra.error} />}
      {c && (
        <>
          <p>
            {fechaYHora(c.creadoEn)} ·{' '}
            {c.esSaldoInicial ? (
              'Lo que debías antes de usar la app'
            ) : (
              <Insignia variante={c.tipo === 'CREDITO' ? 'atencion' : 'neutra'}>
                {c.tipo === 'CREDITO' ? 'Fiado' : 'Contado'}
              </Insignia>
            )}
          </p>
          <table className={estilos.tablaCompra}>
            <thead>
              <tr>
                <th scope="col">Producto</th>
                <th scope="col" className={estilos.numero}>
                  Cant.
                </th>
                <th scope="col" className={estilos.numero}>
                  Precio
                </th>
                <th scope="col" className={estilos.numero}>
                  Subtotal
                </th>
              </tr>
            </thead>
            <tbody>
              {c.items.map((item, indice) => (
                <tr key={indice}>
                  <td>{item.descripcion}</td>
                  <td className={estilos.numero}>
                    {cantidadCorta(item.cantidad, item.medida)}
                  </td>
                  <td className={estilos.numero}>
                    {textoPrecio(item.precioUnitario, item.medida)}
                  </td>
                  <td className={estilos.numero}>{pesos(item.subtotal)}</td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr>
                <th scope="row" colSpan={3}>
                  Total
                </th>
                <td
                  className={`${estilos.numero} ${c.anulacion ? estilos.tachado : ''}`}
                >
                  {pesos(c.total)}
                </td>
              </tr>
            </tfoot>
          </table>
          {c.anulacion && (
            <p className={estilos.anulacion}>
              El comercio la anuló el {fechaYHora(c.anulacion.anuladaEn)}. No la
              debés.
            </p>
          )}
        </>
      )}
    </Modal>
  );
}
