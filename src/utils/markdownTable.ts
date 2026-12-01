import Papa from 'papaparse';
import { describeJsonError } from './json';

/**
 * CSV, TSV or JSON to a GitHub-flavoured Markdown table, and a Markdown
 * table back to CSV. Pure, and exercised by scripts/check-textops.mjs.
 */

export type SourceFormat = 'csv' | 'tsv' | 'json' | 'markdown';
export type Align = 'left' | 'center' | 'right';

export interface TableOptions {
  /** The first row holds the column names; otherwise "Column 1…" is generated, because GFM requires a header. */
  header: boolean;
  align: Align;
  /** Pad every cell so the pipes line up in the source. */
  pretty: boolean;
}

/** `| --- | :-: |` on an already trimmed line. */
const DELIMITER_ROW = /^\|?\s*:?-+:?\s*(?:\|\s*:?-+:?\s*)*\|?$/;

export function detectFormat(input: string): SourceFormat {
  const [first = '', second = ''] = input.trim().split(/\r?\n/, 2);
  if (/^[[{]/.test(first)) return 'json';
  if (first.includes('|') && DELIMITER_ROW.test(second.trim())) return 'markdown';
  if (first.includes('\t')) return 'tsv';
  return 'csv';
}

/* ---- Reading --------------------------------------------------------------- */

const jsonCell = (v: unknown) => (v === null || v === undefined ? '' : typeof v === 'object' ? JSON.stringify(v) : String(v));

function jsonRows(input: string): string[][] {
  let data: unknown;
  try {
    data = JSON.parse(input);
  } catch (e) {
    throw new Error(describeJsonError(e, input));
  }
  const items: unknown[] = Array.isArray(data) ? data : [data];
  if (items.length > 0 && items.every(Array.isArray)) return (items as unknown[][]).map((row) => row.map(jsonCell));
  if (items.length === 0 || items.some((item) => item === null || typeof item !== 'object' || Array.isArray(item))) {
    throw new Error('The JSON needs to be an array of objects, an array of arrays or a single object.');
  }
  const records = items as Record<string, unknown>[];
  const keys = [...new Set(records.flatMap((r) => Object.keys(r)))];
  return [keys, ...records.map((r) => keys.map((k) => jsonCell(r[k])))];
}

/** One table row to cells: outer pipes dropped, `\|` read as a pipe and `<br>` as a line break. */
const splitRow = (line: string) =>
  line
    .replace(/^\|/, '')
    .replace(/(?<!\\)\|$/, '')
    .split(/(?<!\\)\|/)
    .map((cell) => cell.trim().replace(/\\\|/g, '|').replace(/<br\s*\/?>/gi, '\n'));

function markdownRows(input: string): string[][] {
  const lines = input
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line.includes('|'));
  if (lines.length === 0) throw new Error('No Markdown table found. Each row needs a | between its cells.');
  // Only the second line can be the delimiter row; further down, `| - | - |` is data.
  return lines.filter((line, i) => !(i === 1 && DELIMITER_ROW.test(line))).map(splitRow);
}

function delimitedRows(input: string, delimiter: string): string[][] {
  const parsed = Papa.parse<string[]>(input, { delimiter, skipEmptyLines: true });
  const fatal = parsed.errors.find((e) => e.type === 'Quotes');
  if (!fatal) return parsed.data;
  // Spreadsheets do not always quote a cell that starts with a quotation mark, so read the tabs literally.
  if (delimiter === '\t') {
    return input
      .split(/\r?\n/)
      .filter((line) => line !== '')
      .map((line) => line.split('\t'));
  }
  throw new Error(fatal.row === undefined ? fatal.message : `Row ${fatal.row + 1}: ${fatal.message}`);
}

/** Every row as strings. Rows may differ in length; the writers square them up. */
export function parseSource(input: string, format: SourceFormat): string[][] {
  if (format === 'json') return jsonRows(input);
  if (format === 'markdown') return markdownRows(input);
  // An empty delimiter lets papaparse work out comma, semicolon, tab or pipe.
  return delimitedRows(input, format === 'tsv' ? '\t' : '');
}

/* ---- Writing --------------------------------------------------------------- */

/** A pipe would end the cell and a line break would end the row. */
export const escapeCell = (cell: string) =>
  cell
    .trim()
    .replace(/\|/g, '\\|')
    .replace(/\r\n|\r|\n/g, '<br>');

const ZERO_WIDTH = /[\p{Mn}\p{Me}\p{Cf}]/u;
const WIDE =
  /[ᄀ-ᅟ⺀-〾ぁ-㏿㐀-䶿一-鿿ꀀ-꓏가-힣豈-﫿︰-﹏＀-｠￠-￦\u{20000}-\u{3FFFD}]|\p{Emoji_Presentation}/u;

/**
 * Columns a string takes in a monospaced font: CJK and emoji count two,
 * combining marks none.
 * ponytail: per code point, so a joined emoji sequence (a family, a flag) is
 * over-counted; segment by grapheme if that misalignment ever matters.
 */
export function displayWidth(text: string): number {
  let width = 0;
  for (const ch of text) width += ZERO_WIDTH.test(ch) ? 0 : WIDE.test(ch) ? 2 : 1;
  return width;
}

export function toMarkdown(rows: string[][], { header, align, pretty }: TableOptions): string {
  const cols = rows.reduce((n, row) => Math.max(n, row.length), 0);
  if (cols === 0) return '';
  const body = rows.map((row) => Array.from({ length: cols }, (_, i) => escapeCell(row[i] ?? '')));
  const head = (header && body.shift()) || Array.from({ length: cols }, (_, i) => `Column ${i + 1}`);

  // Three is the shortest delimiter that can carry both colons.
  const widths = head.map((cell, i) => (pretty ? body.reduce((w, row) => Math.max(w, displayWidth(row[i])), Math.max(3, displayWidth(cell))) : 3));
  const pad = (cell: string, i: number) => {
    if (!pretty) return cell;
    const gap = widths[i] - displayWidth(cell);
    const left = align === 'right' ? gap : align === 'center' ? gap >> 1 : 0;
    return ' '.repeat(left) + cell + ' '.repeat(gap - left);
  };
  const rule = (width: number) =>
    align === 'left' ? `:${'-'.repeat(width - 1)}` : align === 'right' ? `${'-'.repeat(width - 1)}:` : `:${'-'.repeat(width - 2)}:`;
  const line = (cells: string[]) => `| ${cells.join(' | ')} |`;

  return [line(head.map(pad)), line(widths.map(rule)), ...body.map((row) => line(row.map(pad)))].join('\n');
}

export const toCsv = (rows: string[][]) => Papa.unparse(rows, { newline: '\n' });

/* ---- Both directions ------------------------------------------------------- */

export interface Converted {
  /** What the input was read as. */
  format: SourceFormat;
  rows: string[][];
  /** A Markdown table, or CSV when the input was a Markdown table. */
  output: string;
}

export function convert(input: string, format: SourceFormat | 'auto', options: TableOptions): Converted {
  const source = format === 'auto' ? detectFormat(input) : format;
  const rows = parseSource(input, source);
  return { format: source, rows, output: source === 'markdown' ? toCsv(rows) : toMarkdown(rows, options) };
}
