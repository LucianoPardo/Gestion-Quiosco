import type { ComponentType } from 'react';
import { createBrowserRouter, RouterProvider } from 'react-router';
import { Cargando } from './componentes/Cargando';
import { ErrorDePantalla, Raiz } from './diseno/Raiz';
import { NoEncontrada } from './paginas/NoEncontrada';
import {
  ConComercio,
  ConFuncion,
  ConPermiso,
  ConSesion,
  SoloDueno,
  SoloSinSesion,
} from './sesion/rutas-protegidas';

/**
 * Carga diferida (lazy loading): el código de la pantalla se baja recién
 * la primera vez que alguien entra a ella, y no todo junto al abrir la
 * app. `nombre` es el componente que exporta el archivo (si no coincide,
 * TypeScript avisa).
 */
function pantalla<N extends string, M extends Record<N, ComponentType>>(
  nombre: N,
  importar: () => Promise<M>,
) {
  return { lazy: { Component: () => importar().then((m) => m[nombre]) } };
}

/**
 * Las pantallas de la app y quién puede entrar a cada una:
 * - sin sesión: bienvenida, iniciar sesión y crear cuenta;
 * - /panel: dueños y empleados (cada sección según sus permisos);
 * - /mi-cuenta: clientes (y quien trabaja en un comercio y además compra
 *   en otro). "Mi perfil" está en los dos lados.
 *
 * Las pantallas y los dos menús (el del comercio y el del cliente) se
 * bajan a medida que hacen falta: un cliente nunca baja las pantallas del
 * comercio. Las protecciones (ConSesion, ...) van incluidas desde el
 * principio: son chicas y se usan siempre.
 */
const rutas = createBrowserRouter([
  {
    element: <Raiz />,
    // Mientras baja la primera pantalla, al abrir la app.
    hydrateFallbackElement: <Cargando pantallaCompleta />,
    errorElement: <ErrorDePantalla />,
    children: [
      {
        element: <SoloSinSesion />,
        children: [
          {
            path: '/',
            ...pantalla(
              'Bienvenida',
              () => import('./paginas/acceso/Bienvenida'),
            ),
          },
          {
            path: '/ingresar',
            ...pantalla(
              'IniciarSesion',
              () => import('./paginas/acceso/IniciarSesion'),
            ),
          },
          {
            path: '/crear-cuenta',
            ...pantalla(
              'CrearCuenta',
              () => import('./paginas/acceso/CrearCuenta'),
            ),
          },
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
                ...pantalla(
                  'LayoutPanel',
                  () => import('./diseno/LayoutPanel'),
                ),
                children: [
                  {
                    index: true,
                    ...pantalla(
                      'Dashboard',
                      () => import('./paginas/dashboard/Dashboard'),
                    ),
                  },
                  {
                    element: <ConPermiso permiso="vender" />,
                    children: [
                      {
                        path: 'vender',
                        ...pantalla(
                          'RegistrarVenta',
                          () => import('./paginas/vender/RegistrarVenta'),
                        ),
                      },
                    ],
                  },
                  {
                    // Los pedidos se entregan vendiendo: el mismo permiso.
                    element: <ConPermiso permiso="vender" />,
                    children: [
                      {
                        path: 'pedidos',
                        ...pantalla(
                          'Pedidos',
                          () => import('./paginas/pedidos/Pedidos'),
                        ),
                      },
                    ],
                  },
                  {
                    // Sin fiado, los clientes hacen falta para los pedidos.
                    element: (
                      <ConFuncion alguna={['usaFiado', 'recibePedidos']} />
                    ),
                    children: [
                      {
                        // Lista + ficha del cliente elegido (ruta hija).
                        path: 'clientes',
                        ...pantalla(
                          'Clientes',
                          () => import('./paginas/clientes/Clientes'),
                        ),
                        children: [
                          {
                            index: true,
                            ...pantalla(
                              'SinClienteElegido',
                              () => import('./paginas/clientes/Clientes'),
                            ),
                          },
                          {
                            // El código al azar del cliente (ver Codigo en api/tipos.ts).
                            path: ':clienteRef',
                            ...pantalla(
                              'FichaCliente',
                              () => import('./paginas/clientes/FichaCliente'),
                            ),
                          },
                        ],
                      },
                    ],
                  },
                  {
                    element: <ConFuncion todas={['usaFiado']} />,
                    children: [
                      {
                        path: 'clientes/:clienteRef/libreta',
                        ...pantalla(
                          'Libreta',
                          () => import('./paginas/clientes/Libreta'),
                        ),
                      },
                      {
                        path: 'pagos',
                        ...pantalla(
                          'PagosYCuentas',
                          () => import('./paginas/pagos/PagosYCuentas'),
                        ),
                      },
                    ],
                  },
                  {
                    path: 'productos',
                    ...pantalla(
                      'Productos',
                      () => import('./paginas/productos/Productos'),
                    ),
                  },
                  {
                    // Compras, proveedores y números muestran costos: solo
                    // quien maneja los productos.
                    element: <ConPermiso permiso="gestionarProductos" />,
                    children: [
                      {
                        element: <ConFuncion todas={['usaStock']} />,
                        children: [
                          {
                            path: 'productos/compras',
                            ...pantalla(
                              'Compras',
                              () => import('./paginas/productos/Compras'),
                            ),
                          },
                          {
                            path: 'productos/compras/nueva',
                            ...pantalla(
                              'CargarCompra',
                              () => import('./paginas/productos/CargarCompra'),
                            ),
                          },
                          {
                            path: 'productos/proveedores',
                            ...pantalla(
                              'Proveedores',
                              () => import('./paginas/productos/Proveedores'),
                            ),
                          },
                        ],
                      },
                      {
                        // El valor de la mercadería sale del stock y del costo.
                        element: (
                          <ConFuncion todas={['usaStock', 'usaCosto']} />
                        ),
                        children: [
                          {
                            path: 'productos/numeros',
                            ...pantalla(
                              'NumerosInventario',
                              () =>
                                import('./paginas/productos/NumerosInventario'),
                            ),
                          },
                        ],
                      },
                    ],
                  },
                  {
                    path: 'historial',
                    ...pantalla(
                      'Historial',
                      () => import('./paginas/historial/Historial'),
                    ),
                  },
                  {
                    path: 'perfil',
                    ...pantalla(
                      'Perfil',
                      () => import('./paginas/perfil/Perfil'),
                    ),
                  },
                  {
                    element: <SoloDueno />,
                    children: [
                      {
                        path: 'configuracion',
                        ...pantalla(
                          'Configuracion',
                          () => import('./paginas/configuracion/Configuracion'),
                        ),
                      },
                    ],
                  },
                ],
              },
            ],
          },
          {
            path: '/mi-cuenta',
            ...pantalla(
              'LayoutCliente',
              () => import('./paginas/mi-cuenta/LayoutCliente'),
            ),
            children: [
              {
                index: true,
                ...pantalla(
                  'MisComercios',
                  () => import('./paginas/mi-cuenta/MisComercios'),
                ),
              },
              {
                path: 'comercios/:comercioRef',
                ...pantalla(
                  'CuentaEnComercio',
                  () => import('./paginas/mi-cuenta/CuentaEnComercio'),
                ),
              },
              {
                path: 'comercios/:comercioRef/pedir',
                ...pantalla(
                  'HacerPedido',
                  () => import('./paginas/mi-cuenta/HacerPedido'),
                ),
              },
              {
                path: 'perfil',
                ...pantalla('Perfil', () => import('./paginas/perfil/Perfil')),
              },
            ],
          },
        ],
      },
      { path: '*', element: <NoEncontrada /> },
    ],
  },
]);

export function App() {
  return <RouterProvider router={rutas} />;
}
