import { useState } from 'react';
import { Link, useParams } from 'react-router';
import { useMutation, useQuery } from '@tanstack/react-query';
import {
  ArchiveRestore,
  ArrowLeft,
  ArrowRight,
  CircleCheck,
  Coins,
  CreditCard,
  HandCoins,
  History,
  KeyRound,
  MapPin,
  MessageCircle,
  NotebookPen,
  Pencil,
  Phone,
  ShoppingBasket,
  ShoppingCart,
  Smartphone,
  Star,
  StickyNote,
  TriangleAlert,
  Unlink,
  UserX,
} from 'lucide-react';
import { api } from '../../api/api';
import type { Cliente } from '../../api/tipos';
import { useAvisos } from '../../componentes/Avisos';
import { Avatar } from '../../componentes/Avatar';
import { Boton, clasesBoton } from '../../componentes/Boton';
import { Cargando } from '../../componentes/Cargando';
import { Confirmar } from '../../componentes/Confirmar';
import { Insignia } from '../../componentes/Insignia';
import { MensajeError } from '../../componentes/MensajeError';
import { Modal } from '../../componentes/Modal';
import { useComercio } from '../../sesion/comercio-actual';
import { aCentavos, fechaNumerica, pesos } from '../../utiles/formato';
import { textoCantidad } from '../../utiles/medida';
import { motivoParaNoAvisar } from '../../utiles/mensajes-whatsapp';
import { useRefrescar } from '../../utiles/useRefrescar';
import { FormularioCobro } from '../pagos/FormularioCobro';
import { FormularioCliente } from './FormularioCliente';
import { ultimasCompras } from './armar-libreta';
import { AvisosWhatsapp } from './AvisosWhatsapp';
import { resumenCredito, textoPlazo } from './textos-credito';
import { VentanaCodigo } from './VentanaCodigo';
import { VentanaCredito } from './VentanaCredito';
import { VentanaAvisoDeuda } from './VentanaAvisoDeuda';
import { VentanaSaldoInicial } from './VentanaSaldoInicial';
import estilos from './Clientes.module.css';

type Ventana =
  | 'editar'
  | 'credito'
  | 'libreta'
  | 'codigo'
  | 'cobrar'
  | 'baja'
  | 'desvincular'
  | 'whatsapp';

/** La ficha del cliente elegido, como en el diseño de Figma. */
export function FichaCliente() {
  // En la dirección va el código al azar del cliente (el id que usa la
  // API; un número dejaría contar cuántos clientes hay).
  const { clienteRef = '' } = useParams();
  const { comercio } = useComercio();

  const cliente = useQuery({
    queryKey: ['clientes', comercio.id, clienteRef],
    queryFn: () => api.clientes.obtener(comercio.id, clienteRef),
  });
  if (cliente.isPending) {
    return (
      <div className={estilos.tarjeta}>
        <Cargando />
      </div>
    );
  }
  if (cliente.isError) {
    return (
      <FichaConError
        error={cliente.error}
        reintentar={() => cliente.refetch()}
      />
    );
  }
  // key: al cambiar de cliente, la ficha empieza de cero (sin ventanas
  // abiertas del anterior).
  return <Ficha key={cliente.data.id} cliente={cliente.data} />;
}

function FichaConError({
  error,
  reintentar,
}: {
  error: unknown;
  reintentar?: () => void;
}) {
  return (
    <div className={estilos.tarjeta}>
      <VolverALista />
      <MensajeError error={error} reintentar={reintentar} />
    </div>
  );
}

/** "← Clientes": solo se ve en el celular, donde la lista queda oculta. */
function VolverALista() {
  return (
    <Link to="/panel/clientes" className={estilos.volver}>
      <ArrowLeft size={18} aria-hidden /> Clientes
    </Link>
  );
}

function Ficha({ cliente }: { cliente: Cliente }) {
  const { comercio, puede, esDueno, usa } = useComercio();
  // Lo apagado en Configuración no se muestra (los datos siguen guardados).
  const conFiado = usa('usaFiado');
  const conWhatsapp = usa('usaWhatsapp');
  const puedeCobrar = conFiado && puede('cobrar');
  const avisar = useAvisos();
  const refrescar = useRefrescar();
  const [ventana, setVentana] = useState<Ventana | null>(null);
  const cerrar = () => setVentana(null);

  const cuenta = useQuery({
    queryKey: ['cuenta', comercio.id, cliente.id, {}],
    queryFn: () => api.clientes.cuenta(comercio.id, cliente.id),
  });
  const frecuentes = useQuery({
    queryKey: ['frecuentes', comercio.id, cliente.id],
    queryFn: () => api.clientes.frecuentes(comercio.id, cliente.id),
  });

  const cambiarEstado = useMutation({
    mutationFn: () =>
      api.clientes.modificar(comercio.id, cliente.id, {
        activo: !cliente.activo,
      }),
    onSuccess: (guardado) => {
      avisar(
        guardado.activo
          ? `${guardado.nombre} está activo de nuevo.`
          : `${guardado.nombre} se dio de baja.`,
      );
      refrescar('clientes', 'cuenta', 'credito', 'resumen');
      cerrar();
    },
  });

  // Por si la cuenta de alguien se unió a la ficha equivocada.
  const desvincular = useMutation({
    mutationFn: () => api.clientes.desvincular(comercio.id, cliente.id),
    onSuccess: (guardado) => {
      avisar(`Se desvinculó la cuenta de ${guardado.nombre}.`);
      refrescar('clientes');
      cerrar();
    },
  });

  const debe = aCentavos(cliente.saldo) > 0;
  const puedeVenderle = puede('vender') && cliente.activo;
  const motivoNoAvisar = motivoParaNoAvisar(cliente);
  const credito = cuenta.data?.credito;
  const estadoCredito = credito ? resumenCredito(credito) : null;
  const compras = cuenta.data ? ultimasCompras(cuenta.data, 5) : [];
  const deudaLibreta =
    cuenta.data?.movimientos.find(
      (m) => m.tipo === 'SALDO_INICIAL' && m.estado === 'ACTIVA',
    )?.importe ?? null;
  const rutaLibreta = `/panel/clientes/${cliente.id}/libreta`;
  const rutaVender = `/panel/vender?cliente=${cliente.id}`;

  return (
    <article className={`${estilos.tarjeta} ${estilos.ficha}`}>
      <VolverALista />

      {/* ----- Datos ----- */}
      <header className={estilos.cabeceraFicha}>
        <Avatar nombre={cliente.nombre} foto={cliente.foto} tamano={84} />
        <div className={estilos.datosFicha}>
          <h2 className={estilos.nombreFicha}>{cliente.nombre}</h2>
          <div className={estilos.insignias}>
            <Insignia variante={cliente.activo ? 'bien' : 'neutra'}>
              {cliente.activo ? 'Activo' : 'Inactivo'}
            </Insignia>
            {cliente.tieneCuenta && (
              <Insignia variante="atencion">
                <Smartphone size={12} aria-hidden /> Usa la app
              </Insignia>
            )}
            {conWhatsapp && cliente.aceptaWhatsapp && (
              <Insignia variante="bien">
                <MessageCircle size={12} aria-hidden /> Avisos por WhatsApp
              </Insignia>
            )}
          </div>
          <ul className={estilos.contacto}>
            {cliente.telefono && (
              <li>
                <Phone size={16} aria-hidden />
                <a href={`tel:${cliente.telefono}`}>{cliente.telefono}</a>
              </li>
            )}
            {cliente.direccion && (
              <li>
                <MapPin size={16} aria-hidden />
                {cliente.direccion}
              </li>
            )}
            {cliente.notas && (
              <li>
                <StickyNote size={16} aria-hidden />
                {cliente.notas}
              </li>
            )}
          </ul>
        </div>
      </header>

      {(puedeCobrar || puedeVenderle) && (
        <div className={estilos.accionesPrincipales}>
          {puedeCobrar && (
            <Boton
              icono={HandCoins}
              variante={debe ? 'primario' : 'secundario'}
              disabled={!debe}
              title={debe ? undefined : 'No debe nada'}
              onClick={() => setVentana('cobrar')}
            >
              Cobrar
            </Boton>
          )}
          {puedeVenderle && (
            <Link to={rutaVender} className={clasesBoton('secundario')}>
              <ShoppingCart size={18} aria-hidden /> Venderle
            </Link>
          )}
          {conWhatsapp && puede('cobrar') && (
            <Boton
              icono={MessageCircle}
              variante="secundario"
              disabled={motivoNoAvisar !== null}
              title={motivoNoAvisar ?? undefined}
              onClick={() => setVentana('whatsapp')}
            >
              Avisar por WhatsApp
            </Boton>
          )}
        </div>
      )}

      {/* ----- Saldo y crédito ----- */}
      {conFiado && (
        <section className={estilos.saldo} aria-label="Saldo pendiente">
          <span className={estilos.iconoSaldo} aria-hidden>
            <Coins size={34} />
          </span>
          <div>
            <p className={estilos.tituloSaldo}>Saldo pendiente</p>
            <p className={estilos.montoSaldo}>{pesos(cliente.saldo)}</p>
          </div>
        </section>
      )}
      {conFiado && estadoCredito && credito && (
        <div className={estilos.credito}>
          <p
            className={
              estadoCredito.puedeFiar ? estilos.creditoBien : estilos.creditoMal
            }
          >
            {estadoCredito.puedeFiar ? (
              <CircleCheck size={18} aria-hidden />
            ) : (
              <TriangleAlert size={18} aria-hidden />
            )}
            {estadoCredito.texto}
          </p>
          {credito.habilitado && (credito.limiteMonto || credito.plazo) && (
            <p className={estilos.detalleCredito}>
              Límite:{' '}
              {credito.limiteMonto ? pesos(credito.limiteMonto) : 'sin límite'}
              {credito.plazo && <> · {textoPlazo(credito.plazo)}</>}
            </p>
          )}
        </div>
      )}

      {/* ----- Historial de compras ----- */}
      <section aria-labelledby="titulo-historial">
        <div className={estilos.cabeceraSeccion}>
          <h3 id="titulo-historial" className={estilos.tituloSeccion}>
            <History size={22} aria-hidden /> Historial de compras
          </h3>
          {/* La libreta completa es parte del fiado. */}
          {conFiado && (
            <Link to={rutaLibreta} className={estilos.verMas}>
              Ver historial <ArrowRight size={16} aria-hidden />
            </Link>
          )}
        </div>
        {cuenta.isPending && <Cargando />}
        {cuenta.isError && (
          <MensajeError
            error={cuenta.error}
            reintentar={() => cuenta.refetch()}
          />
        )}
        {cuenta.data && compras.length === 0 && (
          <p className={estilos.vacio}>Todavía no compró nada.</p>
        )}
        {compras.length > 0 && (
          <table className={estilos.tabla}>
            <thead>
              <tr>
                <th scope="col">Fecha</th>
                <th scope="col">Productos</th>
                <th scope="col" className={estilos.numero}>
                  Total
                </th>
                <th scope="col">Modalidad</th>
              </tr>
            </thead>
            <tbody>
              {compras.map((m) => (
                <tr
                  key={m.id}
                  className={m.estado === 'ANULADA' ? estilos.anulada : ''}
                >
                  <td>{fechaNumerica(new Date(m.fecha))}</td>
                  <td className={estilos.productos}>{m.descripcion}</td>
                  <td className={`${estilos.numero} ${estilos.total}`}>
                    {pesos(m.importe)}
                  </td>
                  <td>
                    {m.estado === 'ANULADA' ? (
                      <Insignia variante="error">Anulada</Insignia>
                    ) : m.tipo === 'VENTA_FIADA' ? (
                      'Fiado'
                    ) : (
                      'Contado'
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>

      {/* ----- Avisos por WhatsApp ----- */}
      {conWhatsapp && <AvisosWhatsapp cliente={cliente} />}

      {/* ----- Lista personal de compras ----- */}
      <section className={estilos.listaPersonal} aria-labelledby="titulo-lista">
        <div className={estilos.cabeceraSeccion}>
          <h3 id="titulo-lista" className={estilos.tituloSeccion}>
            <Star size={22} aria-hidden /> Lista personal de compras
          </h3>
          {puedeVenderle && frecuentes.data && frecuentes.data.length > 0 && (
            <Link to={rutaVender} className={estilos.verMas}>
              Venderle <ArrowRight size={16} aria-hidden />
            </Link>
          )}
        </div>
        <div className={estilos.cuerpoLista}>
          {frecuentes.data?.length === 0 && (
            <p className={estilos.vacio}>
              Cuando compre, acá vas a ver lo que más lleva.
            </p>
          )}
          {frecuentes.data && frecuentes.data.length > 0 && (
            <ul className={estilos.frecuentes}>
              {frecuentes.data.map((p) => (
                <li key={p.productoId}>
                  <CircleCheck size={18} aria-hidden />
                  <span className={estilos.nombreFrecuente}>{p.nombre}</span>
                  <span className={estilos.vecesFrecuente}>
                    {textoCantidad(p.cantidadComprada, p.medida)}
                  </span>
                </li>
              ))}
            </ul>
          )}
          <ShoppingBasket size={56} aria-hidden className={estilos.canasta} />
        </div>
      </section>

      {/* ----- Administrar ----- */}
      {(puede('gestionarClientes') || esDueno) && (
        <section aria-labelledby="titulo-administrar">
          <h3 id="titulo-administrar" className={estilos.tituloSeccion}>
            Administrar
          </h3>
          <div className={estilos.administrar}>
            {puede('gestionarClientes') && (
              <Boton
                variante="suave"
                tamano="chico"
                icono={Pencil}
                onClick={() => setVentana('editar')}
              >
                Editar datos
              </Boton>
            )}
            {esDueno && conFiado && (
              <Boton
                variante="suave"
                tamano="chico"
                icono={CreditCard}
                disabled={!credito}
                onClick={() => setVentana('credito')}
              >
                Crédito
              </Boton>
            )}
            {esDueno && conFiado && (
              <Boton
                variante="suave"
                tamano="chico"
                icono={NotebookPen}
                disabled={!cuenta.data}
                onClick={() => setVentana('libreta')}
              >
                Deuda de la libreta
              </Boton>
            )}
            {puede('gestionarClientes') && !cliente.tieneCuenta && (
              <Boton
                variante="suave"
                tamano="chico"
                icono={KeyRound}
                onClick={() => setVentana('codigo')}
              >
                Código para su panel
              </Boton>
            )}
            {esDueno && cliente.tieneCuenta && (
              <Boton
                variante="fantasma"
                tamano="chico"
                icono={Unlink}
                onClick={() => {
                  desvincular.reset();
                  setVentana('desvincular');
                }}
              >
                Desvincular cuenta
              </Boton>
            )}
            {puede('gestionarClientes') &&
              (cliente.activo ? (
                <Boton
                  variante="fantasma"
                  tamano="chico"
                  icono={UserX}
                  onClick={() => {
                    cambiarEstado.reset();
                    setVentana('baja');
                  }}
                >
                  Dar de baja
                </Boton>
              ) : (
                <Boton
                  variante="secundario"
                  tamano="chico"
                  icono={ArchiveRestore}
                  cargando={cambiarEstado.isPending}
                  onClick={() => cambiarEstado.mutate()}
                >
                  Reactivar
                </Boton>
              ))}
          </div>
          {cambiarEstado.isError && ventana !== 'baja' && (
            <MensajeError error={cambiarEstado.error} />
          )}
        </section>
      )}

      {/* ----- Ventanas ----- */}
      {ventana === 'editar' && (
        <FormularioCliente cliente={cliente} alCerrar={cerrar} />
      )}
      {ventana === 'credito' && credito && (
        <VentanaCredito cliente={cliente} credito={credito} alCerrar={cerrar} />
      )}
      {ventana === 'libreta' && (
        <VentanaSaldoInicial
          cliente={cliente}
          actual={deudaLibreta}
          alCerrar={cerrar}
        />
      )}
      {ventana === 'codigo' && (
        <VentanaCodigo cliente={cliente} alCerrar={cerrar} />
      )}
      {ventana === 'whatsapp' && (
        <VentanaAvisoDeuda cliente={cliente} alCerrar={cerrar} />
      )}
      {ventana === 'cobrar' && (
        <Modal titulo={`Cobrar a ${cliente.nombre}`} alCerrar={cerrar}>
          <FormularioCobro
            cliente={cliente}
            alCobrar={cerrar}
            alCancelar={cerrar}
          />
        </Modal>
      )}
      {ventana === 'baja' && (
        <Confirmar
          titulo={`¿Dar de baja a ${cliente.nombre}?`}
          textoConfirmar="Dar de baja"
          cargando={cambiarEstado.isPending}
          error={cambiarEstado.isError ? cambiarEstado.error : undefined}
          alConfirmar={() => cambiarEstado.mutate()}
          alCerrar={cerrar}
        >
          <p>
            Deja de aparecer en la lista y no se le puede vender. Su historial
            se guarda{debe ? ' y se le puede seguir cobrando lo que debe' : ''}.
            Lo podés reactivar cuando quieras.
          </p>
        </Confirmar>
      )}
      {ventana === 'desvincular' && (
        <Confirmar
          titulo={`¿Desvincular la cuenta de ${cliente.nombre}?`}
          textoConfirmar="Desvincular"
          cargando={desvincular.isPending}
          error={desvincular.isError ? desvincular.error : undefined}
          alConfirmar={() => desvincular.mutate()}
          alCerrar={cerrar}
        >
          <p>
            Esa cuenta deja de ver en su celular las compras y la deuda de esta
            ficha. La ficha queda igual: con su deuda y sus compras.
          </p>
          <p>
            Sirve si la cuenta se unió a la ficha equivocada. Después le podés
            dar un código para unirla de nuevo.
          </p>
        </Confirmar>
      )}
    </article>
  );
}
