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

## Comandos útiles

| Comando         | Para qué sirve                                |
|-----------------|-----------------------------------------------|
| `npm run dev`   | Servidor de desarrollo (se actualiza al guardar) |
| `npm run build` | Revisa los tipos y genera la versión final en `dist/` |
| `npm test`      | Pruebas (importes y fechas, carrito, filtro de clientes, libreta, crédito) |
| `npm run lint`  | Revisa el código                              |

## Cómo está organizado

```
src/
  api/          La "fachada" de la API (patrón Facade): api.ts
  sesion/       Sesión, comercio actual y rutas protegidas
  diseno/       Menú lateral y encabezado
  componentes/  Botones, campos, avisos, ...
  paginas/      Una carpeta por pantalla
  estilos/      Colores, letras y estilos generales (tokens.css)
  utiles/       Formato de importes y fechas
```
