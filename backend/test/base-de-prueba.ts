import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { parse } from 'dotenv';
import { PrismaClient } from '../src/generated/prisma/client.js';
import { crearAdaptadorMysql } from '../src/prisma/adaptador-mysql.js';

/**
 * Base de datos de las pruebas de punta a punta: gestion_quiosco_test.
 *
 * Es una base APARTE: las pruebas la vacían y la vuelven a llenar con los
 * datos de ejemplo, así que nunca se usa la base de desarrollo. Por
 * seguridad, todo lo que borra datos se niega a seguir si el nombre de la
 * base no termina en "_test".
 *
 * La dirección se arma con la misma de DATABASE_URL (usuario, clave,
 * servidor) cambiando solo el nombre de la base. Se puede indicar otra con
 * TEST_DATABASE_URL.
 */
export function urlBaseDePrueba(): string {
  const archivo = parse(readFileSync('.env'));
  const explicita = process.env.TEST_DATABASE_URL ?? archivo.TEST_DATABASE_URL;
  const url = new URL(explicita ?? archivo.DATABASE_URL);
  if (!explicita) url.pathname = '/gestion_quiosco_test';
  exigirBaseDePrueba(url.pathname.slice(1));
  return url.toString();
}

export function exigirBaseDePrueba(nombre: string): void {
  if (!nombre.endsWith('_test')) {
    throw new Error(
      `Las pruebas solo corren contra una base terminada en "_test" (se recibió "${nombre}")`,
    );
  }
}

/**
 * El código del comercio de los datos de ejemplo (Almacén La Esquina) en
 * la base de prueba. En la API los comercios van por su código, no por el
 * id de la base.
 */
export const COMERCIO = 'a1a1a1a1a1a1';

const TABLAS = [
  'mensajes_whatsapp',
  'pedido_items',
  'pedidos',
  'consumos_tanda',
  'tandas',
  'movimientos_stock',
  'compra_items',
  'compras',
  'proveedores',
  'auditoria',
  'venta_items',
  'pagos',
  'ventas',
  'condiciones_credito',
  'productos',
  'clientes',
  'miembros_comercio',
  'comercios',
  'fotos_usuario',
  'usuarios',
];

/**
 * Deja la base de prueba como recién creada con los datos de ejemplo:
 * vacía todas las tablas y corre el seed. Cada archivo de pruebas la
 * llama al empezar, así no depende de lo que hizo otro.
 */
export async function reiniciarBase(): Promise<void> {
  const url = urlBaseDePrueba();
  const prisma = new PrismaClient({ adapter: crearAdaptadorMysql(url) });
  try {
    // Todo en la misma conexión: SET FOREIGN_KEY_CHECKS vale por conexión.
    // Con la máquina cargada, vaciar las tablas puede pasar de los 5 s que
    // Prisma le da por defecto a una transacción: se le dan 60.
    await prisma.$transaction(
      async (tx) => {
        const [{ base }] = await tx.$queryRaw<
          { base: string }[]
        >`SELECT DATABASE() AS base`;
        exigirBaseDePrueba(base);
        await tx.$executeRawUnsafe('SET FOREIGN_KEY_CHECKS = 0');
        for (const tabla of TABLAS) {
          await tx.$executeRawUnsafe(`TRUNCATE TABLE \`${tabla}\``);
        }
        await tx.$executeRawUnsafe('SET FOREIGN_KEY_CHECKS = 1');
      },
      { timeout: 60_000 },
    );
  } finally {
    await prisma.$disconnect();
  }
  // El tsx del proyecto, directo con node: `npx` a veces tarda un minuto
  // solo en arrancar.
  execFileSync(
    process.execPath,
    ['node_modules/tsx/dist/cli.mjs', 'prisma/seed.ts'],
    { env: { ...process.env, DATABASE_URL: url }, stdio: 'pipe' },
  );

  // El seed le da al comercio un código al azar; las pruebas necesitan
  // saber cuál es para armar las direcciones (/api/comercios/<código>/...).
  const db = new PrismaClient({ adapter: crearAdaptadorMysql(url) });
  try {
    await db.comercio.update({
      where: { id: 1 },
      data: { idPublico: COMERCIO },
    });
  } finally {
    await db.$disconnect();
  }
}
