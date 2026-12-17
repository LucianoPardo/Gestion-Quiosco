import { armarZip } from './zip.js';

/**
 * Una planilla de Excel (.xlsx) armada a mano, sin librerías.
 *
 * Un .xlsx es un .zip con archivos XML adentro: uno que dice qué hojas
 * hay, uno con los estilos (negrita, formato de pesos y de fecha) y uno
 * por hoja con sus celdas. Se arma solo lo necesario para que la abran
 * Excel, Google Sheets y LibreOffice.
 */

/** Cómo se muestran los números de una columna. */
export type Formato =
  | 'texto'
  | 'entero'
  /** Unidades o kilos: con decimales solo si los tiene (12 o 3,4). */
  | 'cantidad'
  | 'importe'
  | 'dia';

export interface Columna {
  titulo: string;
  /** Ancho en caracteres (aprox.). */
  ancho: number;
  /** Por defecto, texto. */
  formato?: Formato;
}

/**
 * Lo que va en una celda. En una columna de importes o de cantidades, un
 * número (o un texto como "1200.50") se guarda como número, para que se
 * pueda sumar en Excel. En una columna de días, "AAAA-MM-DD" se guarda
 * como fecha. Cualquier otro texto queda como texto.
 */
export type Valor = string | number | null;

export interface Hoja {
  /** Hasta 31 caracteres (lo corta si es más largo). */
  nombre: string;
  columnas: Columna[];
  filas: Valor[][];
  /** Filas finales en negrita, para los totales. */
  totales?: Valor[][];
}

const TIPO_HOJA =
  'application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml';

/** Tipo del archivo, para la respuesta HTTP. */
export const TIPO_XLSX =
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';

// Estilos de las celdas: su posición en <cellXfs> de styles.xml.
const ESTILO_TITULO = 1;
const ESTILO: Record<Formato, number> = {
  texto: 0,
  // El formato "General": el mismo estilo que el texto.
  cantidad: 0,
  importe: 2,
  entero: 3,
  dia: 4,
};
/** Los mismos, en negrita (para la fila de totales). */
const ESTILO_NEGRITA: Record<Formato, number> = {
  texto: 5,
  cantidad: 5,
  importe: 6,
  entero: 7,
  dia: 8,
};

const ESTILOS_XML = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
<numFmts count="2"><numFmt numFmtId="164" formatCode="&quot;$ &quot;#,##0.00"/><numFmt numFmtId="165" formatCode="dd/mm/yyyy"/></numFmts>
<fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font></fonts>
<fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FFFCE8D5"/><bgColor indexed="64"/></patternFill></fill></fills>
<borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders>
<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>
<cellXfs count="9">
<xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>
<xf numFmtId="0" fontId="1" fillId="2" borderId="0" xfId="0" applyFont="1" applyFill="1"/>
<xf numFmtId="164" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/>
<xf numFmtId="3" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/>
<xf numFmtId="165" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/>
<xf numFmtId="0" fontId="1" fillId="0" borderId="0" xfId="0" applyFont="1"/>
<xf numFmtId="164" fontId="1" fillId="0" borderId="0" xfId="0" applyFont="1" applyNumberFormat="1"/>
<xf numFmtId="3" fontId="1" fillId="0" borderId="0" xfId="0" applyFont="1" applyNumberFormat="1"/>
<xf numFmtId="165" fontId="1" fillId="0" borderId="0" xfId="0" applyFont="1" applyNumberFormat="1"/>
</cellXfs>
<cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles>
</styleSheet>`;

/** Arma el archivo .xlsx con estas hojas. */
export function armarXlsx(hojas: Hoja[], fecha: Date): Buffer {
  const nombres = hojas.map((hoja) => nombreDeHoja(hoja.nombre));
  const archivos: Array<[string, string]> = [
    [
      '[Content_Types].xml',
      xml(
        `<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">` +
          `<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>` +
          `<Default Extension="xml" ContentType="application/xml"/>` +
          `<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>` +
          `<Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>` +
          hojas
            .map(
              (_, i) =>
                `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="${TIPO_HOJA}"/>`,
            )
            .join('') +
          `</Types>`,
      ),
    ],
    [
      '_rels/.rels',
      xml(
        `<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">` +
          `<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>` +
          `</Relationships>`,
      ),
    ],
    [
      'xl/workbook.xml',
      xml(
        `<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">` +
          `<sheets>` +
          nombres
            .map(
              (nombre, i) =>
                `<sheet name="${escapar(nombre)}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`,
            )
            .join('') +
          `</sheets></workbook>`,
      ),
    ],
    [
      'xl/_rels/workbook.xml.rels',
      xml(
        `<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">` +
          hojas
            .map(
              (_, i) =>
                `<Relationship Id="rId${i + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`,
            )
            .join('') +
          `<Relationship Id="rId${hojas.length + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>` +
          `</Relationships>`,
      ),
    ],
    ['xl/styles.xml', ESTILOS_XML],
    ...hojas.map((hoja, i): [string, string] => [
      `xl/worksheets/sheet${i + 1}.xml`,
      hojaXml(hoja),
    ]),
  ];
  return armarZip(
    archivos.map(([nombre, contenido]) => ({
      nombre,
      contenido: Buffer.from(contenido, 'utf8'),
    })),
    fecha,
  );
}

/** Una hoja: los títulos (en negrita, fijos al bajar), las filas y los totales. */
function hojaXml(hoja: Hoja): string {
  const filas: string[] = [];
  const formatos = hoja.columnas.map((c) => c.formato ?? 'texto');

  filas.push(
    fila(
      1,
      hoja.columnas.map((columna, i) =>
        celdaDeTexto(referencia(i, 1), columna.titulo, ESTILO_TITULO),
      ),
    ),
  );
  hoja.filas.forEach((valores, j) => {
    filas.push(fila(j + 2, celdas(valores, formatos, j + 2, false)));
  });
  (hoja.totales ?? []).forEach((valores, j) => {
    const numero = hoja.filas.length + 2 + j;
    filas.push(fila(numero, celdas(valores, formatos, numero, true)));
  });

  const columnas = hoja.columnas
    .map(
      (columna, i) =>
        `<col min="${i + 1}" max="${i + 1}" width="${columna.ancho}" customWidth="1"/>`,
    )
    .join('');
  return xml(
    `<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">` +
      `<sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews>` +
      `<sheetFormatPr defaultRowHeight="15"/>` +
      `<cols>${columnas}</cols>` +
      `<sheetData>${filas.join('')}</sheetData>` +
      `</worksheet>`,
  );
}

function fila(numero: number, celdasXml: string[]): string {
  return `<row r="${numero}">${celdasXml.join('')}</row>`;
}

function celdas(
  valores: Valor[],
  formatos: Formato[],
  numeroDeFila: number,
  negrita: boolean,
): string[] {
  const resultado: string[] = [];
  valores.forEach((valor, i) => {
    if (valor === null || valor === '') return;
    const ref = referencia(i, numeroDeFila);
    const estilos = negrita ? ESTILO_NEGRITA : ESTILO;
    const numero = comoNumero(valor, formatos[i] ?? 'texto');
    if (numero !== null) {
      resultado.push(
        `<c r="${ref}" s="${estilos[formatos[i]]}"><v>${numero}</v></c>`,
      );
    } else {
      resultado.push(celdaDeTexto(ref, String(valor), estilos.texto));
    }
  });
  return resultado;
}

/**
 * El número que se guarda en la celda, o null si va como texto. Las
 * fechas, en Excel, son la cantidad de días desde el 30/12/1899.
 */
function comoNumero(valor: Valor, formato: Formato): number | null {
  if (formato === 'texto' || valor === null) return null;
  if (formato === 'dia') {
    if (typeof valor !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(valor)) {
      return null;
    }
    const [anio, mes, dia] = valor.split('-').map(Number);
    return (Date.UTC(anio, mes - 1, dia) - Date.UTC(1899, 11, 30)) / 86_400_000;
  }
  if (typeof valor === 'number') {
    return Number.isFinite(valor) ? valor : null;
  }
  return /^-?\d+(\.\d+)?$/.test(valor.trim()) ? Number(valor) : null;
}

function celdaDeTexto(ref: string, texto: string, estilo: number): string {
  return `<c r="${ref}" t="inlineStr" s="${estilo}"><is><t xml:space="preserve">${escapar(texto)}</t></is></c>`;
}

/** "A1", "B7", "AA3"... a partir de la columna (desde 0) y la fila. */
export function referencia(columna: number, fila: number): string {
  let letras = '';
  let n = columna + 1;
  while (n > 0) {
    const resto = (n - 1) % 26;
    letras = String.fromCharCode(65 + resto) + letras;
    n = Math.floor((n - 1) / 26);
  }
  return `${letras}${fila}`;
}

/** Excel no acepta en el nombre de una hoja [ ] : * ? / \ ni más de 31 letras. */
export function nombreDeHoja(nombre: string): string {
  const limpio = nombre.replace(/[[\]:*?/\\]/g, ' ').trim();
  return (limpio || 'Hoja').slice(0, 31);
}

/**
 * Escapa lo que no puede ir tal cual en un XML, y saca los caracteres de
 * control que el XML no admite (un nombre de producto podría traer uno).
 */
export function escapar(texto: string): string {
  return (
    texto
      // eslint-disable-next-line no-control-regex
      .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
  );
}

function xml(cuerpo: string): string {
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n${cuerpo}`;
}
