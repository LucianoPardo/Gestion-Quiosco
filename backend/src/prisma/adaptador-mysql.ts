import { PrismaMariaDb } from '@prisma/adapter-mariadb';

/**
 * Crea el adaptador que Prisma 7 usa para hablar con MySQL a partir de
 * DATABASE_URL (mysql://usuario:contraseña@host:puerto/base).
 * Lo usan tanto la aplicación como el script de datos de prueba.
 */
export function crearAdaptadorMysql(databaseUrl: string): PrismaMariaDb {
  const url = new URL(databaseUrl);
  return new PrismaMariaDb({
    host: url.hostname,
    port: Number(url.port || 3306),
    user: decodeURIComponent(url.username),
    password: decodeURIComponent(url.password),
    database: url.pathname.replace(/^\//, ''),
    connectionLimit: 5,
    // MySQL 8/9 autentica con caching_sha2_password. Sin TLS (conexión
    // local), el conector necesita pedirle al servidor su clave pública.
    allowPublicKeyRetrieval: true,
  });
}
