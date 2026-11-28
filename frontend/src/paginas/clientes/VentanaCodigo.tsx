import { useMutation } from '@tanstack/react-query';
import { Copy, KeyRound } from 'lucide-react';
import { api } from '../../api/api';
import type { Cliente } from '../../api/tipos';
import { useAvisos } from '../../componentes/Avisos';
import { Boton } from '../../componentes/Boton';
import { MensajeError } from '../../componentes/MensajeError';
import { Modal } from '../../componentes/Modal';
import { useComercio } from '../../sesion/comercio-actual';
import formularios from '../../componentes/Formulario.module.css';
import estilos from './Clientes.module.css';

/**
 * El código que el cliente carga en su panel ("Mis compras → Cargar un
 * código que me dieron") para ver sus compras y su saldo. Sirve una sola
 * vez; generar otro anula el anterior.
 */
export function VentanaCodigo({
  cliente,
  alCerrar,
}: {
  cliente: Cliente;
  alCerrar: () => void;
}) {
  const { comercio } = useComercio();
  const avisar = useAvisos();
  const generar = useMutation({
    mutationFn: () => api.clientes.generarCodigo(comercio.id, cliente.id),
  });
  const codigo = generar.data?.codigo;

  const copiar = async () => {
    if (!codigo) return;
    try {
      await navigator.clipboard.writeText(codigo);
      avisar('Código copiado.', 'info');
    } catch {
      avisar('No se pudo copiar: anotalo a mano.', 'info');
    }
  };

  return (
    <Modal titulo="Código para su panel" alCerrar={alCerrar}>
      {codigo ? (
        <>
          <p className={estilos.codigo} aria-label={`Código ${codigo}`}>
            {codigo}
          </p>
          <ol className={estilos.pasos}>
            <li>
              {cliente.nombre} entra a la app y crea su cuenta (“Soy cliente de
              un comercio”), o inicia sesión si ya tiene una.
            </li>
            <li>
              En “Mis compras” toca{' '}
              <strong>Cargar un código que me dieron</strong> y escribe este
              código.
            </li>
          </ol>
          <p className={formularios.ayuda}>
            Sirve una sola vez. Si generás otro, este deja de servir.
          </p>
          <div className={formularios.botones}>
            <Boton variante="secundario" icono={Copy} onClick={copiar}>
              Copiar
            </Boton>
            <Boton onClick={alCerrar}>Listo</Boton>
          </div>
        </>
      ) : (
        <>
          <p className={formularios.ayuda}>
            Con este código, {cliente.nombre} puede ver desde su celular lo que
            compró, lo que pagó y cuánto debe. No ve las notas internas ni quién
            lo atendió.
          </p>
          <p className={formularios.ayuda}>
            Si ya le diste un código y no lo usó, generar uno nuevo anula el
            anterior.
          </p>
          {generar.isError && <MensajeError error={generar.error} />}
          <div className={formularios.botones}>
            <Boton variante="fantasma" onClick={alCerrar}>
              Cancelar
            </Boton>
            <Boton
              icono={KeyRound}
              cargando={generar.isPending}
              onClick={() => generar.mutate()}
            >
              Generar código
            </Boton>
          </div>
        </>
      )}
    </Modal>
  );
}
