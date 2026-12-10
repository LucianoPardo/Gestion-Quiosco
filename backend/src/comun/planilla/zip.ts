import { crc32, deflateRawSync } from 'node:zlib';

/** Un archivo que va adentro del .zip. */
export interface ArchivoDelZip {
  /** Su ruta adentro del .zip (ej.: "xl/workbook.xml"). */
  nombre: string;
  contenido: Buffer;
}

/**
 * Arma un .zip (comprimido con "deflate", lo que usan todos los .zip).
 * Alcanza para una planilla de Excel, que por dentro es un .zip con
 * algunos archivos de texto: no hace falta una librería para eso.
 *
 * Formato: por cada archivo, un encabezado y su contenido comprimido; al
 * final, el "índice" (directorio central) con dónde empieza cada uno.
 */
export function armarZip(archivos: ArchivoDelZip[], fecha: Date): Buffer {
  const { hora, dia } = fechaDos(fecha);
  const partes: Buffer[] = [];
  const indice: Buffer[] = [];
  let posicion = 0;

  for (const archivo of archivos) {
    const nombre = Buffer.from(archivo.nombre, 'utf8');
    const comprimido = deflateRawSync(archivo.contenido);
    const datos = {
      crc: crc32(archivo.contenido),
      comprimido: comprimido.length,
      original: archivo.contenido.length,
    };

    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0); // "PK\3\4": empieza un archivo
    local.writeUInt16LE(20, 4); // versión necesaria (2.0)
    local.writeUInt16LE(0x0800, 6); // nombres en UTF-8
    local.writeUInt16LE(8, 8); // deflate
    local.writeUInt16LE(hora, 10);
    local.writeUInt16LE(dia, 12);
    local.writeUInt32LE(datos.crc, 14);
    local.writeUInt32LE(datos.comprimido, 18);
    local.writeUInt32LE(datos.original, 22);
    local.writeUInt16LE(nombre.length, 26);
    local.writeUInt16LE(0, 28); // sin campos extra
    partes.push(local, nombre, comprimido);

    const entrada = Buffer.alloc(46);
    entrada.writeUInt32LE(0x02014b50, 0); // "PK\1\2": entrada del índice
    entrada.writeUInt16LE(20, 4); // hecho con la versión 2.0
    entrada.writeUInt16LE(20, 6);
    entrada.writeUInt16LE(0x0800, 8);
    entrada.writeUInt16LE(8, 10);
    entrada.writeUInt16LE(hora, 12);
    entrada.writeUInt16LE(dia, 14);
    entrada.writeUInt32LE(datos.crc, 16);
    entrada.writeUInt32LE(datos.comprimido, 20);
    entrada.writeUInt32LE(datos.original, 24);
    entrada.writeUInt16LE(nombre.length, 28);
    // 30-41: campos extra, comentario, disco y atributos (todo en 0).
    entrada.writeUInt32LE(posicion, 42); // dónde empieza su encabezado
    indice.push(entrada, nombre);

    posicion += local.length + nombre.length + comprimido.length;
  }

  const tamanioIndice = indice.reduce((suma, parte) => suma + parte.length, 0);
  const fin = Buffer.alloc(22);
  fin.writeUInt32LE(0x06054b50, 0); // "PK\5\6": fin del índice
  fin.writeUInt16LE(archivos.length, 8);
  fin.writeUInt16LE(archivos.length, 10);
  fin.writeUInt32LE(tamanioIndice, 12);
  fin.writeUInt32LE(posicion, 16);

  return Buffer.concat([...partes, ...indice, fin]);
}

/** La fecha y la hora como las guarda un .zip (el formato de MS-DOS). */
function fechaDos(fecha: Date): { hora: number; dia: number } {
  const anio = Math.max(fecha.getFullYear(), 1980);
  return {
    hora:
      (fecha.getHours() << 11) |
      (fecha.getMinutes() << 5) |
      Math.floor(fecha.getSeconds() / 2),
    dia: ((anio - 1980) << 9) | ((fecha.getMonth() + 1) << 5) | fecha.getDate(),
  };
}
