/**
 * Lectura de extractos bancarios en CSV (o filas copiadas de Excel) para importar movimientos.
 * Todo es puro y sin dependencias para poder probarlo y usarlo igual en Android y en la web.
 */

export type ImportType = 'expense' | 'income';

export type ColumnMapping = {
  date: number;
  description: number;
  /** Una sola columna con el valor (con signo). */
  amount: number | null;
  /** O dos columnas: débitos (salidas) y créditos (entradas). */
  debit: number | null;
  credit: number | null;
};

export type ParsedRow = {
  /** Posición en el archivo (para identificar la fila). */
  line: number;
  occurred_on: string;
  description: string;
  /** Siempre positivo; el tipo dice si sale o entra. */
  amount: number;
  type: ImportType;
};

export type FileKind = 'text' | 'xlsx' | 'xls' | 'pdf';

/* ------------------------------------------------------------------ */
/* Texto                                                               */
/* ------------------------------------------------------------------ */

/** Reconoce archivos que no son texto por su firma, para dar un mensaje útil. */
export function detectFileKind(bytes: Uint8Array): FileKind {
  if (bytes[0] === 0x50 && bytes[1] === 0x4b) return 'xlsx';
  if (bytes[0] === 0xd0 && bytes[1] === 0xcf && bytes[2] === 0x11 && bytes[3] === 0xe0) return 'xls';
  if (bytes[0] === 0x25 && bytes[1] === 0x50 && bytes[2] === 0x44 && bytes[3] === 0x46) return 'pdf';
  return 'text';
}

/** Caracteres de Windows-1252 entre 0x80 y 0x9F (el resto coincide con Latin-1). */
const CP1252: Record<number, number> = {
  0x80: 0x20ac, 0x82: 0x201a, 0x83: 0x0192, 0x84: 0x201e, 0x85: 0x2026, 0x86: 0x2020, 0x87: 0x2021,
  0x88: 0x02c6, 0x89: 0x2030, 0x8a: 0x0160, 0x8b: 0x2039, 0x8c: 0x0152, 0x8e: 0x017d, 0x91: 0x2018,
  0x92: 0x2019, 0x93: 0x201c, 0x94: 0x201d, 0x95: 0x2022, 0x96: 0x2013, 0x97: 0x2014, 0x98: 0x02dc,
  0x99: 0x2122, 0x9a: 0x0161, 0x9b: 0x203a, 0x9c: 0x0153, 0x9e: 0x017e, 0x9f: 0x0178,
};

/** Decodifica UTF-8; devuelve null si los bytes no son UTF-8 válido. */
function decodeUtf8(bytes: Uint8Array): string | null {
  let out = '';
  let i = 0;
  while (i < bytes.length) {
    const b = bytes[i];
    let code: number;
    let extra: number;
    if (b < 0x80) {
      code = b;
      extra = 0;
    } else if (b >= 0xc2 && b < 0xe0) {
      code = b & 0x1f;
      extra = 1;
    } else if (b >= 0xe0 && b < 0xf0) {
      code = b & 0x0f;
      extra = 2;
    } else if (b >= 0xf0 && b < 0xf5) {
      code = b & 0x07;
      extra = 3;
    } else {
      return null;
    }
    for (let k = 1; k <= extra; k += 1) {
      const next = bytes[i + k];
      if (next === undefined || (next & 0xc0) !== 0x80) return null;
      code = (code << 6) | (next & 0x3f);
    }
    out += String.fromCodePoint(code);
    i += extra + 1;
  }
  return out;
}

/**
 * Convierte los bytes del archivo en texto. Los bancos en Colombia suelen exportar en Windows-1252
 * (tildes y ñ "raras" si se leen como UTF-8), así que si no es UTF-8 válido se lee así.
 */
export function decodeBytes(bytes: Uint8Array): string {
  const start = bytes[0] === 0xef && bytes[1] === 0xbb && bytes[2] === 0xbf ? 3 : 0;
  const body = bytes.subarray(start);
  const utf8 = decodeUtf8(body);
  if (utf8 !== null) return utf8;
  let out = '';
  for (const b of body) out += String.fromCharCode(CP1252[b] ?? b);
  return out;
}

/** El separador que más se repite de forma pareja en las primeras líneas. */
export function detectDelimiter(text: string): string {
  const lines = text
    .split(/\r?\n/)
    .filter((line) => line.trim())
    .slice(0, 20);
  let best = ',';
  let bestScore = 0;
  for (const delimiter of ['\t', ';', ',', '|']) {
    const counts = lines.map((line) => splitLine(line, delimiter).length - 1);
    const withIt = counts.filter((c) => c > 0);
    if (!withIt.length) continue;
    // Gana el que aparece en más líneas y, a igualdad, con más columnas
    const score = withIt.length * 100 + Math.min(...withIt);
    if (score > bestScore) {
      best = delimiter;
      bestScore = score;
    }
  }
  return best;
}

function splitLine(line: string, delimiter: string) {
  return parseCSV(line, delimiter)[0] ?? [];
}

/** Lee CSV con comillas ("a;b" es una sola celda, "" es una comilla). Omite líneas vacías. */
export function parseCSV(text: string, delimiter = detectDelimiter(text)): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let quoted = false;

  const pushRow = () => {
    row.push(cell);
    if (row.some((value) => value.trim())) rows.push(row.map((value) => value.trim()));
    row = [];
    cell = '';
  };

  for (let i = 0; i < text.length; i += 1) {
    const char = text[i];
    if (quoted) {
      if (char === '"') {
        if (text[i + 1] === '"') {
          cell += '"';
          i += 1;
        } else {
          quoted = false;
        }
      } else {
        cell += char;
      }
    } else if (char === '"' && !cell.trim()) {
      quoted = true;
      cell = '';
    } else if (char === delimiter) {
      row.push(cell);
      cell = '';
    } else if (char === '\n' || char === '\r') {
      if (char === '\r' && text[i + 1] === '\n') i += 1;
      pushRow();
    } else {
      cell += char;
    }
  }
  if (cell || row.length) pushRow();
  return rows;
}

/* ------------------------------------------------------------------ */
/* Valores y fechas                                                    */
/* ------------------------------------------------------------------ */

/**
 * "$ -1.234.567,89" → -1234567.89; "1,234.50" → 1234.5; "(45.000)" → -45000; "12.000-" → -12000.
 * En Colombia el punto suele separar miles; si solo hay un separador seguido de grupos de 3 dígitos,
 * se toma como separador de miles.
 */
export function parseAmount(raw: string): number | null {
  let text = raw.replace(/\s|\$|COP|USD/gi, '');
  if (!text) return null;
  let negative = false;
  if (/^\(.*\)$/.test(text)) {
    negative = true;
    text = text.slice(1, -1);
  }
  if (text.endsWith('-')) {
    negative = true;
    text = text.slice(0, -1);
  }
  if (text.startsWith('-')) {
    negative = !negative;
    text = text.slice(1);
  } else if (text.startsWith('+')) {
    text = text.slice(1);
  }
  if (!/^[\d.,]+$/.test(text) || !/\d/.test(text)) return null;

  const lastDot = text.lastIndexOf('.');
  const lastComma = text.lastIndexOf(',');
  let normalized: string;
  if (lastDot !== -1 && lastComma !== -1) {
    const decimal = lastDot > lastComma ? '.' : ',';
    const thousands = decimal === '.' ? ',' : '.';
    normalized = text.split(thousands).join('').replace(decimal, '.');
  } else if (lastDot !== -1 || lastComma !== -1) {
    const sep = lastDot !== -1 ? '.' : ',';
    const parts = text.split(sep);
    const isThousands = parts.length > 2 || (parts[0].length <= 3 && parts[0].length > 0 && parts[1].length === 3);
    normalized = isThousands ? parts.join('') : parts.join('.');
    if (!isThousands && parts.length > 2) return null;
  } else {
    normalized = text;
  }
  const value = Number(normalized);
  if (!Number.isFinite(value)) return null;
  const rounded = Math.round(value * 100) / 100;
  return negative ? -rounded : rounded;
}

const MONTHS: Record<string, number> = {
  ene: 1, jan: 1, feb: 2, mar: 3, abr: 4, apr: 4, may: 5, jun: 6, jul: 7, ago: 8, aug: 8,
  sep: 9, set: 9, oct: 10, nov: 11, dic: 12, dec: 12,
};

export type DateOrder = 'dmy' | 'mdy';

function pad(n: number) {
  return String(n).padStart(2, '0');
}

function buildDate(y: number, m: number, d: number) {
  if (y < 100) y += 2000;
  if (m < 1 || m > 12 || d < 1 || d > 31 || y < 1990 || y > 2100) return null;
  const date = new Date(y, m - 1, d);
  if (date.getMonth() !== m - 1) return null;
  return `${y}-${pad(m)}-${pad(d)}`;
}

/**
 * Fecha en formato ISO a partir de lo que traen los bancos: 30/11/2026, 2026-11-30, 20261130,
 * 30-nov-26, "30 de noviembre de 2026". Se ignora la hora si viene.
 */
export function parseDate(raw: string, order: DateOrder = 'dmy'): string | null {
  const text = raw.trim().toLowerCase().replace(/\s+\d{1,2}:\d{2}(:\d{2})?.*$/, '').replace(/t\d{2}:.*$/, '');
  if (!text) return null;

  let match = /^(\d{4})(\d{2})(\d{2})$/.exec(text);
  if (match) return buildDate(+match[1], +match[2], +match[3]);

  match = /^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})$/.exec(text);
  if (match) return buildDate(+match[1], +match[2], +match[3]);

  match = /^(\d{1,2})[-/.](\d{1,2})[-/.](\d{2}|\d{4})$/.exec(text);
  if (match) {
    const [a, b] = [+match[1], +match[2]];
    return order === 'mdy' ? buildDate(+match[3], a, b) : buildDate(+match[3], b, a);
  }

  match = /^(\d{1,2})(?:\s+de)?[\s\-/.]+([a-záéíóú]{3,})\.?(?:\s+de)?[\s\-/.]+(\d{2}|\d{4})$/.exec(text);
  if (match) {
    const month = MONTHS[match[2].slice(0, 3)];
    return month ? buildDate(+match[3], month, +match[1]) : null;
  }
  return null;
}

/** Si en una columna de fechas aparece un "13/01", el orden es mes/día. Por defecto, día/mes. */
export function detectDateOrder(values: string[]): DateOrder {
  for (const value of values) {
    const match = /^\s*(\d{1,2})[-/.](\d{1,2})[-/.]\d{2,4}/.exec(value);
    if (!match) continue;
    if (+match[1] > 12) return 'dmy';
    if (+match[2] > 12) return 'mdy';
  }
  return 'dmy';
}

/* ------------------------------------------------------------------ */
/* Columnas                                                            */
/* ------------------------------------------------------------------ */

function plain(text: string) {
  return text
    .toLowerCase()
    .replace(/[áàä]/g, 'a')
    .replace(/[éèë]/g, 'e')
    .replace(/[íìï]/g, 'i')
    .replace(/[óòö]/g, 'o')
    .replace(/[úùü]/g, 'u')
    .replace(/ñ/g, 'n');
}

const HEADER_PATTERNS = {
  date: /fecha|date|^dia$/,
  description: /descrip|concepto|detalle|comercio|movimiento|transacc|referencia|nombre|establecimiento|description/,
  amount: /valor|monto|importe|cantidad|amount|^total$/,
  debit: /debito|cargo|retiro|egreso|salida|debe/,
  credit: /credito|abono|deposito|ingreso|entrada|haber/,
  ignore: /saldo|balance|disponible/,
};

/** Busca en una fila de encabezado la primera columna que cumpla el patrón (sin repetir columnas). */
function findColumn(header: string[], pattern: RegExp, taken: Set<number>) {
  const index = header.findIndex((cell, i) => !taken.has(i) && pattern.test(plain(cell)) && !HEADER_PATTERNS.ignore.test(plain(cell)));
  return index === -1 ? null : index;
}

/** Proporción de celdas de una columna que cumplen `test`, en las filas de datos. */
function share(rows: string[][], column: number, test: (value: string) => boolean) {
  const values = rows.map((row) => row[column] ?? '').filter((value) => value.trim());
  if (!values.length) return 0;
  return values.filter(test).length / values.length;
}

export type GuessedLayout = {
  /** Índice de la fila de encabezados, o -1 si el archivo no trae encabezados. */
  headerRow: number;
  mapping: ColumnMapping | null;
};

/** Adivina dónde están los encabezados y qué columna es la fecha, la descripción y el valor. */
export function guessLayout(rows: string[][]): GuessedLayout {
  // 1. Encabezados: los bancos a veces ponen títulos y datos de la cuenta antes de la tabla
  for (let r = 0; r < Math.min(rows.length, 25); r += 1) {
    const header = rows[r];
    const taken = new Set<number>();
    const date = findColumn(header, HEADER_PATTERNS.date, taken);
    if (date === null) continue;
    taken.add(date);
    const amount = findColumn(header, HEADER_PATTERNS.amount, taken);
    if (amount !== null) taken.add(amount);
    const debit = amount === null ? findColumn(header, HEADER_PATTERNS.debit, taken) : null;
    if (debit !== null) taken.add(debit);
    const credit = amount === null ? findColumn(header, HEADER_PATTERNS.credit, taken) : null;
    if (credit !== null) taken.add(credit);
    if (amount === null && (debit === null || credit === null)) continue;
    let description = findColumn(header, HEADER_PATTERNS.description, taken);
    if (description === null) description = header.findIndex((_, i) => !taken.has(i));
    if (description === -1) continue;
    return { headerRow: r, mapping: { date, description, amount, debit: amount === null ? debit : null, credit: amount === null ? credit : null } };
  }

  // 2. Sin encabezados: se deduce por el contenido
  const width = Math.max(0, ...rows.slice(0, 50).map((row) => row.length));
  const sample = rows.slice(0, 50);
  let date: number | null = null;
  let amount: number | null = null;
  for (let c = 0; c < width; c += 1) {
    if (date === null && share(sample, c, (v) => parseDate(v) !== null) >= 0.8) date = c;
  }
  for (let c = 0; c < width; c += 1) {
    if (c !== date && amount === null && share(sample, c, (v) => parseAmount(v) !== null && /\d/.test(v)) >= 0.8) amount = c;
  }
  if (date === null || amount === null) return { headerRow: -1, mapping: null };
  // La descripción es la columna con más texto
  let description = -1;
  let longest = 0;
  for (let c = 0; c < width; c += 1) {
    if (c === date || c === amount) continue;
    const length = sample.reduce((sum, row) => sum + (/[a-z]/i.test(row[c] ?? '') ? (row[c] ?? '').length : 0), 0);
    if (length > longest) {
      longest = length;
      description = c;
    }
  }
  if (description === -1) return { headerRow: -1, mapping: null };
  return { headerRow: -1, mapping: { date, description, amount, debit: null, credit: null } };
}

/** Nombres para mostrar de las columnas: el encabezado o "Columna N". */
export function columnLabels(rows: string[][], headerRow: number) {
  const width = Math.max(0, ...rows.slice(Math.max(headerRow, 0), headerRow + 30).map((row) => row.length));
  return Array.from({ length: width }, (_, i) => {
    const name = headerRow >= 0 ? rows[headerRow][i]?.trim() : '';
    return name || `Columna ${i + 1}`;
  });
}

/* ------------------------------------------------------------------ */
/* Filas                                                               */
/* ------------------------------------------------------------------ */

export type ExtractOptions = {
  /** true si los gastos vienen en positivo (extractos de tarjeta de crédito). */
  invertSign?: boolean;
};

/** Convierte las filas del archivo en movimientos. Las que no tengan fecha o valor se omiten. */
export function extractRows(rows: string[][], headerRow: number, mapping: ColumnMapping, options: ExtractOptions = {}) {
  const data = rows.slice(headerRow + 1);
  const order = detectDateOrder(data.map((row) => row[mapping.date] ?? ''));
  const parsed: ParsedRow[] = [];
  let skipped = 0;

  data.forEach((row, index) => {
    const occurred_on = parseDate(row[mapping.date] ?? '', order);
    let signed: number | null = null;
    if (mapping.amount !== null) {
      signed = parseAmount(row[mapping.amount] ?? '');
      if (signed !== null && options.invertSign) signed = -signed;
    } else if (mapping.debit !== null && mapping.credit !== null) {
      const debit = parseAmount(row[mapping.debit] ?? '');
      const credit = parseAmount(row[mapping.credit] ?? '');
      if (debit || credit) signed = Math.abs(credit ?? 0) - Math.abs(debit ?? 0);
    }
    if (!occurred_on || !signed) {
      skipped += 1;
      return;
    }
    const description = (row[mapping.description] ?? '').replace(/\s+/g, ' ').trim().slice(0, 280);
    parsed.push({
      line: headerRow + 2 + index,
      occurred_on,
      description,
      amount: Math.abs(signed),
      type: signed < 0 ? 'expense' : 'income',
    });
  });

  return { rows: parsed, skipped };
}

/**
 * Si casi todo sale en positivo con una sola columna de valor, lo más probable es que los gastos
 * vengan en positivo (pasa en los extractos de tarjeta de crédito).
 */
export function shouldInvertSign(rows: string[][], headerRow: number, mapping: ColumnMapping) {
  if (mapping.amount === null) return false;
  const values = rows
    .slice(headerRow + 1)
    .map((row) => parseAmount(row[mapping.amount as number] ?? ''))
    .filter((value): value is number => value !== null && value !== 0);
  if (values.length < 3) return false;
  return values.filter((value) => value > 0).length / values.length >= 0.9;
}

/* ------------------------------------------------------------------ */
/* Repetidos y categorías                                              */
/* ------------------------------------------------------------------ */

type ExistingTransaction = { occurred_on: string; amount: number; type: string };

/**
 * Filas que ya están registradas en la cuenta (misma fecha, tipo y valor). Si en la cuenta hay dos
 * movimientos iguales, solo dos filas iguales del archivo se marcan como repetidas.
 */
export function findDuplicates(rows: ParsedRow[], existing: ExistingTransaction[]) {
  const key = (t: ExistingTransaction) => `${t.occurred_on}|${t.type}|${Math.round(Number(t.amount) * 100)}`;
  const available = new Map<string, number>();
  for (const t of existing) available.set(key(t), (available.get(key(t)) ?? 0) + 1);
  const duplicates = new Set<number>();
  for (const row of rows) {
    const k = key(row);
    const count = available.get(k) ?? 0;
    if (count > 0) {
      duplicates.add(row.line);
      available.set(k, count - 1);
    }
  }
  return duplicates;
}

/** "COMPRA EN ÉXITO CALLE 80 *1234" → "COMPRA EN EXITO CALLE". Sirve para reconocer el mismo comercio. */
export function normalizeDescription(text: string) {
  return plain(text)
    .toUpperCase()
    .replace(/[^A-Z\s]/g, ' ')
    .replace(/\b[A-Z]\b/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/** Reglas para comercios y conceptos comunes en Colombia → nombre de la categoría por defecto. */
const CATEGORY_RULES: { type: ImportType; category: string; pattern: RegExp }[] = [
  { type: 'income', category: 'Salario', pattern: /NOMINA|SALARIO|SUELDO|PRIMA DE SERVICIOS|CESANTIAS/ },
  { type: 'income', category: 'Intereses', pattern: /INTERES|RENDIMIENTO/ },
  { type: 'expense', category: 'Mercado', pattern: /EXITO|CARULLA|\bD1\b|TIENDAS ARA|\bARA\b|OLIMPICA|JUMBO|MAKRO|ALKOSTO|METRO|SURTIMAX|ISIMO|PRICESMART|SUPERMERCADO|MERCADO|FRUVER/ },
  { type: 'expense', category: 'Restaurantes y domicilios', pattern: /RAPPI|IFOOD|DOMICILIO|RESTAURANTE|FRISBY|\bKFC\b|MC ?DONALD|CREPES|EL CORRAL|JUAN VALDEZ|STARBUCKS|TOSTAO|OMA\b|PIZZA|BURGER|SUSHI|PANADERIA|CAFE\b/ },
  { type: 'expense', category: 'Transporte', pattern: /UBER|DIDI|CABIFY|INDRIVE|BEAT\b|TERPEL|PRIMAX|BIOMAX|\bESSO\b|TEXACO|MOBIL|ZEUSS|PEAJE|TRANSMILENIO|TULLAVE|METRO DE MEDELLIN|CIVICA|PARQUEADERO|GASOLINA|EDS\b/ },
  { type: 'expense', category: 'Suscripciones', pattern: /NETFLIX|SPOTIFY|DISNEY|\bHBO\b|\bMAX\b|PRIME VIDEO|AMAZON PRIME|YOUTUBE|APPLE COM|ICLOUD|GOOGLE|CHATGPT|OPENAI|CRUNCHYROLL|PARAMOUNT|DEEZER/ },
  { type: 'expense', category: 'Servicios', pattern: /\bEPM\b|ENEL|CODENSA|VANTI|GAS NATURAL|ACUEDUCTO|\bEAAB\b|CLARO|MOVISTAR|\bTIGO\b|\bETB\b|WOM\b|UNE\b|AIRE\b|AFINIA|EMCALI|ELECTRICARIBE|SERVICIOS PUBLICOS/ },
  { type: 'expense', category: 'Salud', pattern: /DROGUERIA|FARMATODO|CRUZ VERDE|LA REBAJA|COLSUBSIDIO|COLSANITAS|SANITAS|\bSURA\b|\bEPS\b|COMPENSAR|CLINICA|HOSPITAL|ODONTO|LABORATORIO|MEDICO/ },
  { type: 'expense', category: 'Educación', pattern: /UNIVERSIDAD|COLEGIO|PLATZI|COURSERA|UDEMY|MATRICULA|LIBRERIA|PANAMERICANA|DUOLINGO/ },
  { type: 'expense', category: 'Entretenimiento', pattern: /CINE ?COLOMBIA|CINEMARK|PROCINAL|TUBOLETA|ETICKET|STEAM|PLAYSTATION|XBOX|NINTENDO|BAR\b|DISCOTECA/ },
  { type: 'expense', category: 'Ropa', pattern: /FALABELLA|ZARA|\bH ?M\b|ARTURO CALLE|STUDIO F|KOAJ|TENNIS|ADIDAS|NIKE|BERSHKA|PULL BEAR|OFFCORSS|GEF\b|PUNTO BLANCO|VELEZ/ },
  { type: 'expense', category: 'Mascotas', pattern: /VETERINAR|PET\b|MASCOTA|LAIKA|PUPPIS|AGROCAMPO/ },
  { type: 'expense', category: 'Arriendo', pattern: /ARRIENDO|ARRENDAMIENTO|INMOBILIARIA|ADMINISTRACION/ },
  { type: 'expense', category: 'Deudas y créditos', pattern: /PAGO TARJETA|PAGO TC|ABONO CREDITO|CUOTA CREDITO|PAGO CREDITO|CUOTA PRESTAMO|INTERESES CORRIENTES|CUOTA DE MANEJO/ },
];

type CategoryOption = { id: string; name: string; kind: string; is_archived?: boolean };

/**
 * Categoría propuesta para un movimiento importado:
 * 1. la que el usuario ya usó para el mismo comercio (aprende de su historial),
 * 2. una regla de comercios comunes en Colombia,
 * 3. "Otros gastos" u "Otros ingresos".
 */
export function suggestCategory(
  row: Pick<ParsedRow, 'description' | 'type'>,
  categories: CategoryOption[],
  history: Map<string, string>
) {
  const usable = categories.filter((c) => c.kind === row.type && !c.is_archived);
  const normalized = normalizeDescription(row.description);

  const learned = history.get(`${row.type}|${normalized}`);
  if (learned && usable.some((c) => c.id === learned)) return learned;

  for (const rule of CATEGORY_RULES) {
    if (rule.type !== row.type || !rule.pattern.test(normalized)) continue;
    const match = usable.find((c) => c.name === rule.category);
    if (match) return match.id;
  }

  const fallback = usable.find((c) => c.name === (row.type === 'expense' ? 'Otros gastos' : 'Otros ingresos'));
  return fallback?.id ?? null;
}

/** Historial "tipo|descripción normalizada" → categoría, del más reciente al más antiguo. */
export function buildCategoryHistory(
  transactions: { note: string | null; category_id: string | null; type: string }[]
) {
  const history = new Map<string, string>();
  for (const t of transactions) {
    if (!t.note || !t.category_id) continue;
    const key = `${t.type}|${normalizeDescription(t.note)}`;
    if (!history.has(key)) history.set(key, t.category_id);
  }
  return history;
}
