import { crc32, inflateRawSync } from 'node:zlib';
import { armarZip } from './zip.js';
import { armarXlsx, escapar, nombreDeHoja, referencia } from './xlsx.js';

/**
 * Lee un .zip como lo haría Excel: busca el índice al final y, con él,
 * cada archivo. Verifica que el CRC de cada uno coincida.
 */
function leerZip(zip: Buffer): Map<string, string> {
  const fin = zip.length - 22;
  expect(zip.readUInt32LE(fin)).toBe(0x06054b50);
  const cantidad = zip.readUInt16LE(fin + 10);
  let posicion = zip.readUInt32LE(fin + 16);
  const archivos = new Map<string, string>();
  for (let i = 0; i < cantidad; i++) {
    expect(zip.readUInt32LE(posicion)).toBe(0x02014b50);
    const crc = zip.readUInt32LE(posicion + 16);
    const comprimido = zip.readUInt32LE(posicion + 20);
    const largoNombre = zip.readUInt16LE(posicion + 28);
    const local = zip.readUInt32LE(posicion + 42);
    const nombre = zip.toString(
      'utf8',
      posicion + 46,
      posicion + 46 + largoNombre,
    );

    expect(zip.readUInt32LE(local)).toBe(0x04034b50);
    const inicio = local + 30 + zip.readUInt16LE(local + 26);
    const contenido = inflateRawSync(zip.subarray(inicio, inicio + comprimido));
    expect(crc32(contenido)).toBe(crc);
    archivos.set(nombre, contenido.toString('utf8'));
    posicion += 46 + largoNombre;
  }
  return archivos;
}

const FECHA = new Date(2026, 11, 9, 15, 30, 0);

describe('armarZip', () => {
  it('guarda cada archivo y se puede volver a leer', () => {
    const zip = armarZip(
      [
        { nombre: 'a.txt', contenido: Buffer.from('hola') },
        { nombre: 'carpeta/b.xml', contenido: Buffer.from('<x>ñandú</x>') },
      ],
      FECHA,
    );
    const archivos = leerZip(zip);
    expect([...archivos.keys()]).toEqual(['a.txt', 'carpeta/b.xml']);
    expect(archivos.get('carpeta/b.xml')).toBe('<x>ñandú</x>');
  });
});

describe('armarXlsx', () => {
  const planilla = leerZip(
    armarXlsx(
      [
        {
          nombre: 'Mercadería',
          columnas: [
            { titulo: 'Producto', ancho: 30 },
            { titulo: 'Stock', ancho: 8, formato: 'entero' },
            { titulo: 'Valor', ancho: 14, formato: 'importe' },
            { titulo: 'Última venta', ancho: 12, formato: 'dia' },
          ],
          filas: [
            ['Alfajor <triple> & cía', 12, '8400.50', '2026-12-01'],
            ['Chicle', null, 'sin costo', null],
          ],
          totales: [
            ['Total', 12, '8400.50', null],
            ['En kilos', 3.4, null, null],
          ],
        },
        { nombre: 'Compras: diciembre', columnas: [], filas: [] },
      ],
      FECHA,
    ),
  );

  it('tiene las partes que pide Excel, con una hoja por cada una', () => {
    expect([...planilla.keys()]).toEqual([
      '[Content_Types].xml',
      '_rels/.rels',
      'xl/workbook.xml',
      'xl/_rels/workbook.xml.rels',
      'xl/styles.xml',
      'xl/worksheets/sheet1.xml',
      'xl/worksheets/sheet2.xml',
    ]);
    expect(planilla.get('[Content_Types].xml')).toContain(
      '/xl/worksheets/sheet2.xml',
    );
    // El nombre de la hoja sin ":" (Excel no lo acepta).
    expect(planilla.get('xl/workbook.xml')).toContain(
      '<sheet name="Compras  diciembre" sheetId="2" r:id="rId2"/>',
    );
    expect(planilla.get('xl/_rels/workbook.xml.rels')).toContain(
      'Id="rId3" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles"',
    );
  });

  it('escribe los títulos, los números como números y las fechas como fechas', () => {
    const hoja = planilla.get('xl/worksheets/sheet1.xml')!;
    // Títulos en negrita con fondo (estilo 1).
    expect(hoja).toContain(
      '<c r="A1" t="inlineStr" s="1"><is><t xml:space="preserve">Producto</t></is></c>',
    );
    // El texto, escapado.
    expect(hoja).toContain('Alfajor &lt;triple&gt; &amp; cía');
    // Entero (3), importe (2) y fecha (4): 01/12/2026 es el día 46357.
    expect(hoja).toContain('<c r="B2" s="3"><v>12</v></c>');
    expect(hoja).toContain('<c r="C2" s="2"><v>8400.5</v></c>');
    expect(hoja).toContain('<c r="D2" s="4"><v>46357</v></c>');
    // Un texto en una columna de importes queda como texto; null, vacía.
    expect(hoja).toContain(
      '<c r="C3" t="inlineStr" s="0"><is><t xml:space="preserve">sin costo</t></is></c>',
    );
    expect(hoja).not.toContain('r="B3"');
    // El total, en negrita.
    expect(hoja).toContain(
      '<c r="A4" t="inlineStr" s="5"><is><t xml:space="preserve">Total</t></is></c>',
    );
    expect(hoja).toContain('<c r="C4" s="6"><v>8400.5</v></c>');
    // Puede haber más de uno, uno abajo del otro.
    expect(hoja).toContain('<c r="B5" s="7"><v>3.4</v></c>');
    // La fila de títulos queda fija al bajar.
    expect(hoja).toContain('state="frozen"');
    expect(hoja).toContain('<col min="1" max="1" width="30" customWidth="1"/>');
  });
});

describe('ayudas', () => {
  it('referencia: columna y fila a "A1"', () => {
    expect(referencia(0, 1)).toBe('A1');
    expect(referencia(25, 3)).toBe('Z3');
    expect(referencia(26, 3)).toBe('AA3');
    expect(referencia(27, 10)).toBe('AB10');
  });

  it('nombreDeHoja: saca lo que Excel no acepta y corta a 31', () => {
    expect(nombreDeHoja('Mes 2026/12')).toBe('Mes 2026 12');
    expect(nombreDeHoja('x'.repeat(40))).toHaveLength(31);
    expect(nombreDeHoja('[]')).toBe('Hoja');
  });

  it('escapar: XML válido aunque el texto traiga cualquier cosa', () => {
    expect(escapar('a "b" <c> & d')).toBe('a &quot;b&quot; &lt;c&gt; &amp; d');
    expect(escapar('con\u0001control')).toBe('concontrol');
  });
});
