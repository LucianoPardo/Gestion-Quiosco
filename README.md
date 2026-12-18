# Gestión Quiosco

**Sistema web de gestión comercial para quioscos y almacenes de barrio**, pensado
para reemplazar la libreta de fiado y centralizar las operaciones del comercio:
ventas (también de lo que se pesa, como el pan o el fiambre), cuentas de
clientes con control de crédito (límite de deuda y fecha para pagar), pagos,
inventario, compras a proveedores y pedidos de los clientes para pasar a buscar.

Es un proyecto académico individual desarrollado de forma incremental. Comenzó
como un MVP para administrar ventas al contado y fiadas, y evolucionó hasta
incorporar notificaciones por WhatsApp, seguimiento de costos y ganancias,
control de stock, gestión de compras, reportes para el contador, pedidos de
los clientes y venta por peso. Como no todos los comercios necesitan todo,
cada uno elige qué funciones usar, y la app le muestra solo esas.

La aplicación contempla tres perfiles —dueño, empleado y cliente— y permite
que una misma persona utilice una cuenta en distintos comercios, manteniendo
los datos y movimientos de cada negocio aislados.

## Capturas

<p align="center">
  <img src="docs/capturas/inicio.png" width="900" alt="Inicio del panel del dueño: ventas de hoy con la ganancia, deuda pendiente, clientes con deuda, pagos recibidos, movimientos recientes y productos para reponer">
</p>

<table>
  <tr>
    <td align="center" width="33%">
      <img src="docs/capturas/vender.png" alt="Registrar una venta fiada: el cliente elegido, los productos del carrito y hasta cuánto se le puede fiar">
      <br><sub>Venta fiada con control de crédito</sub>
    </td>
    <td align="center" width="33%">
      <img src="docs/capturas/cliente.png" alt="Ficha de un cliente: saldo pendiente, límite de crédito, historial de compras y aviso por WhatsApp">
      <br><sub>Ficha del cliente: saldo, límite e historial</sub>
    </td>
    <td align="center" width="33%">
      <img src="docs/capturas/numeros.png" alt="Números del inventario: valor de la mercadería, mercadería parada y compras contra ventas del mes, con la planilla para el contador">
      <br><sub>Números para el contador</sub>
    </td>
  </tr>
</table>

<p align="center">
  <img src="docs/capturas/celular-inicio.png" width="260" alt="Inicio del dueño en el celular, con el menú en la parte inferior">
  &nbsp;&nbsp;&nbsp;
  <img src="docs/capturas/celular-cliente.png" width="260" alt="Vista del cliente en el celular: cuánto debe en cada comercio y si puede comprar fiado">
  <br><sub>En el celular: el panel del dueño y lo que ve el cliente</sub>
</p>

<table>
  <tr>
    <td align="center" width="50%">
      <img src="docs/capturas/pedidos.png" alt="Pedidos de los clientes para pasar a buscar: un pedido con alfajores, yerba, 300 g de jamón y 5 panes, con el total más lo que se pese">
      <br><sub>Los pedidos de los clientes, para preparar</sub>
    </td>
    <td align="center" width="50%">
      <img src="docs/capturas/pesar-pedido.png" alt="Ventana para pesar el pedido: se copia el importe que marca la balanza de cada cosa y se ve el total confirmado">
      <br><sub>Pesar el pedido copiando lo que marca la balanza</sub>
    </td>
  </tr>
</table>

<p align="center">
  <img src="docs/capturas/celular-pedir-peso.png" width="260" alt="El cliente pide medio kilo de pan desde el celular y ve que son unos $1.400">
  &nbsp;&nbsp;&nbsp;
  <img src="docs/capturas/celular-pedido-listo.png" width="260" alt="El pedido listo para retirar en el celular del cliente: lo que pesó cada cosa, lo que había pedido y el total confirmado">
  <br><sub>El cliente pide por peso y ve el total justo cuando su pedido está listo</sub>
</p>

<table>
  <tr>
    <td align="center" width="50%">
      <img src="docs/capturas/registro-preguntas.png" alt="Al crear la cuenta del comercio, la app pregunta qué se va a usar: seis preguntas con un interruptor Sí o No, la explicación de las que están en Sí y el aviso de que después se puede cambiar">
      <br><sub>Al registrarse, el dueño elige qué va a usar</sub>
    </td>
    <td align="center" width="50%">
      <img src="docs/capturas/apagar-funcion.png" alt="Ventana para apagar el stock y las compras desde Configuración, con el aviso de que se puede volver a prender y no se borra ningún dato">
      <br><sub>Apagar una función no borra ningún dato</sub>
    </td>
  </tr>
</table>

<p align="center">
  <img src="docs/capturas/celular-registro-preguntas.png" width="260" alt="Las preguntas del registro en el celular: el fiado en Sí con su explicación y el resto en No">
  &nbsp;&nbsp;&nbsp;
  <img src="docs/capturas/celular-no-apaga-fiado.png" width="260" alt="Aviso en el celular: no se puede apagar el fiado porque hay clientes que deben plata y un pedido para fiar sin entregar">
  <br><sub>En el celular: las preguntas del registro, y el fiado no se apaga mientras haya deudas</sub>
</p>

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
  compró, lo que pagó y cuánto debe. Si el comercio recibe pedidos, también
  puede encargar productos y pasar a buscarlos.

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

Lo nuevo de la versión 2:

- **Avisos por WhatsApp** a los clientes que aceptan recibirlos: el comprobante
  de cada venta fiada y de cada cobro, y un recordatorio el día antes de que
  venza su plazo para pagar (sale desde las 10 de la mañana). Desde la ficha
  del cliente o la lista de deudores también se le puede mandar un aviso de
  lo que debe.
- **"Abrir en mi WhatsApp":** el aviso de deuda se puede mandar desde el
  WhatsApp del propio comercio, sin configurar nada.
- **Costo y ganancia.** Cada producto tiene su costo, y el precio se escribe a
  mano o con un porcentaje sobre el costo. Cada venta guarda el costo del
  momento, e Inicio muestra la ganancia del día.
- **Resumen del mes** en Historial: lo vendido, lo cobrado y la ganancia, con
  un gráfico de las ventas de cada día.

Lo nuevo de la versión 3:

- **Stock de cada producto.** Al agregar un producto se carga cuántos hay y
  desde cuántos avisar que queda poco. Cada venta descuenta lo vendido, y
  anular o corregir una venta lo devuelve.
- **Contar y ajustar**, desde el botón "Stock" de cada producto: un conteo, o
  lo que se rompió, se venció o falta, con una nota. Cada movimiento queda
  anotado con quién lo hizo y cuándo, como en un libro de caja: el stock nunca
  se cambia sin dejar rastro. Lo que aparece de más al contar vale lo que
  costaba ese día, así los números de un mes cerrado no cambian después.
- **Avisos de "Queda poco" y "Sin stock"** en la lista de productos y al
  vender, y en Inicio una tarjeta **"Para reponer"**.
- Se puede vender aunque figure sin stock, porque el dato del sistema a veces
  está atrasado (por ejemplo, falta cargar una compra). El stock queda en
  negativo, en rojo, para revisarlo.
- Los productos que ya existían arrancan "sin contar", hasta que se cuentan
  por primera vez.
- **Compras de mercadería**, en Productos → Compras: se carga cada factura con
  su proveedor (o "sin proveedor", para el súper o el mayorista), y cada
  producto en unidades o en cajas ("2 cajas de 12 a $6.000" son 24 a $500). La
  app recuerda cuántas trae la caja de cada producto. Al guardar, suma al
  stock y el costo del producto pasa a ser el de esa compra.
- **Aviso de ganancia** al cargar la compra: si un producto llega más caro,
  muestra cuánto se gana ahora con el mismo precio ("antes 60%, ahora 14%") y
  ofrece subir el precio para seguir ganando lo mismo.
- **Proveedores**, en Productos → Proveedores: nombre, teléfono y una nota. No
  se borran: se dan de baja.
- **Anular una compra** si se cargó mal: el stock baja todo lo que había
  entrado (aunque ya se haya vendido parte, y puede quedar en negativo) y las
  ventas ya hechas no cambian.
- **Cómo se calcula el costo de lo vendido**, a elección del dueño en
  Configuración. Si tenías 10 alfajores que costaron $500 y comprás 10 más a
  $700:
  - **PEPS** (lo primero que entra es lo primero que sale, el que viene
    elegido): los primeros 10 que vendas cuestan $500 y los siguientes $700.
  - **Promedio ponderado:** todos cuestan $600.

  La app lleva siempre las dos cuentas, así que cambiar de método es
  inmediato. Cada venta guarda su costo: las ya hechas no cambian.
- **Tandas**: cada renglón de una compra es una tanda, y las ventas sacan
  siempre de la más vieja (con cualquiera de los dos métodos). En la ventana
  "Stock" se ve lo que queda de cada tanda y los tres costos: el de la última
  compra (lo que sale reponerlo), el promedio y el de lo próximo que sale.
- **Números para el contador**, en Productos → Números:
  - **Plata en mercadería:** cuánto vale lo que hay, a su costo, con el método
    del comercio (y con el otro, para comparar).
  - **Compras contra ventas** de cada mes: cuánto se compró, cuánto se vendió,
    la ganancia y lo que se perdió (roturas, vencidos, faltantes), en total y
    producto por producto.
  - **Rotación:** lo vendido en los últimos 30 días, para cuántos días alcanza
    lo que hay a ese ritmo, y cuántos días tardó en venderse cada tanda que se
    terminó.
  - **Mercadería parada:** lo que tiene stock y no se vende hace 30 días o
    más, con la plata que tiene quieta. Lo que acaba de llegar no cuenta como
    parado: todavía no tuvo tiempo de venderse.
  - **Planilla para el contador:** un botón baja todo en un archivo de Excel,
    con una hoja para cada cosa y los importes como números (para que pueda
    sumar y ordenar). El archivo lo arma la app sin librerías: un .xlsx es un
    .zip con algunos archivos de texto adentro.
- Compras, proveedores, costos y números los ve solo quien tiene el permiso de
  manejar productos.

El descuento del stock va en la misma operación que la venta: o se guardan las
dos cosas o ninguna. Por eso no usa el patrón Observer, como los avisos por
WhatsApp: si el WhatsApp falla la venta queda bien, pero si fallara el
descuento, el stock quedaría mal.

Llevar lo que se le debe a cada proveedor (la cuenta corriente) queda para más
adelante.

Lo nuevo de la versión 4. Primero, los **pedidos para pasar a buscar**:

- **El dueño decide si los recibe**, en Configuración → Qué usás en tu
  comercio → Pedidos de clientes. Viene apagado. Si lo apaga, no entran pedidos nuevos y los que estaban en curso se
  pueden terminar.
- **El cliente pide desde su celular.** Entra a uno de sus comercios, elige
  productos y cantidades viendo el precio y el total, y dice si lo paga al
  retirar o lo pide fiado (solo si el comercio le fía, y hasta lo que le
  queda). Después ve si está enviado, listo para retirar o entregado, y lo
  puede cancelar mientras no esté listo.
- **Solo ve los productos y los precios del comercio que eligió**, y nunca los
  costos, la ganancia ni cuántas unidades quedan. Lo que figura sin stock no se
  puede pedir; lo que está "sin contar", sí.
- **El comercio los ve en Pedidos**, con un contador de los que faltan
  preparar: marca cada uno como listo, le avisa al cliente desde su propio
  WhatsApp, o lo rechaza con un motivo. Puede hacerlo el dueño y cualquier
  empleado que pueda vender.
- **Entregar abre "Registrar venta" ya cargada** con lo que se pidió. Se puede
  cambiar antes de confirmar.
- **Un pedido no es una venta.** El stock y la deuda cambian recién al
  entregarlo. Se cobra el precio que el cliente vio al pedir, aunque después
  haya cambiado, y el límite de fiado se controla dos veces: al pedir y al
  entregar.
- Cada cliente puede tener hasta 3 pedidos en curso por comercio. Si dos
  personas entregan el mismo pedido a la vez, se registra una sola venta.

Y la **venta por peso**, para el pan, el fiambre, el queso y todo lo que pasa
por la balanza:

- **Cada producto se vende como elija el comercio:** por unidad, por kilo o cada
  100 gramos. Se elige al cargarlo (o después, desde Editar). Algo que se vende
  de las dos formas son dos productos: "Pan" y "Bolsa de pan".
- **Al vender se copia el importe que marca la balanza**, que ya hizo la cuenta.
  No importa que pidan medio kilo, 300 gramos o "5 bollitos". La app muestra
  cuánto pesa ("$2.072 son unos 740 g"), y así se nota si la balanza tiene otro
  precio. Con una balanza que no calcula, se escribe el peso y el importe lo
  saca la app.
- **La ganancia sale del peso:** lo cobrado menos lo que costaron esos gramos.
  El historial, la ficha del cliente y los números del contador lo muestran en
  gramos o kilos, sin mezclarlo con las unidades.
- **Pasar un producto de unidad a peso** (o al revés) pide cargar de nuevo el
  precio y el costo, y deja el stock "sin contar". Las ventas ya hechas no
  cambian.
- **El stock va en kilos.** Cada venta descuenta lo que se pesó, y "Para
  reponer" avisa cuando quedan, por ejemplo, 2 kilos o menos. Desde el botón
  "Stock" se anota lo que se volvió a pesar o lo que se arruinó ("350 g": el
  pan que quedó duro).
- **Las compras se cargan por kilo, o por bolsa u horma:** "2 hormas de 4,2
  kilos a $31.500" son 8,4 kilos a $7.500 el kilo. El aviso de ganancia, las
  tandas y PEPS o promedio funcionan igual que con las unidades.
- **En los números del contador**, los kilos y las unidades van siempre por
  separado ("211 unidades y 24 kg"): la plata se suma, las cantidades no.
- **Los clientes también lo pueden pedir**, como en el mostrador: por peso
  ("medio kilo", con un importe aproximado) o por cantidad ("5 bollitos", que
  recién se sabe cuánto salen al pesarlos). Para marcar el pedido como listo hay
  que copiar lo que marcó la balanza, y ahí el cliente ve el total justo, antes
  de salir a buscarlo. También se puede entregar directo y pesarlo en la venta.
- **Si el precio del kilo cambió después de que el cliente pidió**, la app pide
  el peso y no el importe, porque la balanza ya está con el precio nuevo y el
  pedido se cobra al que vio.

Por dentro, el peso se guarda en gramos enteros (740, y no 0,74 kilos) y el
precio siempre por kilo: así las sumas dan exactas, y "cada 100 gramos" es solo
otra forma de mostrar el mismo precio.

Lo nuevo de la versión 5: **cada comercio elige qué usa**. No todos los
quioscos necesitan todo, y hay quien solo quiere anotar sus ventas.

- **Al crear la cuenta del comercio, la app pregunta qué va a usar:** "¿Les
  fiás a tus clientes?", "¿Querés llevar la cuenta del stock y las compras?", y
  así con cada función. Cada pregunta tiene una llave de sí o no. Todas
  arrancan en no, y al decir que sí aparece una línea que cuenta para qué
  sirve. La misma pantalla aclara que después se puede cambiar.
- **En Configuración → Qué usás en tu comercio** se prende o se apaga cada una
  cuando se quiera: el fiado y las cuentas de clientes, los avisos por
  WhatsApp, el stock y las compras, el costo y la ganancia, la venta por peso y
  los pedidos de clientes. Antes de cada cambio, la app cuenta qué aparece o
  qué se oculta, y que no se borra ningún dato.
- **Lo apagado desaparece de toda la app:** del menú, del Inicio, de los
  formularios, de los consejos del día y del panel del cliente. Sin fiado, por
  ejemplo, se vende solo al contado y nadie ve saldos ni "Cobrar". Sin costos,
  el costo deja de ser obligatorio al cargar un producto. Vender y anotar los
  productos se puede siempre.
- **La API también lo respeta.** Si alguien intenta vender fiado con el fiado
  apagado (por ejemplo, desde una pestaña vieja), la venta no se guarda y el
  mensaje dice dónde prenderlo. Si entra por un link a algo apagado, ve "Esta
  función está apagada".
- **Algunas cosas no se pueden apagar todavía,** y la app dice por qué y qué
  hacer: el fiado, mientras alguien deba plata o haya pedidos para fiar sin
  entregar, y la venta por peso, mientras haya productos que se venden por
  kilo. Los avisos por WhatsApp necesitan el fiado, porque son para recordar
  deudas: apagar el fiado los apaga también.
- **Con el stock apagado, la app sigue contando por detrás.** Si se vuelve a
  prender, conviene contar lo que hay para ponerlo al día.

Funciona en la compu, en la tablet y en el celular.

## Reglas de negocio

1. Cada comercio administra sus propios datos.
2. Un cliente puede estar en varios comercios.
3. Un comercio no puede ver los datos de otro.
4. Solo el dueño autoriza o cambia las condiciones de crédito (límite por monto
   o por fecha).
5. Un cliente sin crédito autorizado solo compra al contado.
6. Cada venta conserva el precio y el costo del momento en que se hizo.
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

## Aspectos técnicos destacados

- **Separación por comercio:** cada negocio administra sus propios clientes,
  ventas, pagos, productos y movimientos; un comercio no puede consultar los
  datos de otro.
- **Seguridad:** contraseñas guardadas con scrypt, sesión en una cookie
  httpOnly y SameSite estricta, límite de intentos en el ingreso, validación
  con Zod de todo lo que llega a la API y códigos al azar en lugar de
  identificadores que se puedan contar.
- **Trazabilidad y auditoría:** las ventas, los pagos y las compras no se
  eliminan físicamente; se anulan indicando un motivo. El stock se lleva como
  un libro de movimientos, de modo que cada cambio conserva quién lo realizó,
  cuándo y por qué.
- **Consistencia de las operaciones:** el registro de una venta y el descuento
  correspondiente del inventario se realizan en una misma transacción de base
  de datos, para evitar que quede guardada solo una parte.
- **Reglas de negocio desacopladas:** se utiliza el patrón **Strategy** para
  diferenciar las reglas de ventas al contado y fiadas, y para seleccionar el
  método de costeo del inventario (PEPS o promedio ponderado).
- **Notificaciones desacopladas:** con el patrón **Observer**, las ventas y los
  pagos anuncian lo ocurrido y el comprobante por WhatsApp se envía sin que el
  registro de la operación dependa del envío del mensaje.
- **Funciones a elección:** con el patrón **Feature Toggle**, cada comercio
  prende o apaga funciones enteras. Las pantallas se acomodan, y la API
  controla lo mismo dentro de la transacción: apagar el fiado espera a que
  termine una venta fiada que se esté guardando, y después ninguna pasa.
- **Pruebas automáticas:** 728 pruebas, unitarias en backend y frontend y de
  punta a punta contra MySQL real. Entre otras cosas, verifican que un comercio
  no pueda ver los datos de otro, que dos ventas simultáneas del mismo producto
  no descuadren el stock y que un pedido no se pueda entregar dos veces.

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
mostrar la app con vida: más productos (con pan, queso y jamón que se venden
por peso), clientes con tres semanas de compras, fiados y pagos, una cuenta de
cliente lista para usar con tres pedidos (uno para preparar, con pan y jamón
para pesar; uno listo y uno entregado), y tres proveedores con once compras.
Con eso hay productos con stock, costo y tandas, y en Productos → Números se ve
mercadería parada, dos tandas que ya se vendieron enteras y lo que se perdió:
leche vencida y pan que quedó duro.

La API queda en <http://localhost:3000/api>, y su documentación interactiva
(Swagger) en <http://localhost:3000/api/docs>.

#### WhatsApp (opcional)

Sin configurarlo, la app anda igual y los mensajes se simulan: se muestran en
la consola del backend y no salen. Para mandarlos de verdad hace falta una app
de Meta con WhatsApp ([developers.facebook.com](https://developers.facebook.com)):

1. En `backend/.env`, completar `WHATSAPP_TOKEN` y `WHATSAPP_PHONE_NUMBER_ID`
   (ver `backend/.env.example`). Conviene un token permanente, de un usuario
   del sistema de Meta Business: el que da el panel de la app vence en pocas
   horas. El token es secreto, como una contraseña.
2. Crear en Meta estas cuatro plantillas, en español (Argentina), con los
   datos en este orden:

   | Plantilla            | {{1}}   | {{2}}    | {{3}}                | {{4}}            |
   |----------------------|---------|----------|----------------------|------------------|
   | `aviso_deuda`        | cliente | comercio | lo que debe          |                  |
   | `comprobante_compra` | cliente | comercio | importe de la compra | lo que debe ahora |
   | `comprobante_pago`   | cliente | comercio | importe del pago     | lo que queda debiendo |
   | `recordatorio_plazo` | cliente | comercio | fecha del plazo      | lo que falta pagar |

3. Reiniciar el backend (el `.env` se lee solo al arrancar) y probar la
   conexión:

   ```bash
   npm run whatsapp:probar -- "11 5555-0101"
   npm run whatsapp:probar -- "11 5555-0101" aviso_deuda
   ```

   La primera manda la plantilla de ejemplo de Meta; la segunda, una de las
   nuestras con datos inventados.

Los avisos solo les llegan a los clientes que tienen un teléfono cargado y
tildado **Acepta avisos por WhatsApp** en su ficha.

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

**Para probar un comercio simple:** en la pantalla de bienvenida, tocar **Crear
cuenta** → **Tengo un comercio**, completar los datos y, en "¿Qué vas a usar?",
dejar todo en no. La app queda solo con las ventas y los productos. Después,
desde **Configuración**, se puede ir prendiendo lo que haga falta.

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
| `backend`  | `npm test`         | Reglas sueltas: crédito, tipos de venta, permisos, stock, tandas, PEPS y promedio, números del inventario, la planilla de Excel, pedidos, venta por peso, funciones del comercio, formato de las fotos… |
| `backend`  | `npm run test:e2e` | La API completa, como la usa el front, contra la base `gestion_quiosco_test` (la vacía y la recarga en cada corrida; tarda unos 10 minutos) |
| `frontend` | `npm test`         | Cálculos de la interfaz: importes y fechas, carrito, libreta, stock, compras en cajas o en kilos y aviso de ganancia, textos de los números del inventario, pedidos, venta por peso, funciones del comercio y preguntas del registro, recorte de la foto, mensajes de error… |

En las dos carpetas, `npm run lint` revisa el código y `npm run build` arma la
versión final.

## Patrones de diseño

| Patrón | Tipo | Dónde | Para qué |
|--------|------|-------|----------|
| Singleton | Creacional | [backend/src/prisma/prisma.service.ts](backend/src/prisma/prisma.service.ts) | Una sola conexión a la base, compartida por toda la API (Nest crea una única instancia y se la pasa a quien la necesite). |
| Adapter | Estructural | [backend/src/prisma/adaptador-mysql.ts](backend/src/prisma/adaptador-mysql.ts), [backend/src/comun/permisos.ts](backend/src/comun/permisos.ts) y [backend/src/whatsapp/whatsapp-cloud-api.ts](backend/src/whatsapp/whatsapp-cloud-api.ts) | Traducir entre dos formas distintas de lo mismo: la dirección de la base al formato del conector de MySQL, las columnas de permisos de la tabla a los permisos que usa la API, y el pedido "mandale esta plantilla a este número" al formato de la API de WhatsApp de Meta. |
| Facade | Estructural | [frontend/src/api/api.ts](frontend/src/api/api.ts) | Todas las llamadas a la API en un solo lugar: las pantallas piden "los clientes" o "registrar una venta" sin saber direcciones ni detalles de la conexión. |
| Strategy | De comportamiento | [backend/src/ventas/tipos-venta/](backend/src/ventas/tipos-venta/) y [backend/src/stock/costeo/](backend/src/stock/costeo/) | Cada tipo de venta (al contado o fiada) tiene sus propias reglas para registrarse y para anularse. El servicio de ventas usa la que corresponde sin llenarse de "si es fiado…". Lo mismo con el costo de lo vendido: PEPS y promedio son dos estrategias, y la venta usa la que eligió el comercio sin saber cuál es (como el GPS, que calcula "la más rápida" o "sin peajes" y el viaje es el mismo). La misma estrategia dice cuánto vale la mercadería que hay, en los números del inventario. |
| Observer | De comportamiento | [backend/src/comun/eventos.ts](backend/src/comun/eventos.ts) y [backend/src/whatsapp/comprobantes-whatsapp.ts](backend/src/whatsapp/comprobantes-whatsapp.ts) | Ventas y pagos anuncian "se registró una venta" o "se registró un pago" sin saber quién escucha. El comprobante por WhatsApp está suscripto y sale solo. Se puede sumar otro aviso sin tocar ventas ni pagos, y si WhatsApp falla, la venta queda guardada igual. |
| Feature Toggle (interruptores de funciones) | De configuración | [backend/src/comercios/funciones.ts](backend/src/comercios/funciones.ts) y [frontend/src/utiles/funciones.ts](frontend/src/utiles/funciones.ts) | Cada comercio prende solo lo que usa: fiado, WhatsApp, stock, costos, venta por peso y pedidos. Es como el tablero de luces de una casa: la instalación está hecha, y cada uno decide qué luces prende. Apagar una no saca la lámpara: el código y los datos siguen ahí, solo se ocultan. |
| Carga diferida (Lazy Load) | De rendimiento | [frontend/src/App.tsx](frontend/src/App.tsx) | Cada pantalla se baja recién la primera vez que alguien entra a ella, en lugar de bajar toda la app junta al abrirla. |

## Fuera de esta versión

Facturación electrónica, integración con bancos o billeteras virtuales,
informes contables formales, la cuenta corriente con los proveedores, grupos
familiares, y envío a domicilio o pago por adelantado de los pedidos.
