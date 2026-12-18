# Gestión Quiosco — Backend

API de Gestión Quiosco: ventas (también por peso), clientes, cuentas corrientes, stock, compras a proveedores, números del inventario (con su planilla de Excel) y pedidos de los clientes para pequeños comercios.

**Tecnologías:** NestJS 12 · Prisma 7 · MySQL 9 · TypeScript · Zod

## Requisitos

- Node.js 22 o superior
- MySQL 8 o superior

## Puesta en marcha

1. **Instalar dependencias**

   ```bash
   npm install
   ```

2. **Configurar el entorno:** copiar `.env.example` como `.env` y completar la contraseña de la base de datos y el secreto `JWT_SECRET`.

3. **Crear la base de datos y su usuario:** ejecutar `database/crear-base.example.sql` con un usuario administrador (por ejemplo, desde MySQL Workbench), reemplazando `CAMBIAR_CONTRASENA` por la misma contraseña que figura en `.env`.

4. **Crear las tablas y cargar los datos de prueba**

   ```bash
   npm run db:migrar
   npm run db:seed
   npm run db:demo
   ```

5. **Iniciar el servidor**

   ```bash
   npm run start:dev
   ```

   - API: <http://localhost:3000/api>
   - Documentación interactiva (Swagger): <http://localhost:3000/api/docs>

## Usuarios de prueba

| Rol      | Email                   | Contraseña  |
|----------|-------------------------|-------------|
| Dueño    | `dueno@quiosco.test`    | `Demo1234!` |
| Empleado | `empleado@quiosco.test` | `Demo1234!` |
| Cliente  | `cliente@quiosco.test`  | `Demo1234!` (con `npm run db:demo`) |

## Comandos útiles

| Comando              | Para qué sirve                                          |
|----------------------|---------------------------------------------------------|
| `npm run start:dev`  | Servidor en modo desarrollo (se reinicia al guardar)    |
| `npm run build`      | Compila el proyecto                                     |
| `npm test`           | Pruebas unitarias                                       |
| `npm run test:e2e`   | Pruebas de punta a punta (usan la base `gestion_quiosco_test`, que vacían y recargan en cada corrida) |
| `npm run lint`       | Revisa el código                                        |
| `npm run db:migrar`  | Aplica cambios del modelo de datos a la base            |
| `npm run db:seed`    | Carga los datos de prueba                               |
| `npm run db:demo`    | Suma datos de demostración (historia de ventas y una cuenta de cliente) |
| `npm run db:reset`   | Borra la base, la vuelve a crear y recarga los datos    |
| `npm run db:studio`  | Abre Prisma Studio para ver los datos en el navegador   |
