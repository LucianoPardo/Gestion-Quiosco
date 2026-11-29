# Gestión Quiosco

Aplicación web que reemplaza la **libreta de fiado** de los quioscos y almacenes
de barrio. Sirve para anotar las ventas al contado y fiadas, llevar la cuenta de
cada cliente, registrar los pagos y decidir a quién se le fía y hasta cuánto.

Proyecto académico individual. Primera versión (MVP).

## Qué se puede hacer

La app tiene tres tipos de usuario:

- **Dueño del comercio.** Registra ventas (al contado o fiadas), cobra, carga
  clientes y productos, y ve el historial. Es el único que decide a quién se le
  fía: con un límite de deuda, con una fecha para pagar o con las dos cosas.
  Puede anular o corregir ventas y pagos. Agrega empleados y elige qué puede
  hacer cada uno.
- **Empleado.** Hace lo que el dueño le habilite: vender, cobrar, anular,
  manejar productos o manejar clientes.
- **Cliente.** Desde su celular ve, en cada comercio donde compra, lo que
  compró, lo que pagó y cuánto debe.

Una misma persona usa **una sola cuenta** para todo: puede ser dueña de un
comercio, empleada en otro y clienta en varios. Para que un comercio la agregue
(como cliente o como empleada), muestra el código que encuentra en "Mis
compras", sin que nadie tenga que llenar sus datos ni conocer su contraseña.

Otros detalles:

- Al registrar una venta, primero se elige a quién: consumidor final, un cliente
  anotado o uno nuevo, que se agrega ahí mismo.
- Cada comercio numera sus ventas y sus pagos desde el #1, como un talonario.
- Si el dueño le crea la cuenta a un empleado, el empleado elige su propia
  contraseña la primera vez que entra.

Funciona en la compu, en la tablet y en el celular.

## Reglas de negocio

1. Cada comercio administra sus propios datos.
2. Un cliente puede estar en varios comercios.
3. Un comercio no puede ver los datos de otro.
4. Solo el dueño autoriza o cambia las condiciones de crédito (límite por monto
   o por fecha).
5. Un cliente sin crédito autorizado solo compra al contado.
6. Cada venta conserva el precio del momento en que se hizo.
7. Los pagos pueden ser parciales o totales, y se descuentan de la deuda total.
8. Nunca se borra una venta ni un pago: se anula o se corrige, y queda el
   historial.
9. Toda operación registra quién la hizo y cuándo.
10. Los empleados tienen permisos limitados.

## Tecnologías

| Parte    | Tecnologías |
|----------|-------------|
| Backend  | NestJS 12, Prisma 7, MySQL, TypeScript, Zod (validación), Swagger (documentación de la API) |
| Frontend | React 19, Vite 8, React Router 8, TanStack Query 5, CSS Modules, íconos lucide-react |
| Pruebas  | Vitest (en las dos partes) |

## Cómo está organizado

```
gestion-quiosco/
  backend/        La API: reglas de negocio, permisos y base de datos
  frontend/       La interfaz web que usan el dueño, los empleados y los clientes
  compartir.mjs   Comparte la app con un link público (ver "Compartir para que
                  otros la prueben")
```

Cada carpeta tiene su propio README con más detalle:
[backend/README.md](backend/README.md) y [frontend/README.md](frontend/README.md).

## Cómo levantarlo desde cero

### Requisitos

- **Node.js 22** o superior.
- **MySQL 8** o superior (se desarrolló con MySQL 9.7).

### 1. Crear la base de datos

Abrir [backend/database/crear-base.example.sql](backend/database/crear-base.example.sql)
en MySQL Workbench (o cualquier cliente de MySQL) y ejecutarlo con el usuario
administrador (`root`). Antes, reemplazar `CAMBIAR_CONTRASENA` por una
contraseña a elección.

El script crea tres bases (la del sistema, una auxiliar que usa Prisma y otra
para las pruebas) y el usuario `quiosco_app`, que solo tiene permisos sobre esas
tres bases.

### 2. Levantar el backend

En una terminal:

```bash
cd backend
npm install
```

Copiar `backend/.env.example` como `backend/.env` y completar:

- la contraseña de `quiosco_app` (la misma del paso 1) en `DATABASE_URL` y en
  `SHADOW_DATABASE_URL`;
- `JWT_SECRET`, el secreto con el que se firman las sesiones. Se genera uno con:

  ```bash
  node -e "console.log(require('crypto').randomBytes(48).toString('base64url'))"
  ```

Después crear las tablas, cargar los datos de ejemplo y arrancar:

```bash
npm run db:migrar
npm run db:seed
npm run db:demo
npm run start:dev
```

`db:seed` carga lo mínimo (lo que usan las pruebas). `db:demo` suma datos para
mostrar la app con vida: más productos, clientes con tres semanas de compras,
fiados y pagos, y una cuenta de cliente lista para usar.

La API queda en <http://localhost:3000/api>, y su documentación interactiva
(Swagger) en <http://localhost:3000/api/docs>.

### 3. Levantar el frontend

En **otra** terminal (el backend tiene que seguir andando):

```bash
cd frontend
npm install
npm run dev
```

Abrir <http://localhost:5173>.

## Usuarios de prueba

Los datos de ejemplo traen el comercio "Almacén La Esquina", con productos y
clientes que muestran los distintos casos de crédito:

| Rol      | Email                   | Contraseña  |
|----------|-------------------------|-------------|
| Dueño    | `dueno@quiosco.test`    | `Demo1234!` |
| Empleado | `empleado@quiosco.test` | `Demo1234!` |
| Cliente  | `cliente@quiosco.test`  | `Demo1234!` |

La cuenta de cliente (Ramiro Sosa, cliente del comercio) se crea con
`npm run db:demo`.

**Para probar desde cero cómo un comercio agrega a un cliente:**

1. En la pantalla de bienvenida, tocar **Crear cuenta** → **Soy cliente de un
   comercio** y completar los datos. Al terminar, la app muestra un código.
2. En una ventana de incógnito (o en otro navegador), entrar como el dueño, ir
   a **Clientes** → **Agregar cliente** → **Con el código de su cuenta** y
   escribir ese código.
3. En pocos segundos, el cliente ve el comercio en **Mis compras**. Todo lo que
   se le venda o se le cobre aparece ahí.

## Compartir para que otros la prueben

Para que alguien la pruebe desde su celular o su compu, sin instalar nada,
se le puede pasar un link público. La app sigue corriendo en esta compu, y un
túnel gratis de Cloudflare lleva el link hasta acá. No hace falta cuenta ni
dominio, ni tocar el router.

1. Instalar una sola vez el programa `cloudflared`. Se baja gratis de
   [sus versiones en GitHub](https://github.com/cloudflare/cloudflared/releases)
   (en Windows, `cloudflared-windows-amd64.exe`, renombrado a `cloudflared.exe`
   y puesto en una carpeta que esté en el PATH).
2. En la carpeta del proyecto:

   ```bash
   node compartir.mjs
   ```

   Arma la versión final del front, levanta el backend si no estaba andando,
   abre el túnel y muestra el link para compartir.
3. Mandar ese link. Funciona mientras esta compu esté prendida (sin
   suspenderse) y esa ventana abierta.
4. Para cortar: **Ctrl+C**. El link deja de funcionar, y la próxima vez va a
   ser otro.

Lo que hagan quienes prueben (cuentas, ventas, pagos) queda guardado en la
base de esta compu. Conviene que usen una contraseña inventada. Ojo: a través
del túnel, todos llegan desde la misma dirección, así que comparten el límite
de 10 intentos de inicio de sesión por minuto. Si varios se equivocan la
contraseña en el mismo minuto, la app puede decir "demasiados intentos": hay
que esperar un minuto.

## Pruebas

| Dónde      | Comando            | Qué prueba |
|------------|--------------------|------------|
| `backend`  | `npm test`         | Reglas sueltas: crédito, tipos de venta, permisos, formato de las fotos… |
| `backend`  | `npm run test:e2e` | La API completa, como la usa el front, contra la base `gestion_quiosco_test` (la vacía y la recarga en cada corrida; tarda unos 5 minutos) |
| `frontend` | `npm test`         | Cálculos de la interfaz: importes y fechas, carrito, libreta, recorte de la foto, mensajes de error… |

En las dos carpetas, `npm run lint` revisa el código y `npm run build` arma la
versión final.

## Patrones de diseño

| Patrón | Tipo | Dónde | Para qué |
|--------|------|-------|----------|
| Singleton | Creacional | [backend/src/prisma/prisma.service.ts](backend/src/prisma/prisma.service.ts) | Una sola conexión a la base, compartida por toda la API (Nest crea una única instancia y se la pasa a quien la necesite). |
| Adapter | Estructural | [backend/src/prisma/adaptador-mysql.ts](backend/src/prisma/adaptador-mysql.ts) y [backend/src/comun/permisos.ts](backend/src/comun/permisos.ts) | Traducir entre dos formas distintas de lo mismo: la dirección de la base al formato del conector de MySQL, y las columnas de permisos de la tabla a los permisos que usa la API. |
| Facade | Estructural | [frontend/src/api/api.ts](frontend/src/api/api.ts) | Todas las llamadas a la API en un solo lugar: las pantallas piden "los clientes" o "registrar una venta" sin saber direcciones ni detalles de la conexión. |
| Strategy | De comportamiento | [backend/src/ventas/tipos-venta/](backend/src/ventas/tipos-venta/) | Cada tipo de venta (al contado o fiada) tiene sus propias reglas para registrarse y para anularse. El servicio de ventas usa la que corresponde sin llenarse de "si es fiado…". |
| Carga diferida (Lazy Load) | De rendimiento | [frontend/src/App.tsx](frontend/src/App.tsx) | Cada pantalla se baja recién la primera vez que alguien entra a ella, en lugar de bajar toda la app junta al abrirla. |

## Fuera de esta versión

Stock e inventario, proveedores, facturación electrónica, integración con
bancos o billeteras virtuales, informes contables, grupos familiares y
notificaciones automáticas.
