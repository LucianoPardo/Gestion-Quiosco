import { execSync } from 'node:child_process';
import { urlBaseDePrueba } from './base-de-prueba.js';

/**
 * Se ejecuta una vez antes de todas las pruebas de punta a punta: aplica
 * las migraciones a la base de prueba (crea o actualiza las tablas). No
 * borra nada.
 */
export default function prepararBase(): void {
  execSync('npx prisma migrate deploy', {
    env: { ...process.env, DATABASE_URL: urlBaseDePrueba() },
    stdio: 'pipe',
  });
}
