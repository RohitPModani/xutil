import yaml from 'js-yaml';
import { parse as parseToml, stringify as writeToml } from 'smol-toml';
import { area, check, escapeXml, fix, linesOf, num, randomInt, select, shuffle, text, type Cell, type Out, type Specs } from './engine';
import { parseDelimited, toTable } from '../utils/csvTable';
import { toCsv, toMarkdown } from '../utils/markdownTable';
import { collectObjects, inferSchema, parseJsonSample, pascalCase, snakeCase, type Schema } from '../utils/jsonSchema';
import type { JsonValue } from '../types/json';
import { camelCase, uniqueNames } from '../utils/codegenNames';
import { describeJsonError, formatJson, hasUnsafeIntegers, UNSAFE_INTEGER_NOTE } from '../utils/json';
import { loadYamlDocs } from '../utils/yaml';

type J = JsonValue;
type Obj = { [k: string]: J };
const stop = (s: string) => (/[.?)]$/.test(s) ? s : `${s}.`);
const json = (s: string, name = ''): J => {
  try {
    return JSON.parse(s) as J;
  } catch (e) {
    throw new Error(stop(`${name ? `${name}: ` : ''}${describeJsonError(e, s)}`));
  }
};
const isObj = (v: unknown): v is Obj => typeof v === 'object' && v !== null && !Array.isArray(v);
const pretty = (v: unknown) => JSON.stringify(v, null, 2);
const note = (...s: string[]) => (s.some(hasUnsafeIntegers) ? UNSAFE_INTEGER_NOTE : undefined);
/** Every key of every row, in order of first sight. */
const tableOf = (v: J): { head: string[]; rows: J[][] } => {
  const list = Array.isArray(v) ? v : isObj(v) && Object.values(v).length === 1 && Array.isArray(Object.values(v)[0]) ? (Object.values(v)[0] as J[]) : [v];
  if (!list.length) throw new Error('The list is empty, so there are no rows.');
  if (list.every(Array.isArray)) { const [h, ...r] = list as J[][]; return { head: h.map(flat), rows: r }; }
  if (!list.every(isObj)) return { head: ['value'], rows: list.map((x) => [x]) };
  const head = [...new Set((list as Obj[]).flatMap((o) => Object.keys(o)))];
  if (!head.length) throw new Error('The objects have no keys, so there are no columns.');
  return { head, rows: (list as Obj[]).map((o) => head.map((k) => (Object.hasOwn(o, k) ? o[k] : ''))) };
};
const flat = (v: J): string => (v === null || v === undefined ? '' : typeof v === 'object' ? JSON.stringify(v) : String(v));
const csv = (s: string, header = true, delimiter = '') => {
  const t = toTable(parseDelimited(s.replace(/^\ufeff/, ''), { delimiter }).rows, header);
  if (!t.columns.length) throw new Error('There are no columns in the CSV.');
  return t;
};
const csvOut = (head: string[], rows: string[][], d = ',') => (d === ',' ? toCsv([head, ...rows]) : [head, ...rows].map((r) => r.map((c) => (c.includes(d) || /["\n\r]/.test(c) ? `"${c.replace(/"/g, '""')}"` : c)).join(d)).join('\n'));
const column = (cols: string[], name: string): number => {
  const t = name.trim();
  const i = cols.findIndex((c) => c === t);
  const j = i >= 0 ? i : cols.findIndex((c) => c.toLowerCase() === t.toLowerCase());
  const k = j >= 0 ? j : /^\d+$/.test(t) && Number(t) >= 1 && Number(t) <= cols.length ? Number(t) - 1 : -1;
  if (k < 0) throw new Error(`There is no column “${t.slice(0, 40)}”. The columns are ${cols.slice(0, 12).map((c) => c.slice(0, 30)).join(', ')}.`);
  return k;
};
const typed = (s: string): J => (/^-?(0|[1-9]\d{0,14})(\.\d+)?$/.test(s) ? Number(s) : s === 'true' ? true : s === 'false' ? false : s === 'null' ? null : s);
const CSV = 'id,name,city,score\n1,Asha,Pune,91\n2,Ben,Leeds,78\n3,Chloe,Lyon,85\n4,Dev,Pune,64';
const PEOPLE = '[\n  { "id": 1, "name": "Asha", "city": "Pune" },\n  { "id": 2, "name": "Ben", "city": "Leeds" }\n]';
const CAR = '{\n  "id": 7,\n  "title": "Blue bike",\n  "price": 249.5,\n  "in_stock": true,\n  "tags": ["city", "steel"],\n  "seller": { "name": "Asha", "rating": 4.8 },\n  "sold_at": null\n}';
const head = check('h', 'First row holds the names', true);

/* ---- XML: small, strict enough for well-formed documents -------------------- */

interface Node { name: string; attrs: [string, string][]; kids: (Node | string)[] }
const ENT: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" };
const decode = (s: string) => s.replace(/&(#x[0-9a-f]{1,6}|#\d{1,7}|\w+);/gi, (m, e: string) => { if (e[0] !== '#') return ENT[e] ?? m; const n = /^#x/i.test(e) ? parseInt(e.slice(2), 16) : Number(e.slice(1)); return n > 0 && n <= 0x10ffff ? String.fromCodePoint(n) : m; });
export function parseXml(src: string): Node {
  const s = src.replace(/^\ufeff/, '');
  const line = (i: number) => s.slice(0, i).split('\n').length;
  const root: Node = { name: '', attrs: [], kids: [] };
  const stack = [root];
  let i = 0;
  while (i < s.length) {
    const lt = s.indexOf('<', i);
    const top = stack[stack.length - 1];
    const t = s.slice(i, lt < 0 ? undefined : lt);
    if (t.trim()) {
      if (stack.length === 1) throw new Error(`Line ${line(i + t.search(/\S/))}: there is text outside of the root element.`);
      top.kids.push(decode(t));
    } else if (t && stack.length > 1) top.kids.push(t);
    if (lt < 0) break;
    const skip = (open: string, close: string) => {
      if (!s.startsWith(open, lt)) return false;
      const e = s.indexOf(close, lt + open.length);
      if (e < 0) throw new Error(`Line ${line(lt)}: ${open} is never closed with ${close}.`.replace(/([^.])$/, '$1.'));
      if (open === '<![CDATA[') top.kids.push(s.slice(lt + 9, e));
      i = e + close.length;
      return true;
    };
    if (skip('<!--', '-->') || skip('<![CDATA[', ']]>') || skip('<?', '?>')) continue;
    if (s.startsWith('<!', lt)) {
      let depth = 0;
      let e = lt;
      for (; e < s.length; e++) { if (s[e] === '[') depth++; else if (s[e] === ']') depth--; else if (s[e] === '>' && depth <= 0) break; }
      if (e >= s.length) throw new Error(`Line ${line(lt)}: the DOCTYPE is never closed.`);
      i = e + 1;
      continue;
    }
    const m = /^<(\/?)([^\s/>"'=<]+)((?:\s+[^\s=/>"'<]+\s*=\s*(?:"[^"<]*"|'[^'<]*'))*)\s*(\/?)>/.exec(s.slice(lt, lt + 100_000));
    if (!m) throw new Error(`Line ${line(lt)}: this tag is not well-formed. Attributes need quotes, and < in text is written &lt;.`.replace(/;\.$/, '; in full.'));
    i = lt + m[0].length;
    if (m[1]) {
      if (stack.length === 1 || top.name !== m[2]) throw new Error(`Line ${line(lt)}: </${m[2]}> closes ${stack.length === 1 ? 'nothing' : `<${top.name}>`}.`);
      stack.pop();
      continue;
    }
    if (stack.length === 1 && root.kids.length) throw new Error(`Line ${line(lt)}: there may be only one root element.`);
    const n: Node = { name: m[2], attrs: [...m[3].matchAll(/([^\s=]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g)].map((a) => [a[1], decode(a[2] ?? a[3])]), kids: [] };
    top.kids.push(n);
    if (!m[4]) stack.push(n);
  }
  if (stack.length > 1) throw new Error(`<${stack[stack.length - 1].name}> is never closed.`);
  if (!root.kids.length) throw new Error('There is no XML element in the text.');
  return root.kids[0] as Node;
}
const xmlValue = (n: Node): J => {
  const el = n.kids.filter((k): k is Node => typeof k !== 'string');
  const t = n.kids.filter((k): k is string => typeof k === 'string').join('').trim();
  if (!el.length && !n.attrs.length) return t;
  const m = new Map<string, J>(n.attrs.map(([k, v]) => [`@${k}`, v]));
  for (const k of el) {
    const [old, v] = [m.get(k.name), xmlValue(k)];
    m.set(k.name, old === undefined ? v : Array.isArray(old) ? [...old, v] : [old, v]);
  }
  if (t) m.set('#text', t);
  return Object.fromEntries(m);
};
const flatten = (v: J, path = '', out = new Map<string, string>()): Map<string, string> => {
  if (isObj(v)) Object.entries(v).forEach(([k, x]) => flatten(x, path ? `${path}.${k}` : k, out));
  else if (Array.isArray(v) && v.some((x) => typeof x === 'object')) out.set(path, JSON.stringify(v));
  else out.set(path || 'value', Array.isArray(v) ? v.join('; ') : flat(v));
  return out;
};
const xmlName = (s: string) => s.replace(/[^\p{L}\p{N}_.-]+/gu, '_').replace(/^(?![\p{L}_])/u, '_');

/* ---- JSON Patch and Pointer --------------------------------------------------- */

const esc = (k: string | number) => String(k).replace(/~/g, '~0').replace(/\//g, '~1');
const same = (a: J, b: J): boolean => a === b || (typeof a === 'object' && typeof b === 'object' && a !== null && b !== null && Array.isArray(a) === Array.isArray(b) && Object.keys(a).length === Object.keys(b).length && Object.keys(a).every((k) => Object.hasOwn(b, k) && same((a as Obj)[k], (b as Obj)[k])));
interface Op { op: string; path: string; from?: string; value?: J }
export function diffJson(a: J, b: J, path = ''): Op[] {
  if (same(a, b)) return [];
  if (isObj(a) && isObj(b)) return [...Object.keys(a).filter((k) => !Object.hasOwn(b, k)).map((k) => ({ op: 'remove', path: `${path}/${esc(k)}` })), ...Object.keys(b).flatMap((k) => (Object.hasOwn(a, k) ? diffJson(a[k], b[k], `${path}/${esc(k)}`) : [{ op: 'add', path: `${path}/${esc(k)}`, value: b[k] }]))];
  if (Array.isArray(a) && Array.isArray(b)) {
    let [i, x, y] = [0, a.length, b.length];
    while (i < x && i < y && same(a[i], b[i])) i++;
    while (x > i && y > i && same(a[x - 1], b[y - 1])) { x--; y--; }
    const out: Op[] = [];
    for (let k = i; k < Math.min(x, y); k++) out.push(...diffJson(a[k], b[k], `${path}/${k}`));
    for (let k = x - 1; k >= y; k--) out.push({ op: 'remove', path: `${path}/${k}` });
    for (let k = x; k < y; k++) out.push({ op: 'add', path: `${path}/${k}`, value: b[k] });
    return out;
  }
  return [{ op: 'replace', path, value: b }];
}
const steps = (p: string): string[] => {
  if (p && p[0] !== '/') throw new Error(`The path “${p.slice(0, 40)}” must start with a slash.`);
  if (/~(?![01])/.test(p)) throw new Error(`Write ~ as ~0 in the path “${p.slice(0, 40)}”.`);
  return p.split('/').slice(1).map((x) => x.replace(/~1/g, '/').replace(/~0/g, '~'));
};
const step = (v: J, k: string, p: string): J => {
  if (Array.isArray(v) && /^(0|[1-9]\d*)$/.test(k) && Number(k) < v.length) return v[Number(k)];
  if (isObj(v) && Object.hasOwn(v, k)) return v[k];
  throw new Error(`There is nothing at “${p.slice(0, 80)}”.`);
};
const follow = (v: J, p: string): J => steps(p).reduce((x, k) => step(x, k, p), v);
export function patchJson(doc: J, ops: Op[]): J {
  let root = structuredClone(doc);
  const at = (p: string): [J, string] => { const k = steps(p); const last = k.pop()!; return [k.reduce((x, y) => step(x, y, p), root), last]; };
  const add = (p: string, v: J) => {
    if (!p) return void (root = v);
    const [o, k] = at(p);
    if (Array.isArray(o)) {
      const i = k === '-' ? o.length : /^(0|[1-9]\d*)$/.test(k) ? Number(k) : -1;
      if (i < 0 || i > o.length) throw new Error(`“${p.slice(0, 80)}” lies outside of the list.`);
      o.splice(i, 0, v);
    } else if (isObj(o)) Object.defineProperty(o, k, { value: v, enumerable: true, writable: true, configurable: true });
    else throw new Error(`“${p.slice(0, 80)}” is not inside an object or a list.`);
  };
  const remove = (p: string): J => {
    const v = follow(root, p);
    if (!p) { root = null; return v; }
    const [o, k] = at(p);
    if (Array.isArray(o)) o.splice(Number(k), 1);
    else delete (o as Obj)[k];
    return v;
  };
  ops.forEach((o, i) => {
    const bad = (t: string) => new Error(`Step ${i + 1}: ${t}`);
    if (!isObj(o) || typeof o.op !== 'string' || typeof o.path !== 'string') throw bad('each step needs “op” and “path”.');
    if (['add', 'replace', 'test'].includes(o.op) && !Object.hasOwn(o, 'value')) throw bad('“value” is missing.');
    if (['move', 'copy'].includes(o.op) && typeof o.from !== 'string') throw bad('“from” is missing.');
    try {
      if (o.op === 'add') add(o.path, o.value!);
      else if (o.op === 'remove') remove(o.path);
      else if (o.op === 'replace') { if (o.path) { follow(root, o.path); const [p, k] = at(o.path); (p as Obj)[k] = o.value!; } else root = o.value!; }
      else if (o.op === 'copy') add(o.path, structuredClone(follow(root, o.from!)));
      else if (o.op === 'move') { if (o.path.startsWith(`${o.from}/`)) throw new Error('A value cannot be moved into itself.'); add(o.path, remove(o.from!)); }
      else if (o.op === 'test') { if (!same(follow(root, o.path), o.value!)) throw new Error(`the value at “${o.path.slice(0, 60)}” is not the expected one.`); }
      else throw new Error(`“${o.op.slice(0, 20)}” is not a step. Use add, remove, replace, move, copy or test.`);
    } catch (e) {
      throw bad((e as Error).message);
    }
  });
  return root;
}
const deepMerge = (a: J, b: J, lists: string): J => {
  if (isObj(a) && isObj(b)) return Object.fromEntries([...Object.entries(a).map(([k, v]): [string, J] => [k, Object.hasOwn(b, k) ? deepMerge(v, b[k], lists) : v]), ...Object.entries(b).filter(([k]) => !Object.hasOwn(a, k))]);
  if (Array.isArray(a) && Array.isArray(b)) return lists === 'join' ? [...a, ...b] : lists === 'unique' ? [...a, ...b].filter((x, i, all) => all.findIndex((y) => same(x, y)) === i) : lists === 'index' ? Array.from({ length: Math.max(a.length, b.length) }, (_, i) => (i >= b.length ? a[i] : i >= a.length ? b[i] : deepMerge(a[i], b[i], lists))) : b;
  return b;
};

/* ---- INI and .properties -------------------------------------------------------- */

const readIni = (s: string, types: boolean): Obj => {
  const root = new Map<string, J | Map<string, J>>();
  let at: Map<string, J | Map<string, J>> = root;
  linesOf(s.replace(/^\ufeff/, '')).forEach((raw, i) => {
    const l = raw.trim();
    if (!l || /^[;#]/.test(l)) return;
    const sec = /^\[(.+)\]\s*(?:[;#].*)?$/.exec(l);
    if (sec) {
      const k = sec[1].trim();
      if (!(root.get(k) instanceof Map)) root.set(k, new Map());
      at = root.get(k) as Map<string, J>;
      return;
    }
    const m = /^([^=:]+?)\s*[=:]\s*(.*)$/.exec(l) ?? [l, l, 'true'];
    if (l.startsWith('[') || /^[=:]/.test(l)) throw new Error(`Line ${i + 1} is neither a [section] nor key = value.`);
    const q = /^(["'])(.*)\1\s*(?:[;#].*)?$/.exec(m[2]);
    const v = q ? q[2] : m[2].replace(/\s+[;#].*$/, '');
    const val: J = q || !types ? v : typed(v);
    if (m[1].endsWith('[]')) { const k = m[1].slice(0, -2); const o = at.get(k); at.set(k, [...(Array.isArray(o) ? o : []), val]); }
    else at.set(m[1], val);
  });
  return Object.fromEntries([...root].map(([k, v]) => [k, v instanceof Map ? Object.fromEntries(v) : v])) as Obj;
};
const writeIni = (v: J): string => {
  if (!isObj(v)) throw new Error('INI files need an object at the top.');
  const line = (k: string, x: J): string[] => (Array.isArray(x) ? x.flatMap((y) => line(`${k}[]`, y)) : [`${k} = ${typeof x === 'string' ? (/^\s|\s$|[;#"']|^$/.test(x) || typed(x) !== x ? `"${x.replace(/\n/g, '\\n')}"` : x.replace(/\n/g, '\\n')) : flat(x)}`]);
  const out: string[] = [];
  const walk = (o: Obj, path: string) => {
    const own = Object.entries(o).filter(([, x]) => !isObj(x)).flatMap(([k, x]) => line(k, x));
    if (path && (own.length || !Object.keys(o).length)) out.push(`${out.length ? '\n' : ''}[${path}]`);
    out.push(...own);
    Object.entries(o).forEach(([k, x]) => isObj(x) && walk(x, path ? `${path}.${k}` : k));
  };
  walk(v, '');
  return out.join('\n');
};
const readProps = (s: string): [string, string][] => {
  const out: [string, string][] = [];
  const lines = linesOf(s);
  const un = (t: string) => t.replace(/\\(u[0-9a-f]{4}|.)/gi, (_, e: string) => (/^u[0-9a-f]{4}$/i.test(e) ? String.fromCharCode(parseInt(e.slice(1), 16)) : ({ t: '\t', n: '\n', r: '\r', f: '\f' }[e] ?? e)));
  for (let i = 0; i < lines.length; i++) {
    let l = lines[i].trimStart();
    if (!l || /^[#!]/.test(l)) continue;
    while (/(^|[^\\])(\\\\)*\\$/.test(l) && i + 1 < lines.length) l = l.slice(0, -1) + lines[++i].trimStart();
    const m = /^((?:\\.|[^\s=:\\])*)(?:\s*[=:]\s*|\s+|$)(.*)$/s.exec(l)!;
    out.push([un(m[1]), un(m[2])]);
  }
  return out;
};
const writeProp = (s: string, key: boolean, ascii: boolean) => [...s].map((c) => { const t = ({ '\\': '\\\\', '\t': '\\t', '\n': '\\n', '\r': '\\r', '\f': '\\f' } as Record<string, string>)[c] ?? (key && /[\s=:#!]/.test(c) ? `\\${c}` : c); return ascii && /[^\x20-\x7e]/.test(t) ? Array.from({ length: t.length }, (_, i) => `\\u${t.charCodeAt(i).toString(16).padStart(4, '0')}`).join('') : t; }).join('').replace(/^ /, '\\ ');

/* ---- Made-up data --------------------------------------------------------------- */

const FIRST = 'Asha,Ben,Chloe,Dev,Emma,Faisal,Grace,Hiro,Ines,Jonas,Kavya,Liam,Mei,Noah,Olivia,Priya,Quentin,Rosa,Samir,Tara,Uma,Victor,Wanda,Yusuf,Zoe'.split(',');
const LAST = 'Ahmed,Bauer,Costa,Dubois,Evans,Fischer,Garcia,Hansen,Ito,Jones,Kumar,Lopez,Meyer,Novak,Okafor,Patel,Rossi,Sharma,Tanaka,Usman,Varga,Walker,Yilmaz,Zhang'.split(',');
const CITY: [string, string][] = [['Pune', 'India'], ['Leeds', 'United Kingdom'], ['Lyon', 'France'], ['Osaka', 'Japan'], ['Porto', 'Portugal'], ['Denver', 'United States'], ['Graz', 'Austria'], ['Lagos', 'Nigeria'], ['Lima', 'Peru'], ['Perth', 'Australia'], ['Turin', 'Italy'], ['Oslo', 'Norway'], ['Toronto', 'Canada'], ['Bonn', 'Germany'], ['Jaipur', 'India']];
const WORDS = 'amber,bridge,cloud,delta,ember,forest,garden,harbour,island,jungle,kettle,lantern,meadow,nectar,orbit,paper,quartz,river,silver,timber,umbrella,valley,willow,yellow,zephyr'.split(',');
const pick = <T>(a: T[]) => a[randomInt(a.length)];
type Row = { i: number; first: string; last: string; city: [string, string] };
const between = (a: number, b: number) => a + randomInt(Math.min(2 ** 32, Math.floor(b - a) + 1));
const KINDS: Record<string, (r: Row, a: string[]) => J> = {
  id: (r) => r.i + 1,
  uuid: () => { const h = Array.from({ length: 32 }, (_, i) => (i === 12 ? 4 : i === 16 ? 8 + randomInt(4) : randomInt(16)).toString(16)).join(''); return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`; },
  first: (r) => r.first,
  last: (r) => r.last,
  name: (r) => `${r.first} ${r.last}`,
  email: (r) => `${r.first}.${r.last}${r.i + 1}@example.com`.toLowerCase(),
  username: (r) => `${r.first.toLowerCase()}${100 + randomInt(900)}`,
  phone: () => `+1 202 555 01${String(randomInt(100)).padStart(2, '0')}`,
  company: (r) => `${r.last} ${pick(['Ltd', 'GmbH', 'Labs', 'and Sons', 'Studio'])}`,
  city: (r) => r.city[0],
  country: (r) => r.city[1],
  street: () => `${1 + randomInt(200)} ${pick(WORDS).replace(/^./, (c) => c.toUpperCase())} ${pick(['Road', 'Street', 'Lane', 'Avenue'])}`,
  int: (_, a) => between(Number(a[0] ?? 1), Number(a[1] ?? 100)),
  float: (_, a) => { const [lo, hi, d] = [Number(a[0] ?? 0), Number(a[1] ?? 1), Number(a[2] ?? 2)]; return Number((lo + (randomInt(2 ** 32) / 2 ** 32) * (hi - lo)).toFixed(Math.min(10, Math.max(0, Math.round(d))))); },
  bool: () => randomInt(2) === 1,
  date: (_, a) => { const [x, y] = [Date.parse(a[0] ?? '2024-01-01'), Date.parse(a[1] ?? '2026-12-31')]; return new Date(x + randomInt(Math.floor((y - x) / 864e5) + 1) * 864e5).toISOString().slice(0, 10); },
  datetime: () => new Date(Date.UTC(2024, 0, 1) + randomInt(94_694_400) * 1000).toISOString().replace('.000', ''),
  word: () => pick(WORDS),
  sentence: () => { const w = shuffle(WORDS).slice(0, 5 + randomInt(5)).join(' '); return `${w[0].toUpperCase()}${w.slice(1)}.`; },
  color: () => `#${randomInt(2 ** 24).toString(16).padStart(6, '0')}`,
  url: () => `https://example.com/${pick(WORDS)}/${randomInt(1000)}`,
  ip: () => `192.0.2.${1 + randomInt(254)}`,
  one: (_, a) => typed(pick(a)),
};

/* ---- Code from JSON -------------------------------------------------------------- */

const DART_WORDS = new Set('abstract as assert async await base break case catch class const continue covariant default deferred do dynamic else enum export extends extension external factory false final finally for Function get if implements import in interface is late library mixin new null of on operator part required rethrow return sealed set show static super switch sync this throw true try typedef var void when with while yield toJson fromJson hashCode'.split(' '));

const specs: Specs = {
  'json-to-markdown-table': {
    fields: [area('j', 'JSON list', PEOPLE), select('a', 'Align', ['left', 'center', 'right']), check('p', 'Line up the columns', true)],
    run: ({ s, b }) => {
      const t = tableOf(json(s.j));
      return { rows: [['Rows', t.rows.length], ['Columns', t.head.length]], text: toMarkdown([t.head, ...t.rows.map((r) => r.map(flat))], { header: true, align: s.a as 'left', pretty: b.p }), textLabel: 'Markdown', file: 'table.md', note: note(s.j) };
    },
    about: {
      seo: 'JSON to Markdown Table Converter',
      intro: 'A JSON to Markdown table converter that turns a list of objects into a clean table for GitHub, docs and wikis, with all keys found as columns.',
      notes: ['Columns are all keys that appear in any object, in order of first sight. Missing values stay empty.', 'Pipes are escaped, line breaks become `<br>`, and nested values are written as JSON.', 'A list of lists works too. Its first entry gives the names.'],
      example: '[{"id": 1, "name": "Asha"}]\n| id | name |',
      faq: [['Does it work with one object?', 'Yes, it becomes a table with a single row.'], ['My list is inside another key. What now?', 'If the object has only that one key, it is found. Otherwise paste only the list.'], ['How do I go back?', 'Use the Markdown table generator, which also reads tables.']],
    },
  },
  'json-to-html-table': {
    fields: [area('j', 'JSON list', PEOPLE), text('c', 'Caption', '', { optional: true }), text('k', 'Class', '', { optional: true })],
    run: ({ s }) => {
      const t = tableOf(json(s.j));
      const e = (v: J) => escapeXml(flat(v)).replace(/\n/g, '<br>');
      return { rows: [['Rows', t.rows.length], ['Columns', t.head.length]], text: `<table${s.k.trim() ? ` class="${escapeXml(s.k.trim())}"` : ''}>\n${s.c.trim() ? `  <caption>${escapeXml(s.c.trim())}</caption>\n` : ''}  <thead>\n    <tr>\n${t.head.map((h) => `      <th scope="col">${e(h)}</th>`).join('\n')}\n    </tr>\n  </thead>\n  <tbody>\n${t.rows.map((r) => `    <tr>\n${r.map((v) => `      <td>${e(v)}</td>`).join('\n')}\n    </tr>`).join('\n')}\n  </tbody>\n</table>`, textLabel: 'HTML', file: 'table.html', table: { caption: 'Preview', head: t.head, rows: t.rows.map((r) => r.map(flat)) }, note: note(s.j) };
    },
    about: {
      seo: 'JSON to HTML Table Converter',
      intro: 'A JSON to HTML table converter that writes a tidy, accessible table from a list of objects, with header cells, optional caption, class and preview.',
      notes: ['All values are escaped, so markup in your data cannot break the page.', 'Header cells carry `scope="col"`, which screen readers need.', 'Nested objects are written as JSON. Flatten them first for separate columns.'],
      example: '[{"id": 1, "name": "Asha"}]\nA table with the columns id and name',
      faq: [['How do I style the table?', 'Give it a class and write CSS for it, or use the classes of Bootstrap.'], ['Can I paste it into an email?', 'Yes, but email programs ignore classes. Add inline styles there.'], ['Is there a limit?', 'Your browser’s memory. The preview shows the first 1,000 rows.']],
    },
  },
  'csv-to-html-table': {
    fields: [area('c', 'CSV', CSV), head, text('k', 'Class', '', { optional: true })],
    run: ({ s, b }) => {
      const t = csv(s.c, b.h);
      const e = (v: string) => escapeXml(v).replace(/\n/g, '<br>');
      return { rows: [['Rows', t.rows.length], ['Columns', t.columns.length]], text: `<table${s.k.trim() ? ` class="${escapeXml(s.k.trim())}"` : ''}>\n${b.h ? `  <thead>\n    <tr>${t.columns.map((h) => `<th scope="col">${e(h)}</th>`).join('')}</tr>\n  </thead>\n` : ''}  <tbody>\n${t.rows.map((r) => `    <tr>${r.map((v) => `<td>${e(v)}</td>`).join('')}</tr>`).join('\n')}\n  </tbody>\n</table>`, textLabel: 'HTML', file: 'table.html' };
    },
    about: {
      seo: 'CSV to HTML Table Converter',
      intro: 'A CSV to HTML table converter for data copied from a file or a spreadsheet, with proper header cells, escaped values and one row per line of code.',
      notes: ['Comma, semicolon, tab and pipe are recognised by themselves.', 'Quoted cells may hold commas and line breaks.', 'You can paste cells straight from Excel or Google Sheets.'],
      example: 'id,name / 1,Asha\nA table with one row',
      faq: [['Will umlauts and other signs survive?', 'Yes, if your page is saved as UTF-8, which is the standard.'], ['What if a row has too few cells?', 'It is filled up with empty ones.'], ['How do I get a Markdown table?', 'Use the Markdown table generator.']],
    },
  },
  'json-merge': {
    fields: [area('a', 'First JSON', '{\n  "name": "app",\n  "port": 80,\n  "log": { "level": "info" },\n  "tags": ["a"]\n}', { rows: 7 }), area('b', 'Second JSON, which wins', '{\n  "port": 8080,\n  "log": { "file": "app.log" },\n  "tags": ["b"]\n}', { rows: 7 }), select('l', 'Lists', [['replace', 'Take the second'], ['join', 'Join both'], ['unique', 'Join without repeats'], ['index', 'Merge entry by entry']])],
    run: ({ s }) => {
      const [a, b] = [json(s.a, 'First JSON'), json(s.b, 'Second JSON')];
      if (typeof a !== 'object' || typeof b !== 'object' || a === null || b === null || Array.isArray(a) !== Array.isArray(b)) throw new Error('Both must be objects, or both must be lists.');
      const m = deepMerge(a, b, Array.isArray(a) && s.l === 'replace' ? 'join' : s.l);
      return { text: pretty(m), textLabel: 'Merged', file: 'merged.json', note: note(s.a, s.b) };
    },
    about: {
      seo: 'JSON Merge: Deep Merge Two JSON Files',
      intro: 'A JSON merge tool that combines two objects deeply, key by key, lets the second one win, and joins, replaces or merges lists as you choose.',
      notes: ['Objects inside of objects are merged too, not just swapped.', 'Two lists at the top are joined.', 'A null in the second one replaces the value and does not delete the key.'],
      example: '{"a": {"x": 1}} and {"a": {"y": 2}}\n{"a": {"x": 1, "y": 2}}',
      faq: [['What is this good for?', 'For settings: a base file and the changes for one machine.'], ['How do I merge three files?', 'Merge two, paste the result as the first and go on.'], ['How do I delete keys?', 'Use a JSON patch with the step “remove”.']],
    },
  },
  'json-patch-generator': {
    fields: [area('a', 'Before', '{\n  "name": "Blue bike",\n  "price": 249,\n  "tags": ["city"],\n  "sold": false\n}', { rows: 7 }), area('b', 'After', '{\n  "name": "Blue bike",\n  "price": 199,\n  "tags": ["city", "sale"]\n}', { rows: 7 })],
    run: ({ s }) => {
      const ops = diffJson(json(s.a, 'Before'), json(s.b, 'After'));
      return { rows: [['Steps', ops.length]], text: pretty(ops), textLabel: 'JSON Patch', file: 'patch.json', note: ops.length ? note(s.a, s.b) : 'Both are the same, so the patch is empty.' };
    },
    about: {
      seo: 'JSON Patch Generator (RFC 6902)',
      intro: 'A JSON patch generator that compares two JSON documents and writes the steps from one to the other as RFC 6902 operations for a PATCH request.',
      notes: ['It uses add, remove and replace. The order of keys does not count as a change.', 'In lists, the equal start and end are kept, and what lies between is changed entry by entry.', 'Send it with the content type `application/json-patch+json`.'],
      example: '{"a": 1} to {"a": 2}\n[{"op": "replace", "path": "/a", "value": 2}]',
      faq: [['What does ~1 in a path mean?', 'A slash inside a key. A tilde is written ~0.'], ['How do I apply a patch?', 'With the JSON patch tester, or a library in nearly every language.'], ['What is JSON Merge Patch?', 'A simpler standard (RFC 7396) that sends only the changed keys and null for deleted ones. It cannot change single entries of a list.']],
    },
  },
  'json-patch-tester': {
    fields: [area('d', 'JSON', '{\n  "name": "Blue bike",\n  "price": 249,\n  "tags": ["city"]\n}', { rows: 6 }), area('p', 'Patch', '[\n  { "op": "test", "path": "/price", "value": 249 },\n  { "op": "replace", "path": "/price", "value": 199 },\n  { "op": "add", "path": "/tags/-", "value": "sale" }\n]', { rows: 6 })],
    run: ({ s }) => {
      const p = json(s.p, 'Patch');
      if (!Array.isArray(p)) throw new Error('A patch is a list of steps in square brackets.');
      return { rows: [['Steps applied', p.length]], text: pretty(patchJson(json(s.d, 'JSON'), p as unknown as Op[])), textLabel: 'Result', file: 'result.json', note: note(s.d, s.p) };
    },
    about: {
      seo: 'JSON Patch Tester: Apply RFC 6902 Online',
      intro: 'A JSON patch tester that applies RFC 6902 steps to a document and shows the result, or tells which step failed and why, before your API does.',
      notes: ['All six operations work: add, remove, replace, move, copy and test.', 'Steps run in order, and each sees the result of those before it. If one fails, nothing is changed.', '`/tags/-` means the place after the last entry of a list.'],
      example: 'replace /price with 199\nThe price changes from 249 to 199',
      faq: [['What is “test” for?', 'It stops the patch if somebody else has changed the value in the meantime.'], ['Why does “replace” fail on a new key?', 'It needs an existing value. Use add, which creates or overwrites.'], ['What happens when I add into a list?', 'The entry is put in at that place, and the later ones move on.']],
    },
  },
  'json-minifier': {
    fields: [area('j', 'JSON', CAR)],
    run: ({ s }) => {
      json(s.j);
      const { out, duplicates } = formatJson(s.j, '');
      const size = (t: string) => new TextEncoder().encode(t).length;
      const [a, b] = [size(s.j), size(out)];
      return { rows: [['Before', `${a.toLocaleString('en')} bytes`], ['After', `${b.toLocaleString('en')} bytes`], ['Saved', `${fix((1 - b / a) * 100, 1)}%`]], text: out, textLabel: 'Minified', file: 'data.min.json', note: duplicates.length ? `These keys appear more than once in the same object: ${duplicates.slice(0, 5).map((d) => d.slice(0, 40)).join(', ')}.` : undefined };
    },
    about: {
      seo: 'JSON Minifier: Compress JSON Online',
      intro: 'A JSON minifier that removes all spaces and line breaks between values, checks that the JSON is valid and shows how many bytes you save.',
      notes: ['Only the space between the values goes. Numbers, texts and the order of keys stay exactly as they are.', 'Large numbers keep all digits, unlike with JSON.parse and JSON.stringify.', 'With gzip on the server the gain is smaller, but still there.'],
      example: '{ "a": 1 }\n{"a":1}',
      faq: [['How do I make it readable again?', 'With the JSON formatter.'], ['Can it remove comments?', 'JSON has none, so they are reported as errors. The JSON formatter can repair them.'], ['Is it worth it?', 'For files that are sent often, yes. For settings that people read, no.']],
    },
  },
  'json-lines-converter': {
    fields: [area('j', 'JSON list or JSON Lines', PEOPLE), select('m', 'Convert', [['auto', 'To the other one'], ['l', 'To JSON Lines'], ['j', 'To a JSON list']])],
    run: ({ s }) => {
      let v: J | null = null;
      try { v = JSON.parse(s.j) as J; } catch { /* more than one line */ }
      const list: J[] = Array.isArray(v) ? v : v !== null ? [v] : linesOf(s.j).map((l, i): [string, number] => [l, i]).filter(([l]) => l.trim()).map(([l, i]) => { try { return JSON.parse(l) as J; } catch (e) { throw new Error(stop(`Line ${i + 1} is not JSON of its own. ${describeJsonError(e, l).replace(/^Line 1, c/, 'C')}`)); } });
      const toLines = s.m === 'l' || (s.m === 'auto' && Array.isArray(v));
      return { rows: [['Entries', list.length]], text: toLines ? list.map((x) => JSON.stringify(x)).join('\n') : pretty(list), textLabel: toLines ? 'JSON Lines' : 'JSON', file: toLines ? 'data.jsonl' : 'data.json', note: note(s.j) };
    },
    about: {
      seo: 'JSON Lines Converter: JSONL to JSON and Back',
      intro: 'A JSON Lines converter that turns JSONL or NDJSON files into a normal JSON list and back, finds the direction itself and names broken lines.',
      notes: ['In JSON Lines every line is a complete JSON value, without commas between them.', 'Empty lines are skipped.', 'The format suits logs, exports and machine learning data, since it can be read line by line.'],
      example: '[{"a": 1}, {"a": 2}]\n{"a":1}\n{"a":2}',
      faq: [['Are JSONL and NDJSON the same?', 'Practically yes. Both put one JSON value on each line.'], ['Which file ending should I use?', '.jsonl is the most common.'], ['Why not just use a JSON list?', 'A list must be read as a whole. Lines can be added at the end and read one at a time.']],
    },
  },
  'json-pointer-tester': {
    lead: false,
    fields: [area('j', 'JSON', CAR), text('p', 'Pointer', '/seller/name')],
    run: ({ s }) => {
      const v = json(s.j);
      const p = s.p.trim().replace(/^#/, '');
      const x = follow(v, p);
      const keys = steps(p);
      return { rows: [['Type', x === null ? 'null' : Array.isArray(x) ? `list of ${x.length}` : typeof x === 'object' ? `object with ${Object.keys(x).length} keys` : typeof x], ['As JSONPath', `$${keys.map((k) => (/^\d+$/.test(k) ? `[${k}]` : /^[a-z_]\w*$/i.test(k) ? `.${k}` : `['${k}']`)).join('')}`], ['In JavaScript', `data${keys.map((k) => (/^\d+$/.test(k) ? `[${k}]` : /^[a-z_]\w*$/i.test(k) ? `.${k}` : `[${JSON.stringify(k)}]`)).join('')}`]], text: pretty(x), textLabel: 'Value', note: note(s.j) };
    },
    about: {
      seo: 'JSON Pointer Tester (RFC 6901)',
      intro: 'A JSON pointer tester that follows a path such as /items/0/name through your JSON and shows the value, with the same path for JSONPath and JavaScript.',
      notes: ['A pointer is a chain of keys and list positions, each after a slash. Positions start at 0.', 'Write ~1 for a slash and ~0 for a tilde inside a key.', 'JSON Schema, OpenAPI and JSON Patch use pointers, often with a # in front.'],
      example: '/seller/name\n"Asha"',
      faq: [['How do I point to the whole document?', 'With an empty pointer, or # in a URL.'], ['How does it differ from JSONPath?', 'A pointer finds exactly one value. JSONPath can search and filter for many.'], ['How do I find the pointer of a value?', 'The JSON path lister shows the pointers of all values.']],
    },
  },
  'json-path-lister': {
    fields: [area('j', 'JSON', CAR), select('f', 'Write as', [['js', 'data.items[0].name'], ['ptr', 'JSON pointer'], ['jp', 'JSONPath']]), text('q', 'Only paths or values with', '', { optional: true })],
    run: ({ s }) => {
      const out: [string, string, string][] = [];
      const walk = (v: J, k: (string | number)[]) => {
        if (out.length > 200_000) throw new Error('There are more than 200,000 values.');
        if (v !== null && typeof v === 'object' && Object.keys(v).length) return Object.entries(v).forEach(([x, y]) => walk(y as J, [...k, Array.isArray(v) ? Number(x) : x]));
        const p = s.f === 'ptr' ? k.map((x) => `/${esc(x)}`).join('') : (s.f === 'jp' ? '$' : 'data') + k.map((x) => (typeof x === 'number' ? `[${x}]` : /^[a-z_$][\w$]*$/i.test(x) ? `.${x}` : `[${JSON.stringify(x)}]`)).join('');
        out.push([p, JSON.stringify(v), v === null ? 'null' : Array.isArray(v) ? 'list' : typeof v]);
      };
      walk(json(s.j), []);
      const q = s.q.trim().toLowerCase();
      const hit = q ? out.filter((r) => r[0].toLowerCase().includes(q) || r[1].toLowerCase().includes(q)) : out;
      return { rows: [['Values', out.length], ...((q ? [['Found', hit.length]] : []) as [string, Cell][])], table: { caption: 'Paths', head: ['Path', 'Value', 'Type'], rows: hit.map(([p, v, t]) => [p || '(root)', v.length > 200 ? { show: `${v.slice(0, 200)}…`, copy: v } : v, t]) }, note: note(s.j) };
    },
    about: {
      seo: 'JSON Path Lister: Find the Path of Any Value',
      intro: 'A JSON path lister that shows the path to every value in a document, as JavaScript, JSON pointer or JSONPath, with a search for names and values.',
      notes: ['Search for a value you can see in the data to find out where it is stored.', 'Only the ends of the tree are listed, together with empty lists and objects.', 'Copy the whole table for a spreadsheet, or download it as CSV.'],
      example: '{"a": {"b": [1, 2]}}\ndata.a.b[0], data.a.b[1]',
      faq: [['How do I use a path in jq?', 'Leave out “data”, so .a.b[0].'], ['Which form does my program need?', 'JSONPath starts with $, a pointer uses slashes, and code uses dots and brackets.'], ['Can I read a value from a path?', 'Yes, with the JSON pointer or JSONPath tester.']],
    },
  },
  'json-key-case-converter': {
    fields: [area('j', 'JSON', CAR), select('c', 'Keys in', [['camel', 'camelCase'], ['snake', 'snake_case'], ['pascal', 'PascalCase'], ['kebab', 'kebab-case'], ['upper', 'UPPER_CASE']])],
    run: ({ s }) => {
      const base = (k: string) => k.replace(/([A-Z]+)([A-Z][a-z])/g, '$1_$2').replace(/([a-z0-9])([A-Z])/g, '$1_$2').split(/[^\p{L}\p{N}]+/u).filter(Boolean).map((w) => w.toLowerCase());
      const cap = (w: string) => w[0].toUpperCase() + w.slice(1);
      let [changed, clash] = [0, ''];
      const f = (k: string) => {
        const w = base(k);
        if (!w.length) return k;
        const lead = /^[_$@]+/.exec(k)?.[0] ?? '';
        const r = lead + { camel: w.map((x, i) => (i ? cap(x) : x)).join(''), snake: w.join('_'), pascal: w.map(cap).join(''), kebab: w.join('-'), upper: w.join('_').toUpperCase() }[s.c]!;
        if (r !== k) changed++;
        return r;
      };
      const walk = (v: J): J => {
        if (Array.isArray(v)) return v.map(walk);
        if (!isObj(v)) return v;
        const e = Object.entries(v).map(([k, x]): [string, J] => [f(k), walk(x)]);
        const twice = e.find(([k], i) => e.findIndex(([y]) => y === k) !== i);
        if (twice) clash = twice[0];
        return Object.fromEntries(e);
      };
      const out = walk(json(s.j));
      if (clash) throw new Error(`Two keys of one object would both become “${clash.slice(0, 60)}”. Rename one of them first.`);
      return { rows: [['Keys changed', changed]], text: pretty(out), textLabel: 'JSON', file: 'data.json', note: note(s.j) };
    },
    about: {
      seo: 'JSON Key Case Converter: camelCase, snake_case',
      intro: 'A JSON key case converter that renames every key to camelCase, snake_case, PascalCase, kebab-case or UPPER_CASE and leaves the values alone.',
      notes: ['Keys are changed at every depth, also inside lists.', 'Runs of capitals count as one word: userID becomes user_id.', 'Signs at the front such as _, $ and @ are kept. If two keys would become the same, you are told so.'],
      example: '{"first_name": "Asha"}\n{"firstName": "Asha"}',
      faq: [['Why do I need this?', 'Python and databases like snake_case, JavaScript likes camelCase, and APIs mix both.'], ['Are values changed too?', 'No, only keys.'], ['Is the way back exact?', 'Mostly. userID becomes user_id and then userId.']],
    },
  },
  'json-size-analyzer': {
    fields: [area('j', 'JSON', CAR)],
    run: ({ s }) => {
      const v = json(s.j);
      const size = (x: unknown) => new TextEncoder().encode(JSON.stringify(x)).length;
      const c = { object: 0, list: 0, string: 0, number: 0, boolean: 0, null: 0 };
      let [depth, keys, long] = [0, 0, 0];
      const byKey = new Map<string, [number, number]>();
      const walk = (x: J, d: number) => {
        depth = Math.max(depth, d);
        if (Array.isArray(x)) { c.list++; long = Math.max(long, x.length); x.forEach((y) => walk(y, d + 1)); }
        else if (isObj(x)) {
          c.object++;
          for (const [k, y] of Object.entries(x)) { keys++; const o = byKey.get(k) ?? [0, 0]; byKey.set(k, [o[0] + 1, o[1] + size(k) + 1 + (y !== null && typeof y === 'object' ? 0 : size(y))]); walk(y, d + 1); }
        } else c[x === null ? 'null' : (typeof x as 'string')]++;
      };
      walk(v, 0);
      const [raw, min] = [new TextEncoder().encode(s.j).length, size(v)];
      const top = [...byKey].sort((a, b) => b[1][1] - a[1][1]).slice(0, 100);
      return { rows: [['Size', `${raw.toLocaleString('en')} bytes`], ['Without spaces', `${min.toLocaleString('en')} bytes`], ['Depth', depth], ['Objects', c.object], ['Lists', c.list], ['Keys in total', keys], ['Different keys', byKey.size], ['Longest list', long], ['Texts, numbers, true or false, null', `${c.string}, ${c.number}, ${c.boolean}, ${c.null}`]], table: { caption: 'What takes the room', head: ['Key', 'Times', 'Bytes', 'Share (%)'], rows: top.map(([k, [t, b]]) => [k, t, b, fix((b / min) * 100, 1)]) } };
    },
    about: {
      seo: 'JSON Size Analyzer: Depth, Keys, Bytes',
      intro: 'A JSON size analyzer that shows how large and deep a document is, how many keys and values it holds, and which keys take up the most room.',
      notes: ['Bytes per key count its name, the colon and simple values, each time it appears.', 'Objects and lists inside are counted with their own keys.', 'Long names in long lists are the most common waste. Gzip evens most of that out.'],
      example: 'The sample\n163 bytes without spaces, depth 2',
      faq: [['How large may JSON be?', 'There is no limit in the format. DynamoDB allows 400 kB per entry, and many APIs 1 to 10 MB.'], ['What is the depth good for?', 'Some parsers and databases stop at 20, 32 or 100 levels.'], ['How do I make it smaller?', 'Minify it, drop keys nobody reads, and turn on compression.']],
    },
  },
  'json-to-toml': {
    fields: [area('j', 'JSON', '{\n  "title": "XUtil",\n  "server": { "port": 8080, "hosts": ["a.example", "b.example"] },\n  "users": [{ "name": "Asha" }, { "name": "Ben" }]\n}'), check('n', 'Leave out null values', true)],
    run: ({ s, b }) => {
      const v = json(s.j);
      if (!isObj(v)) throw new Error('TOML needs an object at the top, not a list or a single value.');
      let nulls = 0;
      const clean = (x: J): J => (Array.isArray(x) ? x.filter((y) => y !== null || (nulls++, false)).map(clean) : isObj(x) ? Object.fromEntries(Object.entries(x).filter(([, y]) => y !== null || (nulls++, false)).map(([k, y]) => [k, clean(y)])) : x);
      const c = clean(v);
      if (nulls && !b.n) throw new Error(`TOML has no null, but there ${nulls === 1 ? 'is one' : `are ${nulls}`}. Tick the box to leave ${nulls === 1 ? 'it' : 'them'} out.`);
      return { text: writeToml(c).trim(), textLabel: 'TOML', file: 'data.toml', note: nulls ? `${nulls} null ${nulls === 1 ? 'value was' : 'values were'} left out, because TOML has none.` : note(s.j) };
    },
    about: {
      seo: 'JSON to TOML Converter',
      intro: 'A JSON to TOML converter that writes clean TOML with tables and lists of tables, for Cargo, pyproject, Hugo and other settings files.',
      notes: ['Objects become [tables], and lists of objects become [[lists of tables]].', 'TOML has no null, so such values are left out and counted.', 'The top must be an object.'],
      example: '{"server": {"port": 8080}}\n[server]\nport = 8080',
      faq: [['Are dates recognised?', 'JSON keeps dates as text, so they stay in quotes.'], ['How do I go back?', 'With the TOML to JSON converter.'], ['Are my settings uploaded?', 'No. The conversion runs in your browser.']],
    },
  },
  'yaml-to-toml': {
    fields: [area('y', 'YAML', 'title: XUtil\nserver:\n  port: 8080\n  hosts:\n    - a.example\n    - b.example')],
    run: ({ s }) => {
      let d: unknown[];
      try { d = loadYamlDocs(s.y); } catch (e) { throw new Error(stop((e as Error).message)); }
      if (d.length > 1) throw new Error('There is more than one document. Convert them one at a time.');
      if (!isObj(d[0])) throw new Error('TOML needs keys at the top, not a list or a single value.');
      let nulls = 0;
      const clean = (x: unknown): unknown => (Array.isArray(x) ? x.filter((y) => y !== null || (nulls++, false)).map(clean) : x instanceof Date ? x : typeof x === 'object' && x !== null ? Object.fromEntries(Object.entries(x).filter(([, y]) => y !== null || (nulls++, false)).map(([k, y]) => [k, clean(y)])) : x);
      return { text: writeToml(clean(d[0]) as Obj).trim(), textLabel: 'TOML', file: 'data.toml', note: nulls ? `${nulls} empty ${nulls === 1 ? 'value was' : 'values were'} left out, because TOML has no null.` : /^\s*#|\s#/m.test(s.y) ? 'Comments are not carried over.' : undefined };
    },
    about: {
      seo: 'YAML to TOML Converter',
      intro: 'A YAML to TOML converter for settings files that keeps types, dates and nesting, resolves anchors and tells you what TOML cannot hold.',
      notes: ['Anchors and aliases are written out in full.', 'Comments get lost, since only the data is read.', 'Empty values are left out, because TOML has no null.'],
      example: 'server:\n  port: 8080\n[server]\nport = 8080',
      faq: [['Why would I switch to TOML?', 'It has no indentation traps, and “no” stays text. For deep nesting YAML is easier to read.'], ['Can I convert several documents?', 'Not at once. Split them at the --- lines.'], ['Where is TOML used?', 'In Rust, Python (pyproject.toml), Hugo, Netlify and Cloudflare Workers.']],
    },
  },
  'toml-to-yaml': {
    fields: [area('t', 'TOML', 'title = "XUtil"\n\n[server]\nport = 8080\nhosts = ["a.example", "b.example"]'), select('i', 'Indent', ['2', '4'])],
    run: ({ s }) => {
      let v: unknown;
      try { v = parseToml(s.t); } catch (e) { const m = (e as Error).message.split('\n')[0].replace(/^Invalid TOML document:\s*/, ''); throw new Error(stop(`${(e as { line?: number }).line ? `Line ${(e as { line?: number }).line}: ` : ''}${m}`)); }
      const plain = (x: unknown): unknown => (x instanceof Date ? new Date(x) : Array.isArray(x) ? x.map(plain) : typeof x === 'object' && x !== null ? Object.fromEntries(Object.entries(x).map(([k, y]) => [k, plain(y)])) : x);
      return { text: yaml.dump(plain(v), { indent: Number(s.i), lineWidth: -1, noRefs: true }).trim(), textLabel: 'YAML', file: 'data.yaml', note: /^\s*#|\s#/m.test(s.t) ? 'Comments are not carried over.' : undefined };
    },
    about: {
      seo: 'TOML to YAML Converter',
      intro: 'A TOML to YAML converter that turns tables, lists of tables and dates into clean YAML with the indent you like, and shows where TOML is wrong.',
      notes: ['[tables] become nested keys, and [[lists of tables]] become lists.', 'Texts that YAML would read as something else, such as "yes" or "1.0", are put in quotes.', 'Comments get lost, since only the data is read.'],
      example: '[server]\nport = 8080\nserver:\n  port: 8080',
      faq: [['Are dates kept?', 'Yes, as YAML timestamps in UTC.'], ['What if the TOML has an error?', 'You see the line and what is wrong with it.'], ['How do I go back?', 'With the YAML to TOML converter.']],
    },
  },
  'ini-to-json': {
    fields: [area('i', 'INI or .conf', '; settings\nname = XUtil\n\n[server]\nport = 8080\ndebug = false\nhosts[] = a.example\nhosts[] = b.example'), check('t', 'Read numbers and true/false', true)],
    run: ({ s, b }) => {
      const v = readIni(s.i, b.t);
      return { rows: [['Sections', Object.values(v).filter(isObj).length]], text: pretty(v), textLabel: 'JSON', file: 'data.json' };
    },
    about: {
      seo: 'INI to JSON Converter',
      intro: 'An INI to JSON converter that reads sections, comments, quotes and repeated keys of .ini, .cfg and .conf files and gives you nested JSON.',
      notes: ['Lines with ; or # at the start are comments. So is what follows a space and one of these signs.', 'Keys ending in [] are gathered in a list. Otherwise the last value wins.', 'A key without a value becomes true.'],
      example: '[server]\nport = 8080\n{"server": {"port": 8080}}',
      faq: [['Is there a standard for INI?', 'No. Programs differ in comments, quotes and sections. This reader accepts the common forms.'], ['Do quoted numbers stay text?', 'Yes, "08" in quotes stays as it is.'], ['How do I go back?', 'With the JSON to INI converter.']],
    },
  },
  'json-to-ini': {
    fields: [area('j', 'JSON', '{\n  "name": "XUtil",\n  "server": { "port": 8080, "hosts": ["a.example", "b.example"] }\n}')],
    run: ({ s }) => ({ text: writeIni(json(s.j)), textLabel: 'INI', file: 'data.ini', note: note(s.j) }),
    about: {
      seo: 'JSON to INI Converter',
      intro: 'A JSON to INI converter that writes objects as sections, lists as repeated keys and quotes values where needed, for .ini, .cfg and .conf files.',
      notes: ['Values at the top come first, because everything after a [section] belongs to it.', 'Deeper objects become sections with dots, such as [server.log].', 'Lists are written as hosts[] = …, which PHP and many other readers understand.'],
      example: '{"server": {"port": 8080}}\n[server]\nport = 8080',
      faq: [['What happens to null?', 'It becomes an empty value.'], ['Are line breaks kept?', 'They are written as \\n, since a value must fit on one line.'], ['Does every program read the result?', 'Simple files yes. Check how yours handles lists and dots.']],
    },
  },
  'properties-file-converter': {
    fields: [area('p', '.properties or JSON', '# app\napp.name=XUtil\napp.greeting=Gr\\u00fc\\u00df Gott\napp.path=C:\\\\temp\nserver.port = 8080'), check('n', 'Nest keys at the dots', false), check('a', 'Write other signs as \\uXXXX', false)],
    run: ({ s, b }) => {
      if (/^\s*\{/.test(s.p)) {
        const v = json(s.p);
        const out: string[] = [];
        const walk = (x: J, k: string) => { if (isObj(x)) Object.entries(x).forEach(([q, y]) => walk(y, k ? `${k}.${q}` : q)); else if (Array.isArray(x) && x.some((y) => typeof y === 'object')) x.forEach((y, i) => walk(y, `${k}[${i}]`)); else out.push(`${writeProp(k, true, b.a)}=${writeProp(Array.isArray(x) ? x.join(',') : flat(x), false, b.a)}`); };
        walk(v, '');
        return { rows: [['Keys', out.length]], text: out.join('\n'), textLabel: '.properties', file: 'app.properties', note: note(s.p) };
      }
      const e = readProps(s.p);
      if (!e.length) throw new Error('There are no keys in the text.');
      let v: J = Object.fromEntries(e);
      if (b.n) {
        const root = new Map<string, unknown>();
        for (const [k, x] of new Map(e)) {
          const w = k.split('.');
          let at = root;
          w.forEach((q, i) => {
            if (i === w.length - 1) { if (at.get(q) instanceof Map) throw new Error(`“${k.slice(0, 60)}” is a value and also holds other keys. Leave the keys flat.`); at.set(q, x); return; }
            const o = at.get(q);
            if (o !== undefined && !(o instanceof Map)) throw new Error(`“${w.slice(0, i + 1).join('.').slice(0, 60)}” is a value and also holds other keys. Leave the keys flat.`);
            if (!o) at.set(q, new Map());
            at = at.get(q) as Map<string, unknown>;
          });
        }
        const un = (m: unknown): J => (m instanceof Map ? Object.fromEntries([...m].map(([k, x]) => [k, un(x)])) : (m as J));
        v = un(root);
      }
      const twice = e.length - new Set(e.map(([k]) => k)).size;
      return { rows: [['Keys', e.length - twice]], text: pretty(v), textLabel: 'JSON', file: 'data.json', note: twice ? `${twice} ${twice === 1 ? 'key was' : 'keys were'} given more than once. The last one wins, as in Java.` : undefined };
    },
    about: {
      seo: 'Properties to JSON Converter (Java) and Back',
      intro: 'A Java properties to JSON converter that works both ways, with escapes, long lines, comments and Unicode as in Java, and nested keys if you like.',
      notes: ['Paste either form. JSON starts with a curly bracket.', 'Keys end at =, : or a space, and a backslash at the end joins the next line.', 'Before Java 9, other signs than Latin-1 must be written as \\uXXXX in resource files.'],
      example: 'app.name=XUtil\n{"app.name": "XUtil"}',
      faq: [['Can I convert to application.yml?', 'Nest the keys here, then paste the JSON into the JSON to YAML converter.'], ['Are values typed?', 'No, properties are always text.'], ['Why do my backslashes vanish?', 'They are escape signs. Write C:\\\\temp with two.']],
    },
  },
  'json-to-dart': {
    fields: [area('j', 'JSON', CAR), text('n', 'Class', 'Item')],
    run: ({ s }) => {
      const v = json(s.j);
      try { parseJsonSample(s.j); } catch (e) { throw new Error((e as Error).message); }
      const name = pascalCase(s.n).replace(/^(\d)/, 'C$1');
      const root = inferSchema(v, name);
      const type = (x: Schema): string => (x.kind === 'object' ? x.name : x.kind === 'array' ? `List<${type(x.items)}${x.items.nullable ? '?' : ''}>` : x.kind === 'union' ? 'dynamic' : { string: x.format ? 'DateTime' : 'String', integer: 'int', number: 'double', boolean: 'bool', null: 'dynamic', any: 'dynamic' }[x.type]);
      const from = (x: Schema, e: string): string => {
        const nul = x.nullable;
        if (type(x) === 'dynamic') return e;
        const q = nul ? `${e} == null ? null : ` : '';
        if (x.kind === 'object') return `${q}${x.name}.fromJson(${e} as Map<String, dynamic>)`;
        if (x.kind === 'array') return `${q}(${e} as List<dynamic>).map((e) => ${from(x.items, 'e')}).toList()`;
        if (x.kind === 'primitive' && x.format) return `${q}DateTime.parse(${e} as String)`;
        if (x.kind === 'primitive' && x.type === 'number') return `(${e} as num${nul ? '?' : ''})${nul ? '?' : ''}.toDouble()`;
        return `${e} as ${type(x)}${nul ? '?' : ''}`;
      };
      const to = (x: Schema, e: string): string => {
        const q = x.nullable ? '?' : '';
        if (x.kind === 'object') return `${e}${q}.toJson()`;
        if (x.kind === 'array') { const t = to(x.items, 'e'); return t === 'e' ? e : `${e}${q}.map((e) => ${t}).toList()`; }
        if (x.kind === 'primitive' && x.format) return `${e}${q}.toIso8601String()${x.format === 'date' ? '' : ''}`;
        return e;
      };
      const classes = collectObjects(root).reverse().map((o) => {
        const ns = uniqueNames(o.fields.map((f) => { const c = camelCase(f.key).replace(/^_(?=\d)/, 'n'); return DART_WORDS.has(c) ? `${c}Value` : c; }));
        const fs = o.fields.map((f, i) => { const sc = f.optional ? { ...f.schema, nullable: true } : f.schema; const t = type(sc); return { sc, key: `'${f.key.replace(/[\\'$]/g, '\\$&').replace(/\n/g, '\\n')}'`, n: ns[i], t: t === 'dynamic' ? t : t + (sc.nullable ? '?' : ''), req: !sc.nullable && t !== 'dynamic' }; });
        if (!fs.length) return `class ${o.name} {\n  ${o.name}();\n\n  factory ${o.name}.fromJson(Map<String, dynamic> json) => ${o.name}();\n\n  Map<String, dynamic> toJson() => {};\n}`;
        return `class ${o.name} {\n${fs.map((f) => `  final ${f.t} ${f.n};`).join('\n')}\n\n  ${o.name}({\n${fs.map((f) => `    ${f.req ? 'required ' : ''}this.${f.n},`).join('\n')}\n  });\n\n  factory ${o.name}.fromJson(Map<String, dynamic> json) => ${o.name}(\n${fs.map((f) => `        ${f.n}: ${from(f.sc, `json[${f.key}]`)},`).join('\n')}\n      );\n\n  Map<String, dynamic> toJson() => {\n${fs.map((f) => `        ${f.key}: ${to(f.sc, f.n)},`).join('\n')}\n      };\n}`;
      });
      return { rows: [['Classes', classes.length]], text: classes.join('\n\n'), textLabel: 'Dart', file: `${snakeCase(name)}.dart`, note: Array.isArray(v) ? `The JSON is a list. Read it with (json as List).map((e) => ${name}.fromJson(e)).toList().` : undefined };
    },
    about: {
      seo: 'JSON to Dart Converter for Flutter Models',
      intro: 'A JSON to Dart converter that writes null-safe model classes for Flutter with fromJson and toJson, nested classes, lists and dates, without packages.',
      notes: ['Fields that are null or missing in some entries become nullable.', 'Whole numbers become int, others double. A double field also accepts whole numbers.', 'Date texts become DateTime. Keys become camelCase and keep their JSON name in the code.'],
      example: '{"id": 7, "in_stock": true}\nfinal int id; final bool inStock;',
      faq: [['Do I need json_serializable?', 'No, the code runs as it is. For many large models the package saves work.'], ['Why is a field dynamic?', 'Because the sample has null, an empty list or different types there. Add a better sample.'], ['Does it make copyWith?', 'No. Use the freezed package if you need it.']],
    },
  },
  'json-to-graphql': {
    fields: [area('j', 'JSON', CAR), text('n', 'Type', 'Item'), check('i', 'Input types too', false)],
    run: ({ s, b }) => {
      const v = json(s.j);
      parseJsonSample(s.j);
      const name = pascalCase(s.n).replace(/^(\d)/, 'T$1');
      const root = inferSchema(v, name);
      let scalar = false;
      const type = (x: Schema, key: string, suf: string): string => {
        if (x.kind === 'array') return `[${type(x.items, '', suf)}${x.items.nullable ? '' : '!'}]`;
        if (x.kind === 'object') return x.fields.length ? x.name + suf : ((scalar = true), 'JSON');
        if (x.kind === 'union' || x.type === 'any' || x.type === 'null') return ((scalar = true), 'JSON');
        if (key === 'id') return 'ID';
        return { string: 'String', integer: x.unsafe ? 'Float' : 'Int', number: 'Float', boolean: 'Boolean' }[x.type];
      };
      const names = new Set<string>();
      const block = (kind: string, suf: string) => collectObjects(root).reverse().filter((o) => o.fields.length).map((o) => `${kind} ${o.name}${suf} {\n${uniqueNames(o.fields.map((f) => { const k = f.key.replace(/[^\w]+/g, '_').replace(/^(\d|$)/, '_$1').replace(/^__+/, '_'); if (k !== f.key) names.add(f.key); return k; })).map((k, i) => { const f = o.fields[i]; const t = type(f.schema, f.key, suf); return `  ${k}: ${t}${f.optional || f.schema.nullable || t === 'JSON' ? '' : '!'}`; }).join('\n')}\n}`);
      const all = [...block('type', ''), ...(b.i ? block('input', 'Input') : [])];
      if (!all.length) throw new Error('The object has no keys, so there is no type to write.');
      return { rows: [['Types', all.length]], text: `${scalar ? 'scalar JSON\n\n' : ''}${all.join('\n\n')}`, textLabel: 'GraphQL', file: 'schema.graphql', note: names.size ? `These keys were changed, since GraphQL allows only letters, digits and _: ${[...names].slice(0, 5).map((x) => x.slice(0, 40)).join(', ')}.` : undefined };
    },
    about: {
      seo: 'JSON to GraphQL Schema Converter',
      intro: 'A JSON to GraphQL schema converter that writes types from a sample answer of an API, with lists, nested types, required fields and input types.',
      notes: ['A field gets ! if it is filled in every entry of the sample.', 'A key named id becomes the type ID.', 'GraphQL’s Int has 32 bits. Larger numbers become Float, and mixed or unknown values the scalar JSON.'],
      example: '{"id": 7, "price": 249.5}\nid: ID!\nprice: Float!',
      faq: [['Does it write queries as well?', 'No, only the types. Add a Query type with the fields you want to offer.'], ['Where does the scalar JSON come from?', 'From the package graphql-scalars or your own code. Better replace it with a real type.'], ['Why can types and inputs not be shared?', 'GraphQL keeps what goes in and what comes out apart.']],
    },
  },
  'json-to-protobuf': {
    fields: [area('j', 'JSON', CAR), text('n', 'Message', 'Item'), text('p', 'Package', '', { optional: true })],
    run: ({ s }) => {
      const v = json(s.j);
      parseJsonSample(s.j);
      const name = pascalCase(s.n).replace(/^(\d)/, 'M$1');
      const pk = s.p.trim();
      if (pk && !/^[a-z_]\w*(\.[a-z_]\w*)*$/i.test(pk)) throw new Error('Write the package like shop.items.v1.');
      const uses = new Set<string>();
      const wkt = (f: string, t: string) => { uses.add(f); return `google.protobuf.${t}`; };
      const type = (x: Schema): string => (x.kind === 'object' ? x.name : x.kind === 'array' || x.kind === 'union' ? wkt('struct', 'Value') : { string: x.format === 'datetime' && x.rfc3339 ? wkt('timestamp', 'Timestamp') : 'string', integer: 'int64', number: 'double', boolean: 'bool', null: 'null', any: 'null' }[x.type].replace(/^null$/, () => wkt('struct', 'Value')));
      const list = collectObjects(inferSchema(v, name)).reverse().map((o) => `message ${o.name} {\n${uniqueNames(o.fields.map((f) => snakeCase(f.key).replace(/^(\d)/, 'f_$1'))).map((k, i) => { const f = o.fields[i]; const x = f.schema; const rep = x.kind === 'array'; const t = type(x.kind === 'array' ? x.items : x); const opt = !rep && (f.optional || x.nullable) && x.kind === 'primitive' && !t.includes('.') ? 'optional ' : ''; const jn = k.replace(/_(\w)/g, (_, c: string) => c.toUpperCase()); return `  ${rep ? 'repeated ' : opt}${t} ${k} = ${i + 1}${jn !== f.key && k !== f.key ? ` [json_name = ${JSON.stringify(f.key)}]` : ''};`; }).join('\n')}${o.fields.length ? '\n' : ''}}`);
      return { rows: [['Messages', list.length]], text: `syntax = "proto3";\n\n${pk ? `package ${pk};\n\n` : ''}${uses.size ? `${[...uses].sort().map((u) => `import "google/protobuf/${u}.proto";`).join('\n')}\n\n` : ''}${list.join('\n\n')}`, textLabel: 'Protocol Buffers', file: `${snakeCase(name)}.proto` };
    },
    about: {
      seo: 'JSON to Protobuf Converter (proto3)',
      intro: 'A JSON to Protobuf converter that writes proto3 messages from a JSON sample, with numbered fields, nested messages, lists and well-known types.',
      notes: ['Fields are numbered in the order of the sample. Never change numbers once the file is in use.', 'Names become snake_case. If the JSON name could not be found again, json_name is added.', 'Whole numbers become int64. Choose int32 or uint32 by hand if they fit better.'],
      example: '{"id": 7, "tags": ["a"]}\nint64 id = 1;\nrepeated string tags = 2;',
      faq: [['Why is int64 a text in JSON?', 'The Protobuf JSON format writes it in quotes, because JavaScript cannot hold all its digits.'], ['What does optional do in proto3?', 'It lets you tell an empty value from a missing one.'], ['What happens to lists of lists?', 'Protobuf has none, so they become google.protobuf.Value. Better wrap the inner list in a message.']],
    },
  },
  'csv-column-extractor': {
    fields: [area('c', 'CSV', CSV), text('k', 'Columns', 'name, score', { hint: 'Names or numbers. The order counts.' }), select('m', 'Do', [['keep', 'Keep only these'], ['drop', 'Remove these']]), check('l', 'Plain list without header', false)],
    run: ({ s, b }) => {
      const t = csv(s.c);
      const pick1 = s.k.split(',').map((x) => x.trim()).filter(Boolean).map((k) => column(t.columns, k));
      if (!pick1.length) throw new Error('Enter at least one column.');
      const idx = s.m === 'keep' ? pick1 : t.columns.map((_, i) => i).filter((i) => !pick1.includes(i));
      if (!idx.length) throw new Error('No column would be left.');
      const rows = t.rows.map((r) => idx.map((i) => r[i]));
      return { rows: [['Columns', idx.length], ['Rows', rows.length]], text: b.l ? rows.map((r) => r.join('\t')).join('\n') : csvOut(idx.map((i) => t.columns[i]), rows), textLabel: b.l ? 'List' : 'CSV', file: b.l ? 'list.txt' : 'data.csv' };
    },
    about: {
      seo: 'CSV Column Extractor: Pick, Drop, Reorder',
      intro: 'A CSV column extractor that keeps, removes or reorders columns by name or number, or gives you one column as a plain list to paste elsewhere.',
      notes: ['Columns come out in the order you write them. Name one twice to double it.', 'Capital letters do not matter, unless two names differ only by them.', 'As a list, several columns are separated by tabs, ready for a spreadsheet.'],
      example: 'name, score\nAsha,91',
      faq: [['How do I get all email addresses out of an export?', 'Enter the name of that column and tick the plain list.'], ['What if a name contains a comma?', 'Use the number of the column.'], ['Is my file uploaded?', 'No. It is read in your browser only.']],
    },
  },
  'csv-transpose': {
    fields: [area('c', 'CSV', CSV)],
    run: ({ s }) => {
      const { rows, delimiter } = parseDelimited(s.c);
      const w = rows.reduce((a, r) => Math.max(a, r.length), 0);
      if (w * rows.length > 2_000_000) throw new Error('The table has more than 2,000,000 cells.');
      const t = Array.from({ length: w }, (_, i) => rows.map((r) => r[i] ?? ''));
      return { rows: [['Before', `${rows.length} rows, ${w} columns`], ['After', `${w} rows, ${rows.length} columns`]], text: csvOut(t[0] ?? [], t.slice(1), delimiter || ','), textLabel: 'CSV', file: 'transposed.csv' };
    },
    about: {
      seo: 'CSV Transpose: Swap Rows and Columns',
      intro: 'A CSV transpose tool that turns rows into columns and columns into rows, for pasted spreadsheet cells and for files with any common separator.',
      notes: ['The first row becomes the first column.', 'The separator of your data is kept, so cells from Excel can be pasted back.', 'Short rows are filled up with empty cells.'],
      example: 'a,b / 1,2\na,1 / b,2',
      faq: [['How does Excel do it?', 'Copy, then Paste Special with “Transpose” ticked, or the function TRANSPOSE.'], ['Can I undo it?', 'Yes, transpose the result again.'], ['Is there a limit?', 'Two million cells. Excel itself allows 16,384 columns.']],
    },
  },
  'csv-sorter': {
    fields: [area('c', 'CSV', CSV), text('k', 'Sort by', 'score'), select('o', 'Order', [['a', 'Smallest first'], ['d', 'Largest first']], 'd'), text('f', 'Only rows with', '', { optional: true, hint: 'Such as Pune, city=Pune or score>=80.' })],
    run: ({ s }) => {
      const t = csv(s.c);
      const k = column(t.columns, s.k);
      let rows = t.rows;
      const f = s.f.trim();
      if (f) {
        const m = /^(.+?)\s*(>=|<=|!=|=|>|<)\s*(.*)$/.exec(f);
        if (m) {
          const c = column(t.columns, m[1]);
          const [x, op] = [m[3].trim(), m[2]];
          rows = rows.filter((r) => { const v = r[c].trim(); const both = v !== '' && x !== '' && !Number.isNaN(Number(v)) && !Number.isNaN(Number(x)); const d = both ? Number(v) - Number(x) : v.toLowerCase() === x.toLowerCase() ? 0 : v.localeCompare(x, 'en', { sensitivity: 'base' }) || 1; return op === '=' ? d === 0 : op === '!=' ? d !== 0 : op === '>' ? d > 0 : op === '<' ? d < 0 : op === '>=' ? d >= 0 : d <= 0; });
        } else rows = rows.filter((r) => r.some((v) => v.toLowerCase().includes(f.toLowerCase())));
      }
      const nums = rows.every((r) => r[k].trim() === '' || !Number.isNaN(Number(r[k].replace(/,/g, ''))));
      const val = (r: string[]) => Number(r[k].replace(/,/g, ''));
      const dir = s.o === 'd' ? -1 : 1;
      // Blank cells go last either way.
      const out = [...rows].sort((a, b) => { const [x, y] = [a[k].trim(), b[k].trim()]; return !x || !y ? (x ? -1 : y ? 1 : 0) : dir * (nums ? val(a) - val(b) : x.localeCompare(y, 'en', { numeric: true, sensitivity: 'base' })); });
      return { rows: [['Rows', `${out.length} of ${t.rows.length}`], ['Sorted as', nums ? 'Numbers' : 'Text']], text: csvOut(t.columns, out), textLabel: 'CSV', file: 'sorted.csv' };
    },
    about: {
      seo: 'CSV Sorter and Filter: By Any Column',
      intro: 'A CSV sorter that orders rows by any column, as numbers or text, and filters them by a word or a rule such as score>=80, keeping rows together.',
      notes: ['If all cells of the column are numbers they are sorted as such, so 9 comes before 10.', 'Empty cells always go to the end. Equal rows keep their order.', 'Rules know =, !=, >, <, >= and <=. Anything else is searched in all cells.'],
      example: 'Sort by score, largest first\nAsha 91, Chloe 85, Ben 78, Dev 64',
      faq: [['How do I sort by two columns?', 'Sort by the less important one first, then paste the result and sort by the other.'], ['Do dates work?', 'Yes, if they are written like 2026-03-31.'], ['Does the header stay on top?', 'Yes. The first row is taken as the names.']],
    },
  },
  'csv-duplicate-remover': {
    fields: [area('c', 'CSV', 'id,email\n1,asha@example.com\n2,ben@example.com\n3,Asha@example.com'), text('k', 'Compare only', 'email', { optional: true, hint: 'Column names, or blank for the whole row.' }), check('i', 'Ignore capitals and outer spaces', true), select('w', 'Keep', [['f', 'The first'], ['l', 'The last'], ['d', 'Show only the repeats']])],
    run: ({ s, b }) => {
      const t = csv(s.c);
      const idx = s.k.trim() ? s.k.split(',').filter((x) => x.trim()).map((k) => column(t.columns, k)) : t.columns.map((_, i) => i);
      const key = (r: string[]) => JSON.stringify(idx.map((i) => (b.i ? r[i].trim().toLowerCase() : r[i])));
      const count = new Map<string, number>();
      t.rows.forEach((r) => count.set(key(r), (count.get(key(r)) ?? 0) + 1));
      const seen = new Set<string>();
      const once = (rows: string[][]) => rows.filter((r) => !seen.has(key(r)) && seen.add(key(r)));
      const out = s.w === 'd' ? t.rows.filter((r) => count.get(key(r))! > 1) : s.w === 'l' ? once([...t.rows].reverse()).reverse() : once(t.rows);
      return { rows: [['Rows before', t.rows.length], ['Different ones', count.size], ['Repeats', t.rows.length - count.size]], text: csvOut(t.columns, out), textLabel: 'CSV', file: 'unique.csv' };
    },
    about: {
      seo: 'CSV Duplicate Remover: By Row or Column',
      intro: 'A CSV duplicate remover that finds repeated rows by the whole row or by chosen columns such as email, keeps the first or last, or lists the repeats.',
      notes: ['With a column given, only that one is compared, and the rest of the row comes along.', 'Capitals and spaces around the text are ignored if you like.', 'Choose “Show only the repeats” to check them before you remove anything.'],
      example: 'Compare email\nasha@example.com and Asha@example.com are one person',
      faq: [['Which row should I keep?', 'The last one, if newer entries stand below older ones.'], ['Can I compare two columns together?', 'Yes, write both: first name, last name.'], ['How do I remove repeated lines of plain text?', 'With the tool Remove duplicate lines.']],
    },
  },
  'csv-joiner': {
    fields: [area('a', 'First CSV', 'id,name\n1,Asha\n2,Ben\n3,Chloe', { rows: 5 }), area('b', 'Second CSV', 'user,score\n1,91\n3,85\n4,64', { rows: 5 }), text('x', 'Column in the first', 'id'), text('y', 'Column in the second', 'user'), select('m', 'Keep', [['inner', 'Rows found in both (inner)'], ['left', 'All of the first (left)'], ['full', 'All rows (full)']])],
    run: ({ s }) => {
      const [a, b] = [csv(s.a), csv(s.b)];
      const [i, j] = [column(a.columns, s.x), column(b.columns, s.y)];
      const by = new Map<string, string[][]>();
      b.rows.forEach((r) => by.set(r[j].trim(), [...(by.get(r[j].trim()) ?? []), r]));
      const rest = (r: string[]) => r.filter((_, k) => k !== j);
      const blank = Array<string>(b.columns.length - 1).fill('');
      const used = new Set<string>();
      const out: string[][] = [];
      let found = 0;
      for (const r of a.rows) {
        const hit = by.get(r[i].trim());
        if (hit) { found++; used.add(r[i].trim()); hit.forEach((h) => out.push([...r, ...rest(h)])); }
        else if (s.m !== 'inner') out.push([...r, ...blank]);
        if (out.length > 1_000_000) throw new Error('The result would have more than 1,000,000 rows. Check that the columns are right.');
      }
      if (s.m === 'full') b.rows.filter((r) => !used.has(r[j].trim())).forEach((r) => out.push([...a.columns.map((_, k) => (k === i ? r[j] : '')), ...rest(r)]));
      return { rows: [['Rows', out.length], ['Rows of the first with a match', `${found} of ${a.rows.length}`], ['Rows of the second without one', b.rows.filter((r) => !used.has(r[j].trim())).length]], text: csvOut(uniqueNames([...a.columns, ...rest(b.columns)]), out), textLabel: 'CSV', file: 'joined.csv' };
    },
    about: {
      seo: 'CSV Joiner: Merge Two CSV Files by a Column',
      intro: 'A CSV joiner that merges two tables by a shared column such as an id or email, like VLOOKUP or an SQL join, with inner, left and full join.',
      notes: ['The column may have different names in the two files.', 'If a key appears several times in the second file, the row of the first is repeated for each.', 'Spaces around keys are ignored, but capital letters count.'],
      example: 'id = user, inner\n1,Asha,91 and 3,Chloe,85',
      faq: [['Which kind of join do I need?', 'Left, if the first file must stay complete. Inner, if only complete rows are of use.'], ['How do I put files with the same columns below each other?', 'Copy the second without its header under the first.'], ['Why is nothing found?', 'Look for leading zeros or decimals, such as 007 and 7, or 1 and 1.0.']],
    },
  },
  'csv-delimiter-converter': {
    fields: [area('c', 'Data', 'name;price;note\nPen;1,50;"blue; fine"\nPad;3,20;A5'), select('d', 'New separator', [[',', 'Comma'], [';', 'Semicolon'], ['tab', 'Tab'], ['|', 'Pipe']]), check('q', 'Quotes around every cell', false), check('n', 'Decimal commas to points', false)],
    run: ({ s, b }) => {
      const { rows, delimiter } = parseDelimited(s.c.replace(/^\ufeff/, ''));
      const d = s.d === 'tab' ? '\t' : s.d;
      let changed = 0;
      const cell = (c: string) => { const v = b.n && /^-?\d{1,3}(\.\d{3})*,\d+$|^-?\d+,\d+$/.test(c.trim()) ? (changed++, c.trim().replace(/\./g, '').replace(',', '.')) : c; return b.q || v.includes(d) || /["\n\r]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v; };
      const text1 = rows.map((r) => r.map(cell).join(d)).join('\n');
      return { rows: [['Found', { ',': 'Comma', ';': 'Semicolon', '\t': 'Tab', '|': 'Pipe' }[delimiter] ?? 'One column'], ['Rows', rows.length], ...((b.n ? [['Numbers changed', changed]] : []) as [string, Cell][])], text: text1, textLabel: 'Result', file: d === '\t' ? 'data.tsv' : 'data.csv' };
    },
    about: {
      seo: 'CSV Delimiter Converter: Semicolon to Comma',
      intro: 'A CSV delimiter converter that changes semicolons, commas, tabs or pipes into another separator, keeps quoted cells whole and can fix decimal commas.',
      notes: ['The old separator is found by itself. Separators inside quotes are left alone.', 'Cells are put in quotes where the new separator appears in them.', 'With decimal commas changed, 1.234,50 becomes 1234.50.'],
      example: 'Pen;1,50 to comma\nPen,"1,50"',
      faq: [['Why does Excel open my file in one column?', 'It expects the separator of your country, which is often a semicolon. Convert it, or import by Data, From Text.'], ['Is it safe to just replace the signs?', 'No, that breaks cells that contain the separator.'], ['Which separator is the safest?', 'Tab, since it hardly ever appears in data.']],
    },
  },
  'csv-statistics': {
    lead: false,
    fields: [area('c', 'CSV', CSV)],
    run: ({ s }) => {
      const t = csv(s.c);
      const rows = t.columns.map((c, i): Cell[] => {
        const v = t.rows.map((r) => r[i].trim());
        const full = v.filter(Boolean);
        const n = full.map((x) => Number(x.replace(/,(?=\d{3}(\D|$))/g, '')));
        const isNum = full.length > 0 && n.every((x) => Number.isFinite(x) && Math.abs(x) < 1e290);
        const by = new Map<string, number>();
        full.forEach((x) => by.set(x, (by.get(x) ?? 0) + 1));
        const top = [...by].reduce<[string, number]>((a, b) => (b[1] > a[1] ? b : a), ['', 0]);
        const o = [...n].sort((a, b) => a - b);
        const mean = n.reduce((a, b) => a + b / n.length, 0);
        const m = o.length >> 1;
        const num1 = (x: number) => Number(x.toPrecision(10));
        return [c, isNum ? 'Number' : full.length && full.every((x) => /^\d{4}-\d\d-\d\d/.test(x)) ? 'Date' : full.length ? 'Text' : 'Empty', full.length, v.length - full.length, by.size, isNum ? num1(o[0]) : ([...full].sort()[0]?.slice(0, 40) ?? '–'), isNum ? num1(o[o.length - 1]) : ([...full].sort().pop()?.slice(0, 40) ?? '–'), isNum ? num1(mean) : '–', isNum ? num1(o.length % 2 ? o[m] : o[m - 1] / 2 + o[m] / 2) : '–', top[1] > 1 ? `${top[0].slice(0, 30)} (${top[1]})` : '–'];
      });
      return { rows: [['Rows', t.rows.length], ['Columns', t.columns.length], ['Empty cells', t.rows.reduce((a, r) => a + r.filter((x) => !x.trim()).length, 0)]], table: { caption: 'Columns', head: ['Column', 'Type', 'Filled', 'Empty', 'Different', 'Smallest', 'Largest', 'Average', 'Median', 'Most common'], rows } };
    },
    about: {
      seo: 'CSV Statistics: Summary of Every Column',
      intro: 'A CSV statistics tool that sums up each column at a glance: type, filled and empty cells, different values, smallest, largest, average and median.',
      notes: ['A column counts as numbers only if every filled cell is one. A single “n/a” makes it text.', 'Commas between thousands are understood: 1,250.', 'Use it to check an export before you work with it.'],
      example: 'score: 91, 78, 85, 64\nAverage 79.5, median 81.5',
      faq: [['Why is my number column shown as text?', 'Look for units, currency signs or notes in some cells.'], ['Can it draw charts?', 'No. For two columns try the linear regression calculator.'], ['How many rows can it take?', 'Some hundred thousand, depending on your device.']],
    },
  },
  'csv-to-xml': {
    fields: [area('c', 'CSV', CSV), text('r', 'Root', 'rows'), text('e', 'Element per row', 'row'), check('a', 'Values as attributes', false)],
    run: ({ s, b }) => {
      const t = csv(s.c);
      const [r, e] = [xmlName(s.r.trim()), xmlName(s.e.trim())];
      const k = uniqueNames(t.columns.map(xmlName));
      const clean = (v: string) => escapeXml(v.replace(/[^\t\n\r\u0020-\ud7ff\ue000-\ufffd\u{10000}-\u{10ffff}]/gu, ''));
      return { rows: [['Rows', t.rows.length]], text: `<?xml version="1.0" encoding="UTF-8"?>\n<${r}>\n${t.rows.map((x) => (b.a ? `  <${e}${x.map((v, i) => ` ${k[i]}="${clean(v)}"`).join('')}/>` : `  <${e}>\n${x.map((v, i) => `    <${k[i]}>${clean(v)}</${k[i]}>`).join('\n')}\n  </${e}>`)).join('\n')}\n</${r}>`, textLabel: 'XML', file: 'data.xml', note: k.some((x, i) => x !== t.columns[i]) ? 'Some column names were changed, since XML names allow no spaces and no digit at the start.' : undefined };
    },
    about: {
      seo: 'CSV to XML Converter',
      intro: 'A CSV to XML converter that writes one element per row, with your own names for root and rows, and values as child elements or as attributes.',
      notes: ['Column names become element names. Spaces turn into underscores.', 'Signs such as & and < are escaped, and control characters that XML forbids are dropped.', 'Comma, semicolon, tab and pipe are recognised.'],
      example: 'id,name / 1,Asha\n<row><id>1</id><name>Asha</name></row>',
      faq: [['Elements or attributes?', 'Elements for anything long or with line breaks, attributes for a compact file.'], ['How do I go back?', 'With the XML to CSV converter.'], ['Can I nest elements?', 'Not from a flat table. Convert to JSON and shape it there.']],
    },
  },
  'csv-to-yaml': {
    fields: [area('c', 'CSV', CSV), check('t', 'Read numbers and true/false', true)],
    run: ({ s, b }) => {
      const t = csv(s.c);
      return { rows: [['Entries', t.rows.length]], text: yaml.dump(t.rows.map((r) => Object.fromEntries(t.columns.map((c, i) => [c, b.t ? typed(r[i]) : r[i]]))), { lineWidth: -1 }).trim(), textLabel: 'YAML', file: 'data.yaml' };
    },
    about: {
      seo: 'CSV to YAML Converter',
      intro: 'A CSV to YAML converter that makes a list with one entry per row and the column names as keys, with real numbers and quotes where YAML needs them.',
      notes: ['Numbers with leading zeros, such as postcodes and phone numbers, stay text.', 'Words that YAML would misread, such as “no” or “1e3”, are put in quotes.', 'You can paste cells straight from a spreadsheet.'],
      example: 'id,name / 1,Asha\n- id: 1\n  name: Asha',
      faq: [['Where is such a list useful?', 'For Ansible, Hugo and Jekyll data files, test data and translations.'], ['How do I go back?', 'YAML to JSON, then JSON to CSV.'], ['Why is a number in quotes?', 'It was text in the CSV, for example with a zero in front, and is protected that way.']],
    },
  },
  'xml-to-csv': {
    lead: false,
    fields: [area('x', 'XML', '<books>\n  <book id="1"><title>Dune</title><year>1965</year></book>\n  <book id="2"><title>Emma</title><year>1815</year></book>\n</books>'), text('e', 'Element per row', '', { optional: true, hint: 'Blank for the one that repeats most.' })],
    run: ({ s }) => {
      const root = parseXml(s.x);
      const all: Node[] = [];
      const count = new Map<string, number>();
      const walk = (n: Node) => { all.push(n); const el = n.kids.filter((k): k is Node => typeof k !== 'string'); el.forEach((k) => { if (k.kids.some((q) => typeof q !== 'string') || k.attrs.length) count.set(k.name, (count.get(k.name) ?? 0) + 1); }); el.forEach(walk); };
      walk(root);
      const want = s.e.trim() || [...count].reduce<[string, number]>((a, b) => (b[1] > a[1] ? b : a), ['', 0])[0] || (root.kids.find((k): k is Node => typeof k !== 'string')?.name ?? root.name);
      const nodes = all.filter((n) => n.name === want);
      if (!nodes.length) throw new Error(`There is no element <${want.slice(0, 40)}> in the XML.`);
      const maps = nodes.map((n) => flatten(xmlValue(n)));
      const cols = [...new Set(maps.flatMap((m) => [...m.keys()]))];
      return { rows: [['Element per row', want], ['Rows', maps.length], ['Columns', cols.length]], text: csvOut(cols.map((c) => c.replace(/(^|\.)@/g, '$1')), maps.map((m) => cols.map((c) => m.get(c) ?? ''))), textLabel: 'CSV', file: 'data.csv' };
    },
    about: {
      seo: 'XML to CSV Converter',
      intro: 'An XML to CSV converter that finds the repeated element, makes a row of each, and turns attributes and nested elements into columns for a spreadsheet.',
      notes: ['The element that repeats most becomes the rows. Name another one if that is wrong.', 'Nested elements get names with dots, such as author.name.', 'Repeated simple values are joined with semicolons.'],
      example: '<book id="1"><title>Dune</title></book>\nid,title / 1,Dune',
      faq: [['Which files work?', 'Product feeds, exports, sitemaps, RSS and most other well-formed XML.'], ['How do I open the CSV in Excel?', 'Download it and use Data, From Text, with UTF-8.'], ['What if the XML has an error?', 'You see the line and the tag that is wrong.']],
    },
  },
  'xml-to-yaml': {
    fields: [area('x', 'XML', '<server port="8080">\n  <host>a.example</host>\n  <host>b.example</host>\n  <debug>false</debug>\n</server>'), check('t', 'Read numbers and true/false', true)],
    run: ({ s, b }) => {
      const r = parseXml(s.x);
      const f = (v: J): J => (Array.isArray(v) ? v.map(f) : isObj(v) ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, f(x)])) : typeof v === 'string' && b.t ? typed(v) : v);
      return { text: yaml.dump({ [r.name]: f(xmlValue(r)) }, { lineWidth: -1, noRefs: true }).trim(), textLabel: 'YAML', file: 'data.yaml' };
    },
    about: {
      seo: 'XML to YAML Converter',
      intro: 'An XML to YAML converter that turns elements into keys, repeated elements into lists and attributes into keys with @, and checks the XML on the way.',
      notes: ['Attributes get an @ in front, and text beside other elements becomes #text.', 'An element that appears once becomes a single value, and one that repeats a list.', 'Comments and processing instructions are left out.'],
      example: '<a><b>1</b><b>2</b></a>\na:\n  b:\n    - 1\n    - 2',
      faq: [['Why do keys with @ have quotes?', 'YAML reserves that sign, so the key must be quoted.'], ['Are namespaces kept?', 'Yes, prefixes stay part of the name.'], ['Is the order kept?', 'Within a group of equal elements yes. Between different ones XML order is lost in YAML.']],
    },
  },
  'xml-minifier': {
    fields: [area('x', 'XML', '<?xml version="1.0"?>\n<!-- list -->\n<books>\n  <book id="1">\n    <title>Dune</title>\n  </book>\n</books>'), check('c', 'Keep comments', false)],
    run: ({ s, b }) => {
      parseXml(s.x);
      const keep: string[] = [];
      const hold = (m: string) => `\u0000${keep.push(m) - 1}\u0000`;
      const out = s.x.replace(/^\ufeff/, '').replace(/\u0000/g, '').replace(/<!\[CDATA\[[\s\S]*?\]\]>|<!--[\s\S]*?-->/g, (m) => (m.startsWith('<!--') && !b.c ? '' : hold(m))).replace(/<[^>]*>/g, (t) => t.replace(/("[^"]*"|'[^']*')|\s+/g, (_, q: string) => q ?? ' ').replace(/ (\/?>)$/, '$1').replace(/ ?= ?(?=["'])/g, '=')).replace(/([>\u0000])\s+(?=[<\u0000])/g, '$1').trim().replace(/\u0000(\d+)\u0000/g, (_, i: string) => keep[Number(i)]);
      const size = (t: string) => new TextEncoder().encode(t).length;
      return { rows: [['Before', `${size(s.x).toLocaleString('en')} bytes`], ['After', `${size(out).toLocaleString('en')} bytes`], ['Saved', `${fix((1 - size(out) / size(s.x)) * 100, 1)}%`]], text: out, textLabel: 'Minified', file: 'data.min.xml', note: /xml:space\s*=\s*["']preserve/.test(s.x) ? 'The document asks to keep spaces (xml:space="preserve"). Check the result there.' : undefined };
    },
    about: {
      seo: 'XML Minifier: Compress XML Online',
      intro: 'An XML minifier that removes line breaks, indents and comments between tags, checks that the XML is well-formed and shows how much it saves.',
      notes: ['Text inside elements and CDATA is left alone.', 'White space between two tags is dropped. In mixed text such as <b>a</b> <i>b</i> that joins the words.', 'The document is checked first, so broken XML is reported and not made worse.'],
      example: '<a>\n  <b>1</b>\n</a>\n<a><b>1</b></a>',
      faq: [['Is it safe for SOAP and config files?', 'Yes, apart from signed documents. There any change breaks the signature.'], ['How do I make it readable again?', 'With the XML formatter.'], ['Can I shrink SVG with it?', 'It works, but the SVG optimizer saves far more.']],
    },
  },
  'mock-data-generator': {
    fields: [area('f', 'Fields: name and type', 'id id\nname name\nemail email\ncity city\nplan one(free|pro|team)\nage int(18, 80)\njoined date(2024-01-01, 2026-06-30)', { rows: 8, hint: `Types: ${Object.keys(KINDS).join(', ')}.` }), num('n', 'Rows', 10, { min: 1, max: 10000, int: true }), select('o', 'Write as', [['json', 'JSON'], ['csv', 'CSV'], ['sql', 'SQL'], ['jsonl', 'JSON Lines']]), text('t', 'SQL table', 'users', { when: (r) => r.o === 'sql' })],
    action: 'New data',
    run: ({ n, s }) => {
      const fields = linesOf(s.f).filter((l) => l.trim()).map((l) => {
        const m = /^\s*([^\s:,]+)[\s:,]+([a-z]+)\s*(?:\((.*)\))?\s*,?\s*$/i.exec(l);
        const kind = m?.[2].toLowerCase() ?? '';
        if (!m || !Object.hasOwn(KINDS, kind)) throw new Error(`“${l.trim().slice(0, 40)}” is not a field. Write a name and a type, such as age int(18, 80).`);
        const args = (m[3] ?? '').split(kind === 'one' ? '|' : ',').map((x) => x.trim()).filter(Boolean);
        const bad = (kind === 'one' && !args.length) || ((kind === 'int' || kind === 'float') && (args.slice(0, 2).some((x) => !(Math.abs(Number(x)) <= 1e15)) || Number(args[0] ?? 0) > Number(args[1] ?? 1e15) || (args.length === 1 && Number(args[0]) > (kind === 'int' ? 100 : 1)) || (args[2] !== undefined && !(Number(args[2]) >= 0)))) || (kind === 'date' && (args.some((x) => !/^\d{4}-\d\d-\d\d$/.test(x) || Number.isNaN(Date.parse(x))) || Date.parse(args[0] ?? '2024-01-01') > Date.parse(args[1] ?? '2026-12-31')));
        if (bad) throw new Error(`Check the values in “${l.trim().slice(0, 40)}”. Examples are int(1, 10), date(2024-01-01, 2024-12-31) and one(a|b).`);
        return { name: m[1], f: KINDS[kind], args };
      });
      if (!fields.length || fields.length > 100) throw new Error('Enter between 1 and 100 fields.');
      const data = Array.from({ length: n.n }, (_, i) => { const r: Row = { i, first: pick(FIRST), last: pick(LAST), city: pick(CITY) }; return Object.fromEntries(fields.map((x) => [x.name, x.f(r, x.args)])); });
      const cols = Object.keys(data[0]);
      const q = (v: J) => (v === null ? 'NULL' : typeof v === 'string' ? `'${v.replace(/'/g, "''")}'` : typeof v === 'boolean' ? String(v).toUpperCase() : String(v));
      const t = { json: () => pretty(data), jsonl: () => data.map((d) => JSON.stringify(d)).join('\n'), csv: () => csvOut(cols, data.map((d) => cols.map((c) => flat(d[c])))), sql: () => `INSERT INTO ${s.t.trim() || 'users'} (${cols.join(', ')}) VALUES\n${data.map((d) => `  (${cols.map((c) => q(d[c])).join(', ')})`).join(',\n')};` }[s.o]!();
      return { rows: [['Rows', n.n]], text: t, textLabel: { json: 'JSON', jsonl: 'JSON Lines', csv: 'CSV', sql: 'SQL' }[s.o], file: `mock.${s.o}` };
    },
    about: {
      seo: 'Mock Data Generator: JSON, CSV and SQL',
      intro: 'A mock data generator that makes up to 10,000 rows of made-up people, dates, numbers and texts as JSON, CSV or SQL, from a simple list of fields.',
      notes: ['Write one field per line: its name, then its type. Ranges stand in brackets, choices between pipes.', 'Name, email and first name of a row fit together, and so do city and country.', 'Emails end in example.com, phone numbers are the 555 numbers kept for fiction, and addresses for networks are from the test range. Nobody real is reached.'],
      example: 'age int(18, 80)\n"age": 42',
      faq: [['Why not use real customer data for tests?', 'It is risky and in many countries not allowed. Made-up data avoids the question.'], ['Can I get the same data again?', 'No, each run is new. Download it to keep it.'], ['How do I weight choices?', 'Repeat them: one(free|free|free|pro) gives “free” three times as often.']],
    },
  },
  'sql-insert-to-csv': {
    fields: [area('q', 'SQL', "INSERT INTO users (id, name, note) VALUES\n  (1, 'Asha', 'It''s fine'),\n  (2, 'Ben', NULL);"), select('o', 'Write as', [['csv', 'CSV'], ['json', 'JSON']])],
    run: ({ s }): Out => {
      const src = s.q;
      const tables = new Map<string, { cols: string[] | null; rows: J[][] }>();
      const re = /insert\s+(?:or\s+\w+\s+|ignore\s+)?into\s+((?:[`"[]?[\w$ -]+?[`"\]]?\.)*[`"[]?[\w$-]+[`"\]]?)\s*(?:\(([^)]*)\))?\s*values\s*/gi;
      let m: RegExpExecArray | null;
      const bare = (x: string) => x.trim().replace(/^[`"[]|[`"\]]$/g, '');
      while ((m = re.exec(src))) {
        const name = m[1].split('.').map(bare).join('.');
        const cols = m[2]?.split(',').map(bare) ?? null;
        const t = tables.get(name) ?? { cols, rows: [] };
        tables.set(name, t);
        let i = re.lastIndex;
        for (;;) {
          while (/[\s,]/.test(src[i] ?? '')) i++;
          if (src[i] !== '(') break;
          i++;
          const row: J[] = [];
          for (;;) {
            while (/\s/.test(src[i] ?? '')) i++;
            let v: J;
            const quoted = /^[nex]?'/i.test(src.slice(i, i + 2));
            if (quoted) {
              i = src.indexOf("'", i) + 1;
              let t1 = '';
              for (; ; i++) {
                if (i >= src.length) throw new Error('A text in the SQL is never closed with a quote.');
                if (src[i] === "'" && src[i + 1] === "'") { t1 += "'"; i++; } else if (src[i] === '\\' && /['"\\nrt0]/.test(src[i + 1] ?? '')) { i++; t1 += ({ n: '\n', r: '\r', t: '\t', 0: '' } as Record<string, string>)[src[i]] ?? src[i]; } else if (src[i] === "'") break; else t1 += src[i];
              }
              i++;
              v = t1;
              while (/[^,)]/.test(src[i] ?? '')) i++;
            } else {
              const from = i;
              for (let d = 0; i < src.length; i++) { if (src[i] === '(') d++; else if (src[i] === ')') { if (!d) break; d--; } else if (src[i] === ',' && !d) break; }
              const w = src.slice(from, i).trim();
              v = /^null$/i.test(w) ? null : /^(true|false)$/i.test(w) ? w.toLowerCase() === 'true' : typed(w);
            }
            row.push(v);
            if (src[i] === ',') { i++; continue; }
            if (src[i] === ')') { i++; break; }
            throw new Error('A row in the SQL is never closed with a bracket.');
          }
          if (t.cols && row.length !== t.cols.length) throw new Error(`Row ${t.rows.length + 1} of ${name.slice(0, 40)} has ${row.length} values for ${t.cols.length} columns.`);
          t.rows.push(row);
        }
        re.lastIndex = i;
      }
      if (![...tables.values()].some((t) => t.rows.length)) throw new Error('No INSERT INTO … VALUES (…) was found.');
      const list = [...tables].map(([name, t]) => ({ name, rows: t.rows, cols: t.cols ?? Array.from({ length: Math.max(...t.rows.map((r) => r.length)) }, (_, i) => `column_${i + 1}`) }));
      const objs = (t: (typeof list)[number]) => t.rows.map((r) => Object.fromEntries(t.cols.map((c, i) => [c, r[i] ?? null])));
      const text1 = s.o === 'json' ? pretty(list.length === 1 ? objs(list[0]) : Object.fromEntries(list.map((t) => [t.name, objs(t)]))) : list.map((t) => (list.length > 1 ? `# ${t.name}\n` : '') + csvOut(t.cols, t.rows.map((r) => r.map(flat)))).join('\n\n');
      return { rows: list.map((t): [string, Cell] => [t.name.slice(0, 60), `${t.rows.length} rows, ${t.cols.length} columns`]), text: text1, textLabel: s.o === 'json' ? 'JSON' : 'CSV', file: `data.${s.o}` };
    },
    about: {
      seo: 'SQL INSERT to CSV or JSON Converter',
      intro: 'An SQL INSERT to CSV converter that pulls the rows out of a database dump, with quotes, NULL and several tables handled, and writes CSV or JSON.',
      notes: ['It reads INSERT INTO … VALUES from MySQL, PostgreSQL, SQLite and SQL Server dumps. Everything else is skipped.', 'NULL becomes an empty cell in CSV and null in JSON.', 'Without a list of columns they are called column_1, column_2 and so on.'],
      example: "INSERT INTO t (id, name) VALUES (1, 'Asha');\nid,name / 1,Asha",
      faq: [['Does it run the SQL?', 'No, it only reads the text. Nothing is connected to a database.'], ['Can it read COPY blocks of pg_dump?', 'No. Dump with --inserts instead.'], ['How do I go the other way?', 'With the CSV to SQL converter.']],
    },
  },
};

export default specs;
