/**
 * Lo que la aplicación sabe del usuario que hizo el pedido. Se carga de
 * la base en CADA pedido (no se confía en datos guardados en el token),
 * así que desactivar a un usuario le corta el acceso de inmediato.
 */
export interface UsuarioAutenticado {
  id: number;
  nombre: string;
  email: string;
  /** Tiene que elegir su propia contraseña antes de seguir. */
  debeCambiarPassword: boolean;
}

// Le indica a @nestjs/authentication el tipo de usuario de esta app, para
// que @CurrentUser() y AuthenticationContext queden bien tipados.
declare module '@nestjs/authentication' {
  interface AuthenticationTypes {
    user: UsuarioAutenticado;
  }
}
