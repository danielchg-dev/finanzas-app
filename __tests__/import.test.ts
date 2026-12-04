import {
  buildCategoryHistory,
  columnLabels,
  decodeBytes,
  detectDateOrder,
  detectDelimiter,
  detectFileKind,
  extractRows,
  findDuplicates,
  guessLayout,
  normalizeDescription,
  parseAmount,
  parseCSV,
  parseDate,
  shouldInvertSign,
  suggestCategory,
} from '@/lib/import';

const bytes = (...values: number[]) => new Uint8Array(values);
const ascii = (text: string) => new Uint8Array([...text].map((c) => c.charCodeAt(0)));

describe('decodeBytes', () => {
  it('lee UTF-8 y quita el BOM', () => {
    expect(decodeBytes(bytes(0xef, 0xbb, 0xbf, 0x43, 0x61, 0x66, 0xc3, 0xa9))).toBe('Café');
  });

  it('si no es UTF-8, lee Windows-1252 (como exportan muchos bancos)', () => {
    expect(decodeBytes(bytes(0x41, 0xf1, 0x6f, 0x20, 0x80))).toBe('Año €');
  });
});

describe('detectFileKind', () => {
  it('reconoce Excel y PDF por su firma', () => {
    expect(detectFileKind(ascii('PK\u0003\u0004'))).toBe('xlsx');
    expect(detectFileKind(bytes(0xd0, 0xcf, 0x11, 0xe0))).toBe('xls');
    expect(detectFileKind(ascii('%PDF-1.7'))).toBe('pdf');
    expect(detectFileKind(ascii('Fecha;Valor'))).toBe('text');
  });
});

describe('parseCSV y detectDelimiter', () => {
  it('detecta punto y coma, comas y tabulaciones', () => {
    expect(detectDelimiter('Fecha;Descripción;Valor\n01/12/2026;Éxito;-45.000,00')).toBe(';');
    expect(detectDelimiter('Fecha,Descripción,Valor\n2026-12-01,Exito,-45000')).toBe(',');
    expect(detectDelimiter('Fecha\tDescripción\tValor\n01/12/2026\tÉxito\t-45.000')).toBe('\t');
  });

  it('respeta comillas, comillas dobles y líneas vacías', () => {
    const text = 'a,b,c\r\n"1,5","dice ""hola""",x\n\n3,4,5';
    expect(parseCSV(text, ',')).toEqual([
      ['a', 'b', 'c'],
      ['1,5', 'dice "hola"', 'x'],
      ['3', '4', '5'],
    ]);
  });
});

describe('parseAmount', () => {
  it('entiende el formato colombiano y el gringo', () => {
    expect(parseAmount('$ -1.234.567,89')).toBe(-1234567.89);
    expect(parseAmount('1,234,567.89')).toBe(1234567.89);
    expect(parseAmount('45.000')).toBe(45000);
    expect(parseAmount('45,000')).toBe(45000);
    expect(parseAmount('45000.00')).toBe(45000);
    expect(parseAmount('12,5')).toBe(12.5);
    expect(parseAmount('-3000000')).toBe(-3000000);
  });

  it('entiende negativos entre paréntesis o con el signo al final', () => {
    expect(parseAmount('(45.000)')).toBe(-45000);
    expect(parseAmount('12.000-')).toBe(-12000);
    expect(parseAmount('+8.500')).toBe(8500);
  });

  it('rechaza lo que no es un valor', () => {
    expect(parseAmount('')).toBeNull();
    expect(parseAmount('Saldo')).toBeNull();
    expect(parseAmount('1.2.3,4,5')).toBeNull();
  });
});

describe('parseDate', () => {
  it('entiende los formatos de los bancos', () => {
    expect(parseDate('30/11/2026')).toBe('2026-11-30');
    expect(parseDate('2026-11-30')).toBe('2026-11-30');
    expect(parseDate('20261130')).toBe('2026-11-30');
    expect(parseDate('30-nov-26')).toBe('2026-11-30');
    expect(parseDate('5 de diciembre de 2026')).toBe('2026-12-05');
    expect(parseDate('30/11/2026 14:35')).toBe('2026-11-30');
    expect(parseDate('2026-11-30T10:00:00')).toBe('2026-11-30');
  });

  it('usa el orden día/mes salvo que la columna diga otra cosa', () => {
    expect(parseDate('01/02/2026')).toBe('2026-02-01');
    expect(parseDate('01/02/2026', 'mdy')).toBe('2026-01-02');
    expect(detectDateOrder(['01/02/2026', '12/13/2026'])).toBe('mdy');
    expect(detectDateOrder(['01/02/2026', '13/12/2026'])).toBe('dmy');
  });

  it('rechaza fechas imposibles', () => {
    expect(parseDate('31/02/2026')).toBeNull();
    expect(parseDate('Fecha')).toBeNull();
  });
});

describe('guessLayout y extractRows', () => {
  it('encuentra la tabla aunque haya títulos antes, e ignora el saldo', () => {
    const rows = parseCSV(
      [
        'Banco de prueba;;;',
        'Cuenta de ahorros *1234;;;',
        'Fecha;Descripción;Valor;Saldo',
        '30/11/2026;COMPRA EN EXITO CALLE 80;-45.000,00;955.000,00',
        '29/11/2026;PAGO NOMINA EMPRESA;3.000.000,00;1.000.000,00',
        ';Saldo final;;955.000,00',
      ].join('\n')
    );
    const layout = guessLayout(rows);
    expect(layout).toEqual({ headerRow: 2, mapping: { date: 0, description: 1, amount: 2, debit: null, credit: null } });
    expect(columnLabels(rows, layout.headerRow)).toEqual(['Fecha', 'Descripción', 'Valor', 'Saldo']);

    const result = extractRows(rows, layout.headerRow, layout.mapping!);
    expect(result.skipped).toBe(1);
    expect(result.rows).toEqual([
      { line: 4, occurred_on: '2026-11-30', description: 'COMPRA EN EXITO CALLE 80', amount: 45000, type: 'expense' },
      { line: 5, occurred_on: '2026-11-29', description: 'PAGO NOMINA EMPRESA', amount: 3000000, type: 'income' },
    ]);
  });

  it('usa columnas de débitos y créditos separadas', () => {
    const rows = parseCSV('Fecha,Concepto,Débitos,Créditos\n2026-12-01,Rappi,25000,\n2026-12-02,Transferencia recibida,,150000');
    const layout = guessLayout(rows);
    expect(layout.mapping).toEqual({ date: 0, description: 1, amount: null, debit: 2, credit: 3 });
    expect(extractRows(rows, layout.headerRow, layout.mapping!).rows.map((r) => [r.type, r.amount])).toEqual([
      ['expense', 25000],
      ['income', 150000],
    ]);
  });

  it('sin encabezados, deduce las columnas por el contenido', () => {
    const rows = parseCSV('20261201\tUBER TRIP\t-18500\n20261202\tNETFLIX.COM\t-26900\n20261203\tTRANSFERENCIA DE JUAN\t50000');
    const layout = guessLayout(rows);
    expect(layout).toEqual({ headerRow: -1, mapping: { date: 0, description: 1, amount: 2, debit: null, credit: null } });
    expect(extractRows(rows, -1, layout.mapping!).rows).toHaveLength(3);
  });

  it('propone invertir el signo si todo viene en positivo (tarjeta de crédito)', () => {
    const rows = parseCSV('Fecha;Descripción;Valor\n01/12/2026;RAPPI;25.000\n02/12/2026;EXITO;80.000\n03/12/2026;UBER;12.000');
    const layout = guessLayout(rows);
    expect(shouldInvertSign(rows, layout.headerRow, layout.mapping!)).toBe(true);
    const result = extractRows(rows, layout.headerRow, layout.mapping!, { invertSign: true });
    expect(result.rows.every((r) => r.type === 'expense')).toBe(true);
  });
});

describe('findDuplicates', () => {
  it('marca lo que ya está en la cuenta, una vez por cada movimiento existente', () => {
    const rows = [
      { line: 2, occurred_on: '2026-12-01', description: 'Tinto', amount: 3000, type: 'expense' as const },
      { line: 3, occurred_on: '2026-12-01', description: 'Tinto', amount: 3000, type: 'expense' as const },
      { line: 4, occurred_on: '2026-12-02', description: 'Nómina', amount: 3000, type: 'income' as const },
    ];
    const duplicates = findDuplicates(rows, [{ occurred_on: '2026-12-01', amount: 3000, type: 'expense' }]);
    expect([...duplicates]).toEqual([2]);
  });
});

describe('categorías', () => {
  const categories = [
    { id: 'mercado', name: 'Mercado', kind: 'expense' },
    { id: 'transporte', name: 'Transporte', kind: 'expense' },
    { id: 'otros-g', name: 'Otros gastos', kind: 'expense' },
    { id: 'salario', name: 'Salario', kind: 'income' },
    { id: 'otros-i', name: 'Otros ingresos', kind: 'income' },
    { id: 'cafe', name: 'Cafecitos', kind: 'expense' },
  ];

  it('normaliza la descripción para reconocer el comercio', () => {
    expect(normalizeDescription('Compra en Éxito Calle 80 *1234')).toBe('COMPRA EN EXITO CALLE');
  });

  it('usa reglas de comercios colombianos y, si no, "Otros"', () => {
    const empty = new Map<string, string>();
    expect(suggestCategory({ description: 'COMPRA EXITO CALLE 80', type: 'expense' }, categories, empty)).toBe('mercado');
    expect(suggestCategory({ description: 'UBER *TRIP', type: 'expense' }, categories, empty)).toBe('transporte');
    expect(suggestCategory({ description: 'PAGO NOMINA ACME', type: 'income' }, categories, empty)).toBe('salario');
    expect(suggestCategory({ description: 'Algo raro', type: 'expense' }, categories, empty)).toBe('otros-g');
    expect(suggestCategory({ description: 'Algo raro', type: 'income' }, categories, empty)).toBe('otros-i');
  });

  it('aprende de cómo el usuario clasificó ese comercio antes', () => {
    const history = buildCategoryHistory([
      { note: 'Juan Valdez Café 123', category_id: 'cafe', type: 'expense' },
      { note: 'Juan Valdez Café 999', category_id: 'otros-g', type: 'expense' },
    ]);
    expect(suggestCategory({ description: 'JUAN VALDEZ CAFE 555', type: 'expense' }, categories, history)).toBe('cafe');
  });
});
