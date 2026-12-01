/** Escaping and unescaping of string literals for the String Escape tool and the code generators. */
import { tokenizeBash } from './shellWords';

export type EscapeFormat = 'json' | 'js' | 'python' | 'sql' | 'csv' | 'shell' | 'regex';

export interface EscapeOptions {
  /** Wrap the result in the format's quotes (JSON, JavaScript, Python, SQL). */
  quotes?: boolean;
  /** Write everything outside printable ASCII as \x, \u or \U escapes (JSON, JavaScript, Python). */
  ascii?: boolean;
}

const hex = (n: number, width: number) => n.toString(16).padStart(width, '0');

const SHORT: Record<'json' | 'js' | 'python', Map<string, string>> = {
  json: new Map([['\\', '\\\\'], ['"', '\\"'], ['\b', '\\b'], ['\f', '\\f'], ['\n', '\\n'], ['\r', '\\r'], ['\t', '\\t']]),
  js: new Map([['\\', '\\\\'], ['"', '\\"'], ["'", "\\'"], ['\b', '\\b'], ['\f', '\\f'], ['\n', '\\n'], ['\r', '\\r'], ['\t', '\\t'], ['\v', '\\v']]),
  python: new Map([['\\', '\\\\'], ['"', '\\"'], ["'", "\\'"], ['\n', '\\n'], ['\r', '\\r'], ['\t', '\\t']]),
};

function escapeCode(text: string, format: 'json' | 'js' | 'python', { quotes, ascii }: EscapeOptions): string {
  const short = SHORT[format];
  let out = '';
  // By code point, so an astral character is one step and a lone surrogate shows up as itself.
  for (const ch of text) {
    const cp = ch.codePointAt(0)!;
    const lone = cp >= 0xd800 && cp <= 0xdfff;
    if (short.has(ch)) {
      // Inside quotes of our choosing only that quote needs a backslash.
      out += quotes && format !== 'json' && ch === '"' ? ch : short.get(ch);
    } else if (format === 'json') {
      // Same output as JSON.stringify: controls and lone surrogates only.
      if (cp < 0x20 || lone || (ascii && cp > 0x7e)) {
        for (let i = 0; i < ch.length; i++) out += `\\u${hex(ch.charCodeAt(i), 4)}`;
      } else out += ch;
    } else if (cp < 0x20 || (cp >= 0x7f && cp <= 0x9f) || cp === 0x2028 || cp === 0x2029 || lone || (ascii && cp > 0x7e)) {
      if (cp < 0x100) out += `\\x${hex(cp, 2)}`;
      else if (cp < 0x10000) out += `\\u${hex(cp, 4)}`;
      else if (format === 'python') out += `\\U${hex(cp, 8)}`;
      else out += `\\u${hex(ch.charCodeAt(0), 4)}\\u${hex(ch.charCodeAt(1), 4)}`;
    } else out += ch;
  }
  if (!quotes) return out;
  return format === 'json' ? `"${out}"` : `'${out}'`;
}

/** Escapes `text` so it can sit inside (or, for shell and CSV, as) a literal of the given format. */
export function escapeString(text: string, format: EscapeFormat, options: EscapeOptions = {}): string {
  switch (format) {
    case 'json':
    case 'js':
    case 'python':
      return escapeCode(text, format, options);
    case 'sql': {
      const out = text.replace(/'/g, "''");
      return options.quotes ? `'${out}'` : out;
    }
    case 'csv':
      // RFC 4180: quote when the field holds a quote, comma or line break. Edge
      // spaces are quoted too, because many readers trim unquoted fields.
      return /[",\r\n]|^\s|\s$/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
    case 'shell':
      // Nothing is special inside single quotes; a quote itself is closed, escaped, reopened.
      return `'${text.replace(/'/g, `'\\''`)}'`;
    case 'regex':
      return text
        .replace(/[\\^$.*+?()[\]{}|/]/g, '\\$&')
        .replace(/\n/g, '\\n')
        .replace(/\r/g, '\\r')
        .replace(/\t/g, '\\t');
  }
}

/* ---- Unescape ---------------------------------------------------------- */

/** Reads one escape. `at` is the index just after the backslash; returns the text it stands for and how many characters it used. */
type EscapeReader = (s: string, at: number) => [value: string, used: number];

const match = (re: RegExp, s: string, at: number) => {
  re.lastIndex = at;
  return re.exec(s);
};
const X2 = /x([0-9a-fA-F]{2})/y;
const U4 = /u([0-9a-fA-F]{4})/y;
const U8 = /U([0-9a-fA-F]{8})/y;
const U_BRACE = /u\{([0-9a-fA-F]+)\}/y;
const OCTAL = /[0-7]{1,3}/y;
const NEWLINE = /\r\n|[\n\r\u2028\u2029]/y;

const invalid = (s: string, at: number, why = '') => {
  const shown = s.slice(at - 1, at + 5).replace(/\s[\s\S]*$/, '');
  return new Error(`Invalid escape ${shown} at position ${at}${why ? `: ${why}` : ''}.`);
};

function codePoint(digits: string, s: string, at: number): string {
  const cp = parseInt(digits, 16);
  if (cp > 0x10ffff) throw invalid(s, at, 'the largest code point is 10FFFF');
  return String.fromCodePoint(cp);
}

const JSON_SIMPLE = new Map([['"', '"'], ['\\', '\\'], ['/', '/'], ['b', '\b'], ['f', '\f'], ['n', '\n'], ['r', '\r'], ['t', '\t']]);
const readJson: EscapeReader = (s, at) => {
  const simple = JSON_SIMPLE.get(s[at]);
  if (simple !== undefined) return [simple, 1];
  const u = match(U4, s, at);
  if (u) return [String.fromCharCode(parseInt(u[1], 16)), 5];
  throw invalid(s, at, s[at] === 'u' ? '\\u needs four hex digits' : 'JSON allows only \\" \\\\ \\/ \\b \\f \\n \\r \\t and \\uXXXX');
};

const JS_SIMPLE = new Map([['n', '\n'], ['r', '\r'], ['t', '\t'], ['b', '\b'], ['f', '\f'], ['v', '\v']]);
const readJs: EscapeReader = (s, at) => {
  const c = s[at];
  const simple = JS_SIMPLE.get(c);
  if (simple !== undefined) return [simple, 1];
  if (c === 'x') {
    const x = match(X2, s, at);
    if (!x) throw invalid(s, at, '\\x needs two hex digits');
    return [String.fromCharCode(parseInt(x[1], 16)), 3];
  }
  if (c === 'u') {
    const brace = match(U_BRACE, s, at);
    if (brace) return [codePoint(brace[1], s, at), brace[0].length];
    const u = match(U4, s, at);
    if (!u) throw invalid(s, at, '\\u needs four hex digits or \\u{…}');
    return [String.fromCharCode(parseInt(u[1], 16)), 5];
  }
  if (c >= '0' && c <= '9') {
    if (c === '0' && !(s[at + 1] >= '0' && s[at + 1] <= '9')) return ['\0', 1];
    throw invalid(s, at, 'octal escapes are not allowed in strict mode');
  }
  // A backslash before a line break continues the string on the next line.
  const eol = match(NEWLINE, s, at);
  if (eol) return ['', eol[0].length];
  // Anything else stands for itself.
  const self = String.fromCodePoint(s.codePointAt(at)!);
  return [self, self.length];
};

const PY_SIMPLE = new Map([['\\', '\\'], ["'", "'"], ['"', '"'], ['a', '\x07'], ['b', '\b'], ['f', '\f'], ['n', '\n'], ['r', '\r'], ['t', '\t'], ['v', '\v']]);
const readPython: EscapeReader = (s, at) => {
  const c = s[at];
  const simple = PY_SIMPLE.get(c);
  if (simple !== undefined) return [simple, 1];
  const octal = match(OCTAL, s, at);
  if (octal) return [String.fromCharCode(parseInt(octal[0], 8)), octal[0].length];
  if (c === 'x') {
    const x = match(X2, s, at);
    if (!x) throw invalid(s, at, '\\x needs two hex digits');
    return [String.fromCharCode(parseInt(x[1], 16)), 3];
  }
  if (c === 'u') {
    const u = match(U4, s, at);
    if (!u) throw invalid(s, at, '\\u needs four hex digits');
    return [String.fromCharCode(parseInt(u[1], 16)), 5];
  }
  if (c === 'U') {
    const u = match(U8, s, at);
    if (!u) throw invalid(s, at, '\\U needs eight hex digits');
    return [codePoint(u[1], s, at), 9];
  }
  if (c === 'N') throw invalid(s, at, 'named characters (\\N{…}) are not supported');
  if (c === '\n') return ['', 1];
  if (c === '\r' && s[at + 1] === '\n') return ['', 2];
  // Python keeps an unknown escape as written, backslash included.
  return ['\\', 0];
};

function unescapeWith(s: string, read: EscapeReader): string {
  let out = '';
  let i = 0;
  for (;;) {
    const slash = s.indexOf('\\', i);
    if (slash < 0) return out + s.slice(i);
    if (slash === s.length - 1) throw new Error(`A backslash at position ${slash + 1} has nothing after it.`);
    const [value, used] = read(s, slash + 1);
    out += s.slice(i, slash) + value;
    i = slash + 1 + used;
  }
}

/** Drops one pair of surrounding quotes (and the whitespace around them) when the text is a whole literal. */
function unquote(text: string, quotes: string[]): string {
  const t = text.trim();
  const q = quotes.find((q) => t.length >= 2 * q.length && t.startsWith(q) && t.endsWith(q));
  return q ? t.slice(q.length, -q.length) : text;
}

/** The reverse of `escapeString`. Throws an Error that says which escape is wrong and where. */
export function unescapeString(text: string, format: Exclude<EscapeFormat, 'regex'>): string {
  switch (format) {
    case 'json':
      return unescapeWith(unquote(text, ['"']), readJson);
    case 'js':
      return unescapeWith(unquote(text, ["'", '"', '`']), readJs);
    case 'python':
      return unescapeWith(unquote(text, ['"""', "'''", "'", '"']), readPython);
    case 'sql':
      return unquote(text, ["'"]).replace(/''/g, "'");
    case 'csv': {
      const t = text.replace(/\r?\n$/, '');
      if (!t.startsWith('"')) return t;
      if (t.length < 2 || !t.endsWith('"')) throw new Error('The field opens with a quote but does not end with one.');
      const inner = t.slice(1, -1);
      const stray = inner.replace(/""/g, '').indexOf('"');
      if (stray >= 0) throw new Error('A quote inside a quoted field must be doubled ("").');
      return inner.replace(/""/g, '"');
    }
    case 'shell': {
      const words = tokenizeBash(text);
      if (words.length > 1) throw new Error(`This is ${words.length} shell words: unquoted spaces separate arguments. Unescape one argument at a time.`);
      return words[0]?.value ?? '';
    }
  }
}
