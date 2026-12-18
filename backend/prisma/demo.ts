// =====================================================================
// Datos de DEMOSTRACIÓN: se suman a los de prueba (npm run db:seed) para
// que la app se vea con vida al mostrarla: más productos, clientes con
// tres semanas de compras, fiados y pagos, ventas de hoy y de ayer, una
// cuenta de cliente lista para ver su panel, y tres proveedores con sus
// compras de mercadería (que dejan stock, costos y tandas): con eso, los
// Números del inventario muestran mercadería parada, dos tandas que ya
// se vendieron enteras y dos pérdidas. También hay pan, fiambre y queso
// que se venden (y se compran) por peso. El comercio queda recibiendo pedidos, con
// uno entregado, uno listo y uno para preparar.
//
// Ejecutar (después del seed):  npm run db:demo
//
// Los datos de prueba del seed no se tocan: las pruebas automáticas
// cuentan con ellos tal cual. Si la demo ya estaba cargada, no hace nada
// (para empezar de cero: npm run db:reset y después npm run db:demo).
// =====================================================================
import 'reflect-metadata';
import 'dotenv/config';
import { PasswordHasher } from '@nestjs/authentication';
import { Prisma, PrismaClient } from '../src/generated/prisma/client.js';
import type {
  Medida,
  MedioPago,
  TipoVenta,
} from '../src/generated/prisma/enums.js';
import { crearAdaptadorMysql } from '../src/prisma/adaptador-mysql.js';
import { nuevoIdPublico } from '../src/comun/id-publico.js';
import { cuentaDelRenglon } from '../src/compras/cuenta-del-renglon.js';
import { esPorPeso, GRAMOS_POR_KILO } from '../src/comun/medida.js';
import {
  descontarPorVenta,
  entrarPorCompra,
  registrarAjuste,
} from '../src/stock/movimientos-stock.js';

const EMAIL_DUENO = 'dueno@quiosco.test';
const EMAIL_EMPLEADO = 'empleado@quiosco.test';
const EMAIL_CLIENTE = 'cliente@quiosco.test';
const PASSWORD_DEMO = 'Demo1234!';

const prisma = new PrismaClient({
  adapter: crearAdaptadorMysql(process.env.DATABASE_URL ?? ''),
});

/** Hace `dias` días, a esa hora (hora de esta compu). */
function fecha(dias: number, hora = 10, minuto = 0): Date {
  const f = new Date(Date.now() - dias * 24 * 60 * 60 * 1000);
  f.setHours(hora, minuto, 0, 0);
  return f;
}

/** Hoy, hace un rato (así nunca queda en el futuro). */
function hoyHace(minutos: number): Date {
  return new Date(Date.now() - minutos * 60 * 1000);
}

/** Solo la fecha (sin hora), para columnas DATE. */
function soloFecha(f: Date): Date {
  return new Date(f.toISOString().slice(0, 10));
}

const aCentavos = (importe: string) => Math.round(Number(importe) * 100);
const aImporte = (centavos: number) => (centavos / 100).toFixed(2);

async function main() {
  const dueno = await prisma.usuario.findUnique({
    where: { email: EMAIL_DUENO },
  });
  if (!dueno) {
    console.error('Primero cargá los datos de prueba: npm run db:seed');
    process.exitCode = 1;
    return;
  }
  if (await prisma.usuario.findUnique({ where: { email: EMAIL_CLIENTE } })) {
    console.log('La demo ya estaba cargada. No se modificó nada.');
    return;
  }
  const empleado = await prisma.usuario.findUniqueOrThrow({
    where: { email: EMAIL_EMPLEADO },
  });
  const comercio = await prisma.comercio.findFirstOrThrow({
    where: { creadoPorId: dueno.id },
  });
  const passwordHash = await new PasswordHasher().hash(PASSWORD_DEMO);

  await prisma.$transaction(
    async (tx) => {
      // --- Productos (se suman a los del seed) --------------------------
      const nuevos: Array<[string, string, Medida?]> = [
        ['Coca-Cola 500 ml', '1800.00'],
        ['Papas fritas 80 g', '1500.00'],
        ['Fideos 500 g', '1300.00'],
        ['Arroz 1 kg', '1600.00'],
        ['Aceite 900 ml', '2900.00'],
        ['Azúcar 1 kg', '1200.00'],
        ['Café molido 250 g', '4500.00'],
        ['Galletitas de agua', '1100.00'],
        ['Caramelos (bolsita)', '600.00'],
        ['Pilas AA x2', '2500.00'],
        ['Jabón en polvo 800 g', '3800.00'],
        ['Helado palito', '900.00'],
        // Nadie los compra: en los Números quedan como mercadería parada.
        ['Repelente 120 ml', '4200.00'],
        ['Encendedor', '1200.00'],
        // Se pesan: el precio es por kilo (el fiambre se muestra cada 100 g).
        ['Pan francés', '2800.00', 'KILO'],
        ['Queso cremoso', '11000.00', 'KILO'],
        ['Jamón cocido', '16000.00', 'CIEN_GRAMOS'],
      ];
      for (const [nombre, precio, medida] of nuevos) {
        await tx.producto.create({
          data: {
            idPublico: nuevoIdPublico(),
            comercioId: comercio.id,
            nombre,
            medida,
            precio,
            creadoPorId: dueno.id,
            creadoEn: fecha(45),
          },
        });
      }
      const productos = new Map(
        (
          await tx.producto.findMany({
            where: { comercioId: comercio.id },
            select: { id: true, nombre: true, medida: true, precio: true },
          })
        ).map((p) => [
          p.nombre,
          { id: p.id, medida: p.medida, precio: p.precio.toFixed(2) },
        ]),
      );

      // Las ventas y los pagos se crean con números provisorios; al final
      // se numeran por fecha, como el talonario de cada comercio.
      let numeroVenta = 100_000;
      let numeroPago = 100_000;

      /**
       * Los renglones de una venta, con el precio de hoy. La cantidad va en
       * unidades, o en gramos si el producto se pesa.
       */
      const renglonesDe = (renglones: Array<[string, number]>) =>
        renglones.map(([nombre, cantidad]) => {
          const p = productos.get(nombre);
          if (!p) throw new Error(`Falta el producto ${nombre}`);
          const centavos = aCentavos(p.precio) * cantidad;
          return {
            productoId: p.id,
            descripcion: nombre,
            medida: p.medida,
            precioUnitario: p.precio,
            cantidad,
            subtotal: aImporte(
              esPorPeso(p.medida)
                ? Math.round(centavos / GRAMOS_POR_KILO)
                : centavos,
            ),
          };
        });
      const sumaDe = (items: Array<{ subtotal: string }>) =>
        aImporte(items.reduce((s, i) => s + aCentavos(i.subtotal), 0));

      const venta = async (datos: {
        cuando: Date;
        clienteId?: number;
        tipo?: TipoVenta;
        renglones: Array<[string, number]>;
        por?: number;
        anulada?: { motivo: string };
      }) => {
        const items = renglonesDe(datos.renglones);
        await tx.venta.create({
          data: {
            idPublico: nuevoIdPublico(),
            comercioId: comercio.id,
            numero: ++numeroVenta,
            clienteId: datos.clienteId,
            tipo: datos.tipo ?? 'CONTADO',
            total: sumaDe(items),
            creadoPorId: datos.por ?? dueno.id,
            creadoEn: datos.cuando,
            ...(datos.anulada && {
              estado: 'ANULADA',
              anuladaEn: new Date(datos.cuando.getTime() + 5 * 60 * 1000),
              anuladaPorId: dueno.id,
              motivoAnulacion: datos.anulada.motivo,
            }),
            items: { create: items },
          },
        });
      };

      const pago = (
        cuando: Date,
        clienteId: number,
        monto: string,
        medio: MedioPago = 'EFECTIVO',
        por = dueno.id,
      ) =>
        tx.pago.create({
          data: {
            idPublico: nuevoIdPublico(),
            comercioId: comercio.id,
            numero: ++numeroPago,
            clienteId,
            monto,
            medio,
            creadoPorId: por,
            creadoEn: cuando,
          },
        });

      const cliente = (datos: {
        nombre: string;
        telefono?: string;
        direccion?: string;
        notas?: string;
        desde: number;
        usuarioId?: number;
      }) =>
        tx.cliente.create({
          data: {
            idPublico: nuevoIdPublico(),
            comercioId: comercio.id,
            nombre: datos.nombre,
            telefono: datos.telefono,
            direccion: datos.direccion,
            notas: datos.notas,
            usuarioId: datos.usuarioId,
            creadoPorId: dueno.id,
            creadoEn: fecha(datos.desde),
          },
        });

      const credito = (
        clienteId: number,
        desde: Date,
        limiteMonto: string | null,
        plazo?: { fecha: Date; monto: string },
      ) =>
        tx.condicionCredito.create({
          data: {
            clienteId,
            habilitado: true,
            limiteMonto,
            plazoFecha: plazo ? soloFecha(plazo.fecha) : null,
            plazoMonto: plazo?.monto ?? null,
            plazoDesde: plazo ? desde : null,
            creadoPorId: dueno.id,
            creadoEn: desde,
          },
        });

      // --- Ramiro: tiene la cuenta de cliente de la demo ----------------
      // Entra con cliente@quiosco.test y ve sus compras en su celular.
      const cuentaRamiro = await tx.usuario.create({
        data: {
          idPublico: nuevoIdPublico(),
          email: EMAIL_CLIENTE,
          nombre: 'Ramiro Sosa',
          passwordHash,
        },
      });
      const ramiro = await cliente({
        nombre: 'Ramiro Sosa',
        telefono: '11 4567-1020',
        direccion: 'Belgrano 1450',
        desde: 30,
        usuarioId: cuentaRamiro.id,
      });
      await credito(ramiro.id, fecha(30), '40000.00');
      await venta({
        cuando: fecha(18, 19, 10),
        clienteId: ramiro.id,
        tipo: 'CREDITO',
        renglones: [
          ['Yerba 1 kg', 1],
          ['Azúcar 1 kg', 1],
        ],
      });
      await venta({
        cuando: fecha(15, 20, 5),
        clienteId: ramiro.id,
        tipo: 'CREDITO',
        renglones: [
          ['Café molido 250 g', 1],
          ['Galletitas de agua', 2],
        ],
        por: empleado.id,
      });
      await pago(fecha(12, 18, 30), ramiro.id, '6000.00');
      await venta({
        cuando: fecha(8, 19, 40),
        clienteId: ramiro.id,
        tipo: 'CREDITO',
        renglones: [
          ['Aceite 900 ml', 1],
          ['Fideos 500 g', 2],
        ],
      });
      await venta({
        cuando: fecha(5, 13, 15),
        clienteId: ramiro.id,
        renglones: [['Coca-Cola 500 ml', 2]],
      });
      await pago(fecha(3, 12, 0), ramiro.id, '7000.00', 'TRANSFERENCIA');
      await venta({
        cuando: fecha(1, 20, 20),
        clienteId: ramiro.id,
        tipo: 'CREDITO',
        renglones: [
          ['Leche 1 L', 2],
          ['Pan (1/2 kg)', 1],
        ],
        por: empleado.id,
      });
      await venta({
        cuando: hoyHace(70),
        clienteId: ramiro.id,
        tipo: 'CREDITO',
        renglones: [['Alfajor triple', 2]],
      });

      // --- Ana: traía deuda de la libreta, crédito de $30.000 -----------
      const ana = await cliente({
        nombre: 'Ana Torres',
        telefono: '11 5123-8877',
        direccion: 'San Martín 980, 2°A',
        notas: 'Paga los viernes',
        desde: 30,
      });
      await tx.venta.create({
        data: {
          idPublico: nuevoIdPublico(),
          comercioId: comercio.id,
          clienteId: ana.id,
          tipo: 'CREDITO',
          esSaldoInicial: true,
          total: '6000.00',
          creadoPorId: dueno.id,
          creadoEn: fecha(30, 9, 0),
          items: {
            create: {
              descripcion: 'Saldo inicial (deuda de la libreta)',
              precioUnitario: '6000.00',
              cantidad: 1,
              subtotal: '6000.00',
            },
          },
        },
      });
      await credito(ana.id, fecha(30), '30000.00');
      await venta({
        cuando: fecha(14, 18, 45),
        clienteId: ana.id,
        tipo: 'CREDITO',
        renglones: [
          ['Arroz 1 kg', 2],
          ['Aceite 900 ml', 1],
        ],
      });
      await venta({
        cuando: fecha(9, 11, 20),
        clienteId: ana.id,
        tipo: 'CREDITO',
        renglones: [
          ['Jabón en polvo 800 g', 1],
          ['Fideos 500 g', 1],
        ],
        por: empleado.id,
      });
      await pago(fecha(6, 17, 0), ana.id, '5000.00');
      // Hoy vino a pagar una parte (así "Pagos de hoy" no queda en cero).
      await pago(hoyHace(55), ana.id, '3000.00', 'EFECTIVO', empleado.id);
      await venta({
        cuando: fecha(2, 21, 10),
        clienteId: ana.id,
        tipo: 'CREDITO',
        renglones: [['Gaseosa 500 ml', 2]],
      });

      // --- Graciela: crédito sin límite, está al día --------------------
      const graciela = await cliente({
        nombre: 'Graciela Paz',
        telefono: '11 4890-3344',
        desde: 40,
      });
      await credito(graciela.id, fecha(40), null);
      await venta({
        cuando: fecha(16, 10, 30),
        clienteId: graciela.id,
        tipo: 'CREDITO',
        renglones: [
          ['Café molido 250 g', 1],
          ['Azúcar 1 kg', 1],
        ],
      });
      await venta({
        cuando: fecha(11, 10, 50),
        clienteId: graciela.id,
        tipo: 'CREDITO',
        renglones: [['Yerba 1 kg', 1]],
      });
      await pago(fecha(4, 11, 0), graciela.id, '12200.00', 'TARJETA');
      await venta({
        cuando: fecha(4, 11, 5),
        clienteId: graciela.id,
        renglones: [['Pilas AA x2', 1]],
      });

      // --- Jorge: sin crédito, siempre al contado -----------------------
      const jorge = await cliente({ nombre: 'Jorge Benítez', desde: 25 });
      await venta({
        cuando: fecha(13, 17, 30),
        clienteId: jorge.id,
        renglones: [['Papas fritas 80 g', 2]],
      });
      await venta({
        cuando: fecha(7, 18, 10),
        clienteId: jorge.id,
        renglones: [
          ['Coca-Cola 500 ml', 1],
          ['Papas fritas 80 g', 1],
        ],
        por: empleado.id,
      });
      await venta({
        cuando: hoyHace(40),
        clienteId: jorge.id,
        renglones: [['Helado palito', 2]],
      });

      // También lleva pan y fiambre, por peso.
      await venta({
        cuando: fecha(9, 11, 40),
        clienteId: jorge.id,
        renglones: [
          ['Pan francés', 740],
          ['Jamón cocido', 210],
        ],
      });
      await venta({
        cuando: fecha(2, 11, 25),
        clienteId: jorge.id,
        renglones: [['Pan francés', 615]],
        por: empleado.id,
      });

      // --- Mariano: crédito con fecha para pagar, todavía a tiempo ------
      const mariano = await cliente({
        nombre: 'Mariano Ríos',
        telefono: '11 6012-7788',
        direccion: 'Mitre 233',
        desde: 22,
      });
      await credito(mariano.id, fecha(20), '20000.00');
      await venta({
        cuando: fecha(17, 12, 40),
        clienteId: mariano.id,
        tipo: 'CREDITO',
        renglones: [
          ['Galletitas dulces', 2],
          ['Leche 1 L', 1],
        ],
      });
      await venta({
        cuando: fecha(10, 19, 0),
        clienteId: mariano.id,
        tipo: 'CREDITO',
        renglones: [
          ['Yerba 1 kg', 1],
          ['Azúcar 1 kg', 1],
        ],
      });
      // El dueño le puso fecha: $5.000 en 7 días. Ya pagó $2.000.
      await credito(mariano.id, fecha(3, 9, 0), '20000.00', {
        fecha: fecha(-7),
        monto: '5000.00',
      });
      await pago(fecha(2, 18, 15), mariano.id, '2000.00');

      // --- Consumidor final: el día a día del quiosco -------------------
      const combos: Array<Array<[string, number]>> = [
        [['Coca-Cola 500 ml', 1]],
        [
          ['Alfajor triple', 2],
          ['Agua mineral 500 ml', 1],
        ],
        [['Chicle', 3]],
        [
          ['Galletitas dulces', 1],
          ['Leche 1 L', 1],
        ],
        [['Pan (1/2 kg)', 1]],
        [
          ['Papas fritas 80 g', 1],
          ['Gaseosa 500 ml', 1],
        ],
        [['Caramelos (bolsita)', 2]],
        [['Helado palito', 1]],
        [['Yerba 1 kg', 1]],
        [['Agua mineral 500 ml', 2]],
      ];
      for (let dia = 20; dia >= 1; dia--) {
        const cuantas = 2 + (dia % 3);
        for (let k = 0; k < cuantas; k++) {
          await venta({
            cuando: fecha(dia, 9 + k * 3, (dia * 7 + k * 13) % 60),
            renglones: combos[(dia * 3 + k) % combos.length],
            por: k % 2 === 0 ? dueno.id : empleado.id,
            // Una que se cargó dos veces y se anuló.
            anulada:
              dia === 6 && k === 1
                ? { motivo: 'Se cargó dos veces' }
                : undefined,
          });
        }
      }
      // Lo que se pesa: nunca da justo.
      for (const [dia, renglones] of [
        [15, [['Pan francés', 485]]],
        [12, [['Queso cremoso', 310]]],
        [
          7,
          [
            ['Jamón cocido', 155],
            ['Queso cremoso', 160],
          ],
        ],
        [4, [['Pan francés', 1120]]],
        [1, [['Pan francés', 530]]],
      ] as Array<[number, Array<[string, number]>]>) {
        await venta({ cuando: fecha(dia, 10, 35), renglones });
      }
      await venta({
        cuando: hoyHace(80),
        renglones: [
          ['Pan francés', 640],
          ['Jamón cocido', 205],
        ],
      });
      for (const [minutos, combo] of [
        [150, 0],
        [95, 1],
        [25, 5],
      ] as const) {
        await venta({ cuando: hoyHace(minutos), renglones: combos[combo] });
      }

      // --- Proveedores y compras de mercadería (v3) ----------------------
      // Entran al stock con la misma función que usa la app: cada renglón
      // queda como una tanda, y el costo del producto es el de su compra.
      const proveedor = (nombre: string, telefono: string, nota?: string) =>
        tx.proveedor.create({
          data: {
            idPublico: nuevoIdPublico(),
            comercioId: comercio.id,
            nombre,
            telefono,
            nota,
            creadoPorId: dueno.id,
            creadoEn: fecha(30),
          },
        });
      const golosinas = await proveedor(
        'Golosinas del Sur',
        '11 4555-0101',
        'Pasa los martes a la mañana',
      );
      const bebidas = await proveedor('Bebidas Norte', '11 4555-0202');
      const fiambres = await proveedor(
        'Fiambres La Paloma',
        '11 4555-0303',
        'Quesos por horma',
      );

      let numeroCompra = 0;
      const compra = async (datos: {
        dias: number;
        proveedorId?: number;
        numeroFactura?: string;
        nota?: string;
        /**
         * [producto, cantidad, costo de cada una o de cada caja, por caja].
         * Lo que se pesa: gramos a tanto el kilo, u hormas de tantos gramos.
         */
        renglones: Array<[string, number, string, number?]>;
      }) => {
        const cuando = fecha(datos.dias, 9, 30);
        const items = [];
        for (const [nombre, cantidad, costo, porCaja] of datos.renglones) {
          const p = productos.get(nombre);
          if (!p) throw new Error(`Falta el producto ${nombre}`);
          const { costo: costoAnterior } = await tx.producto.findUniqueOrThrow({
            where: { id: p.id },
            select: { costo: true },
          });
          const cuenta = cuentaDelRenglon(
            {
              cantidad,
              porCaja: porCaja ?? null,
              costo: new Prisma.Decimal(costo),
            },
            p.medida,
          );
          items.push({
            productoId: p.id,
            medida: p.medida,
            presentacion: porCaja ? ('CAJA' as const) : ('UNIDAD' as const),
            cantidad,
            unidadesPorCaja: porCaja,
            costo,
            unidades: cuenta.unidades,
            costoUnitario: cuenta.costoUnitario,
            subtotal: cuenta.subtotal.toFixed(2),
            costoAnterior,
          });
        }
        const total = items.reduce((s, i) => s + aCentavos(i.subtotal), 0);
        const creada = await tx.compra.create({
          data: {
            idPublico: nuevoIdPublico(),
            comercioId: comercio.id,
            numero: ++numeroCompra,
            proveedorId: datos.proveedorId,
            fecha: soloFecha(cuando),
            numeroFactura: datos.numeroFactura,
            nota: datos.nota,
            total: aImporte(total),
            creadoPorId: dueno.id,
            creadoEn: cuando,
            items: { create: items },
          },
          select: {
            id: true,
            items: {
              select: {
                id: true,
                productoId: true,
                unidades: true,
                costoUnitario: true,
                unidadesPorCaja: true,
              },
            },
          },
        });
        await entrarPorCompra(tx, {
          comercioId: comercio.id,
          compraId: creada.id,
          usuarioId: dueno.id,
          renglones: creada.items.map((i) => ({
            compraItemId: i.id,
            productoId: i.productoId,
            unidades: i.unidades,
            costoUnitario: i.costoUnitario,
          })),
        });
        // Lo que anotó la compra, con su fecha (y no la de hoy).
        await tx.tanda.updateMany({
          where: { compraItem: { compraId: creada.id } },
          data: { creadoEn: cuando },
        });
        await tx.movimientoStock.updateMany({
          where: { compraId: creada.id },
          data: { creadoEn: cuando },
        });
        for (const item of creada.items) {
          if (item.unidadesPorCaja) {
            await tx.producto.update({
              where: { id: item.productoId },
              data: { unidadesPorCaja: item.unidadesPorCaja },
            });
          }
        }
      };

      // Lo que cuesta cada producto (más o menos el 62 % del precio), y el
      // costo de lo que ya se vendió: así la ganancia se puede calcular.
      // Las compras de abajo después lo cambian por el de cada factura.
      await tx.$executeRaw`UPDATE productos SET costo = ROUND(precio * 0.62, 2) WHERE comercio_id = ${comercio.id} AND costo IS NULL`;
      await tx.$executeRaw`UPDATE venta_items vi JOIN ventas v ON v.id = vi.venta_id SET vi.costo_unitario = ROUND(vi.precio_unitario * 0.62, 2) WHERE v.comercio_id = ${comercio.id} AND vi.producto_id IS NOT NULL AND vi.costo_unitario IS NULL`;

      // Mercadería que no se vende: en los Números queda como "parada".
      await compra({
        dias: 40,
        nota: 'En el mayorista',
        renglones: [['Repelente 120 ml', 8, '2600.00']],
      });
      await compra({
        dias: 35,
        nota: 'En el mayorista',
        renglones: [['Encendedor', 1, '12000.00', 20]],
      });
      // Las papas: una tanda que se termina de vender (más abajo) y otra
      // que se está vendiendo.
      await compra({
        dias: 22,
        proveedorId: golosinas.id,
        numeroFactura: '0003-00012201',
        renglones: [['Papas fritas 80 g', 6, '800.00']],
      });
      // Lo que se pesa: pan suelto, una horma de queso y fiambre por kilo.
      await compra({
        dias: 16,
        nota: 'En la panadería mayorista',
        renglones: [['Pan francés', 1250, '1700.00']],
      });
      await compra({
        dias: 13,
        proveedorId: fiambres.id,
        numeroFactura: 'B-0002-00000871',
        renglones: [
          ['Queso cremoso', 1, '25840.00', 3800],
          ['Jamón cocido', 2500, '9800.00'],
        ],
      });
      await compra({
        dias: 12,
        proveedorId: golosinas.id,
        numeroFactura: '0003-00012345',
        renglones: [
          ['Alfajor triple', 2, '8400.00', 12],
          ['Chicle', 1, '10000.00', 50],
          ['Caramelos (bolsita)', 20, '300.00'],
        ],
      });
      await compra({
        dias: 8,
        proveedorId: golosinas.id,
        numeroFactura: '0003-00012377',
        renglones: [['Papas fritas 80 g', 1, '10200.00', 12]],
      });
      await compra({
        dias: 5,
        proveedorId: bebidas.id,
        numeroFactura: 'A-0001-00004567',
        renglones: [
          ['Gaseosa 500 ml', 2, '9000.00', 6],
          ['Agua mineral 500 ml', 1, '9600.00', 12],
          ['Coca-Cola 500 ml', 1, '6600.00', 6],
        ],
      });
      await compra({
        dias: 5,
        nota: 'En la panadería mayorista',
        renglones: [['Pan francés', 1, '8900.00', 5000]],
      });
      await compra({
        dias: 3,
        nota: 'De urgencia, en el súper',
        renglones: [
          ['Yerba 1 kg', 6, '4800.00'],
          ['Leche 1 L', 12, '1100.00'],
        ],
      });
      // El alfajor llega más caro: dos tandas a distinto costo (PEPS y
      // promedio dan distinto).
      await compra({
        dias: 1,
        proveedorId: golosinas.id,
        numeroFactura: '0003-00012399',
        renglones: [['Alfajor triple', 1, '9600.00', 12]],
      });
      // Las ventas de papas y de lo que se pesa salen del stock como en la
      // app (de la tanda más vieja), con su fecha: así se ve cuánto tardó en
      // venderse cada una.
      const conSalidas = [
        'Papas fritas 80 g',
        'Pan francés',
        'Queso cremoso',
        'Jamón cocido',
      ].map((nombre) => productos.get(nombre)!.id);
      const ventasConSalida = await tx.venta.findMany({
        where: {
          comercioId: comercio.id,
          estado: 'ACTIVA',
          items: { some: { productoId: { in: conSalidas } } },
        },
        orderBy: { creadoEn: 'asc' },
        select: {
          id: true,
          creadoEn: true,
          items: {
            where: { productoId: { in: conSalidas } },
            select: { id: true, productoId: true, cantidad: true },
          },
        },
      });
      for (const v of ventasConSalida) {
        const costos = await descontarPorVenta(tx, {
          comercioId: comercio.id,
          ventaId: v.id,
          usuarioId: dueno.id,
          renglones: v.items,
        });
        for (const item of v.items) {
          await tx.ventaItem.update({
            where: { id: item.id },
            data: { costoUnitario: costos.get(item.productoId!) ?? null },
          });
        }
        await tx.movimientoStock.updateMany({
          where: { ventaId: v.id },
          data: { creadoEn: v.creadoEn },
        });
      }
      // Dos leches vencidas y un poco de pan duro: pérdidas en los Números.
      for (const [nombre, cantidad, nota] of [
        ['Leche 1 L', 2, 'Vencieron el fin de semana'],
        ['Pan francés', 350, 'Quedó duro'],
      ] as const) {
        const { id, medida } = productos.get(nombre)!;
        await registrarAjuste(tx, {
          comercioId: comercio.id,
          productoId: id,
          usuarioId: empleado.id,
          motivo: 'VENCIDO',
          porPeso: esPorPeso(medida),
          cantidad,
          nota,
        });
        await tx.movimientoStock.updateMany({
          where: { productoId: id, tipo: 'VENCIDO' },
          data: { creadoEn: hoyHace(60) },
        });
      }
      // Se cargaron primero las compras y después las ventas: en el libro de
      // cada producto, "quedan" se vuelve a sumar en el orden de las fechas.
      await tx.$executeRaw`UPDATE movimientos_stock m JOIN (SELECT id, SUM(cantidad) OVER (PARTITION BY producto_id ORDER BY creado_en, id) AS quedan FROM movimientos_stock WHERE comercio_id = ${comercio.id}) x ON x.id = m.id SET m.stock_resultante = x.quedan WHERE m.stock_resultante IS NOT NULL`;

      // Avisos de "queda poco", para ver la tarjeta Para reponer.
      for (const [nombre, stockMinimo] of [
        ['Leche 1 L', 15],
        ['Yerba 1 kg', 6],
        ['Queso cremoso', 3500],
      ] as const) {
        await tx.producto.update({
          where: { id: productos.get(nombre)!.id },
          data: { stockMinimo },
        });
      }

      // --- Pedidos de Ramiro, desde su cuenta ----------------------------
      // El primero ya lo retiró: es su última compra al contado.
      const retirada = await tx.venta.findFirstOrThrow({
        where: { clienteId: ramiro.id, tipo: 'CONTADO', estado: 'ACTIVA' },
        orderBy: { creadoEn: 'desc' },
        include: { items: true },
      });
      const haceUnRato = (minutos: number) =>
        new Date(retirada.creadoEn.getTime() - minutos * 60 * 1000);
      const pedidos: Array<{
        creadoEn: Date;
        tipo: TipoVenta;
        nota?: string;
        renglones: Array<[string, number]>;
        /** "5 bollitos": sin importe hasta que se pesen. */
        piezas?: Array<[string, number]>;
        resto: Partial<Prisma.PedidoUncheckedCreateInput>;
      }> = [
        {
          creadoEn: haceUnRato(90),
          tipo: 'CONTADO',
          renglones: retirada.items.map((i) => [i.descripcion, i.cantidad]),
          resto: {
            estado: 'ENTREGADO',
            listoEn: haceUnRato(60),
            cerradoEn: retirada.creadoEn,
            cerradoPorId: retirada.creadoPorId,
            ventaId: retirada.id,
          },
        },
        {
          creadoEn: hoyHace(95),
          tipo: 'CONTADO',
          renglones: [
            ['Gaseosa 500 ml', 2],
            ['Papas fritas 80 g', 1],
          ],
          resto: { estado: 'LISTO', listoEn: hoyHace(40) },
        },
        {
          creadoEn: hoyHace(12),
          tipo: 'CREDITO',
          nota: 'Paso a las 18',
          // El jamón y el pan se pesan al prepararlo: el total de ahora es
          // aproximado.
          renglones: [
            ['Alfajor triple', 3],
            ['Yerba 1 kg', 1],
            ['Jamón cocido', 300],
          ],
          piezas: [['Pan francés', 5]],
          resto: {},
        },
      ];
      for (const [indice, pedido] of pedidos.entries()) {
        const items = renglonesDe(pedido.renglones).map((item) => ({
          ...item,
          // Los que ya están preparados, pasaron por la balanza.
          gramosPesados:
            pedido.resto.listoEn && esPorPeso(item.medida)
              ? item.cantidad
              : null,
        }));
        const porPiezas = renglonesDe(pedido.piezas ?? []).map((item) => ({
          ...item,
          cantidad: null,
          piezas: item.cantidad,
          subtotal: null,
        }));
        await tx.pedido.create({
          data: {
            idPublico: nuevoIdPublico(),
            comercioId: comercio.id,
            numero: indice + 1,
            clienteId: ramiro.id,
            tipo: pedido.tipo,
            nota: pedido.nota,
            total: sumaDe(items),
            creadoEn: pedido.creadoEn,
            creadoPorId: cuentaRamiro.id,
            ...pedido.resto,
            items: { createMany: { data: [...items, ...porPiezas] } },
          },
        });
      }

      // --- Numeración por fecha, como el talonario ----------------------
      // (Primero se corren todos lejos, para no chocar con el índice único.)
      await tx.$executeRaw`UPDATE ventas SET numero = numero + 1000000 WHERE comercio_id = ${comercio.id} AND numero IS NOT NULL`;
      await tx.$executeRaw`UPDATE ventas v JOIN (SELECT id, ROW_NUMBER() OVER (ORDER BY creado_en, id) AS n FROM ventas WHERE comercio_id = ${comercio.id} AND es_saldo_inicial = false) x ON x.id = v.id SET v.numero = x.n`;
      await tx.$executeRaw`UPDATE pagos SET numero = numero + 1000000 WHERE comercio_id = ${comercio.id}`;
      await tx.$executeRaw`UPDATE pagos p JOIN (SELECT id, ROW_NUMBER() OVER (ORDER BY creado_en, id) AS n FROM pagos WHERE comercio_id = ${comercio.id}) x ON x.id = p.id SET p.numero = x.n`;
      const [{ ventas, pagos }] = await tx.$queryRaw<
        { ventas: number; pagos: number }[]
      >`SELECT (SELECT COALESCE(MAX(numero), 0) FROM ventas WHERE comercio_id = ${comercio.id}) AS ventas, (SELECT COALESCE(MAX(numero), 0) FROM pagos WHERE comercio_id = ${comercio.id}) AS pagos`;
      await tx.comercio.update({
        where: { id: comercio.id },
        data: {
          ultimaVentaNumero: Number(ventas),
          ultimoPagoNumero: Number(pagos),
          ultimaCompraNumero: numeroCompra,
          ultimoPedidoNumero: pedidos.length,
          // La demo muestra todo: cada función prendida, aunque antes se
          // haya apagado alguna en Configuración.
          usaFiado: true,
          usaWhatsapp: true,
          usaStock: true,
          usaCosto: true,
          vendePorPeso: true,
          recibePedidos: true,
        },
      });

      await tx.auditoria.create({
        data: {
          comercioId: comercio.id,
          usuarioId: dueno.id,
          accion: 'DATOS_DE_DEMOSTRACION_CARGADOS',
          entidad: 'comercio',
          entidadId: comercio.id,
        },
      });
    },
    { timeout: 60_000 },
  );

  console.log(
    `Demo cargada. Cuenta de cliente: ${EMAIL_CLIENTE} / ${PASSWORD_DEMO} (Ramiro Sosa).`,
  );
}

main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
