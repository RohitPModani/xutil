import type { JsonObject, JsonValue } from '../types/json';

export interface FlattenOptions {
  /** Joins path segments: `a.b` with ".". */
  delimiter: string;
  /** Array indexes as `a[0]` when true, as `a.0` when false. */
  brackets: boolean;
}

export interface Flattened {
  /** Path and leaf value, in document order. A path that occurs twice keeps its last value. */
  entries: [string, JsonValue][];
  /** Source keys that contain the delimiter or read as an array index, so the flat keys cannot be turned back reliably. */
  ambiguous: number;
}

const INDEX = /^(?:0|[1-9]\d*)$/;
/** Unfilled array slots allowed across one document before unflattening is refused. */
const MAX_EMPTY_SLOTS = 100_000;

type Container = JsonObject | JsonValue[];
const isContainer = (v: JsonValue): v is Container => v !== null && typeof v === 'object';
const isEmpty = (v: Container) => (Array.isArray(v) ? v.length : Object.keys(v).length) === 0;

/**
 * `{ a: { b: [1, { c: 2 }] } }` → `a.b[0]` = 1, `a.b[1].c` = 2. Empty objects
 * and arrays are kept as leaf values so that unflattening gives them back.
 */
export function flattenJson(root: JsonValue, { delimiter, brackets }: FlattenOptions): Flattened {
  if (!isContainer(root)) throw new Error('Flattening needs an object or an array at the top level, for example {"a": {"b": 1}}.');
  // A Map, not an object: it keeps document order for keys such as "10" and treats "__proto__" as a plain key.
  const out = new Map<string, JsonValue>();
  let ambiguous = 0;
  const walk = (value: Container, path: string, top: boolean) => {
    const child = (v: JsonValue, p: string) => (isContainer(v) && !isEmpty(v) ? walk(v, p, false) : out.set(p, v));
    if (Array.isArray(value)) {
      value.forEach((v, i) => child(v, brackets ? `${path}[${i}]` : top ? String(i) : `${path}${delimiter}${i}`));
      return;
    }
    for (const [key, v] of Object.entries(value)) {
      if (key.includes(delimiter) || (brackets ? /\[\d+\]$/.test(key) : INDEX.test(key))) ambiguous += 1;
      child(v, top ? key : `${path}${delimiter}${key}`);
    }
  };
  if (!isEmpty(root)) walk(root, '', true);
  return { entries: [...out], ambiguous };
}

/** The flat entries as a JSON object, one key per line (or on one line when `indent` is 0). */
export function formatFlat(entries: [string, JsonValue][], indent = 2): string {
  if (entries.length === 0) return '{}';
  const pad = ' '.repeat(indent);
  const lines = entries.map(([k, v]) => `${pad}${JSON.stringify(k)}:${indent ? ' ' : ''}${JSON.stringify(v)}`);
  return indent ? `{\n${lines.join(',\n')}\n}` : `{${lines.join(',')}}`;
}

type Segment = string | number;

/** `a.b[0][1]` → ['a', 'b', 0, 1] with brackets; `a.b.0` → ['a', 'b', 0] without. */
function segments(key: string, { delimiter, brackets }: FlattenOptions): Segment[] {
  const out: Segment[] = [];
  for (const part of key.split(delimiter)) {
    if (!brackets) {
      out.push(INDEX.test(part) ? Number(part) : part);
      continue;
    }
    const m = /^(.*?)((?:\[(?:0|[1-9]\d*)\])*)$/s.exec(part);
    const name = m ? m[1] : part;
    const indexes = m ? m[2] : '';
    if (name !== '' || indexes === '') out.push(name);
    for (const i of indexes.matchAll(/\d+/g)) out.push(Number(i[0]));
  }
  return out;
}

/**
 * The reverse of `flattenJson`: an object of path keys back into nested
 * objects and arrays. Array indexes that never get a value become null.
 *
 * Objects are built without a prototype and only containers built here are
 * ever descended into, so a key such as `constructor.prototype.x` creates
 * ordinary nested keys and cannot reach a real prototype. `__proto__` is
 * refused outright: the result is meant to be pasted into other programs,
 * and many of them merge objects in a way that key can exploit.
 */
export function unflattenJson(flat: JsonValue, options: FlattenOptions): JsonValue {
  if (flat === null || typeof flat !== 'object' || Array.isArray(flat)) {
    throw new Error('Unflattening needs one flat object whose keys are paths, for example {"a.b": 1}.');
  }
  const built = new WeakSet<object>();
  const make = (next: Segment): Container => {
    const node: Container = typeof next === 'number' ? [] : (Object.create(null) as JsonObject);
    built.add(node);
    return node;
  };
  let root: Container | undefined;
  let emptySlots = 0;

  for (const key of Object.keys(flat)) {
    const path = segments(key, options);
    const shown = JSON.stringify(key);
    if (path.includes('__proto__')) {
      throw new Error(`The key ${shown} uses "__proto__" as a name. That name is refused because programs that merge the result can be tricked by it. Rename it.`);
    }
    root ??= make(path[0]);
    let node: Container = root;
    for (let i = 0; i < path.length; i++) {
      const seg = path[i];
      if (Array.isArray(node) !== (typeof seg === 'number')) {
        throw new Error(`The key ${shown} does not agree with the keys before it: the same path is used as both an array and an object. Use one form for every key under that path.`);
      }
      if (Array.isArray(node) && typeof seg === 'number' && seg >= node.length) {
        emptySlots += seg - node.length;
        if (emptySlots > MAX_EMPTY_SLOTS) {
          throw new Error(`The array index in ${shown} leaves more than ${MAX_EMPTY_SLOTS.toLocaleString('en-GB')} empty slots. Check the index.`);
        }
      }
      const slots = node as Record<Segment, JsonValue | undefined>;
      const existing = slots[seg];
      if (i === path.length - 1) {
        if (existing !== undefined) throw new Error(`The key ${shown} clashes with an earlier key: the same path is given both a value and child keys. Remove one of them.`);
        slots[seg] = flat[key];
      } else if (existing === undefined) {
        node = slots[seg] = make(path[i + 1]);
      } else if (typeof existing === 'object' && existing !== null && built.has(existing)) {
        node = existing;
      } else {
        throw new Error(`The key ${shown} clashes with an earlier key: the same path is given both a value and child keys. Remove one of them.`);
      }
    }
  }
  return root ?? {};
}
