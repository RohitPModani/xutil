import beautify from 'js-beautify';
import Papa from 'papaparse';
import { area, check, escapeXml, fix, linesOf, num, select, type Specs } from './engine';
import { parseDelimited, toTable } from '../utils/csvTable';
import { expandHex, parseColor, rgbToHex } from '../utils/color';
import { anyColour } from './design';

/* ---- Shared: widths and Markdown tables --------------------------------- */

const WIDE = /[\u1100-\u115f\u2e80-\ua4cf\uac00-\ud7a3\uf900-\ufaff\ufe30-\ufe4f\uff00-\uff60\uffe0-\uffe6\u{1f300}-\u{1faff}\u{20000}-\u{3fffd}]/u;
const ZERO = /\p{Mn}|[\u200b-\u200d]|[\ufe00-\ufe0f]/u;
/** Columns a string takes in a fixed-width font: CJK and emoji count two, combining marks none. */
const wide = (s: string) => {
  let n = 0;
  for (const c of s) n += ZERO.test(c) ? 0 : WIDE.test(c) ? 2 : 1;
  return n;
};
const pad = (s: string, w: number, a: string) => {
  const gap = Math.max(0, w - wide(s));
  return a === 'r' ? ' '.repeat(gap) + s : a === 'c' ? ' '.repeat(gap >> 1) + s + ' '.repeat(gap - (gap >> 1)) : s + ' '.repeat(gap);
};
const widths = (rows: string[][], cols: number, min: number) => Array.from({ length: cols }, (_, i) => rows.reduce((m, r) => Math.max(m, wide(r[i] ?? '')), min));

/** `rows[0]` is the header. `aligns` holds 'l', 'r', 'c' or '' for each column. */
function mdTable(rows: string[][], aligns: string[], compact = false): string {
  const w = compact ? aligns.map(() => 3) : widths(rows, aligns.length, 3);
  const rule = (a: string, n: number) => (a === 'c' ? `:${'-'.repeat(n - 2)}:` : a === 'r' ? `${'-'.repeat(n - 1)}:` : a === 'l' ? `:${'-'.repeat(n - 1)}` : '-'.repeat(n));
  return [rows[0], null, ...rows.slice(1)].map((r) => `| ${aligns.map((a, i) => (!r ? rule(a, w[i]) : compact ? r[i] ?? '' : pad(r[i] ?? '', w[i], a))).join(' | ')} |`).join('\n');
}
const mdCell = (s: string) => s.replace(/\|/g, '\\|');

/* ---- HTML tables --------------------------------------------------------- */

const ENT: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', copy: '©', reg: '®', trade: '™', euro: '€', pound: '£', yen: '¥', cent: '¢', hellip: '…', mdash: '—', ndash: '–', lsquo: '‘', rsquo: '’', ldquo: '“', rdquo: '”', deg: '°', times: '×', middot: '·', bull: '•' };
const decode = (s: string) =>
  s.replace(/&(#x[0-9a-f]{1,6}|#\d{1,7}|[a-z]+\d*);/gi, (m, e: string) => {
    if (e[0] !== '#') return Object.hasOwn(ENT, e) ? ENT[e] : m;
    const n = e[1].toLowerCase() === 'x' ? parseInt(e.slice(2), 16) : Number(e.slice(1));
    return n > 0 && n <= 0x10ffff && !(n >= 0xd800 && n <= 0xdfff) ? String.fromCodePoint(n) : m;
  });

// ponytail: tags are read with patterns, so a table inside a table ends the outer one early; a real parser if that matters.
function htmlTables(html: string, repeat: boolean): string[][][] {
  const src = html.replace(/<!--[\s\S]*?-->/g, '').replace(/<(script|style)\b[\s\S]*?<\/\1>/gi, '');
  return [...src.matchAll(/<table\b[^>]*>([\s\S]*?)(?:<\/table>|$)/gi)].map((t) =>
    [...t[1].matchAll(/<tr\b[^>]*>([\s\S]*?)(?=<tr\b|<\/tr>|$)/gi)]
      .map((r) =>
        [...r[1].matchAll(/<t[hd]\b([^>]*)>([\s\S]*?)(?=<t[hd]\b|<\/t[hd]>|$)/gi)].flatMap((c) => {
          const span = Math.min(1000, Math.max(1, Number(/\bcolspan\s*=\s*["']?(\d{1,4})/i.exec(c[1])?.[1] ?? 1)));
          const v = decode(c[2].replace(/<br\s*\/?>/gi, ' ').replace(/<[^>]+>/g, '')).replace(/\s+/g, ' ').trim();
          return Array.from({ length: span }, (_, i) => (i && !repeat ? '' : v));
        }),
      )
      .filter((r) => r.length),
  );
}

/* ---- Lists to arrays ----------------------------------------------------- */

const single = (s: string, plain: boolean) => `'${s.replace(/[\\']/g, '\\$&').replace(/[\u0000-\u001f]/g, (c) => (plain ? c : c === '\t' ? '\\t' : `\\x${c.charCodeAt(0).toString(16).padStart(2, '0')}`))}'`;
const INT32 = 2147483647;

/* ---- CSS and style objects ---------------------------------------------- */

type Node = [key: string, value: string | Node[]];
// React writes these as bare numbers; every other property gets "px" added to a number.
const UNITLESS = new Set('animationIterationCount aspectRatio borderImageOutset borderImageSlice borderImageWidth columnCount columns flex flexGrow flexShrink flexOrder gridArea gridRow gridRowEnd gridRowStart gridColumn gridColumnEnd gridColumnStart fontWeight lineClamp lineHeight opacity order orphans scale tabSize widows zIndex zoom fillOpacity floodOpacity stopOpacity strokeDasharray strokeDashoffset strokeMiterlimit strokeOpacity strokeWidth'.split(' '));
const unitless = (name: string) => {
  const p = name.replace(/^(Webkit|Moz|ms|O)(?=[A-Z])/, '');
  return p !== '' && UNITLESS.has(p[0].toLowerCase() + p.slice(1));
};
const NUMBER = /^-?(?:\d+\.?\d*|\.\d+)$/;
const camel = (prop: string) => (prop.startsWith('--') ? prop : prop.toLowerCase().replace(/^-ms-/, 'ms-').replace(/-+([a-z0-9])/g, (_, c: string) => c.toUpperCase()));
const kebab = (key: string) => (key.startsWith('--') || /[^\w$]/.test(key) ? key : key === 'cssFloat' ? 'float' : key.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`).replace(/^ms-/, '-ms-'));

function parseCss(source: string): Node[] {
  const src = source.replace(/\/\*[\s\S]*?\*\//g, '');
  let i = 0;
  const block = (top: boolean): Node[] => {
    const out: Node[] = [];
    let buf = '';
    const flush = () => {
      const t = buf.trim();
      buf = '';
      if (!t) return;
      const k = t.indexOf(':');
      if (k < 1) throw new Error(`“${t.slice(0, 30)}” is not a declaration. Write it as property: value.`);
      out.push([t.slice(0, k).trim(), t.slice(k + 1).trim()]);
    };
    while (i < src.length) {
      const c = src[i];
      if (c === '"' || c === "'") {
        let j = i + 1;
        while (j < src.length && src[j] !== c) j += src[j] === '\\' ? 2 : 1;
        buf += src.slice(i, j + 1);
        i = j + 1;
      } else if (c === '(') {
        // url(data:image/png;base64,…) holds semicolons that end nothing.
        let [j, d] = [i, 0];
        do { if (src[j] === '(') d++; else if (src[j] === ')') d--; j++; } while (j < src.length && d);
        buf += src.slice(i, j);
        i = j;
      } else if (c === '{') {
        const key = buf.trim().replace(/\s+/g, ' ');
        if (!key) throw new Error('A { has no selector before it.');
        buf = '';
        i++;
        out.push([key, block(false)]);
      } else if (c === '}') {
        if (top) throw new Error('There is a } with no { before it.');
        i++;
        flush();
        return out;
      } else if (c === ';') { i++; flush(); } else { buf += c; i++; }
    }
    flush();
    if (!top) throw new Error('A { is never closed. Add the missing }.');
    return out;
  };
  return block(true);
}

const jsKey = (k: string) => (/^[A-Za-z_$][\w$]*$/.test(k) ? k : single(k, false));
function toJs(nodes: Node[], numbers: boolean, depth = 0): string {
  // An object cannot hold a name twice: a later declaration replaces the earlier one and rules with one selector are joined.
  const merged = new Map<string, string | Node[]>();
  for (const [name, v] of nodes) {
    const k = typeof v === 'string' ? camel(name) : name;
    const had = merged.get(k);
    merged.set(k, typeof v !== 'string' && Array.isArray(had) ? [...had, ...v] : v);
  }
  if (!merged.size) return '{}';
  const lines = [...merged].map(([k, v]) => {
    if (typeof v !== 'string') return `${jsKey(k)}: ${toJs(v, numbers, depth + 1)},`;
    const px = /^(-?(?:\d+\.?\d*|\.\d+))px$/i.exec(v);
    const asNumber = numbers && !k.startsWith('--') && (px ? !unitless(k) : NUMBER.test(v) && (unitless(k) || Number(v) === 0));
    return `${jsKey(k)}: ${asNumber ? String(Number(px ? px[1] : v)) : single(v, false)},`;
  });
  return `{\n${lines.map((l) => '  '.repeat(depth + 1) + l).join('\n')}\n${'  '.repeat(depth)}}`;
}

function parseObject(src: string): Node[] {
  let i = src.indexOf('{');
  if (i < 0) throw new Error('No object found. Paste a style object that starts with {.');
  const ws = () => {
    for (;;) {
      while (i < src.length && /\s/.test(src[i])) i++;
      if (src.startsWith('//', i)) while (i < src.length && src[i] !== '\n') i++;
      else if (src.startsWith('/*', i)) { const e = src.indexOf('*/', i + 2); i = e < 0 ? src.length : e + 2; } else return;
    }
  };
  const str = () => {
    const q = src[i++];
    let s = '';
    while (i < src.length && src[i] !== q) {
      if (src[i] === '\\') { i++; const c = src[i++] ?? ''; s += c === 'n' ? '\n' : c === 't' ? '\t' : c; } else s += src[i++];
    }
    if (i >= src.length) throw new Error('A quote is never closed. Add the closing quote.');
    i++;
    return s;
  };
  const obj = (): Node[] => {
    i++;
    const out: Node[] = [];
    for (;;) {
      ws();
      if (i >= src.length) throw new Error('A { is never closed. Add the missing }.');
      if (src[i] === '}') { i++; return out; }
      let key: string;
      if ('"\'`'.includes(src[i])) key = str();
      else {
        const m = /^[\w$-]+/.exec(src.slice(i, i + 200));
        if (!m) throw new Error(`“${src.slice(i, i + 20)}” is not a property name.`);
        key = m[0];
        i += key.length;
      }
      ws();
      if (src[i] !== ':') throw new Error(`There should be a colon after “${key.slice(0, 40)}”.`);
      i++;
      ws();
      if (src[i] === '{') out.push([key, obj()]);
      else if ('"\'`'.includes(src[i] ?? ' ')) out.push([key, str()]);
      else {
        const raw = (/^[^,}\n]*/.exec(src.slice(i, i + 500))?.[0] ?? '');
        i += raw.length;
        const v = raw.trim();
        if (!NUMBER.test(v)) throw new Error(`The value of “${key.slice(0, 40)}” is not text in quotes or a number.`);
        out.push([key, Number(v) !== 0 && !unitless(key) && !key.startsWith('--') ? `${v}px` : v]);
      }
      ws();
      if (src[i] === ',') i++;
    }
  };
  return obj();
}
const toCss = (nodes: Node[], depth = 0): string =>
  nodes.map(([k, v]) => {
    const pad = '  '.repeat(depth);
    return typeof v === 'string' ? `${pad}${kebab(k)}: ${v};` : `${pad}${k} {\n${toCss(v, depth + 1)}\n${pad}}`;
  }).join('\n');
const countProps = (nodes: Node[]): number => nodes.reduce((n, [, v]) => n + (typeof v === 'string' ? 1 : countProps(v)), 0);

/* ---- Counting lines ------------------------------------------------------ */

const LOC: Record<string, { line: string[]; block: [string, string][]; quotes: string; multi: string }> = {
  c: { line: ['//'], block: [['/*', '*/']], quotes: '"\'`', multi: '`' },
  py: { line: ['#'], block: [], quotes: '"\'', multi: '' },
  html: { line: [], block: [['<!--', '-->']], quotes: '', multi: '' },
  sql: { line: ['--'], block: [['/*', '*/']], quotes: '\'"', multi: '\'"' },
  sh: { line: ['#'], block: [], quotes: '"\'', multi: '"\'' },
  css: { line: [], block: [['/*', '*/']], quotes: '"\'', multi: '' },
};
function countLines(src: string, lang: string) {
  const L = LOC[lang];
  let [code, comment, blank] = [0, 0, 0];
  let [mode, until, multi] = ['', '', false];
  linesOf(src).forEach((line, at) => {
    let [hasCode, hasComment, i] = [false, false, 0];
    while (i < line.length) {
      if (mode === 'comment') {
        hasComment = true;
        const e = line.indexOf(until, i);
        if (e < 0) break;
        i = e + until.length;
        mode = '';
        continue;
      }
      if (mode === 'string') {
        hasCode = true;
        const esc = lang !== 'sql' && !(lang === 'sh' && until === "'");
        while (i < line.length && !line.startsWith(until, i)) i += esc && line[i] === '\\' ? 2 : 1;
        if (i < line.length) { i += until.length; mode = ''; }
        continue;
      }
      const c = line[i];
      if (/\s/.test(c)) { i++; continue; }
      const b = L.block.find(([o]) => line.startsWith(o, i));
      if (b) { [mode, until, hasComment] = ['comment', b[1], true]; i += b[0].length; continue; }
      // In a shell a # only starts a comment at the start of a word, and #! on line 1 is the interpreter.
      if (L.line.some((t) => line.startsWith(t, i)) && (lang !== 'sh' || i === 0 || /\s/.test(line[i - 1])) && !(at === 0 && i === 0 && line.startsWith('#!'))) { hasComment = true; break; }
      if (L.quotes.includes(c)) {
        const three = lang === 'py' && line.startsWith(c.repeat(3), i);
        until = three ? c.repeat(3) : c;
        multi = three || L.multi.includes(c);
        // A triple-quoted string that starts its line is a docstring.
        mode = three && /^\s*[rbuf]{0,2}$/i.test(line.slice(0, i)) ? 'comment' : 'string';
        if (mode === 'comment') { hasComment = true; hasCode = false; } else hasCode = true;
        i += until.length;
        continue;
      }
      hasCode = true;
      i++;
    }
    if (mode === 'string' && !multi) mode = '';
    if (!line.trim()) blank++; else if (hasCode || !hasComment) code++; else comment++;
  });
  return { code, comment, blank };
}

/* ---- Colours in CSS ------------------------------------------------------ */

const DEC = '-?(?:\\d+\\.?\\d*|\\.\\d+)';
const numOf = (x: string, unit = '') => {
  const m = new RegExp(`^(${DEC})${unit}$`, 'i').exec(x);
  return m ? Number(m[1]) : NaN;
};
const within = (n: number, max: number) => Math.max(0, Math.min(max, n));
/** rgb(), rgba(), hsl() or hsla() in the comma or the space form, as #RRGGBB or #RRGGBBAA. Null when it holds var(), calc() or none. */
function functionColour(name: string, args: string): string | null {
  const p = args.trim().split(/[\s,/]+/).filter(Boolean);
  if (p.length < 3 || p.length > 4) return null;
  const a = p[3] === undefined ? 1 : p[3].endsWith('%') ? numOf(p[3], '%') / 100 : numOf(p[3]);
  let hex: string | null;
  if (/^rgb/i.test(name)) {
    const c = p.slice(0, 3).map((x) => (x.endsWith('%') ? numOf(x, '%') * 2.55 : numOf(x)));
    hex = c.some(Number.isNaN) ? null : rgbToHex(c[0], c[1], c[2]);
  } else {
    const [h, s, l] = [numOf(p[0], '(?:deg)?'), numOf(p[1], '%?'), numOf(p[2], '%?')];
    hex = [h, s, l].some(Number.isNaN) ? null : parseColor(`hsl(${fix(((h % 360) + 360) % 360, 4)}, ${fix(within(s, 100), 4)}%, ${fix(within(l, 100), 4)}%)`);
  }
  if (!hex || Number.isNaN(a)) return null;
  const alpha = Math.round(within(a, 1) * 255);
  return alpha === 255 ? hex : hex + alpha.toString(16).padStart(2, '0').toUpperCase();
}
/** Every colour in the values of a stylesheet, in the order written: [normalised, as written]. */
function coloursIn(css: string): [string, string][] {
  const src = css.replace(/\/\*[\s\S]*?\*\//g, ' ').replace(/url\([^)]*\)/gi, ' ').replace(/"[^"\n]*"|'[^'\n]*'/g, ' ');
  const found: [string, string][] = [];
  // Text that ends at { is a selector, where #fed is an id and not a colour.
  for (const part of src.split(/[;}]/)) {
    const decl = part.slice(part.lastIndexOf('{') + 1);
    const k = decl.indexOf(':');
    const prop = decl.slice(0, Math.max(0, k)).trim().toLowerCase();
    // Font, animation and grid-area names may be spelt like a colour.
    const names = !/^(font|animation|grid|content|counter|will-change|transition|view-transition|container|quotes)/.test(prop);
    for (const m of decl.slice(k + 1).matchAll(/#([0-9a-f]{8}|[0-9a-f]{6}|[0-9a-f]{3,4})(?![\w-])|\b(rgba?|hsla?)\(([^()]*)\)|(?<![\w$@.#-])[a-z]+(?![\w(-])/gi)) {
      let hex: string | null = null;
      if (m[1]) hex = expandHex(m[0]).toUpperCase().replace(/^(#.{6})FF$/, '$1');
      else if (m[2]) hex = functionColour(m[2], m[3]);
      else if (names && !/^[a-f]+$/i.test(m[0])) { try { hex = anyColour(m[0]); } catch { hex = null; } }
      if (hex) found.push([hex, m[0].replace(/\s+/g, ' ')]);
    }
  }
  return found;
}

/* ---- GraphQL ------------------------------------------------------------- */

/** p is a punctuator, w a name or number, s a string, c a comment. `nl`: a line break came before it. */
interface Tok { t: 'p' | 'w' | 's' | 'c'; v: string; nl: boolean }
const CLOSES: Record<string, string> = { ')': '(', ']': '[', '}': '{' };
const OPENS: Record<string, string> = { '(': ')', '[': ']', '{': '}' };
function gqlTokens(src: string): Tok[] {
  const out: Tok[] = [];
  const open: string[] = [];
  const word = /-?\d[\w.+-]*|[A-Za-z_]\w*/y;
  let nl = false;
  let i = 0;
  while (i < src.length) {
    const c = src[i];
    if (c === '\n' || c === '\r') { nl = true; i++; continue; }
    if (/[\s,\ufeff]/.test(c)) { i++; continue; }
    let v: string;
    let t: Tok['t'] = 'p';
    if (c === '#') {
      let j = i;
      while (j < src.length && src[j] !== '\n' && src[j] !== '\r') j++;
      [v, t] = [src.slice(i, j).trimEnd(), 'c'];
    } else if (src.startsWith('"""', i)) {
      let j = i + 3;
      while (j < src.length && !src.startsWith('"""', j)) j += src.startsWith('\\"""', j) ? 4 : 1;
      if (j >= src.length) throw new Error('A block string that starts with """ is never closed. Add the closing """.');
      [v, t] = [src.slice(i, j + 3), 's'];
    } else if (c === '"') {
      let j = i + 1;
      while (j < src.length && src[j] !== '"' && src[j] !== '\n') j += src[j] === '\\' ? 2 : 1;
      if (src[j] !== '"') throw new Error('A string is never closed. Add the closing double quote.');
      [v, t] = [src.slice(i, j + 1), 's'];
    } else if (src.startsWith('...', i)) v = '...';
    else if ('{}()[]:=!|&@$'.includes(c)) {
      if (OPENS[c]) open.push(c);
      else {
        const o = open.pop();
        if (CLOSES[c] && o !== CLOSES[c]) throw new Error(o ? `A ${o} is closed with ${c}. Add the missing ${OPENS[o]} before it.` : `There is a ${c} with no ${CLOSES[c]} before it.`);
        if (!CLOSES[c] && o) open.push(o);
      }
      v = c;
    } else {
      word.lastIndex = i;
      const m = word.exec(src);
      if (!m) throw new Error(`“${String.fromCodePoint(src.codePointAt(i)!)}” does not belong in GraphQL.`);
      [v, t] = [m[0], 'w'];
    }
    i += v.length || 1;
    out.push({ t, v, nl });
    nl = false;
  }
  const left = open[open.length - 1];
  if (left) throw new Error(`A ${left} is never closed. Add the missing ${OPENS[left]}.`);
  return out;
}
/** As graphql-js strips ignored characters: a space only between two tokens that are not punctuation, or before a spread. */
function gqlMin(toks: Tok[]): string {
  let out = '';
  let prev: Tok | undefined;
  for (const k of toks) {
    if (k.t === 'c') continue;
    if (prev && prev.t !== 'p' && (k.t !== 'p' || k.v === '...')) out += ' ';
    out += k.v;
    prev = k;
  }
  return out;
}
const GQL_KEY = new Set(['query', 'mutation', 'subscription', 'fragment', 'type', 'input', 'enum', 'interface', 'union', 'scalar', 'directive', 'schema', 'extend']);
// After these a keyword is a name or part of the same definition, as in "extend type" or a field called type.
const GQL_JOIN = new Set(['extend', 'query', 'mutation', 'subscription', 'fragment', 'on', 'type', 'input', 'enum', 'interface', 'union', 'scalar', 'implements', 'directive', '&', '=', '|', '@', ':', '$']);
function gqlPretty(toks: Tok[]): string {
  const lines: string[] = [];
  const braces: boolean[] = [];
  let [cur, depth, inline, described] = ['', 0, 0, false];
  let prev: Tok | undefined;
  let before: Tok | undefined;
  const pad = () => '  '.repeat(depth + (inline ? 1 : 0));
  const flush = () => { if (cur) lines.push(cur); cur = ''; };
  const blank = () => { flush(); if (lines.length && lines[lines.length - 1] !== '') lines.push(''); };
  const is = (k: Tok | undefined, chars: string) => !!k && k.t === 'p' && chars.includes(k.v);
  const ends = (k?: Tok) => !!k && (k.t !== 'p' || '!])}'.includes(k.v));
  for (const k of toks) {
    const top = depth === 0 && inline === 0;
    if (k.t === 'c') {
      if (!k.nl && cur) cur += ` ${k.v}`;
      else {
        if (top && !described) blank();
        flush();
        cur = pad() + k.v;
        described ||= top;
      }
      flush();
      continue;
    }
    if (is(k, '{') && !(inline > 0 || is(prev, '=:'))) {
      braces.push(false);
      cur = cur ? `${cur} {` : `${pad()}{`;
      flush();
      depth++;
      described = false;
    } else if (is(k, '}') && !braces.pop()) {
      flush();
      depth--;
      lines.push(`${pad()}}`);
      if (!depth) lines.push('');
    } else if (top && k.t === 's') {
      if (!described) blank();
      flush();
      lines.push(k.v);
      described = true;
    } else {
      if (top && k.t === 'w' && GQL_KEY.has(k.v) && !(prev && prev.t !== 's' && GQL_JOIN.has(prev.v))) {
        if (described) flush(); else blank();
        described = false;
      } else if (depth > 0 && inline === 0 && cur && (is(k, '...') || (k.t === 's' && !is(prev, '=')) || (k.t === 'w' && ends(prev) && !(prev?.v === 'on' && is(before, '...'))))) flush();
      const sep = !cur ? pad()
        : is(k, ')]:!}') || is(prev, '([$@{') ? ''
        : is(prev, '...') ? (k.t === 'w' && k.v !== 'on' ? '' : ' ')
        : is(k, '(') ? (prev && ['query', 'mutation', 'subscription'].includes(prev.v) ? ' ' : '')
        : inline && ends(prev) && (k.t !== 'p' || '$[{'.includes(k.v)) ? ', '
        : ' ';
      cur += sep + k.v;
      if (is(k, '([')) inline++;
      else if (is(k, ')]')) inline--;
      else if (is(k, '{')) { braces.push(true); inline++; } else if (is(k, '}')) inline--;
    }
    [before, prev] = [prev, k];
  }
  flush();
  while (lines.length && lines[lines.length - 1] === '') lines.pop();
  return lines.join('\n');
}

/* ---- SVG paths ----------------------------------------------------------- */

type Pt = [number, number];
const ARGS: Record<string, number> = { M: 2, L: 2, H: 1, V: 1, C: 6, S: 4, Q: 4, T: 2, A: 7, Z: 0 };
const PATH_WORDS: Record<string, string> = { M: 'Move to', L: 'Line to', H: 'Horizontal line to', V: 'Vertical line to', C: 'Cubic curve to', S: 'Smooth cubic curve to', Q: 'Quadratic curve to', T: 'Smooth quadratic curve to', A: 'Arc to', Z: 'Close the path' };
const r3 = (n: number) => fix(n, 3);
/** Where one coordinate of a cubic curve turns round, strictly inside the curve. */
function cubicExtremes(p: number[]): number[] {
  const [a, b, c] = [-p[0] + 3 * p[1] - 3 * p[2] + p[3], 2 * (p[0] - 2 * p[1] + p[2]), p[1] - p[0]];
  const q = Math.sqrt(Math.max(0, b * b - 4 * a * c));
  const ts = Math.abs(a) < 1e-12 ? (Math.abs(b) < 1e-12 ? [] : [-c / b]) : b * b - 4 * a * c < 0 ? [] : [(-b + q) / (2 * a), (-b - q) / (2 * a)];
  return ts.filter((t) => t > 0 && t < 1).map((t) => (1 - t) ** 3 * p[0] + 3 * (1 - t) ** 2 * t * p[1] + 3 * (1 - t) * t * t * p[2] + t ** 3 * p[3]);
}
/** The leftmost, rightmost, top and bottom points an arc passes through, by the centre form in the SVG specification (F.6.5). */
function arcExtremes(x1: number, y1: number, rx0: number, ry0: number, rot: number, large: number, sweep: number, x2: number, y2: number): Pt[] {
  let [rx, ry] = [Math.abs(rx0), Math.abs(ry0)];
  if (!rx || !ry || (x1 === x2 && y1 === y2)) return [];
  const phi = (rot * Math.PI) / 180;
  const [cos, sin] = [Math.cos(phi), Math.sin(phi)];
  const [dx, dy] = [(x1 - x2) / 2, (y1 - y2) / 2];
  const [xp, yp] = [cos * dx + sin * dy, -sin * dx + cos * dy];
  const lam = (xp * xp) / (rx * rx) + (yp * yp) / (ry * ry);
  if (lam > 1) { rx *= Math.sqrt(lam); ry *= Math.sqrt(lam); }
  const den = rx * rx * yp * yp + ry * ry * xp * xp;
  const k = (large !== sweep ? 1 : -1) * Math.sqrt(Math.max(0, (rx * rx * ry * ry - den) / den));
  const [cxp, cyp] = [(k * rx * yp) / ry, (-k * ry * xp) / rx];
  const [cx, cy] = [cos * cxp - sin * cyp + (x1 + x2) / 2, sin * cxp + cos * cyp + (y1 + y2) / 2];
  const t1 = Math.atan2((yp - cyp) / ry, (xp - cxp) / rx);
  let dt = Math.atan2((-yp - cyp) / ry, (-xp - cxp) / rx) - t1;
  if (sweep && dt < 0) dt += 2 * Math.PI;
  else if (!sweep && dt > 0) dt -= 2 * Math.PI;
  const out: Pt[] = [];
  for (const base of [Math.atan2(-ry * sin, rx * cos), Math.atan2(ry * cos, rx * sin)])
    for (let n = -4; n <= 4; n++) {
      const t = base + n * Math.PI;
      const f = (t - t1) / dt;
      if (f > 0 && f < 1) out.push([cx + rx * Math.cos(t) * cos - ry * Math.sin(t) * sin, cy + rx * Math.cos(t) * sin + ry * Math.sin(t) * cos]);
    }
  return out;
}
interface Seg { cmd: string; kind: string; abs: string; end: Pt; pts: Pt[] }
function readPath(d: string): Seg[] {
  const segs: Seg[] = [];
  const num = /[-+]?(?:\d+\.?\d*|\.\d+)(?:e[-+]?\d+)?/iy;
  let i = 0;
  const skip = () => { while (i < d.length && /[\s,]/.test(d[i])) i++; };
  let [x, y, sx, sy] = [0, 0, 0, 0];
  let ctrl: Pt | null = null;
  let [cmd, last] = ['', ''];
  skip();
  while (i < d.length) {
    const c = String.fromCodePoint(d.codePointAt(i)!);
    if (/^[a-z]$/i.test(c)) {
      if (ARGS[c.toUpperCase()] === undefined) throw new Error(`“${c}” is not a path command. Use M, L, H, V, C, S, Q, T, A or Z.`);
      cmd = c;
      i++;
    } else if (!/^[-+.\d]$/.test(c)) throw new Error(`“${c}” does not belong in path data.`);
    else if (!cmd) throw new Error('A path must start with M or m.');
    else if (cmd.toUpperCase() === 'Z') throw new Error('Z takes no numbers. Start the next part with a command such as M.');
    // More numbers after a full set repeat the command, and after a move they are lines.
    else if (cmd === 'M') cmd = 'L';
    else if (cmd === 'm') cmd = 'l';
    if (!segs.length && cmd.toUpperCase() !== 'M') throw new Error('A path must start with M or m.');
    const U = cmd.toUpperCase();
    const rel = cmd !== U;
    const a: number[] = [];
    for (let k = 0; k < ARGS[U]; k++) {
      skip();
      if (U === 'A' && (k === 3 || k === 4)) {
        if (d[i] !== '0' && d[i] !== '1') break;
        a.push(Number(d[i++]));
        continue;
      }
      num.lastIndex = i;
      const m = num.exec(d);
      if (!m) break;
      a.push(Number(m[0]));
      i += m[0].length;
    }
    if (a.length < ARGS[U]) throw new Error(`Command ${segs.length + 1} (${cmd}) needs ${ARGS[U]} numbers and has ${a.length}.`);
    const [x0, y0] = [x, y];
    const ax = (n: number) => (rel ? x0 + n : n);
    const ay = (n: number) => (rel ? y0 + n : n);
    const pts: Pt[] = [];
    let abs = 'Z';
    const curve = (c1: Pt, c2: Pt) => {
      for (const v of cubicExtremes([x0, c1[0], c2[0], x])) pts.push([v, y0]);
      for (const v of cubicExtremes([y0, c1[1], c2[1], y])) pts.push([x0, v]);
    };
    if (U === 'M' || U === 'L') { [x, y] = [ax(a[0]), ay(a[1])]; abs = `${U} ${r3(x)} ${r3(y)}`; if (U === 'M') [sx, sy] = [x, y]; }
    else if (U === 'H') { x = ax(a[0]); abs = `H ${r3(x)}`; }
    else if (U === 'V') { y = ay(a[0]); abs = `V ${r3(y)}`; }
    else if (U === 'C' || U === 'S') {
      const o = U === 'C' ? 2 : 0;
      const c1: Pt = U === 'C' ? [ax(a[0]), ay(a[1])] : ctrl && 'CS'.includes(last) ? [2 * x0 - ctrl[0], 2 * y0 - ctrl[1]] : [x0, y0];
      const c2: Pt = [ax(a[o]), ay(a[o + 1])];
      [x, y] = [ax(a[o + 2]), ay(a[o + 3])];
      curve(c1, c2);
      ctrl = c2;
      abs = `C ${r3(c1[0])} ${r3(c1[1])} ${r3(c2[0])} ${r3(c2[1])} ${r3(x)} ${r3(y)}`;
    } else if (U === 'Q' || U === 'T') {
      const o = U === 'Q' ? 2 : 0;
      const q: Pt = U === 'Q' ? [ax(a[0]), ay(a[1])] : ctrl && 'QT'.includes(last) ? [2 * x0 - ctrl[0], 2 * y0 - ctrl[1]] : [x0, y0];
      [x, y] = [ax(a[o]), ay(a[o + 1])];
      // The same curve as a cubic: each control two thirds of the way to the quadratic one.
      curve([x0 + (2 / 3) * (q[0] - x0), y0 + (2 / 3) * (q[1] - y0)], [x + (2 / 3) * (q[0] - x), y + (2 / 3) * (q[1] - y)]);
      ctrl = q;
      abs = `Q ${r3(q[0])} ${r3(q[1])} ${r3(x)} ${r3(y)}`;
    } else if (U === 'A') {
      [x, y] = [ax(a[5]), ay(a[6])];
      pts.push(...arcExtremes(x0, y0, a[0], a[1], a[2], a[3], a[4], x, y));
      abs = `A ${r3(Math.abs(a[0]))} ${r3(Math.abs(a[1]))} ${r3(a[2])} ${a[3]} ${a[4]} ${r3(x)} ${r3(y)}`;
    } else [x, y] = [sx, sy];
    if (!'CSQT'.includes(U)) ctrl = null;
    last = U;
    segs.push({ cmd: `${cmd} ${a.join(' ')}`.trim(), kind: PATH_WORDS[U], abs, end: [x, y], pts: [...pts, [x, y]] });
    skip();
  }
  return segs;
}

const specs: Specs = {
  'css-formatter': {
    fields: [
      area('c', 'CSS', '@import url("base.css");\n.card{display:flex;gap:8px;padding:12px 16px}\n.card>h2{margin:0;font-size:1.25rem}\n@media (max-width:600px){.card{flex-direction:column}}', { rows: 10 }),
      select('i', 'Indent', [['2', '2 spaces'], ['4', '4 spaces'], ['tab', 'Tabs']]),
      check('b', 'Blank line between rules', true),
    ],
    run: ({ s, b }) => {
      const out = beautify.css(s.c, { indent_size: s.i === 'tab' ? 1 : Number(s.i), indent_char: s.i === 'tab' ? '\t' : ' ', newline_between_rules: b.b, end_with_newline: false });
      return { rows: [['Lines', linesOf(out).length]], text: out, textLabel: 'Formatted CSS', file: 'style.css' };
    },
    about: {
      seo: 'CSS Formatter and Beautifier (SCSS, Less)',
      intro: 'A CSS formatter that indents and tidies CSS, SCSS or Less with two spaces, four spaces or tabs, and can put a blank line between rules.',
      notes: [
        'Each declaration goes on its own line and nested blocks such as media queries and SCSS rules are indented one level more.',
        'The formatter is js-beautify. It works on tokens, not a full parse, so it never rejects input and does not report mistakes.',
        'Values, colours and the order of properties are left as they are. Comments are kept.',
      ],
      example: 'a{color:red;margin:0}\n\na {\n  color: red;\n  margin: 0\n}',
      faq: [
        ['Does it change what the CSS does?', 'No. Only spaces and line breaks change.'],
        ['Does it work with SCSS and Less?', 'Yes. Nesting, variables and mixins are indented like ordinary rules.'],
        ['Will it find errors?', 'No. A missing brace is not reported, the lines after it are just indented oddly.'],
      ],
    },
  },

  'html-table-converter': {
    fields: [
      area('h', 'HTML', '<table>\n  <thead>\n    <tr><th>Name</th><th>Role</th><th>City</th></tr>\n  </thead>\n  <tbody>\n    <tr><td><a href="/asha">Asha Kumar</a></td><td>Engineer</td><td>Pune</td></tr>\n    <tr><td>Tom &amp; Ann</td><td colspan="2">On leave</td></tr>\n  </tbody>\n</table>', { rows: 10 }),
      select('f', 'Output', [['csv', 'CSV'], ['json', 'JSON'], ['md', 'Markdown']]),
      num('t', 'Table number', 1, { min: 1, int: true, hint: 'When the HTML has more than one table.' }),
      select('s', 'Merged columns', [['repeat', 'Repeat the value'], ['blank', 'Leave the others blank']]),
    ],
    run: ({ n, s }) => {
      const tables = htmlTables(s.h, s.s === 'repeat');
      if (!tables.length) throw new Error('No table found. Paste HTML that has a <table> element in it.');
      if (n.t > tables.length) throw new Error(`Table ${n.t} is not there. The HTML has ${tables.length}.`);
      const found = tables[n.t - 1];
      if (!found.length) throw new Error('That table has no rows with cells.');
      const { columns, rows } = toTable(found, true);
      const all = [found[0].concat(Array<string>(columns.length - found[0].length).fill('')), ...rows];
      const text =
        s.f === 'csv' ? Papa.unparse(all, { newline: '\n' })
        : s.f === 'json' ? JSON.stringify(rows.map((r) => Object.fromEntries(columns.map((c, i) => [c, r[i] ?? '']))), null, 2)
        : mdTable(all.map((r) => r.map(mdCell)), columns.map(() => ''));
      return { rows: [['Tables found', tables.length], ['Rows', found.length], ['Columns', columns.length]], text, textLabel: 'Result', file: `table.${s.f}` };
    },
    about: {
      seo: 'HTML Table to CSV, JSON or Markdown Converter',
      intro: 'An HTML table converter that turns a pasted table into CSV, JSON or a Markdown table, reading header cells, entities and merged columns.',
      notes: [
        'The first row is taken as the header. In JSON each later row becomes an object keyed by it. A blank header becomes column_3 and a repeated one gets _2.',
        'Links, bold and other tags inside a cell are removed and the text is kept. Entities such as &amp; are decoded.',
        'A cell with colspan fills that many columns. Rowspan is not expanded, and a table inside a table is not untangled.',
        'Short rows are padded with empty cells so every row has the same number of columns.',
      ],
      faq: [
        ['How do I get the HTML of a table?', 'Right-click the table in your browser, choose Inspect, then copy the outer HTML of the table element.'],
        ['Can I open the CSV in Excel?', 'Yes. Download it and open it, or paste it into a sheet and split on commas.'],
        ['What happens to cells with commas?', 'In CSV they are put in double quotes, which every spreadsheet understands.'],
      ],
    },
  },

  'markdown-table-formatter': {
    fields: [
      area('m', 'Markdown table', '| Item | Price | In stock |\n|:--|--:|:-:|\n| Tea | 3.50 | yes |\n| Coffee beans | 12 | no |\n| A \\| B | 100.25 | yes |', { rows: 8 }),
      check('c', 'Compact, without padding'),
    ],
    run: ({ s, b }) => {
      const rows = linesOf(s.m).filter((l) => l.trim()).map((line) => {
        const cells = [''];
        const t = line.trim();
        for (let i = 0; i < t.length; i++) {
          if (t[i] === '\\' && i + 1 < t.length) cells[cells.length - 1] += t[i] + t[++i];
          else if (t[i] === '|') cells.push('');
          else cells[cells.length - 1] += t[i];
        }
        if (t.startsWith('|')) cells.shift();
        if (cells.length > 1 && !cells[cells.length - 1].trim()) cells.pop();
        return cells.map((c) => c.trim());
      });
      if (rows.length < 2 || !rows[1].length || !rows[1].every((c) => /^:?-+:?$/.test(c))) throw new Error('Line 2 must be the alignment row, for example | --- | :-: | --: |.');
      const cols = rows.reduce((m, r) => Math.max(m, r.length), 0);
      const aligns = Array.from({ length: cols }, (_, i) => {
        const c = rows[1][i] ?? '';
        return c.startsWith(':') ? (c.length > 1 && c.endsWith(':') ? 'c' : 'l') : c.endsWith(':') ? 'r' : '';
      });
      const data = [rows[0], ...rows.slice(2)];
      return { rows: [['Columns', cols], ['Rows', data.length - 1]], text: mdTable(data, aligns, b.c), textLabel: 'Formatted table', file: 'table.md' };
    },
    about: {
      seo: 'Markdown Table Formatter and Aligner',
      intro: 'A Markdown table formatter that pads every column to the same width, keeps the alignment row and escaped pipes, and can also make it compact.',
      notes: [
        'Cells are split on pipes. A pipe written as \\| stays inside its cell.',
        'The alignment row is kept: :-- is left, :-: is centred, --: is right, and the cells in that column are padded the same way.',
        'Chinese, Japanese and Korean characters and emoji count as two columns wide, as they are drawn in a fixed-width font.',
        'Rows with too few cells are filled with empty ones. Text before or after the table should be left out.',
      ],
      faq: [
        ['Does the padding change how the table looks when shown?', 'No. Markdown ignores the extra spaces. They only make the source easier to read.'],
        ['Why does my table not line up in my editor?', 'The editor is using a font where letters differ in width. Use a fixed-width font.'],
        ['What is compact for?', 'It gives the shortest table that still works, which is handy for long tables kept in a file.'],
      ],
    },
  },

  'ascii-tree-generator': {
    fields: [
      area('l', 'Indented list', 'project\n  src\n    index.ts\n    utils\n      format.ts\n  package.json\n  README.md', { rows: 10, hint: 'One name per line. Indent with spaces or tabs. A leading - is ignored.' }),
      select('s', 'Lines', [['unicode', 'Box characters (├──)'], ['ascii', 'Plain ASCII (|--)']]),
      check('f', 'Slash after folders', true),
    ],
    run: ({ s, b }) => {
      const items: { name: string; depth: number }[] = [];
      const stack: number[] = [];
      let kind = '';
      linesOf(s.l).forEach((raw, i) => {
        if (!raw.trim()) return;
        const lead = /^[ \t]*/.exec(raw)![0];
        const k = !lead ? '' : !lead.includes('\t') ? 'space' : lead.includes(' ') ? 'mixed' : 'tab';
        if (k === 'mixed' || (k && kind && k !== kind)) throw new Error(`Line ${i + 1} mixes tabs and spaces. Indent every line with one or the other.`);
        kind ||= k;
        let popped = false;
        while (stack.length && lead.length < stack[stack.length - 1]) { stack.pop(); popped = true; }
        if (!stack.length || lead.length > stack[stack.length - 1]) {
          if (popped) throw new Error(`Line ${i + 1} is indented by ${lead.length}, which matches no line above it. Line it up with an earlier line.`);
          stack.push(lead.length);
        }
        items.push({ name: raw.slice(lead.length).replace(/^[-*+]\s+/, '').trim(), depth: stack.length - 1 });
      });
      const [tee, end, bar] = s.s === 'ascii' ? ['|-- ', '`-- ', '|   '] : ['├── ', '└── ', '│   '];
      // Read backwards: an item is the last of its folder when no later item sits at its depth before a shallower one.
      const later: boolean[] = [];
      const last = items.map(() => false);
      for (let i = items.length - 1; i >= 0; i--) {
        const d = items[i].depth;
        last[i] = !later[d];
        later.length = d + 1;
        later[d] = true;
      }
      const open: string[] = [];
      const out = items.map((it, i) => {
        const name = it.name + (b.f && (items[i + 1]?.depth ?? 0) > it.depth && !it.name.endsWith('/') ? '/' : '');
        if (!it.depth) return name;
        open.length = it.depth - 1;
        const line = open.join('') + (last[i] ? end : tee) + name;
        open[it.depth - 1] = last[i] ? '    ' : bar;
        return line;
      });
      return { rows: [['Items', items.length], ['Levels', items.reduce((m, it) => Math.max(m, it.depth), 0) + 1]], text: out.join('\n'), textLabel: 'Tree', file: 'tree.txt' };
    },
    about: {
      seo: 'ASCII Tree Generator for Folder Structures',
      intro: 'An ASCII tree generator that turns an indented list of folders and files into a tree drawn with lines, ready for a README or a code comment.',
      notes: [
        'A line indented further than the one above is inside it. A line at the same indent is beside it.',
        'Any step works, two spaces, four or a tab, as long as each line matches a level already used above it.',
        'A name with items inside it is taken to be a folder and gets a slash when that option is on.',
        'Lines at the outer level are printed without a branch, as the root of the tree.',
      ],
      example: 'app\n  src\n    main.js\n  README.md\n\napp/\n├── src/\n│   └── main.js\n└── README.md',
      faq: [
        ['When should I use plain ASCII?', 'When the tree goes somewhere that may not show box characters, such as an old terminal or a source file saved in a narrow encoding.'],
        ['Can I paste a Markdown bullet list?', 'Yes. A leading -, * or + is dropped and the indent sets the level.'],
        ['Why is there an error about indentation?', 'A line moved back to an indent that no earlier line used, or tabs and spaces are mixed. Line it up with a line above.'],
      ],
    },
  },

  'text-table-generator': {
    fields: [
      area('c', 'CSV or TSV', 'Item,Qty,Price\nTea,12,3.50\nCoffee beans,3,12.00\nSugar,100,0.85', { rows: 8 }),
      select('s', 'Style', [['unicode', 'Unicode box'], ['ascii', 'ASCII (+---+)'], ['md', 'Markdown'], ['rst', 'reStructuredText grid']]),
      check('h', 'First row is a header', true),
      check('r', 'Numbers on the right', true),
    ],
    run: ({ s, b }) => {
      const rows = parseDelimited(s.c).rows.map((r) => r.map((c) => c.replace(/\s+/g, ' ').trim()));
      const cols = rows.reduce((m, r) => Math.max(m, r.length), 0);
      if (!cols) throw new Error('Enter at least one row.');
      const body = b.h ? rows.slice(1) : rows;
      const aligns = Array.from({ length: cols }, (_, i) => (b.r && body.some((r) => r[i]) && body.every((r) => !r[i] || /^[-+]?[$£€]?\d[\d,]*(\.\d+)?%?$/.test(r[i])) ? 'r' : ''));
      let lines: string[];
      if (s.s === 'md') lines = mdTable([b.h ? rows[0] : [], ...body].map((r) => r.map(mdCell)), aligns).split('\n');
      else {
        const w = widths(rows, cols, 1);
        const [v, h] = s.s === 'unicode' ? ['│', '─'] : ['|', '-'];
        const row = (r: string[]) => `${v} ${aligns.map((a, i) => pad(r[i] ?? '', w[i], a)).join(` ${v} `)} ${v}`;
        const rule = (l: string, m: string, r: string, fill = h) => l + w.map((x) => fill.repeat(x + 2)).join(m) + r;
        const [top, mid, bottom] = s.s === 'unicode' ? [rule('┌', '┬', '┐'), rule('├', '┼', '┤'), rule('└', '┴', '┘')] : [rule('+', '+', '+'), rule('+', '+', '+'), rule('+', '+', '+')];
        lines = [top];
        rows.forEach((r, i) => {
          lines.push(row(r));
          if (i === rows.length - 1) lines.push(bottom);
          else if (b.h && i === 0) lines.push(s.s === 'rst' ? rule('+', '+', '+', '=') : mid);
          else if (s.s === 'rst') lines.push(mid);
        });
      }
      return { rows: [['Rows', rows.length], ['Columns', cols], ['Line width', wide(lines[0])]], text: lines.join('\n'), textLabel: 'Table', file: 'table.txt' };
    },
    about: {
      seo: 'Text Table Generator (ASCII and Unicode Box)',
      intro: 'A text table generator that draws CSV or TSV as a boxed table in Unicode, ASCII, Markdown or reStructuredText, with numbers lined up on the right.',
      notes: [
        'Commas, tabs, semicolons and pipes are recognised as separators by themselves. Quoted cells may hold the separator.',
        'A column is numeric when every filled cell below the header is a number, with or without a sign, thousands commas, a currency sign or a per cent sign.',
        'Wide characters such as Chinese, Japanese, Korean and emoji count as two columns. Line breaks inside a cell become spaces.',
        'The reStructuredText grid puts a line between every row and a double line under the header, as Sphinx expects.',
      ],
      example: 'Item,Qty\nTea,12\n\n┌──────┬─────┐\n│ Item │ Qty │\n├──────┼─────┤\n│ Tea  │  12 │\n└──────┴─────┘',
      faq: [
        ['Why do the lines not meet on my screen?', 'The text is shown in a font where characters differ in width. Put it in a code block or use a fixed-width font.'],
        ['Which style should I use in a code comment?', 'ASCII is the safest. It uses only +, - and |, which every editor and encoding shows the same way.'],
        ['Can I paste from a spreadsheet?', 'Yes. Copied cells arrive separated by tabs, which are read as TSV.'],
      ],
    },
  },

  'list-to-array-converter': {
    fields: [
      area('l', 'List, one item per line', "apple\nbanana\nO'Brien\n42\n3.5", { rows: 8 }),
      select('g', 'Language', [['js', 'JavaScript'], ['ts', 'TypeScript'], ['py', 'Python'], ['php', 'PHP'], ['go', 'Go'], ['rb', 'Ruby'], ['java', 'Java'], ['cs', 'C#'], ['json', 'JSON']]),
      check('t', 'Trim spaces', true),
      check('d', 'Drop blank lines', true),
      check('u', 'Remove duplicates'),
      check('n', 'Leave numbers unquoted', true),
      check('o', 'One item per line'),
    ],
    run: ({ s, b }) => {
      let items = linesOf(s.l).map((l) => (b.t ? l.trim() : l));
      if (b.d) items = items.filter((l) => l.trim());
      if (b.u) items = [...new Set(items)];
      if (!items.length) throw new Error('Enter at least one line that is not blank.');
      const g = s.g;
      const typed = g === 'go' || g === 'java' || g === 'cs';
      const isNum = (x: string) => b.n && /^-?(0|[1-9]\d*)(\.\d+)?$/.test(x) && x.replace(/[-.]/g, '').length <= 15;
      const isInt = (x: string) => isNum(x) && !x.includes('.') && Math.abs(Number(x)) <= INT32;
      const kind = items.every(isInt) ? 'int' : items.every(isNum) ? 'float' : items.some(isNum) ? 'mixed' : 'text';
      const cell = (x: string) => {
        // A whole number too big for a 32-bit int would not compile in a typed language, so it becomes a decimal.
        if (isNum(x)) return typed && !x.includes('.') && !isInt(x) ? `${x}.0` : x;
        return g === 'js' || g === 'ts' || g === 'py' ? single(x, false) : g === 'php' || g === 'rb' ? single(x, true) : JSON.stringify(x);
      };
      const tsType = { int: 'number[]', float: 'number[]', mixed: '(string | number)[]', text: 'string[]' }[kind];
      const goType = { int: 'int', float: 'float64', mixed: 'any', text: 'string' }[kind];
      const javaType = { int: 'int', float: 'double', mixed: 'Object', text: 'String' }[kind];
      const csType = { int: 'int', float: 'double', mixed: 'object', text: 'string' }[kind];
      const [open, close] = {
        js: ['const items = [', '];'], ts: [`const items: ${tsType} = [`, '];'], py: ['items = [', ']'], php: ['$items = [', '];'], go: [`items := []${goType}{`, '}'],
        rb: ['items = [', ']'], java: [`${javaType}[] items = {`, '};'], cs: [`${csType}[] items = {`, '};'], json: ['[', ']'],
      }[g]!;
      const cells = items.map(cell);
      const gap = g === 'cs' ? ' ' : '';
      const text = b.o ? `${open}\n${cells.map((c) => `  ${c}`).join(',\n')}${g === 'go' ? ',' : ''}\n${close}` : `${open}${gap}${cells.join(', ')}${gap}${close}`;
      return { rows: [['Items', items.length]], text, textLabel: 'Array', file: `items.${{ js: 'js', ts: 'ts', py: 'py', php: 'php', go: 'go', rb: 'rb', java: 'java', cs: 'cs', json: 'json' }[g]}` };
    },
    about: {
      seo: 'List to Array Converter (JS, Python, PHP, Go)',
      intro: 'A list to array converter that turns lines of text into an array for JavaScript, TypeScript, Python, PHP, Go, Ruby, Java, C# or JSON, quoted correctly.',
      notes: [
        'Each line becomes one item. Quotes and backslashes inside an item are escaped in the way the chosen language needs.',
        'A line counts as a number when it is plain digits with an optional minus sign and decimal part, up to 15 digits. So 007 and phone numbers with spaces stay text.',
        'Go, Java and C# need one type for the array. It is int when every item is a small whole number, a decimal type when every item is a number, and a general type when numbers and text are mixed.',
        'In those three languages a whole number too large for a 32-bit int is written with .0 so that the code compiles.',
      ],
      example: "apple\nO'Brien\n42\n\nconst items = ['apple', 'O\\'Brien', 42];",
      faq: [
        ['How do I keep numbers as text?', 'Turn off Leave numbers unquoted. Every item is then a quoted string.'],
        ['Why is there no comma after the last item?', 'JSON does not allow one, so it is left out everywhere except Go, which needs it when the items are on separate lines.'],
        ['Can it read a comma-separated line?', 'No. Put each item on its own line first, for which the site has a find and replace tool.'],
      ],
    },
  },

  'css-to-js-converter': {
    fields: [
      area('c', 'CSS or style object', '.card {\n  display: flex;\n  padding: 12px 16px;\n  margin-top: 8px;\n  line-height: 1.5;\n  background-color: #fff;\n  -webkit-line-clamp: 2;\n  --accent: #0a7;\n}\n.card:hover {\n  opacity: 0.9;\n}', { rows: 10 }),
      select('d', 'Direction', [['js', 'CSS to JS object'], ['css', 'JS object to CSS']]),
      check('n', 'Pixel values as numbers', true, { when: (r) => r.d !== 'css' }),
    ],
    run: ({ s, b }) => {
      const nodes = s.d === 'css' ? parseObject(s.c) : parseCss(s.c);
      if (!countProps(nodes)) throw new Error('No declarations found. Enter at least one, such as color: red.');
      const text = s.d === 'css' ? toCss(nodes) : `const style = ${toJs(nodes, b.n)};`;
      return { rows: [['Declarations', countProps(nodes)]], text, textLabel: s.d === 'css' ? 'CSS' : 'JS object', file: s.d === 'css' ? 'style.css' : 'style.js' };
    },
    about: {
      seo: 'CSS to JS Object Converter (React Style)',
      intro: 'A CSS to JS converter that turns CSS rules into a React style object with camelCase names, and turns a style object back into plain CSS.',
      notes: [
        'Property names become camelCase. Vendor prefixes follow React: -webkit-box becomes WebkitBox and -ms-transform becomes msTransform. Custom properties keep their name in quotes.',
        'With pixel values as numbers, 8px becomes 8. Properties that React treats as bare numbers, such as lineHeight, opacity and zIndex, keep their px in a string so the meaning does not change.',
        'Plain declarations give one flat object. Rules give an object keyed by selector, with media queries nested, as CSS-in-JS libraries expect.',
        'Going back, a bare number gets px unless the property is one of the unitless ones. Values that are variables or expressions are refused, since they cannot be worked out here.',
      ],
      example: 'margin-top: 8px;\nbackground-color: #fff;\n\nconst style = {\n  marginTop: 8,\n  backgroundColor: \'#fff\',\n};',
      faq: [
        ['Can I use the object as a React style prop?', 'Yes for plain declarations. An object keyed by selectors is for a CSS-in-JS library such as Emotion or styled-components.'],
        ['What happens to !important?', 'It is kept in the text of the value. React ignores it in inline styles.'],
        ['Why is a property missing?', 'It was declared twice in one rule. An object can hold a name once, so the later value is kept.'],
      ],
    },
  },

  'lines-of-code-counter': {
    fields: [
      area('c', 'Code', '// Greets a visitor.\nfunction greet(name) {\n  const url = "https://example.com"; // the link\n\n  /* Say hello\n     politely. */\n  return `Hello, ${name}`;\n}', { rows: 12 }),
      select('l', 'Language', [['c', 'C-like: JavaScript, TypeScript, Java, C, C#, Go, PHP, Rust'], ['py', 'Python'], ['html', 'HTML or XML'], ['sql', 'SQL'], ['sh', 'Shell, Ruby, YAML or Perl'], ['css', 'CSS']]),
    ],
    lead: 'Code lines',
    run: ({ s }) => {
      const { code, comment, blank } = countLines(s.c, s.l);
      return { rows: [['Code lines', code], ['Comment lines', comment], ['Blank lines', blank], ['Total lines', code + comment + blank], ['Comment share', `${fix(code + comment ? (comment / (code + comment)) * 100 : 0, 1)}%`]] };
    },
    about: {
      seo: 'Lines of Code Counter (Code, Comments, Blank)',
      intro: 'A lines of code counter that splits pasted source into code, comment and blank lines for C-like languages, Python, HTML, SQL, shell and CSS.',
      notes: [
        'A line with code and a comment counts as code. A line counts as a comment only when it holds nothing else.',
        'Comment markers inside strings are not comments, so the // in "https://example.com" does not count.',
        'In Python a triple-quoted string that starts its line is counted as a docstring, which is a comment. One that is assigned to a name is code.',
        'The comment share is comment lines out of code and comment lines together. Blank lines are left out of it.',
      ],
      faq: [
        ['Why does my editor show a different total?', 'Editors count a last empty line after the final line break. Here a file that ends with a line break has no extra line.'],
        ['How are blank lines inside a comment counted?', 'As blank, the way cloc counts them.'],
        ['Which choice fits a language that is not listed?', 'Pick the one with the same comment marks. Swift and Kotlin are C-like, R and TOML use # like the shell.'],
      ],
    },
  },

  'svg-to-css-background': {
    fields: [area('s', 'SVG', '<svg viewBox="0 0 24 24" width="24" height="24">\n  <circle cx="12" cy="12" r="10" fill="#0a7" />\n  <path d="M7 12l3 3 7-7" stroke="#fff" stroke-width="2" fill="none" />\n</svg>', { rows: 8 })],
    lead: false,
    run: ({ s }) => {
      const at = s.s.search(/<svg\b/i);
      if (at < 0) throw new Error('No <svg> element found. Paste the whole SVG, starting with <svg.');
      let svg = s.s.slice(at).replace(/<!--[\s\S]*?-->/g, '').replace(/[\ud800-\udbff](?![\udc00-\udfff])|(?<![\ud800-\udbff])[\udc00-\udfff]/g, '\ufffd');
      const end = svg.toLowerCase().lastIndexOf('</svg>');
      if (end >= 0) svg = svg.slice(0, end + 6);
      svg = svg.replace(/\s+/g, ' ').trim();
      // Spaces between the tags of a <text> are drawn, so they stay.
      if (!/<text\b/i.test(svg)) svg = svg.replace(/> </g, '><');
      if (!/^<svg\b[^>]*\sxmlns\s*=/i.test(svg)) svg = svg.replace(/^<svg\b/i, (m) => `${m} xmlns="http://www.w3.org/2000/svg"`);
      const quoted = svg.replace(/<[^<>]+>/g, (tag) => tag.replace(/="([^"]*)"/g, (m, v: string) => (v.includes("'") ? m : `='${v}'`)));
      const url = `data:image/svg+xml,${quoted.replace(/[%#<>"{}|\\^`\u0000-\u001f\u{7f}-\u{10ffff}]/gu, (c) => encodeURIComponent(c))}`;
      const base64 = 26 + 4 * Math.ceil(new TextEncoder().encode(svg).length / 3);
      const less = fix((1 - url.length / base64) * 100, 1);
      return {
        rows: [['URL-encoded', `${url.length.toLocaleString('en')} bytes`], ['As Base64', `${base64.toLocaleString('en')} bytes`]],
        text: `background-image: url("${url}");`,
        textLabel: 'CSS',
        file: 'background.css',
        svg,
        note: less > 0 ? `The URL-encoded form is ${less}% smaller than Base64, and it compresses better with gzip.` : 'Base64 would be shorter here, because the SVG has many characters that must be escaped.',
      };
    },
    about: {
      seo: 'SVG to CSS Background (Data URL Encoder)',
      intro: 'An SVG to CSS background converter that makes a short URL-encoded data URL for background-image, adds a missing xmlns and compares it with Base64.',
      notes: [
        'Only the characters that would break the URL are escaped: #, %, <, >, double quotes, braces and anything outside plain ASCII. Spaces and slashes stay readable.',
        'Double quotes around attributes become single quotes, so the whole URL fits inside url("…") without escapes.',
        'Comments, the XML declaration and line breaks are removed. The drawing itself is not optimised, so run it through an SVG optimiser first if size matters.',
        'An SVG used as an image needs xmlns="http://www.w3.org/2000/svg" on its root. It is added when missing.',
      ],
      faq: [
        ['Why not Base64?', 'Base64 makes any file a third larger. SVG is text, so escaping a few characters is shorter and still compresses well.'],
        ['Can I change the colour from CSS?', 'No. A background image is a separate document, so currentColor and page styles do not reach it. Put the colour in the SVG, or use it as a mask.'],
        ['Does it work in every browser?', 'Yes, in all current browsers.'],
      ],
    },
  },

  'css-color-extractor': {
    fields: [area('c', 'CSS', ':root {\n  --brand: #0a7;\n  --ink: rgb(17 24 39);\n}\n#fed .card {\n  color: #00AA77;\n  background: white;\n  border: 1px solid rgba(0, 170, 119, 0.5);\n  box-shadow: 0 1px 2px hsl(220 13% 18% / 20%);\n}\n.card a { color: #0a7; }\n.card a:hover { color: tomato; }', { rows: 12 })],
    lead: 'Colours',
    run: ({ s }) => {
      const found = coloursIn(s.c);
      if (!found.length) throw new Error('No colours found. Paste CSS with hex, rgb(), hsl() or named colours in its values.');
      const by = new Map<string, { n: number; as: Set<string> }>();
      for (const [hex, as] of found) {
        const e = by.get(hex) ?? { n: 0, as: new Set<string>() };
        e.n++;
        e.as.add(as);
        by.set(hex, e);
      }
      // Sorting is stable, so colours used equally often stay in the order they were first written.
      const list = [...by].sort((a, b) => b[1].n - a[1].n);
      return {
        rows: [['Colours', list.length], ['Uses', found.length]],
        swatches: list.slice(0, 60).map(([hex, e]) => ({ hex, label: `${hex} × ${e.n}` })),
        table: { caption: 'Colours by use', head: ['Colour', 'Uses', 'Written as'], rows: list.map(([hex, e]) => [hex, e.n, [...e.as].join(', ')]) },
        text: list.map(([hex]) => hex).join('\n'),
        textLabel: 'Palette',
        file: 'colours.txt',
      };
    },
    about: {
      seo: 'CSS Colour Extractor (Hex, RGB, HSL, Named)',
      intro: 'A CSS colour extractor that lists every colour in a stylesheet as hex, counts how often each is used and sorts them with the most used first.',
      notes: [
        'It reads hex colours of 3, 4, 6 and 8 digits, rgb() and hsl() in the comma and the space form with or without alpha, and the 148 named colours.',
        'Different spellings of one colour are counted together: #0a7, #00AA77 and rgb(0 170 119) are one entry. A colour that is partly see-through is written with eight digits.',
        'Only the values of declarations are read, so an id selector such as #fed is not mistaken for a colour. Comments, strings and url() are skipped.',
        'Colours that need working out are left out: var(), calc(), color-mix(), currentColor, transparent, and oklch() or lab(). Names are not read in font, animation and grid properties, where they may be something else.',
      ],
      faq: [
        ['What is it useful for?', 'Finding near-duplicate colours before tidying a stylesheet, or pulling a palette out of a theme.'],
        ['Why are there fewer colours than I expected?', 'The same colour written in different ways is one entry. The table shows each spelling that was found.'],
        ['Does it read SCSS or Less variables?', 'Yes. A line such as $brand: #0a7; is a value like any other.'],
      ],
    },
  },

  'graphql-formatter': {
    fields: [
      area('q', 'GraphQL', 'query Hero($id: ID!, $big: Boolean = false) { hero(id: $id) { name ...on Droid @include(if: $big) { primaryFunction } friends(first: 2, filter: {side: LIGHT, tags: ["a","b"]}) { name } } }\n# Shared fields\nfragment Basics on Character { id name }', { rows: 10 }),
      select('m', 'Output', [['pretty', 'Indented'], ['min', 'Minified']]),
    ],
    run: ({ s }) => {
      const toks = gqlTokens(s.q);
      if (!toks.some((k) => k.t !== 'c')) throw new Error('Enter a query or a schema, not only comments.');
      const text = s.m === 'min' ? gqlMin(toks) : gqlPretty(toks);
      return { rows: [['Lines', linesOf(text).length], ['Characters', text.length]], text, textLabel: 'GraphQL', file: 'query.graphql' };
    },
    about: {
      seo: 'GraphQL Formatter and Minifier',
      intro: 'A GraphQL formatter that indents a query or schema with two spaces, or minifies it to one line, and says which bracket is not closed.',
      notes: [
        'Each field goes on its own line and each level of braces is indented by two spaces. Arguments, lists and input objects stay on one line.',
        'Strings, block strings in triple quotes and comments are kept exactly as written. Commas, which GraphQL ignores, are put back only between arguments and list items.',
        'Minifying removes comments, commas and every space that is not needed, by the same rule as the reference implementation, graphql-js.',
        'The text is split into tokens and brackets are matched. It is not checked against a schema, so a misspelt field or a wrong type is not reported.',
      ],
      faq: [
        ['Does it work for schemas as well as queries?', 'Yes. Types, inputs, enums, interfaces, unions, directives and their descriptions are laid out the same way.'],
        ['Why minify a query?', 'A shorter query makes a smaller request, which matters when it is sent in a URL.'],
        ['Is my query sent anywhere?', 'No. It is formatted in your browser.'],
      ],
    },
  },

  'svg-path-viewer': {
    fields: [area('d', 'Path data', 'M 10 30 A 20 20 0 0 1 50 30 A 20 20 0 0 1 90 30 Q 90 60 50 90 Q 10 60 10 30 Z', { rows: 5, hint: 'The value of the d attribute of a path.' })],
    run: ({ s }) => {
      const d = s.d.trim().replace(/^d\s*=\s*["']/, '').replace(/["']$/, '');
      const segs = readPath(d);
      if (!segs.length) throw new Error('Enter path data, such as M 10 10 L 90 90.');
      const pts = segs.flatMap((g) => g.pts);
      const [minX, maxX] = [pts.reduce((m, p) => Math.min(m, p[0]), Infinity), pts.reduce((m, p) => Math.max(m, p[0]), -Infinity)];
      const [minY, maxY] = [pts.reduce((m, p) => Math.min(m, p[1]), Infinity), pts.reduce((m, p) => Math.max(m, p[1]), -Infinity)];
      const [w, h] = [maxX - minX, maxY - minY];
      if (![minX, minY, w, h].every((n) => Number.isFinite(n) && Math.abs(n) < 1e9)) throw new Error('The numbers are too large to draw. Use smaller coordinates.');
      const m = Math.max(w, h) * 0.05 || 1;
      return {
        rows: [['Width', r3(w)], ['Height', r3(h)], ['Left', r3(minX)], ['Top', r3(minY)], ['Commands', segs.length]],
        svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${r3(minX - m)} ${r3(minY - m)} ${r3(w + 2 * m)} ${r3(h + 2 * m)}"><path d="${escapeXml(d)}" fill="none" stroke="#1f6f54" stroke-width="2" stroke-linejoin="round" vector-effect="non-scaling-stroke"/></svg>`,
        table: { caption: 'Commands', head: ['Command', 'Meaning', 'In absolute form', 'Ends at'], rows: segs.map((g) => [g.cmd, g.kind, g.abs, `${r3(g.end[0])}, ${r3(g.end[1])}`]) },
      };
    },
    about: {
      seo: 'SVG Path Viewer and Command Explainer',
      intro: 'An SVG path viewer that draws path data fitted to its bounding box, gives its size, and lists every command with what it does in absolute coordinates.',
      notes: [
        'All commands are read: M, L, H, V, C, S, Q, T, A and Z, in capitals for absolute positions and small letters for positions counted from the current point.',
        'The bounding box is exact. Curves are followed to where they turn round, and arcs to their outermost points, so control points that lie outside the shape do not widen it.',
        'The table turns each command into its absolute form. A smooth curve, S or T, is shown with the control point it takes from the curve before it.',
        'The box is that of the line itself. The width of a stroke is not added.',
      ],
      faq: [
        ['What do capital and small letters mean?', 'A capital letter takes positions measured from the corner of the drawing. A small letter takes them from where the last command ended.'],
        ['Why are there numbers without a letter?', 'More numbers after a full set repeat the same command. After M they are read as lines.'],
        ['What can I use the bounding box for?', 'As the viewBox of an SVG, so that the shape fills it with no empty edge.'],
      ],
    },
  },
};

export default specs;
