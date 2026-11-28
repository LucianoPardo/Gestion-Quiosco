// =====================================================================
// Comparte la app con un link público, para que otras personas la
// prueben desde su celular o su compu sin instalar nada.
//
// Uso (desde esta carpeta):   node compartir.mjs
// Para cortar: Ctrl+C, o cerrar la ventana. El link deja de funcionar.
//
// Qué hace:
//   1. arma la versión final del front;
//   2. usa el backend si ya está andando, y si no, lo levanta;
//   3. sirve el front en http://localhost:4173 (y le pasa /api al backend);
//   4. abre un túnel gratis de Cloudflare (programa `cloudflared`, sin
//      cuenta) y muestra el link.
//
// El link funciona mientras esta compu esté prendida y esta ventana
// abierta. Cada vez que se arranca, el link es otro.
// =====================================================================
import { spawn, spawnSync } from 'node:child_process';
import { Resolver } from 'node:dns/promises';
import { existsSync } from 'node:fs';
import { join } from 'node:path';

const RAIZ = import.meta.dirname;
const BACKEND = join(RAIZ, 'backend');
const FRONTEND = join(RAIZ, 'frontend');
const SALUD = 'http://localhost:3000/api/salud';
const FRONT = 'http://localhost:4173';
const EN_WINDOWS = process.platform === 'win32';

/** Lo que levanta este script, para apagarlo al terminar. */
const procesos = [];
/** Ya se está cerrando (Ctrl+C o error): no avisar de nada más. */
let cerrando = false;

const esperar = (ms) => new Promise((listo) => setTimeout(listo, ms));

/** Corre un comando de npm y espera a que termine. */
function correrNpm(comando, carpeta) {
  return spawnSync(`npm ${comando}`, {
    cwd: carpeta,
    shell: true,
    encoding: 'utf8',
  });
}

/**
 * Levanta un programa en segundo plano y guarda sus últimos renglones,
 * para mostrarlos si algo falla. Se levanta el programa mismo (node o
 * cloudflared), sin pasar por la consola ni por npm: así, al terminar,
 * se apaga exactamente ese programa y ningún otro.
 */
function levantar(nombre, programa, args, carpeta = RAIZ) {
  const proceso = spawn(programa, args, {
    cwd: carpeta,
    stdio: ['ignore', 'pipe', 'pipe'],
    windowsHide: true,
  });
  const renglones = [];
  const guardar = (datos) => {
    for (const renglon of String(datos).split(/\r?\n/)) {
      if (renglon.trim()) renglones.push(renglon);
    }
    renglones.splice(0, renglones.length - 25);
  };
  proceso.stdout.on('data', guardar);
  proceso.stderr.on('data', guardar);
  const item = { nombre, proceso, renglones };
  procesos.push(item);
  return item;
}

const terminado = ({ proceso }) =>
  proceso.exitCode !== null || proceso.signalCode !== null;

/** Apaga lo que levantó este script (no toca lo que ya estaba andando). */
function apagarTodo() {
  for (const item of procesos) {
    if (!terminado(item)) item.proceso.kill();
  }
}

function fallar(mensaje, item) {
  if (cerrando) return;
  cerrando = true;
  console.error(`\n✖ ${mensaje}`);
  if (item?.renglones.length) {
    console.error(`\n  Lo último que mostró ${item.nombre}:`);
    for (const renglon of item.renglones) console.error(`    ${renglon}`);
  }
  apagarTodo();
  process.exit(1);
}

/**
 * Busca el programa `cloudflared`. En Windows, si se instaló con esta
 * ventana abierta, el PATH nuevo todavía no llegó acá: se lee también el
 * que quedó guardado en Windows.
 */
function buscarCloudflared() {
  if (process.env.CLOUDFLARED) return process.env.CLOUDFLARED;
  const nombre = EN_WINDOWS ? 'cloudflared.exe' : 'cloudflared';
  const carpetas = (process.env.PATH ?? '').split(EN_WINDOWS ? ';' : ':');
  if (EN_WINDOWS) {
    const guardado = spawnSync(
      'reg',
      ['query', 'HKCU\\Environment', '/v', 'Path'],
      { encoding: 'utf8' },
    ).stdout?.match(/Path\s+REG_(?:EXPAND_)?SZ\s+(.*)/i)?.[1];
    if (guardado) carpetas.push(...guardado.trim().split(';'));
  }
  for (const carpeta of carpetas) {
    if (!carpeta) continue;
    const conVariables = carpeta.replace(
      /%([^%]+)%/g,
      (_, variable) => process.env[variable] ?? '',
    );
    const ruta = join(conVariables, nombre);
    if (existsSync(ruta)) return ruta;
  }
  return null;
}

/** 'ok', 'sin-base' (anda pero no llega a MySQL) o 'apagado'. */
async function estadoBackend() {
  try {
    const respuesta = await fetch(SALUD, { signal: AbortSignal.timeout(3000) });
    return respuesta.ok ? 'ok' : 'sin-base';
  } catch {
    return 'apagado';
  }
}

/**
 * Pregunta directo al DNS de Cloudflare si el link ya está publicado. Si
 * se le pregunta a esta compu antes de tiempo, Windows (o el router) se
 * guarda un rato la respuesta "no existe", y el link no abre desde acá.
 */
async function publicado(link) {
  const dns = new Resolver({ timeout: 3000, tries: 1 });
  dns.setServers(['1.1.1.1', '1.0.0.1']);
  try {
    await dns.resolve4(new URL(link).hostname);
    return true;
  } catch {
    return false;
  }
}

async function responde(url) {
  try {
    const respuesta = await fetch(url, { signal: AbortSignal.timeout(5000) });
    return respuesta.ok;
  } catch {
    return false;
  }
}

/** Repite `revisar` cada segundo hasta que devuelva algo, o falla. */
async function hasta(revisar, { segundos, item, mensaje }) {
  for (let i = 0; i < segundos; i++) {
    const resultado = await revisar();
    if (resultado) return resultado;
    if (item && terminado(item)) fallar(`${item.nombre} se cerró solo.`, item);
    await esperar(1000);
  }
  fallar(mensaje, item);
}

/** Abre el túnel y devuelve el link cuando Cloudflare ya lo conectó. */
function abrirTunel(cloudflared) {
  const tunel = levantar('el túnel', cloudflared, [
    'tunnel',
    '--no-autoupdate',
    '--url',
    FRONT,
  ]);
  return new Promise((listo) => {
    let link = null;
    let conectado = false;
    const plazo = setTimeout(
      () =>
        fallar(
          'Cloudflare no respondió. Revisá la conexión a internet y probá de nuevo.',
          tunel,
        ),
      60_000,
    );
    const leer = (datos) => {
      const texto = String(datos);
      link ??= texto.match(/https:\/\/[a-z0-9-]+\.trycloudflare\.com/)?.[0];
      conectado ||= /Registered tunnel connection/i.test(texto);
      if (link && conectado) {
        clearTimeout(plazo);
        listo(link);
      }
    };
    tunel.proceso.stdout.on('data', leer);
    tunel.proceso.stderr.on('data', leer);
    tunel.proceso.once('exit', () => {
      if (!conectado) fallar('El túnel se cerró antes de dar el link.', tunel);
    });
  });
}

/**
 * Si algo que se levantó se cierra solo, se avisa y se apaga el resto.
 * Se espera un momento antes de avisar: con Ctrl+C, Windows también se
 * lo manda a estos programas, y alguno puede cerrarse antes de que este
 * script se entere del Ctrl+C.
 */
function vigilar(item, mensaje) {
  item.proceso.on('exit', () => setTimeout(() => fallar(mensaje, item), 500));
}

// Ctrl+C, cerrar la ventana o un error: se apaga lo que se levantó.
for (const senal of ['SIGINT', 'SIGTERM', 'SIGHUP']) {
  process.on(senal, () => {
    cerrando = true;
    apagarTodo();
    console.log('\nListo: se apagó todo y el link ya no funciona.');
    process.exit(0);
  });
}
process.on('exit', apagarTodo);

// ----- 1. El programa del túnel -----
const cloudflared = buscarCloudflared();
if (!cloudflared) {
  fallar(
    'No encuentro el programa cloudflared.\n' +
      '  Se baja gratis de https://github.com/cloudflare/cloudflared/releases\n' +
      '  (en Windows: cloudflared-windows-amd64.exe, renombrado a cloudflared.exe,\n' +
      '  en una carpeta que esté en el PATH). Si recién lo instalaste, cerrá y\n' +
      '  volvé a abrir la terminal.',
  );
}

// ----- 2. La versión final del front -----
console.log('1/4  Armando la versión final del front…');
const armado = correrNpm('run build', FRONTEND);
if (armado.status !== 0) {
  console.error(armado.stdout, armado.stderr);
  fallar('No se pudo armar el front (arriba está el error).');
}

// ----- 3. El backend -----
console.log('2/4  Backend…');
let estado = await estadoBackend();
if (estado === 'apagado') {
  console.log('     No estaba andando: lo armo y lo levanto.');
  const armadoBack = correrNpm('run build', BACKEND);
  if (armadoBack.status !== 0) {
    console.error(armadoBack.stdout, armadoBack.stderr);
    fallar('No se pudo armar el backend (arriba está el error).');
  }
  // Lo mismo que `npm run start:prod`, pero sin npm de por medio.
  const backend = levantar(
    'el backend',
    process.execPath,
    [join('dist', 'main.js')],
    BACKEND,
  );
  estado = await hasta(
    async () => {
      const ahora = await estadoBackend();
      return ahora === 'apagado' ? null : ahora;
    },
    { segundos: 120, item: backend, mensaje: 'El backend no arrancó.' },
  );
} else {
  console.log('     Ya estaba andando: uso ese.');
}
if (estado !== 'ok') {
  fallar(
    'El backend no llega a la base de datos: revisá que MySQL esté andando.',
  );
}

// ----- 4. El front, servido en el puerto 4173 -----
console.log('3/4  Front…');
if (await responde(FRONT)) {
  fallar(
    'El puerto 4173 ya está en uso. ¿Quedó abierto otro "node compartir.mjs"?\n' +
      '  Cerralo y probá de nuevo.',
  );
}
// Lo mismo que `npx vite preview`, pero sin npx de por medio.
const front = levantar(
  'el front',
  process.execPath,
  [
    join('node_modules', 'vite', 'bin', 'vite.js'),
    'preview',
    '--port',
    '4173',
    '--strictPort',
  ],
  FRONTEND,
);
await hasta(() => responde(FRONT), {
  segundos: 60,
  item: front,
  mensaje: 'El front no arrancó.',
});

// ----- 5. El túnel -----
console.log('4/4  Pidiéndole un link a Cloudflare…');
const link = await abrirTunel(cloudflared);
// Recién creado, el link tarda unos segundos en publicarse: primero se
// espera a que Cloudflare lo tenga, y recién ahí se prueba desde acá.
for (let i = 0; i < 60 && !(await publicado(link)); i++) await esperar(1000);
let anda = false;
for (let i = 0; i < 10 && !anda; i++) {
  anda = await responde(link);
  if (!anda) await esperar(1500);
}

console.log(`
  ==========================================================
    Link para compartir:

      ${link}
  ==========================================================
  ${anda ? '' : '(Desde esta compu todavía no abre: esperá un minuto y probalo.)\n  '}· Anda mientras esta compu esté prendida (sin suspender)
    y esta ventana abierta.
  · Para cortar: Ctrl+C. La próxima vez el link va a ser otro.
`);

// Si algo se cae mientras tanto, se avisa y se apaga el resto.
for (const item of procesos) {
  vigilar(item, `Se cerró ${item.nombre}: el link dejó de funcionar.`);
}
