// =====================================================================
// Datos de prueba para desarrollo y para la demostración.
// Ejecutar con:  npx prisma db seed
//
// Crea un comercio con su dueño, un empleado, productos y tres clientes
// que muestran los distintos casos de crédito. Si los datos ya existen,
// no hace nada (para empezar de cero: npx prisma migrate reset).
// =====================================================================
import 'reflect-metadata';
import 'dotenv/config';
import { PasswordHasher } from '@nestjs/authentication';
import { PrismaClient } from '../src/generated/prisma/client.js';
import { crearAdaptadorMysql } from '../src/prisma/adaptador-mysql.js';
import { nuevoIdPublico } from '../src/comun/id-publico.js';

const EMAIL_DUENO = 'dueno@quiosco.test';
const EMAIL_EMPLEADO = 'empleado@quiosco.test';
const PASSWORD_DEMO = 'Demo1234!';

const prisma = new PrismaClient({
  adapter: crearAdaptadorMysql(process.env.DATABASE_URL ?? ''),
});

/** Fecha de hace `dias` días (o dentro de `dias` días si es negativo). */
function haceDias(dias: number): Date {
  return new Date(Date.now() - dias * 24 * 60 * 60 * 1000);
}

/** Solo la fecha (sin hora), para columnas DATE. */
function soloFecha(fecha: Date): Date {
  return new Date(fecha.toISOString().slice(0, 10));
}

async function main() {
  const existente = await prisma.usuario.findUnique({
    where: { email: EMAIL_DUENO },
  });
  if (existente) {
    console.log(
      'Los datos de prueba ya estaban cargados. No se modificó nada.',
    );
    return;
  }

  const passwordHash = await new PasswordHasher().hash(PASSWORD_DEMO);

  await prisma.$transaction(async (tx) => {
    // --- Dueño, comercio y empleado -----------------------------------
    const dueno = await tx.usuario.create({
      data: {
        idPublico: nuevoIdPublico(),
        email: EMAIL_DUENO,
        nombre: 'Rosa Medina',
        passwordHash,
      },
    });
    const comercio = await tx.comercio.create({
      data: {
        idPublico: nuevoIdPublico(),
        nombre: 'Almacén La Esquina',
        direccion: 'Av. Siempre Viva 742',
        creadoPorId: dueno.id,
      },
    });
    await tx.miembroComercio.create({
      data: {
        idPublico: nuevoIdPublico(),
        usuarioId: dueno.id,
        comercioId: comercio.id,
        rol: 'DUENO',
        creadoPorId: dueno.id,
      },
    });

    const empleado = await tx.usuario.create({
      data: {
        idPublico: nuevoIdPublico(),
        email: EMAIL_EMPLEADO,
        nombre: 'Tomás Herrera',
        passwordHash,
      },
    });
    await tx.miembroComercio.create({
      data: {
        idPublico: nuevoIdPublico(),
        usuarioId: empleado.id,
        comercioId: comercio.id,
        rol: 'EMPLEADO',
        puedeVender: true,
        puedeCobrar: true,
        creadoPorId: dueno.id,
      },
    });

    // --- Productos ------------------------------------------------------
    const catalogo: Array<[string, string]> = [
      ['Alfajor triple', '1200.00'],
      ['Gaseosa 500 ml', '2500.00'],
      ['Agua mineral 500 ml', '1500.00'],
      ['Galletitas dulces', '1800.00'],
      ['Yerba 1 kg', '6500.00'],
      ['Leche 1 L', '1700.00'],
      ['Pan (1/2 kg)', '1600.00'],
      ['Chicle', '400.00'],
    ];
    const productos = new Map<string, { id: number; precio: string }>();
    for (const [nombre, precio] of catalogo) {
      const p = await tx.producto.create({
        data: {
          idPublico: nuevoIdPublico(),
          comercioId: comercio.id,
          nombre,
          precio,
          creadoPorId: dueno.id,
        },
      });
      productos.set(nombre, { id: p.id, precio });
    }

    // --- Cliente 1: Marta, sin crédito (solo compra al contado) --------
    const marta = await tx.cliente.create({
      data: {
        idPublico: nuevoIdPublico(),
        comercioId: comercio.id,
        nombre: 'Marta Gómez',
        telefono: '11 5555-0101',
        notas: 'Vecina del 3°B',
        creadoPorId: dueno.id,
      },
    });
    const yerba = productos.get('Yerba 1 kg')!;
    // Cada comercio numera sus ventas y pagos desde el 1, en el orden en
    // que se hicieron (por eso esta, de hace 2 días, es la #2).
    await tx.venta.create({
      data: {
        idPublico: nuevoIdPublico(),
        comercioId: comercio.id,
        numero: 2,
        clienteId: marta.id,
        tipo: 'CONTADO',
        total: '6500.00',
        creadoPorId: empleado.id,
        creadoEn: haceDias(2),
        items: {
          create: {
            productoId: yerba.id,
            descripcion: 'Yerba 1 kg',
            precioUnitario: yerba.precio,
            cantidad: 1,
            subtotal: '6500.00',
          },
        },
      },
    });

    // --- Cliente 2: Carlos, crédito con límite de $50.000 --------------
    // Saldo: 12.500 (libreta) + 4.900 (venta) - 5.000 (pago) = 12.400
    const carlos = await tx.cliente.create({
      data: {
        idPublico: nuevoIdPublico(),
        comercioId: comercio.id,
        nombre: 'Carlos Ruiz',
        telefono: '11 5555-0202',
        creadoPorId: dueno.id,
        creadoEn: haceDias(30),
      },
    });
    await tx.condicionCredito.create({
      data: {
        clienteId: carlos.id,
        habilitado: true,
        limiteMonto: '50000.00',
        creadoPorId: dueno.id,
        creadoEn: haceDias(30),
      },
    });
    await tx.venta.create({
      data: {
        idPublico: nuevoIdPublico(),
        comercioId: comercio.id,
        clienteId: carlos.id,
        tipo: 'CREDITO',
        esSaldoInicial: true,
        total: '12500.00',
        creadoPorId: dueno.id,
        creadoEn: haceDias(30),
        items: {
          create: {
            descripcion: 'Saldo inicial (deuda de la libreta)',
            precioUnitario: '12500.00',
            cantidad: 1,
            subtotal: '12500.00',
          },
        },
      },
    });
    const alfajor = productos.get('Alfajor triple')!;
    const gaseosa = productos.get('Gaseosa 500 ml')!;
    await tx.venta.create({
      data: {
        idPublico: nuevoIdPublico(),
        comercioId: comercio.id,
        numero: 1,
        clienteId: carlos.id,
        tipo: 'CREDITO',
        total: '4900.00',
        creadoPorId: empleado.id,
        creadoEn: haceDias(10),
        items: {
          create: [
            {
              productoId: alfajor.id,
              descripcion: 'Alfajor triple',
              precioUnitario: alfajor.precio,
              cantidad: 2,
              subtotal: '2400.00',
            },
            {
              productoId: gaseosa.id,
              descripcion: 'Gaseosa 500 ml',
              precioUnitario: gaseosa.precio,
              cantidad: 1,
              subtotal: '2500.00',
            },
          ],
        },
      },
    });
    await tx.pago.create({
      data: {
        idPublico: nuevoIdPublico(),
        comercioId: comercio.id,
        numero: 2,
        clienteId: carlos.id,
        monto: '5000.00',
        medio: 'TRANSFERENCIA',
        creadoPorId: empleado.id,
        creadoEn: haceDias(5),
      },
    });

    // --- Cliente 3: Lucía, plazo de pago VENCIDO sin cumplir -----------
    // Debía pagar $20.000 hasta hace 5 días; desde que se fijó el plazo
    // pagó solo $5.000 -> NO puede fiar, solo comprar al contado.
    // Saldo: 30.000 (libreta) - 5.000 (pago) = 25.000
    const lucia = await tx.cliente.create({
      data: {
        idPublico: nuevoIdPublico(),
        comercioId: comercio.id,
        nombre: 'Lucía Fernández',
        telefono: '11 5555-0303',
        creadoPorId: dueno.id,
        creadoEn: haceDias(40),
      },
    });
    await tx.venta.create({
      data: {
        idPublico: nuevoIdPublico(),
        comercioId: comercio.id,
        clienteId: lucia.id,
        tipo: 'CREDITO',
        esSaldoInicial: true,
        total: '30000.00',
        creadoPorId: dueno.id,
        creadoEn: haceDias(40),
        items: {
          create: {
            descripcion: 'Saldo inicial (deuda de la libreta)',
            precioUnitario: '30000.00',
            cantidad: 1,
            subtotal: '30000.00',
          },
        },
      },
    });
    await tx.condicionCredito.create({
      data: {
        clienteId: lucia.id,
        habilitado: true,
        limiteMonto: '40000.00',
        plazoFecha: soloFecha(haceDias(5)),
        plazoMonto: '20000.00',
        plazoDesde: haceDias(35),
        creadoPorId: dueno.id,
        creadoEn: haceDias(35),
      },
    });
    await tx.pago.create({
      data: {
        idPublico: nuevoIdPublico(),
        comercioId: comercio.id,
        numero: 1,
        clienteId: lucia.id,
        monto: '5000.00',
        medio: 'EFECTIVO',
        creadoPorId: dueno.id,
        creadoEn: haceDias(20),
      },
    });

    // --- Venta al contado a consumidor final (sin cliente) -------------
    const chicle = productos.get('Chicle')!;
    await tx.venta.create({
      data: {
        idPublico: nuevoIdPublico(),
        comercioId: comercio.id,
        numero: 3,
        tipo: 'CONTADO',
        total: '800.00',
        creadoPorId: empleado.id,
        creadoEn: haceDias(1),
        items: {
          create: {
            productoId: chicle.id,
            descripcion: 'Chicle',
            precioUnitario: chicle.precio,
            cantidad: 2,
            subtotal: '800.00',
          },
        },
      },
    });

    // El talonario del comercio queda en el último número usado.
    await tx.comercio.update({
      where: { id: comercio.id },
      data: { ultimaVentaNumero: 3, ultimoPagoNumero: 2 },
    });

    await tx.auditoria.create({
      data: {
        comercioId: comercio.id,
        usuarioId: dueno.id,
        accion: 'DATOS_DE_PRUEBA_CARGADOS',
        entidad: 'comercio',
        entidadId: comercio.id,
      },
    });
  });

  console.log('Datos de prueba cargados:');
  console.log(`  Dueño:    ${EMAIL_DUENO} / ${PASSWORD_DEMO}`);
  console.log(`  Empleado: ${EMAIL_EMPLEADO} / ${PASSWORD_DEMO}`);
}

try {
  await main();
} finally {
  await prisma.$disconnect();
}
