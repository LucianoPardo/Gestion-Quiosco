import { useMemo } from 'react';
import type { Codigo, CuentaCorriente } from '../../api/tipos';
import { Insignia } from '../../componentes/Insignia';
import { fechaYHora, pesos } from '../../utiles/formato';
import { armarLibreta } from './armar-libreta';
import estilos from './Libreta.module.css';

/**
 * La tabla de la libreta (Fecha | Detalle | Compró | Pagó | Saldo). La
 * usan el comercio, en la ficha del cliente, y el cliente, en su panel.
 * Con `alAbrirVenta`, cada compra se puede tocar para ver su detalle.
 */
export function TablaLibreta({
  cuenta,
  filtrada,
  alAbrirVenta,
}: {
  cuenta: CuentaCorriente;
  /** Si hay filtro de fechas (cambia el mensaje cuando no hay nada). */
  filtrada: boolean;
  alAbrirVenta?: (ventaId: Codigo) => void;
}) {
  const renglones = useMemo(() => armarLibreta(cuenta), [cuenta]);

  if (renglones.length === 0) {
    return (
      <p className={estilos.vacio}>
        {filtrada
          ? 'No hay movimientos en esas fechas.'
          : 'Todavía no hay movimientos.'}
      </p>
    );
  }

  return (
    <>
      <table className={estilos.tabla}>
        <thead>
          <tr>
            <th scope="col">Fecha</th>
            <th scope="col">Detalle</th>
            <th scope="col" className={estilos.numero}>
              Compró
            </th>
            <th scope="col" className={estilos.numero}>
              Pagó
            </th>
            <th scope="col" className={estilos.numero}>
              Saldo
            </th>
          </tr>
        </thead>
        <tbody>
          {renglones.map((r) => (
            <tr
              key={r.clave}
              className={[
                r.anulado ? estilos.anulado : '',
                r.fecha === null ? estilos.anterior : '',
                r.etiqueta === 'Contado' ? estilos.contado : '',
              ].join(' ')}
            >
              <td className={estilos.fecha}>
                {r.fecha ? fechaYHora(r.fecha) : ''}
              </td>
              <td className={estilos.detalle}>
                {alAbrirVenta && r.ventaId !== null ? (
                  <button
                    type="button"
                    className={`${estilos.textoDetalle} ${estilos.verVenta}`}
                    onClick={() => alAbrirVenta(r.ventaId!)}
                  >
                    {r.detalle}
                  </button>
                ) : (
                  <span className={estilos.textoDetalle}>{r.detalle}</span>
                )}
                {r.etiqueta && (
                  <Insignia variante={r.anulado ? 'error' : 'neutra'}>
                    {r.etiqueta}
                  </Insignia>
                )}
              </td>
              <td
                className={`${estilos.numero} ${estilos.compro}`}
                data-titulo="Compró"
              >
                {r.compro ? pesos(r.compro) : ''}
              </td>
              <td
                className={`${estilos.numero} ${estilos.pago}`}
                data-titulo="Pagó"
              >
                {r.pago ? pesos(r.pago) : ''}
              </td>
              <td
                className={`${estilos.numero} ${estilos.saldo}`}
                data-titulo="Saldo"
              >
                {r.saldo !== null ? pesos(r.saldo) : '—'}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className={estilos.nota}>
        Las compras al contado se muestran, pero no cambian el saldo: se pagaron
        en el momento. Lo anulado queda tachado.
        {alAbrirVenta && ' Tocá una compra para ver su detalle.'}
      </p>
    </>
  );
}
