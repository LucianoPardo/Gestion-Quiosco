import { createBrowserRouter, RouterProvider } from 'react-router';
import { LayoutPanel } from './diseno/LayoutPanel';
import { Bienvenida } from './paginas/acceso/Bienvenida';
import { CrearCuenta } from './paginas/acceso/CrearCuenta';
import { IniciarSesion } from './paginas/acceso/IniciarSesion';
import { Clientes, SinClienteElegido } from './paginas/clientes/Clientes';
import { FichaCliente } from './paginas/clientes/FichaCliente';
import { Libreta } from './paginas/clientes/Libreta';
import { Configuracion } from './paginas/configuracion/Configuracion';
import { Dashboard } from './paginas/dashboard/Dashboard';
import { Historial } from './paginas/historial/Historial';
import { CuentaEnComercio } from './paginas/mi-cuenta/CuentaEnComercio';
import { LayoutCliente } from './paginas/mi-cuenta/LayoutCliente';
import { MisComercios } from './paginas/mi-cuenta/MisComercios';
import { NoEncontrada } from './paginas/NoEncontrada';
import { PagosYCuentas } from './paginas/pagos/PagosYCuentas';
import { Perfil } from './paginas/perfil/Perfil';
import { Productos } from './paginas/productos/Productos';
import { RegistrarVenta } from './paginas/vender/RegistrarVenta';
import {
  ConComercio,
  ConPermiso,
  ConSesion,
  SoloDueno,
  SoloSinSesion,
} from './sesion/rutas-protegidas';

/**
 * Las pantallas de la app y quién puede entrar a cada una:
 * - sin sesión: bienvenida, iniciar sesión y crear cuenta;
 * - /panel: dueños y empleados (cada sección según sus permisos);
 * - /mi-cuenta: clientes (y quien trabaja en un comercio y además compra
 *   en otro). "Mi perfil" está en los dos lados.
 */
const rutas = createBrowserRouter([
  {
    element: <SoloSinSesion />,
    children: [
      { path: '/', element: <Bienvenida /> },
      { path: '/ingresar', element: <IniciarSesion /> },
      { path: '/crear-cuenta', element: <CrearCuenta /> },
    ],
  },
  {
    element: <ConSesion />,
    children: [
      {
        element: <ConComercio />,
        children: [
          {
            path: '/panel',
            element: <LayoutPanel />,
            children: [
              { index: true, element: <Dashboard /> },
              {
                element: <ConPermiso permiso="vender" />,
                children: [{ path: 'vender', element: <RegistrarVenta /> }],
              },
              {
                // Lista + ficha del cliente elegido (ruta hija).
                path: 'clientes',
                element: <Clientes />,
                children: [
                  { index: true, element: <SinClienteElegido /> },
                  { path: ':clienteId', element: <FichaCliente /> },
                ],
              },
              { path: 'clientes/:clienteId/libreta', element: <Libreta /> },
              { path: 'productos', element: <Productos /> },
              { path: 'pagos', element: <PagosYCuentas /> },
              { path: 'historial', element: <Historial /> },
              { path: 'perfil', element: <Perfil /> },
              {
                element: <SoloDueno />,
                children: [
                  { path: 'configuracion', element: <Configuracion /> },
                ],
              },
            ],
          },
        ],
      },
      {
        path: '/mi-cuenta',
        element: <LayoutCliente />,
        children: [
          { index: true, element: <MisComercios /> },
          { path: 'comercios/:comercioId', element: <CuentaEnComercio /> },
          { path: 'perfil', element: <Perfil /> },
        ],
      },
    ],
  },
  { path: '*', element: <NoEncontrada /> },
]);

export function App() {
  return <RouterProvider router={rutas} />;
}
