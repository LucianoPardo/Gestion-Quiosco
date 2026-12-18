/** Los datos del primer paso al crear la cuenta de un comercio. */
export interface DatosRegistro {
  nombre: string;
  email: string;
  password: string;
  nombreComercio: string;
}

/**
 * Lo que falta o está mal en los datos, campo por campo, antes de pasar a
 * las preguntas (así no se entera recién al final). La API igual vuelve a
 * controlar todo.
 */
export function erroresDeDatos(
  datos: DatosRegistro,
): Partial<Record<keyof DatosRegistro, string>> {
  const errores: Partial<Record<keyof DatosRegistro, string>> = {};
  if (datos.nombre.trim().length < 2) errores.nombre = 'Escribí tu nombre.';
  if (datos.nombreComercio.trim().length < 2) {
    errores.nombreComercio = 'Escribí el nombre de tu comercio.';
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(datos.email.trim())) {
    errores.email = 'Ingresá un email válido';
  }
  if (datos.password.length < 8) {
    errores.password = 'La contraseña debe tener al menos 8 caracteres';
  }
  return errores;
}
