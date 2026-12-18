import { useState, type FormEvent } from 'react';
import { useMutation } from '@tanstack/react-query';
import {
  ArrowLeft,
  ChevronRight,
  KeyRound,
  Link2,
  PencilLine,
  Search,
  UserPlus,
} from 'lucide-react';
import { api } from '../../api/api';
import { ErrorApi } from '../../api/cliente-http';
import type { Cliente } from '../../api/tipos';
import { Avatar } from '../../componentes/Avatar';
import { useAvisos } from '../../componentes/Avisos';
import { Boton } from '../../componentes/Boton';
import { Campo } from '../../componentes/Campo';
import { MensajeError } from '../../componentes/MensajeError';
import { Modal } from '../../componentes/Modal';
import { SelectorCliente } from '../../componentes/SelectorCliente';
import { useComercio } from '../../sesion/comercio-actual';
import { leerImporte, primerNombre } from '../../utiles/formato';
import { useRefrescar } from '../../utiles/useRefrescar';
import { FormularioCliente } from './FormularioCliente';
import formularios from '../../componentes/Formulario.module.css';
import estilos from './AgregarCliente.module.css';

/**
 * "Agregar cliente": primero se elige cómo. Con el código de su cuenta (si
 * ya usa la app, no hace falta llenar nada) o completando sus datos (el
 * formulario de siempre, para quien no usa la app).
 */
export function AgregarCliente({
  alCerrar,
  alAgregar,
}: {
  alCerrar: () => void;
  alAgregar: (cliente: Cliente) => void;
}) {
  const [forma, setForma] = useState<'elegir' | 'codigo' | 'datos'>('elegir');

  if (forma === 'datos') {
    return <FormularioCliente alCerrar={alCerrar} alGuardar={alAgregar} />;
  }
  if (forma === 'codigo') {
    return (
      <ConCodigo
        alCerrar={alCerrar}
        alAgregar={alAgregar}
        alVolver={() => setForma('elegir')}
      />
    );
  }
  return (
    <Modal titulo="Agregar cliente" alCerrar={alCerrar}>
      <p className={formularios.texto}>¿Cómo lo querés agregar?</p>
      <div className={estilos.formas}>
        <button
          type="button"
          className={estilos.forma}
          onClick={() => setForma('codigo')}
        >
          <span className={estilos.iconoForma} aria-hidden>
            <KeyRound size={24} />
          </span>
          <span className={estilos.textoForma}>
            <strong>Con el código de su cuenta</strong>
            <small>
              Si ya usa la app: te pasa su código y se agrega con sus datos.
            </small>
          </span>
          <ChevronRight size={20} aria-hidden className={estilos.flecha} />
        </button>
        <button
          type="button"
          className={estilos.forma}
          onClick={() => setForma('datos')}
        >
          <span className={estilos.iconoForma} aria-hidden>
            <PencilLine size={24} />
          </span>
          <span className={estilos.textoForma}>
            <strong>Completar sus datos</strong>
            <small>
              Si no usa la app: anotás su nombre, teléfono y dirección.
            </small>
          </span>
          <ChevronRight size={20} aria-hidden className={estilos.flecha} />
        </button>
      </div>
    </Modal>
  );
}

/**
 * Con el código de su cuenta: se busca de quién es, se confirma y se
 * agrega. Si ya lo tenían anotado, se une a esa ficha (conserva lo que
 * debe y sus compras); si es nuevo, el dueño puede cargar la deuda de la
 * libreta.
 */
function ConCodigo({
  alCerrar,
  alAgregar,
  alVolver,
}: {
  alCerrar: () => void;
  alAgregar: (cliente: Cliente) => void;
  alVolver: () => void;
}) {
  const { comercio, esDueno, usa } = useComercio();
  const avisar = useAvisos();
  const refrescar = useRefrescar();
  const [codigo, setCodigo] = useState('');
  // De quién es el código (después de buscarlo).
  const [cuenta, setCuenta] = useState<{
    codigo: string;
    nombre: string;
  } | null>(null);
  const [yaAnotado, setYaAnotado] = useState(false);
  const [ficha, setFicha] = useState<Cliente | null>(null);
  const [deudaLibreta, setDeudaLibreta] = useState('');
  const [errorFicha, setErrorFicha] = useState<string | null>(null);
  const [errorDeuda, setErrorDeuda] = useState<string | null>(null);

  const buscar = useMutation({
    mutationFn: () => api.clientes.consultarCodigo(comercio.id, codigo),
    onSuccess: ({ nombre }) => setCuenta({ codigo, nombre }),
  });

  const agregar = useMutation({
    mutationFn: (saldoInicial?: string) =>
      api.clientes.agregarConCodigo(comercio.id, {
        codigo: cuenta!.codigo,
        clienteId: yaAnotado ? ficha!.id : undefined,
        saldoInicial,
      }),
    onSuccess: (agregado) => {
      avisar(
        yaAnotado
          ? `Listo: la cuenta de ${cuenta!.nombre} quedó unida a la ficha de ${agregado.nombre}.`
          : `${agregado.nombre} se agregó a tus clientes.`,
      );
      refrescar('clientes', 'cuenta', 'resumen');
      alAgregar(agregado);
      alCerrar();
    },
  });

  const enviarCodigo = (evento: FormEvent) => {
    evento.preventDefault();
    buscar.mutate();
  };

  const confirmar = (evento: FormEvent) => {
    evento.preventDefault();
    if (yaAnotado && !ficha) {
      return setErrorFicha('Elegí la ficha donde lo tenías anotado.');
    }
    let saldoInicial: string | undefined;
    if (!yaAnotado && deudaLibreta.trim()) {
      const leido = leerImporte(deudaLibreta);
      if (!leido) {
        return setErrorDeuda(
          'Escribí un importe válido, o dejalo vacío si no debe nada.',
        );
      }
      saldoInicial = leido;
    }
    agregar.mutate(saldoInicial);
  };

  // ----- Paso 1: el código -----
  if (!cuenta) {
    const porCampo =
      buscar.error instanceof ErrorApi ? buscar.error.porCampo : {};
    const hayErrorGeneral =
      buscar.isError && Object.keys(porCampo).length === 0;
    return (
      <Modal titulo="Agregar con su código" alCerrar={alCerrar}>
        <form
          className={formularios.formulario}
          onSubmit={enviarCodigo}
          noValidate
        >
          <Campo
            etiqueta="Código del cliente"
            placeholder="Ej.: K7M2-QX9P"
            autoComplete="off"
            autoCapitalize="characters"
            spellCheck={false}
            maxLength={12}
            value={codigo}
            onChange={(e) => {
              setCodigo(e.target.value);
              buscar.reset();
            }}
            error={porCampo.codigo}
            ayuda="El cliente lo encuentra en la app, en «Mis compras». Sirve una sola vez y vence a las 24 horas."
            autoFocus
          />
          {hayErrorGeneral && <MensajeError error={buscar.error} />}
          <div className={formularios.botones}>
            <Boton variante="fantasma" icono={ArrowLeft} onClick={alVolver}>
              Volver
            </Boton>
            <Boton
              type="submit"
              icono={Search}
              cargando={buscar.isPending}
              disabled={!codigo.trim()}
            >
              Buscar
            </Boton>
          </div>
        </form>
      </Modal>
    );
  }

  // ----- Paso 2: confirmar y decir si ya lo tenían anotado -----
  const porCampo =
    agregar.error instanceof ErrorApi ? agregar.error.porCampo : {};
  // Un error del código (por ejemplo, se venció mientras tanto) se muestra
  // arriba de los botones, como los demás.
  const errorGeneral =
    agregar.isError && !porCampo.saldoInicial
      ? (porCampo.codigo ?? agregar.error)
      : null;
  const nombre = primerNombre(cuenta.nombre);

  return (
    <Modal titulo="Agregar con su código" alCerrar={alCerrar}>
      <form className={formularios.formulario} onSubmit={confirmar} noValidate>
        <div className={estilos.encontrado}>
          <Avatar nombre={cuenta.nombre} tamano={48} />
          <div className={estilos.datosEncontrado}>
            <strong>{cuenta.nombre}</strong>
            <small>Tiene cuenta en la app</small>
          </div>
          <button
            type="button"
            className={estilos.enlace}
            onClick={() => {
              setCuenta(null);
              agregar.reset();
            }}
          >
            Cambiar código
          </button>
        </div>

        <fieldset className={estilos.pregunta}>
          <legend>¿Ya lo tenías anotado en la app?</legend>
          <label className={estilos.opcion}>
            <input
              type="radio"
              name="ya-anotado"
              checked={!yaAnotado}
              onChange={() => {
                setYaAnotado(false);
                agregar.reset();
              }}
            />
            <span>
              <strong>No, es nuevo</strong>
              <small>Se crea su ficha con su nombre.</small>
            </span>
          </label>
          <label className={estilos.opcion}>
            <input
              type="radio"
              name="ya-anotado"
              checked={yaAnotado}
              onChange={() => {
                setYaAnotado(true);
                agregar.reset();
              }}
            />
            <span>
              <strong>Sí, ya tenía su ficha</strong>
              <small>
                Se une a esa ficha: conserva lo que debe y sus compras.
              </small>
            </span>
          </label>
        </fieldset>

        {yaAnotado ? (
          <div className={estilos.elegirFicha}>
            <span className={estilos.etiqueta}>Su ficha</span>
            <SelectorCliente
              cliente={ficha}
              onElegir={(elegida) => {
                setFicha(elegida);
                setErrorFicha(null);
              }}
              placeholder="Buscar su ficha por nombre…"
              incluirInactivos
              soloSinCuenta
            />
            {errorFicha && (
              <p className={estilos.error} role="alert">
                {errorFicha}
              </p>
            )}
          </div>
        ) : (
          esDueno &&
          usa('usaFiado') && (
            <Campo
              etiqueta="Deuda que ya tenía en la libreta (opcional)"
              placeholder="Ej.: 12.500"
              inputMode="decimal"
              autoComplete="off"
              value={deudaLibreta}
              onChange={(e) => {
                setDeudaLibreta(e.target.value);
                setErrorDeuda(null);
              }}
              error={errorDeuda ?? porCampo.saldoInicial}
              ayuda="Lo que te debía antes de usar la app. Dejalo vacío si no debe nada."
            />
          )
        )}

        {errorGeneral && <MensajeError error={errorGeneral} />}
        <div className={formularios.botones}>
          <Boton variante="fantasma" onClick={alCerrar}>
            Cancelar
          </Boton>
          <Boton
            type="submit"
            icono={yaAnotado ? Link2 : UserPlus}
            cargando={agregar.isPending}
          >
            {yaAnotado ? 'Unir a su ficha' : `Agregar a ${nombre}`}
          </Boton>
        </div>
      </form>
    </Modal>
  );
}
