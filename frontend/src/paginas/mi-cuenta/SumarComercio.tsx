import { useState, type FormEvent } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Plus } from 'lucide-react';
import { api } from '../../api/api';
import { ErrorApi, mensajeDeError } from '../../api/cliente-http';
import { Boton } from '../../componentes/Boton';
import { Campo } from '../../componentes/Campo';
import { useAvisos } from '../../componentes/Avisos';
import { CLAVE_PERFIL } from '../../sesion/consultas';
import estilos from './MiCuenta.module.css';

interface PropsSumarComercio {
  /** Se llama después de sumar el comercio. */
  alSumar?: () => void;
  /** Si viene, se muestra un botón "Cancelar". */
  alCancelar?: () => void;
}

/**
 * Formulario para agregar un comercio con el código que te dieron ahí. El
 * código sirve una sola vez; se acepta con o sin guion y en minúsculas.
 */
export function SumarComercio({ alSumar, alCancelar }: PropsSumarComercio) {
  const [codigo, setCodigo] = useState('');
  const consultas = useQueryClient();
  const avisar = useAvisos();

  const sumar = useMutation({
    mutationFn: () => api.miCuenta.vincular(codigo),
    onSuccess: async ({ comercio }) => {
      // El perfil y "Mis compras" traen la lista de comercios: se vuelven
      // a pedir.
      await Promise.all([
        consultas.invalidateQueries({ queryKey: CLAVE_PERFIL }),
        consultas.invalidateQueries({ queryKey: ['miCuenta'] }),
      ]);
      avisar(`¡Listo! Ya sos cliente de ${comercio.nombre}.`);
      setCodigo('');
      alSumar?.();
    },
  });

  const enviar = (evento: FormEvent) => {
    evento.preventDefault();
    sumar.mutate();
  };

  // Es un solo campo: cualquier error se muestra debajo de él.
  const error = sumar.isError
    ? ((sumar.error instanceof ErrorApi
        ? sumar.error.porCampo.codigo
        : undefined) ?? mensajeDeError(sumar.error))
    : undefined;

  return (
    <form className={estilos.formulario} onSubmit={enviar} noValidate>
      <Campo
        etiqueta="Código que te dieron"
        placeholder="Ej.: K7M2-QX9P"
        autoComplete="off"
        autoCapitalize="characters"
        spellCheck={false}
        maxLength={12}
        value={codigo}
        onChange={(e) => {
          setCodigo(e.target.value.toUpperCase());
          if (sumar.isError) sumar.reset();
        }}
        error={error}
        ayuda="Escribilo tal como te lo dieron, con o sin guion."
        required
      />
      <div className={estilos.botonesFormulario}>
        {alCancelar && (
          <Boton type="button" variante="fantasma" onClick={alCancelar}>
            Cancelar
          </Boton>
        )}
        <Boton
          type="submit"
          icono={Plus}
          cargando={sumar.isPending}
          disabled={!codigo.trim()}
        >
          Agregar comercio
        </Boton>
      </div>
    </form>
  );
}
