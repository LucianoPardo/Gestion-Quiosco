import { z } from 'zod';
import { importePositivoSchema } from '../comun/dinero.js';
import {
  MENSAJE_SIN_CAMBIOS,
  textoOpcionalSchema,
  textoSchema,
  tieneAlgunCampo,
} from '../comun/esquemas.js';

export const crearClienteSchema = z.strictObject({
  nombre: textoSchema(2, 120).meta({ example: 'Marta Gómez' }),
  telefono: textoOpcionalSchema(30)
    .optional()
    .meta({ example: '11 5555-0101' }),
  notas: textoOpcionalSchema(500)
    .optional()
    .meta({ example: 'Vecina del 3°B' }),
  /**
   * Deuda que el cliente ya tenía anotada en la libreta. Solo el dueño
   * puede cargarla.
   */
  saldoInicial: importePositivoSchema.optional().meta({
    description:
      'Deuda que ya tenía anotada en la libreta. Solo el dueño puede cargarla.',
    example: '12500.00',
  }),
});
export type CrearCliente = z.infer<typeof crearClienteSchema>;

export const modificarClienteSchema = z
  .strictObject({
    nombre: textoSchema(2, 120).optional().meta({ example: 'Marta Gómez' }),
    telefono: textoOpcionalSchema(30)
      .optional()
      .meta({ example: '11 5555-0101' }),
    notas: textoOpcionalSchema(500)
      .optional()
      .meta({ example: 'Vecina del 3°B' }),
    /** false = dar de baja (no se borra ni pierde su historial). */
    activo: z.boolean().optional(),
  })
  .refine(tieneAlgunCampo, MENSAJE_SIN_CAMBIOS);
export type ModificarCliente = z.infer<typeof modificarClienteSchema>;

/** Lo que la API devuelve de un cliente. */
export interface ClienteRespuesta {
  id: number;
  nombre: string;
  telefono: string | null;
  notas: string | null;
  activo: boolean;
  /** true si el cliente vinculó su cuenta para ver su panel. */
  tieneCuenta: boolean;
  /** Lo que debe hoy, con dos decimales: "12400.00". */
  saldo: string;
  creadoEn: Date;
}
