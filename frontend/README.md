# Gestión Quiosco — Frontend

Interfaz web de Gestión Quiosco, hecha con React + Vite + TypeScript.

## Cómo levantarlo

1. Levantar el backend (ver `../backend/README.md`). Tiene que estar en
   `http://localhost:3000`.
2. En esta carpeta:

   ```bash
   npm install
   npm run dev
   ```

3. Abrir `http://localhost:5173`.

Vite le pasa al backend todo lo que empieza con `/api`, así que no hace falta
configurar nada más.

## Usuarios de prueba

| Rol      | Email                   | Contraseña  |
|----------|-------------------------|-------------|
| Dueño    | `dueno@quiosco.test`    | `Demo1234!` |
| Empleado | `empleado@quiosco.test` | `Demo1234!` |
| Cliente  | `cliente@quiosco.test`  | `Demo1234!` (con `npm run db:demo`) |

## Comandos útiles

| Comando         | Para qué sirve                                |
|-----------------|-----------------------------------------------|
| `npm run dev`   | Servidor de desarrollo (se actualiza al guardar) |
| `npm run build` | Revisa los tipos y genera la versión final en `dist/` |
| `npm run preview` | Sirve la versión final (`dist/`) en `http://localhost:4173` |
| `npm test`      | Pruebas (importes y fechas, carrito, clientes, libreta, crédito, stock, compras, pedidos, venta por peso, recorte de la foto, mensajes de error) |
| `npm run lint`  | Revisa el código                              |

## Cómo está organizado

```
src/
  App.tsx       Las pantallas y quién entra a cada una (cada pantalla se
                baja recién cuando se abre: carga diferida)
  api/          La "fachada" de la API (patrón Facade): api.ts
  sesion/       Sesión, comercio actual y rutas protegidas
  diseno/       Menú lateral, encabezado y lo que envuelve a todas las
                pantallas (barrita de carga, aviso si una no se pudo abrir)
  componentes/  Botones, campos, avisos, ...
  paginas/      Una carpeta por pantalla
  estilos/      Colores, letras y estilos generales (tokens.css)
  utiles/       Formato de importes y fechas, ganancia, peso, stock, compras y números del inventario
```
