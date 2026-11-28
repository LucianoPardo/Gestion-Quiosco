import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';

/**
 * En desarrollo, Vite sirve el front en http://localhost:5173 y le pasa
 * al backend (http://localhost:3000) todo lo que empieza con /api. Así,
 * para el navegador, el front y la API están en el mismo sitio: la cookie
 * de sesión viaja sola y no hace falta configurar CORS.
 */
export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    proxy: {
      '/api': 'http://localhost:3000',
    },
  },
  preview: {
    // Para compartir la app con un link público (ver compartir.mjs en la
    // raíz): Vite solo responde a las direcciones de esta lista, y los
    // links del túnel de Cloudflare terminan en trycloudflare.com.
    allowedHosts: ['.trycloudflare.com'],
  },
  build: {
    rolldownOptions: {
      output: {
        // Cada pantalla se baja aparte (ver App.tsx). Lo que comparten
        // varias va junto en un archivo, en lugar de un archivo por ícono
        // o por botón: menos pedidos al servidor.
        codeSplitting: {
          groups: [
            { name: 'iconos', test: /node_modules[\\/]lucide-react/ },
            { name: 'comunes', test: /src[\\/](componentes|utiles)[\\/]/ },
          ],
        },
      },
    },
  },
  test: {
    // describe/it/expect sin importarlos, igual que en el backend. (Además
    // evita un problema de Windows: si 'vitest' se carga dos veces, con
    // "D:" y con "d:", las pruebas fallan al arrancar.)
    globals: true,
    include: ['src/**/*.test.ts'],
  },
});
