import { createBrowserRouter, RouterProvider } from 'react-router';
import { History, Package, Settings, Users, Wallet } from 'lucide-react';
import { LayoutPanel } from './diseno/LayoutPanel';
import { Bienvenida } from './paginas/acceso/Bienvenida';
import { CrearCuenta } from './paginas/acceso/CrearCuenta';
import { IniciarSesion } from './paginas/acceso/IniciarSesion';
import { Dashboard } from './paginas/dashboard/Dashboard';
import { MiCuentaProvisoria } from './paginas/MiCuentaProvisoria';
import { NoEncontrada } from './paginas/NoEncontrada';
import { Proximamente } from './paginas/Proximamente';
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
 * - /mi-cuenta: clientes.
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
                path: 'clientes',
                element: (
                  <Proximamente
                    titulo="Clientes"
                    bajada="Gestioná la información de tus clientes"
                    icono={Users}
                  />
                ),
              },
              {
                path: 'productos',
                element: (
                  <Proximamente
                    titulo="Productos"
                    bajada="Tu lista de precios"
                    icono={Package}
                  />
                ),
              },
              {
                path: 'pagos',
                element: (
                  <Proximamente
                    titulo="Pagos y cuentas"
                    bajada="Cobrá y revisá lo que deben tus clientes"
                    icono={Wallet}
                  />
                ),
              },
              {
                path: 'historial',
                element: (
                  <Proximamente
                    titulo="Historial"
                    bajada="Buscá ventas y pagos anteriores"
                    icono={History}
                  />
                ),
              },
              {
                element: <SoloDueno />,
                children: [
                  {
                    path: 'configuracion',
                    element: (
                      <Proximamente
                        titulo="Configuración"
                        bajada="Tu comercio y tus empleados"
                        icono={Settings}
                      />
                    ),
                  },
                ],
              },
            ],
          },
        ],
      },
      { path: '/mi-cuenta', element: <MiCuentaProvisoria /> },
    ],
  },
  { path: '*', element: <NoEncontrada /> },
]);

export function App() {
  return <RouterProvider router={rutas} />;
}
