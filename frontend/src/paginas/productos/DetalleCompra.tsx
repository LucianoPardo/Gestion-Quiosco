import { useState } from 'react';
import { useMutation, useQuery } from '@tanstack/react-query';
import { Ban } from 'lucide-react';
import { api } from '../../api/api';
import { ErrorApi } from '../../api/cliente-http';
import type {
  Codigo,
  CompraDeMercaderiaDetalle,
  RenglonCompra,
} from '../../api/tipos';
import { useAvisos } from '../../componentes/Avisos';
import { Boton } from '../../componentes/Boton';
import { Campo } from '../../componentes/Campo';
import { Cargando } from '../../componentes/Cargando';
import { Insignia } from '../../componentes/Insignia';
import { MensajeError } from '../../componentes/MensajeError';
import { Modal } from '../../componentes/Modal';
import { useComercio } from '../../sesion/comercio-actual';
import { fechaDeDia, fechaYHora, pesos } from '../../utiles/formato';
import { unidades } from '../../utiles/stock';
import { useRefrescar } from '../../utiles/useRefrescar';
import formularios from '../../componentes/Formulario.module.css';
import historial from '../historial/Historial.module.css';
import estilos from './Compras.module.css';

/** El detalle de una compra: lo que entró, a cuánto, y cuánto queda. */
export function DetalleCompra({
  compraId,
  alCerrar,
}: {
  compraId: Codigo;
  alCerrar: () => void;
}) {
  const { comercio } = useComercio();
  const compra = useQuery({
    queryKey: ['compras', comercio.id, 'detalle', compraId],
    queryFn: () => api.compras.obtener(comercio.id, compraId),
  });

  return (
    <Modal
      titulo={compra.data ? `Compra #${compra.data.numero}` : 'Compra'}
      alCerrar={alCerrar}
      ancho="ancho"
    >
      {compra.isPending && <Cargando />}
      {compra.isError && <MensajeError error={compra.error} />}
      {compra.data && <Contenido key={compra.data.id} compra={compra.data} />}
    </Modal>
  );
}

/** "2 cajas de 12" o "24 u." */
function cuanto(renglon: RenglonCompra): string {
  if (renglon.presentacion === 'CAJA') {
    const cajas = renglon.cantidad === 1 ? 'caja' : 'cajas';
    return `${unidades(renglon.cantidad)} ${cajas} de ${renglon.unidadesPorCaja}`;
  }
  return `${unidades(renglon.cantidad)} u.`;
}

function Contenido({ compra }: { compra: CompraDeMercaderiaDetalle }) {
  const { comercio } = useComercio();
  const avisar = useAvisos();
  const refrescar = useRefrescar();
  const [anulando, setAnulando] = useState(false);
  const [motivo, setMotivo] = useState('');

  const anular = useMutation({
    mutationFn: () => api.compras.anular(comercio.id, compra.id, motivo.trim()),
    onSuccess: () => {
      avisar(`Compra #${compra.numero} anulada: se sacó del stock.`);
      setAnulando(false);
      refrescar(
        'compras',
        'productos',
        'movimientosStock',
        'costos',
        'inventario',
        'resumen',
      );
    },
  });

  const anulada = compra.estado === 'ANULADA';
  const vendidas = compra.items.reduce(
    (suma, r) => suma + (r.unidades - r.quedan),
    0,
  );
  const porCampo =
    anular.error instanceof ErrorApi ? anular.error.porCampo : {};
  const hayErrorGeneral = anular.isError && Object.keys(porCampo).length === 0;

  return (
    <>
      <div className={historial.datosVenta}>
        <p>
          <span>Fecha de la factura</span>
          {fechaDeDia(compra.fecha)}
        </p>
        <p>
          <span>Proveedor</span>
          {compra.proveedor?.nombre ?? 'Sin proveedor'}
        </p>
        <p>
          <span>Número de factura</span>
          {compra.numeroFactura ?? '—'}
        </p>
        <p>
          <span>Cargó</span>
          {compra.cargadaPor.nombre} · {fechaYHora(compra.creadoEn)}
        </p>
        <p>
          <span>Estado</span>
          <span className={historial.insigniasDetalle}>
            {anulada ? (
              <Insignia variante="error">Anulada</Insignia>
            ) : (
              <Insignia variante="bien">Sumó al stock</Insignia>
            )}
          </span>
        </p>
        {compra.nota && (
          <p className={historial.nota}>
            <span>Nota</span>
            {compra.nota}
          </p>
        )}
      </div>

      <table className={historial.tabla}>
        <thead>
          <tr>
            <th scope="col">Producto</th>
            <th scope="col" className={historial.numero}>
              Cant.
            </th>
            <th scope="col" className={historial.numero}>
              C/u
            </th>
            <th scope="col" className={historial.numero}>
              Subtotal
            </th>
          </tr>
        </thead>
        <tbody>
          {compra.items.map((r, indice) => (
            <tr key={indice}>
              <td>
                {r.descripcion}
                {r.precioNuevo && r.precioAnterior && (
                  <small className={estilos.cambioPrecio}>
                    Precio de venta: {pesos(r.precioAnterior)} →{' '}
                    {pesos(r.precioNuevo)}
                  </small>
                )}
                {!anulada && (
                  <small className={estilos.quedan}>
                    Quedan {unidades(r.quedan)} de {unidades(r.unidades)}
                  </small>
                )}
              </td>
              <td className={historial.numero}>{cuanto(r)}</td>
              <td className={historial.numero}>{pesos(r.costoUnitario)}</td>
              <td className={historial.numero}>{pesos(r.subtotal)}</td>
            </tr>
          ))}
        </tbody>
        <tfoot>
          <tr>
            <th scope="row" colSpan={3}>
              Total
            </th>
            <td
              className={`${historial.numero} ${anulada ? historial.tachado : ''}`}
            >
              {pesos(compra.total)}
            </td>
          </tr>
        </tfoot>
      </table>

      {compra.anulacion && (
        <div className={historial.anulacion}>
          <p>
            <strong>Anulada</strong> el {fechaYHora(compra.anulacion.anuladaEn)}{' '}
            por {compra.anulacion.anuladaPor.nombre}.
          </p>
          {compra.anulacion.motivo && <p>Motivo: {compra.anulacion.motivo}</p>}
        </div>
      )}

      {!anulada && anulando && (
        <div className={formularios.formulario}>
          <p className={formularios.ayuda}>
            Se saca del stock todo lo que entró con esta compra
            {vendidas > 0
              ? `. Ya se vendieron ${unidades(vendidas)}: esas ventas no cambian, y el stock puede quedar en negativo hasta que cargues la compra bien`
              : ''}
            . Si el costo de algún producto era el de esta compra, vuelve al de
            antes.
          </p>
          <Campo
            etiqueta="¿Por qué se anula?"
            placeholder="Ej.: Se cargó con el precio equivocado"
            maxLength={255}
            value={motivo}
            onChange={(e) => setMotivo(e.target.value)}
            error={porCampo.motivo}
            ayuda="Queda guardado en el historial."
            autoFocus
          />
          {hayErrorGeneral && <MensajeError error={anular.error} />}
          <div className={formularios.botones}>
            <Boton variante="fantasma" onClick={() => setAnulando(false)}>
              Cancelar
            </Boton>
            <Boton
              variante="peligro"
              icono={Ban}
              cargando={anular.isPending}
              onClick={() => anular.mutate()}
            >
              Anular compra
            </Boton>
          </div>
        </div>
      )}

      {!anulada && !anulando && (
        <div className={formularios.botones}>
          <Boton
            variante="peligro"
            icono={Ban}
            onClick={() => {
              anular.reset();
              setAnulando(true);
            }}
          >
            Anular
          </Boton>
        </div>
      )}
    </>
  );
}
