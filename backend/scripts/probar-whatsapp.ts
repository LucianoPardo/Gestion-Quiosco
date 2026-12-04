// Prueba la conexión con WhatsApp mandando un mensaje, sin abrir la app.
//
//   npm run whatsapp:probar -- "11 5555-0101"                (hello_world)
//   npm run whatsapp:probar -- "11 5555-0101" aviso_deuda    (una plantilla nuestra)
//
// Usa el token y el número del .env. Sin ellos, simula el envío.
import 'dotenv/config';
import { crearCanalWhatsapp } from '../src/whatsapp/crear-canal.js';
import { aNumeroWhatsapp } from '../src/whatsapp/telefono-whatsapp.js';

/** Datos de ejemplo para cada plantilla, en el orden de {{1}}, {{2}}, ... */
const EJEMPLOS: Record<string, string[]> = {
  hello_world: [],
  aviso_deuda: ['Carlos', 'Almacén La Esquina', '$12.400'],
  comprobante_compra: ['Carlos', 'Almacén La Esquina', '$2.400', '$14.800'],
  comprobante_pago: ['Carlos', 'Almacén La Esquina', '$5.000', '$9.800'],
  recordatorio_plazo: ['Carlos', 'Almacén La Esquina', '10/12/2026', '$5.000'],
};

async function main(): Promise<void> {
  const [telefono, plantilla = 'hello_world'] = process.argv.slice(2);
  const para = aNumeroWhatsapp(telefono);
  if (!para) {
    console.error(
      'Escribí un teléfono con código de área, por ejemplo: npm run whatsapp:probar -- "11 5555-0101"',
    );
    process.exitCode = 1;
    return;
  }
  const parametros = EJEMPLOS[plantilla];
  if (!parametros) {
    console.error(
      `No conozco la plantilla "${plantilla}". Opciones: ${Object.keys(EJEMPLOS).join(', ')}`,
    );
    process.exitCode = 1;
    return;
  }

  const canal = crearCanalWhatsapp(process.env);
  console.log(`Canal: ${canal.descripcion}`);
  console.log(`Mandando "${plantilla}" a ${para}...`);
  const resultado = await canal.enviarPlantilla({
    para,
    plantilla,
    // hello_world es la plantilla de ejemplo de Meta, en inglés.
    idioma:
      plantilla === 'hello_world'
        ? 'en_US'
        : process.env.WHATSAPP_IDIOMA?.trim() || 'es_AR',
    parametros,
  });
  if (resultado.ok) {
    console.log(`Listo: WhatsApp lo aceptó (id ${resultado.idExterno}).`);
  } else {
    console.error(`No salió: ${resultado.error}`);
    process.exitCode = 1;
  }
}

void main();
