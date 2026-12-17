import { useState } from 'react';
import { useMutation, useQuery } from '@tanstack/react-query';
import { Ban, PencilLine } from 'lucide-react';
import { api } from '../../api/api';
import { ErrorApi } from '../../api/cliente-http';
import type { Codigo, VentaDetalle } from '../../api/tipos';
import { useAvisos } from '../../componentes/Avisos';
import { Boton } from '../../componentes/Boton';
import { Campo } from '../../componentes/Campo';
import { Cargando } from '../../componentes/Cargando';
import { Insignia } from '../../componentes/Insignia';
import { MensajeError } from '../../componentes/MensajeError';
import { Modal } from '../../componentes/Modal';
import { useComercio } from '../../sesion/comercio-actual';
import { fechaYHora, pesos } from '../../utiles/formato';
import { cantidadCorta, textoPrecio } from '../../utiles/medida';
import { useRefrescar } from '../../utiles/useRefrescar';
import { CorregirVenta } from './CorregirVenta';
import formularios from '../../componentes/Formulario.module.css';
import estilos from './Historial.module.css';

/**
 * Detalle de una venta: renglones, quién la registró, si fue anulada (y
 * por qué) y, si es una corrección, el enlace con la otra venta. Desde acá
 * se anula o se corrige.
 */
export function DetalleVenta({
  ventaId,
  alAbrir,
  alCerrar,
}: {
  ventaId: Codigo;
  /** Para ir a otra venta (la que corrige o la corregida). */
  alAbrir: (ventaId: Codigo) => void;
  alCerrar: () => void;
}) {
  const { comercio } = useComercio();
  const [corrigiendo, setCorrigiendo] = useState(false);
  const venta = useQuery({
    queryKey: ['ventas', comercio.id, 'detalle', ventaId],
    queryFn: () => api.ventas.obtener(comercio.id, ventaId),
  });

  if (corrigiendo && venta.data) {
    return (
      <CorregirVenta
        venta={venta.data}
        alCancelar={() => setCorrigiendo(false)}
        alCorregir={(nueva) => {
          setCorrigiendo(false);
          alAbrir(nueva.id);
        }}
      />
    );
  }

  return (
    <Modal
      titulo={
        !venta.data
          ? 'Venta'
          : venta.data.esSaldoInicial
            ? 'Deuda de la libreta'
            : `Venta #${venta.data.numero}`
      }
      alCerrar={alCerrar}
      ancho="ancho"
    >
      {venta.isPending && <Cargando />}
      {venta.isError && <MensajeError error={venta.error} />}
      {venta.data && (
        // key: al pasar a otra venta, el formulario de anular empieza de cero.
        <Contenido
          key={venta.data.id}
          venta={venta.data}
          alAbrir={alAbrir}
          alCorregir={() => setCorrigiendo(true)}
        />
      )}
    </Modal>
  );
}

function Contenido({
  venta,
  alAbrir,
  alCorregir,
}: {
  venta: VentaDetalle;
  alAbrir: (ventaId: Codigo) => void;
  alCorregir: () => void;
}) {
  const { comercio, puede } = useComercio();
  const avisar = useAvisos();
  const refrescar = useRefrescar();
  const [anulando, setAnulando] = useState(false);
  const [motivo, setMotivo] = useState('');

  const anular = useMutation({
    mutationFn: () => api.ventas.anular(comercio.id, venta.id, motivo.trim()),
    onSuccess: () => {
      avisar(`Venta #${venta.numero} anulada.`);
      setAnulando(false);
      refrescar(
        'ventas',
        'clientes',
        'cuenta',
        'credito',
        'frecuentes',
        'resumen',
        'productos',
        'movimientosStock',
        'costos',
        'inventario',
      );
    },
  });

  // La deuda de la libreta no se anula ni se corrige desde acá: tiene su
  // propio botón en la ficha del cliente (solo el dueño).
  const anulada = venta.estado === 'ANULADA';
  const activa = !anulada && !venta.esSaldoInicial;
  const porCampo =
    anular.error instanceof ErrorApi ? anular.error.porCampo : {};
  const hayErrorGeneral = anular.isError && Object.keys(porCampo).length === 0;

  return (
    <>
      <div className={estilos.datosVenta}>
        <p>
          <span>Fecha</span>
          {fechaYHora(venta.creadoEn)}
        </p>
        <p>
          <span>Cliente</span>
          {venta.cliente?.nombre ?? 'Consumidor final'}
        </p>
        <p>
          <span>Registró</span>
          {venta.vendidoPor.nombre}
        </p>
        <p>
          <span>Modalidad</span>
          <span className={estilos.insigniasDetalle}>
            <Insignia
              variante={venta.tipo === 'CREDITO' ? 'atencion' : 'neutra'}
            >
              {venta.tipo === 'CREDITO' ? 'Fiado' : 'Contado'}
            </Insignia>
            {anulada && <Insignia variante="error">Anulada</Insignia>}
          </span>
        </p>
      </div>

      <table className={estilos.tabla}>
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
          {venta.items.map((item, indice) => (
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
              className={`${estilos.numero} ${anulada ? estilos.tachado : ''}`}
            >
              {pesos(venta.total)}
            </td>
          </tr>
        </tfoot>
      </table>

      {venta.anulacion && (
        <div className={estilos.anulacion}>
          <p>
            <strong>Anulada</strong> el {fechaYHora(venta.anulacion.anuladaEn)}{' '}
            por {venta.anulacion.anuladaPor.nombre}.
          </p>
          {venta.anulacion.motivo && <p>Motivo: {venta.anulacion.motivo}</p>}
        </div>
      )}

      {venta.esSaldoInicial && venta.estado === 'ACTIVA' && (
        <p className={formularios.ayuda}>
          Es la deuda que traía de la libreta de papel. Se corrige desde la
          ficha del cliente, con “Deuda de la libreta”.
        </p>
      )}

      {(venta.reemplazaAVentaId || venta.reemplazadaPorVentaId) && (
        <div className={estilos.enlaces}>
          {venta.reemplazaAVentaId && (
            <p>
              Esta venta corrige a la{' '}
              <button
                type="button"
                className={estilos.enlace}
                onClick={() => alAbrir(venta.reemplazaAVentaId!)}
              >
                {venta.reemplazaANumero !== null
                  ? `venta #${venta.reemplazaANumero}`
                  : 'deuda de la libreta anterior'}
              </button>
              .
            </p>
          )}
          {venta.reemplazadaPorVentaId && (
            <p>
              Fue corregida por la{' '}
              <button
                type="button"
                className={estilos.enlace}
                onClick={() => alAbrir(venta.reemplazadaPorVentaId!)}
              >
                {venta.reemplazadaPorNumero !== null
                  ? `venta #${venta.reemplazadaPorNumero}`
                  : 'deuda de la libreta nueva'}
              </button>
              .
            </p>
          )}
        </div>
      )}

      {activa && anulando && (
        <div className={formularios.formulario}>
          <Campo
            etiqueta="¿Por qué se anula?"
            placeholder="Ej.: Se cargó dos veces"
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
              Anular venta
            </Boton>
          </div>
        </div>
      )}

      {activa && !anulando && (puede('anular') || puede('vender')) && (
        <div className={formularios.botones}>
          {puede('anular') && puede('vender') && (
            <Boton
              variante="secundario"
              icono={PencilLine}
              onClick={alCorregir}
            >
              Corregir
            </Boton>
          )}
          {puede('anular') && (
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
          )}
        </div>
      )}
    </>
  );
}
