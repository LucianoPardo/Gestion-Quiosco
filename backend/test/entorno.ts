import { urlBaseDePrueba } from './base-de-prueba.js';

// Se ejecuta antes de cada archivo de pruebas, ANTES de importar la app:
// la configuración (ConfigModule) lee las variables al cargarse, y las del
// entorno le ganan a las del archivo .env. Así la app usa la base de prueba.
process.env.DATABASE_URL = urlBaseDePrueba();
process.env.NODE_ENV = 'test';
