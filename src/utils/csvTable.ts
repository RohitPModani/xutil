import Papa from 'papaparse';

/**
 * Parses delimited text into rows of cells. An empty `delimiter` lets
 * papaparse detect it. Throws a sentence naming the row when a quoted field
 * is broken; other papaparse warnings (ragged rows, an undetectable
 * delimiter in a one-column file) are not errors.
 */
export function parseDelimited(text: string, { delimiter = '', keepBlankLines = false } = {}): { rows: string[][]; delimiter: string } {
  const parsed = Papa.parse<string[]>(text, { delimiter, skipEmptyLines: !keepBlankLines });
  const fatal = parsed.errors.find((e) => e.type === 'Quotes');
  if (fatal) {
    const row = fatal.row === undefined ? 'The input' : `Row ${fatal.row + 1}`;
    throw new Error(
      fatal.code === 'MissingQuotes'
        ? `${row} has a quoted field that is never closed. Add the closing double quote.`
        : `${row} has a stray double quote inside a quoted field. Write a literal quote as two double quotes ("").`
    );
  }
  const rows = parsed.data;
  // Without skipEmptyLines a final newline reads as one more, empty, row.
  if (keepBlankLines && rows.length && rows[rows.length - 1].length === 1 && rows[rows.length - 1][0] === '' && /[\r\n]$/.test(text)) rows.pop();
  return { rows, delimiter: parsed.meta.delimiter };
}

/**
 * Splits parsed rows into column names and body rows of equal width. A blank
 * header becomes `column_3`; a repeated one gets `_2`, `_3`. Short rows are
 * padded with empty cells.
 */
export function toTable(rows: string[][], header = true): { columns: string[]; rows: string[][] } {
  const width = rows.reduce((max, r) => Math.max(max, r.length), 0);
  const names = header ? (rows[0] ?? []) : [];
  const seen = new Set<string>();
  const columns = Array.from({ length: width }, (_, i) => {
    const base = (names[i] ?? '').trim() || `column_${i + 1}`;
    let name = base;
    for (let n = 2; seen.has(name); n++) name = `${base}_${n}`;
    seen.add(name);
    return name;
  });
  const body = (header ? rows.slice(1) : rows).map((r) => (r.length === width ? r : [...r, ...new Array<string>(width - r.length).fill('')]));
  return { columns, rows: body };
}
