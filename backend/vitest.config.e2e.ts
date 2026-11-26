import { defineConfig } from 'vitest/config';

/**
 * Pruebas de punta a punta: levantan la API entera contra la base
 * gestion_quiosco_test (ver test/base-de-prueba.ts).
 */
export default defineConfig({
  resolve: { tsconfigPaths: true },
  test: {
    globals: true,
    root: './',
    include: ['test/**/*.e2e-spec.ts'],
    // Aplica las migraciones a la base de prueba una vez, al empezar.
    globalSetup: ['./test/preparar-base.ts'],
    // Apunta la app a la base de prueba antes de cargarla.
    setupFiles: ['./test/entorno.ts'],
    // Todos los archivos usan la misma base: de a uno, nunca en paralelo.
    fileParallelism: false,
    // Reiniciar la base y correr el seed lleva unos segundos.
    hookTimeout: 120_000,
    testTimeout: 30_000,
  },
});
