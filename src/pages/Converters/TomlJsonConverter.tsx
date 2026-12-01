import { useCallback, useState } from 'react';
import { parse, stringify, TomlDate, TomlError } from 'smol-toml';
import { TwoWayConverter, type Format } from '../../components/TwoWayConverter';
import { Checkbox } from '../../ui';
import { describeJsonError } from '../../utils/json';

/** A full TOML date, date-time or time, as TOML → JSON writes them. */
const DATE_STRING = /^(\d{4}-\d{2}-\d{2}([T ]\d{2}:\d{2}:\d{2}(\.\d+)?(Z|[+-]\d{2}:\d{2})?)?|\d{2}:\d{2}:\d{2}(\.\d+)?)$/;

/** Where in a document the values matching `bad` sit, as `servers[1].port`. */
function findPaths(value: unknown, bad: (v: unknown) => boolean, path = ''): string[] {
  if (bad(value)) return [path || 'the root'];
  if (Array.isArray(value)) return value.flatMap((v, i) => findPaths(v, bad, `${path}[${i}]`));
  if (value && typeof value === 'object' && !(value instanceof Date)) return Object.entries(value).flatMap(([k, v]) => findPaths(v, bad, path ? `${path}.${k}` : k));
  return [];
}

const listPaths = (paths: string[]) => paths.slice(0, 3).join(', ') + (paths.length > 3 ? ` and ${paths.length - 3} more` : '');

/**
 * Dates become ISO strings exactly as authored (offset kept, milliseconds
 * added). `inf` and `nan` have no JSON form and would silently turn into
 * null, so they are reported instead.
 */
function tomlToJson(input: string): string {
  let doc: unknown;
  try {
    doc = parse(input);
  } catch (e) {
    if (e instanceof TomlError) throw new Error(`Line ${e.line}, column ${e.column}: ${e.message.split('\n')[0].replace(/^Invalid TOML document: /, '')}`);
    throw e;
  }
  const bad = findPaths(doc, (v) => typeof v === 'number' && !Number.isFinite(v));
  if (bad.length) throw new Error(`JSON has no inf or nan value. Found at ${listPaths(bad)}.`);
  return JSON.stringify(doc, null, 2);
}

/** A string becomes a TOML date only if it is a real calendar date; `2023-02-29` would otherwise roll over to March. */
function reviveDates(value: unknown): unknown {
  if (typeof value === 'string' && DATE_STRING.test(value)) {
    const date = new TomlDate(value);
    return date.isValid() && (date.isTime() || date.toISOString().startsWith(value.slice(0, 10))) ? date : value;
  }
  if (Array.isArray(value)) return value.map(reviveDates);
  if (value && typeof value === 'object') return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, reviveDates(v)]));
  return value;
}

/**
 * Nested objects become `[tables]` and arrays of objects `[[arrays of
 * tables]]`. TOML has no null: the library would drop a null key without a
 * word, so every null is reported with its path instead.
 */
function jsonToToml(input: string, dates: boolean): string {
  let value: unknown;
  try {
    value = JSON.parse(input);
  } catch (e) {
    throw new Error(describeJsonError(e, input));
  }
  if (value === null || typeof value !== 'object' || Array.isArray(value)) throw new Error('A TOML document is a table, so the JSON root must be an object.');
  const nulls = findPaths(value, (v) => v === null);
  if (nulls.length) throw new Error(`TOML has no null value. Found at ${listPaths(nulls)}. Remove the key or give it a value.`);
  return stringify(dates ? reviveDates(value) : value);
}

const FORMATS: [Format, Format] = [
  { label: 'TOML', ext: 'toml', mime: 'application/toml' },
  { label: 'JSON', ext: 'json', mime: 'application/json', json: true },
];

/** TOML never starts with `{`, and only a JSON object can become TOML. */
const detect = (input: string): 0 | 1 => (/^\s*\{/.test(input) ? 1 : 0);

export default function TomlJsonConverter() {
  const [dates, setDates] = useState(false);
  const convert = useCallback((input: string, from: 0 | 1) => (from === 1 ? jsonToToml(input, dates) : tomlToJson(input)), [dates]);

  return (
    <TwoWayConverter
      id="toml_json"
      formats={FORMATS}
      accept=".toml,.json"
      detect={detect}
      convert={convert}
      placeholder={'title = "xutil"\n\n[owner]\nname = "Ada"\njoined = 2024-01-31'}
      options={<Checkbox label="JSON → TOML: write ISO date strings as TOML dates" checked={dates} onChange={(e) => setDates(e.target.checked)} />}
    />
  );
}
