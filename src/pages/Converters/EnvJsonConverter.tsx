import { TwoWayConverter, type Format } from '../../components/TwoWayConverter';
import { describeJsonError } from '../../utils/json';

const UNESCAPE: Record<string, string> = { n: '\n', r: '\r', t: '\t', '"': '"', '\\': '\\' };
const ESCAPE: Record<string, string> = { '\n': '\\n', '\r': '\\r', '\t': '\\t', '"': '\\"', '\\': '\\\\' };
const NAME = /^[\w.-]+$/;

/**
 * Reads dotenv text: `NAME=value` lines with an optional `export `, `#`
 * comments (whole-line, or after whitespace on an unquoted value), single
 * quotes (literal) and double quotes (`\n \r \t \" \\` expanded), either of
 * which may span lines. No `${VAR}` expansion. A repeated name keeps its
 * last value and is listed in `duplicates`.
 */
function parseEnv(text: string): { values: Record<string, string>; duplicates: string[] } {
  const src = text.replace(/\r\n?/g, '\n');
  const lineAt = (pos: number) => src.slice(0, pos).split('\n').length;
  const endOfLine = (pos: number) => {
    const eol = src.indexOf('\n', pos);
    return eol === -1 ? src.length : eol;
  };
  const values = new Map<string, string>();
  const duplicates = new Set<string>();

  for (let i = 0; i < src.length; ) {
    const eol = endOfLine(i);
    const line = src.slice(i, eol);
    if (!line.trim() || line.trimStart().startsWith('#')) {
      i = eol + 1;
      continue;
    }
    const m = /^\s*(?:export\s+)?([\w.-]+)[ \t]*=([ \t]*)/.exec(line);
    if (!m) throw new Error(`Line ${lineAt(i)}: expected NAME=value.`);
    const start = i + m[0].length;
    const quote = src[start];
    let value: string;
    if (quote === '"' || quote === "'") {
      let end = start + 1;
      while (end < src.length && src[end] !== quote) end += quote === '"' && src[end] === '\\' ? 2 : 1;
      if (end >= src.length) throw new Error(`Line ${lineAt(start)}: the ${quote === '"' ? 'double' : 'single'} quote opened here is never closed.`);
      const raw = src.slice(start + 1, end);
      value = quote === '"' ? raw.replace(/\\([nrt"\\])/g, (_, c: string) => UNESCAPE[c]) : raw;
      const rest = src.slice(end + 1, endOfLine(end)).trim();
      if (rest && !rest.startsWith('#')) throw new Error(`Line ${lineAt(end)}: unexpected text after the closing quote.`);
      i = endOfLine(end) + 1;
    } else {
      // From just after `=`, so that `NAME= # note` is an empty value with a comment.
      value = line
        .slice(m[0].length - m[2].length)
        .replace(/\s#.*$/, '')
        .trim();
      i = eol + 1;
    }
    if (values.has(m[1])) duplicates.add(m[1]);
    values.set(m[1], value);
  }
  return { values: Object.fromEntries(values), duplicates: [...duplicates] };
}

function envToJson(input: string): { out: string; note?: string } {
  const { values, duplicates } = parseEnv(input);
  const note = duplicates.length ? `${duplicates.join(', ')} ${duplicates.length === 1 ? 'is' : 'are'} set more than once; the last value is used.` : undefined;
  return { out: JSON.stringify(values, null, 2), note };
}

/** Bare when plainly safe, single quotes (literal everywhere) when possible, otherwise double quotes with escapes. */
function quoteEnv(value: string): string {
  if (/^[\w@%+=:,./-]*$/.test(value)) return value;
  if (!/['\n\r\t]/.test(value)) return `'${value}'`;
  return `"${value.replace(/[\\"\n\r\t]/g, (c) => ESCAPE[c])}"`;
}

/**
 * Nested keys are joined with `_` and array items take their index
 * (`db.host` → `db_host`, `tags[0]` → `tags_0`); an empty object or array is
 * written as `{}` or `[]`, and null as an empty value.
 */
function jsonToEnv(input: string): { out: string; note?: string } {
  let root: unknown;
  try {
    root = JSON.parse(input);
  } catch (e) {
    throw new Error(describeJsonError(e, input));
  }
  if (root === null || typeof root !== 'object' || Array.isArray(root)) throw new Error('The JSON root must be an object of names and values.');

  const lines = new Map<string, string>();
  let nested = false;
  const walk = (value: unknown, name: string | null): void => {
    if (value !== null && typeof value === 'object' && (name === null || Object.keys(value).length)) {
      nested ||= name !== null;
      for (const [k, v] of Object.entries(value)) walk(v, name === null ? k : `${name}_${k}`);
      return;
    }
    if (name === null || !NAME.test(name)) throw new Error(`${JSON.stringify(name)} cannot be a variable name. Use letters, digits, "_", "." and "-" only.`);
    if (lines.has(name)) throw new Error(`Two values flatten to the same name, ${name}.`);
    lines.set(name, value === null ? '' : typeof value === 'object' ? JSON.stringify(value) : String(value));
  };
  walk(root, null);

  const out = [...lines].map(([name, value]) => `${name}=${quoteEnv(value)}\n`).join('');
  return { out, note: nested ? 'Nested keys were joined with "_", and array items numbered from 0.' : undefined };
}

const FORMATS: [Format, Format] = [
  { label: '.env', ext: 'env', mime: 'text/plain' },
  { label: 'JSON', ext: 'json', mime: 'application/json', json: true },
];

/** A .env file never starts with `{`, and only a JSON object can become one. */
const detect = (input: string): 0 | 1 => (/^\s*\{/.test(input) ? 1 : 0);

const convert = (input: string, from: 0 | 1) => (from === 1 ? jsonToEnv(input) : envToJson(input));

export default function EnvJsonConverter() {
  return (
    <TwoWayConverter
      id="env_json"
      formats={FORMATS}
      accept=".env,.local,.development,.production,.test,.example,.txt,.json"
      detect={detect}
      convert={convert}
      placeholder={'# database\nDB_HOST=localhost\nDB_PASS="s3cret#1"\nexport DEBUG=true'}
      hint='Paste .env or JSON. Direction is detected automatically; nested JSON keys are joined with "_", and a repeated .env name keeps its last value.'
    />
  );
}
