import type { JsonObject, JsonValue } from '../types/json';
import { describeJsonError } from './json';
import { parseDelimited, toTable } from './csvTable';

export type Dialect = 'postgres' | 'mysql' | 'sqlite' | 'mssql';

export const DIALECTS: { value: Dialect; label: string }[] = [
  { value: 'postgres', label: 'PostgreSQL' },
  { value: 'mysql', label: 'MySQL' },
  { value: 'sqlite', label: 'SQLite' },
  { value: 'mssql', label: 'SQL Server' },
];

/** Column names and one array of cells per row; a missing value is null. */
export interface SqlTable {
  columns: string[];
  rows: JsonValue[][];
}

export interface SqlOptions {
  /** `users` or `schema.users`; each dot-separated part is quoted on its own. */
  table: string;
  dialect: Dialect;
  createTable: boolean;
  /** One INSERT with many rows (in batches of `BATCH`) instead of one INSERT per row. */
  multiRow: boolean;
}

/** SQL Server refuses more than 1000 rows in one VALUES list, so every dialect is batched at that. */
export const BATCH = 1000;

type Kind = 'boolean' | 'integer' | 'bigint' | 'float' | 'json' | 'text';

// ponytail: dates are not detected and stay text, because each engine accepts different timestamp spellings. Add a 'date' kind per dialect if people ask.
const TYPES: Record<Dialect, Record<Kind, string>> = {
  postgres: { boolean: 'BOOLEAN', integer: 'INTEGER', bigint: 'BIGINT', float: 'DOUBLE PRECISION', json: 'JSONB', text: 'TEXT' },
  mysql: { boolean: 'BOOLEAN', integer: 'INT', bigint: 'BIGINT', float: 'DOUBLE', json: 'JSON', text: 'TEXT' },
  sqlite: { boolean: 'INTEGER', integer: 'INTEGER', bigint: 'INTEGER', float: 'REAL', json: 'TEXT', text: 'TEXT' },
  mssql: { boolean: 'BIT', integer: 'INT', bigint: 'BIGINT', float: 'FLOAT', json: 'NVARCHAR(MAX)', text: 'NVARCHAR(MAX)' },
};

/** "name" for PostgreSQL and SQLite, `name` for MySQL, [name] for SQL Server; the closing character is doubled inside. */
export function quoteIdentifier(name: string, dialect: Dialect): string {
  if (dialect === 'mysql') return `\`${name.replace(/`/g, '``')}\``;
  if (dialect === 'mssql') return `[${name.replace(/]/g, ']]')}]`;
  return `"${name.replace(/"/g, '""')}"`;
}

/**
 * A string literal with single quotes doubled. MySQL also reads a backslash
 * as an escape by default, so backslashes are doubled there; SQL Server gets
 * the N prefix so that non-ASCII text is not squeezed into the code page.
 */
export function quoteString(value: string, dialect: Dialect): string {
  const body = (dialect === 'mysql' ? value.replace(/\\/g, '\\\\') : value).replace(/'/g, "''");
  return `${dialect === 'mssql' ? 'N' : ''}'${body}'`;
}

const NUMERIC_RANK: Partial<Record<Kind, number>> = { integer: 0, bigint: 1, float: 2 };

function kindOf(v: JsonValue): Kind {
  if (typeof v === 'boolean') return 'boolean';
  if (typeof v === 'number') return !Number.isSafeInteger(v) ? 'float' : v >= -2147483648 && v <= 2147483647 ? 'integer' : 'bigint';
  return typeof v === 'object' ? 'json' : 'text';
}

/** The narrowest type that holds every non-null value in a column; mixed kinds fall back to text. */
function columnKind(rows: JsonValue[][], col: number): Kind {
  let kind: Kind | null = null;
  for (const row of rows) {
    const v = row[col];
    if (v === null) continue;
    const k = kindOf(v);
    if (kind === null || kind === k) kind = k;
    else if (NUMERIC_RANK[kind] !== undefined && NUMERIC_RANK[k] !== undefined) kind = NUMERIC_RANK[k]! > NUMERIC_RANK[kind]! ? k : kind;
    else return 'text';
  }
  return kind ?? 'text';
}

function literal(v: JsonValue, kind: Kind, dialect: Dialect): string {
  if (v === null) return 'NULL';
  if (kind === 'boolean') return dialect === 'postgres' || dialect === 'mysql' ? (v ? 'TRUE' : 'FALSE') : v ? '1' : '0';
  if (kind === 'integer' || kind === 'bigint' || kind === 'float') return String(v);
  // Text and JSON columns: nested values, and stray numbers in a text column, are written as their JSON text.
  return quoteString(typeof v === 'string' ? v : JSON.stringify(v), dialect);
}

export function toSql({ columns, rows }: SqlTable, { table, dialect, createTable, multiRow }: SqlOptions): string {
  const parts = table.split('.').map((p) => p.trim());
  if (parts.some((p) => !p)) throw new Error('Enter a table name, for example users or public.users.');
  if (rows.length === 0 && !createTable) throw new Error('There are no rows to insert. Add a data row, or tick Include CREATE TABLE.');
  const q = (name: string) => quoteIdentifier(name, dialect);
  const name = parts.map(q).join('.');
  const kinds = columns.map((_, i) => columnKind(rows, i));
  const head = `INSERT INTO ${name} (${columns.map(q).join(', ')}) VALUES`;
  const tuples = rows.map((r) => `(${r.map((v, i) => literal(v, kinds[i], dialect)).join(', ')})`);

  const out: string[] = [];
  if (createTable) out.push(`CREATE TABLE ${name} (\n${columns.map((c, i) => `  ${q(c)} ${TYPES[dialect][kinds[i]]}`).join(',\n')}\n);`);
  if (multiRow) {
    for (let i = 0; i < tuples.length; i += BATCH) out.push(`${head}\n  ${tuples.slice(i, i + BATCH).join(',\n  ')};`);
  } else if (tuples.length) {
    out.push(tuples.map((t) => `${head} ${t};`).join('\n'));
  }
  return out.join('\n\n');
}

const isRecord = (v: JsonValue): v is JsonObject => v !== null && typeof v === 'object' && !Array.isArray(v);
const typeName = (v: JsonValue) => (v === null ? 'null' : Array.isArray(v) ? 'an array' : `a ${typeof v}`);

/** A JSON array of objects (or one object) as a table. Columns are the keys in first-seen order. */
export function tableFromJson(input: string): SqlTable {
  let data: JsonValue;
  try {
    data = JSON.parse(input) as JsonValue;
  } catch (e) {
    throw new Error(describeJsonError(e, input));
  }
  const items = Array.isArray(data) ? data : [data];
  const bad = items.findIndex((item) => !isRecord(item));
  if (bad >= 0) throw new Error(`JSON to SQL needs an array of objects, for example [{"id": 1}]. Item ${bad + 1} is ${typeName(items[bad])}.`);
  const records = items as JsonObject[];
  const seen = new Set<string>();
  for (const record of records) for (const key of Object.keys(record)) seen.add(key);
  const columns = [...seen];
  if (columns.length === 0) throw new Error('There are no keys to turn into columns. Give at least one object with a key, for example [{"id": 1}].');
  const own = Object.prototype.hasOwnProperty;
  return { columns, rows: records.map((record) => columns.map((c) => (own.call(record, c) ? record[c] : null))) };
}

/** A plain decimal number that a double holds exactly as written: no exponent, no leading zeros, at most 15 significant digits. */
const isNumeric = (cell: string) => /^-?(?:0|[1-9]\d*)(?:\.\d+)?$/.test(cell) && cell.replace(/[-.]/g, '').replace(/^0+/, '').length <= 15;
const isBoolean = (cell: string) => /^(?:true|false)$/i.test(cell);

/**
 * CSV with a header row as a table. Empty cells are NULL. With `infer`, a
 * column whose cells are all numbers, or all true/false, is typed; anything
 * else (leading zeros, mixed values, very long numbers) stays text, so no
 * digit is ever changed.
 */
export function tableFromCsv(input: string, infer = true): SqlTable {
  const { columns, rows } = toTable(parseDelimited(input).rows);
  if (columns.length === 0) throw new Error('No columns were found. The first row should hold the column names.');
  const typed = rows.map((r) => r.map<JsonValue>((cell) => (cell === '' ? null : cell)));
  if (infer) {
    columns.forEach((_, i) => {
      const cells = rows.map((r) => r[i].trim()).filter(Boolean);
      const convert = cells.length === 0 ? null : cells.every(isNumeric) ? Number : cells.every(isBoolean) ? (cell: string) => cell.toLowerCase() === 'true' : null;
      if (!convert) return;
      for (const row of typed) {
        const cell = row[i];
        row[i] = typeof cell === 'string' && cell.trim() ? convert(cell.trim()) : null;
      }
    });
  }
  return { columns, rows: typed };
}
