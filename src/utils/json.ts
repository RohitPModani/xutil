/**
 * Integers with 16+ digits exceed 2^53 and are silently rounded by
 * JSON.parse. Looks for them in JSON source text, outside strings.
 */
export function hasUnsafeIntegers(source: string): boolean {
  const noStrings = source.replace(/"(?:[^"\\]|\\.)*"/g, '""');
  return /(?<![\w.])-?\d{16,}(?![\w.])/.test(noStrings);
}

export const UNSAFE_INTEGER_NOTE =
  'This JSON contains integers above 2^53; JavaScript rounds them, so the output may differ from the input in those digits.';

// eslint-disable-next-line no-control-regex -- JSON forbids exactly U+0000 to U+001F inside a string
const STRING =/"(?:[^"\\\u0000-\u001f]|\\(?:["\\/bfnrt]|u[0-9a-fA-F]{4}))*"/y;
const NUMBER = /-?(?:0|[1-9]\d*)(?:\.\d+)?(?:[eE][+-]?\d+)?/y;
const LITERAL = /true|false|null/y;

/**
 * Index of the first character strict JSON rejects (the length, for input
 * that ends early), or -1 for valid JSON. For engines whose error carries no
 * position: Safari always, Chrome for "Unexpected token".
 * ponytail: a bad string is reported at its opening quote, not the bad character inside it.
 */
export function jsonErrorIndex(s: string): number {
  let i = 0;
  const ws = () => {
    while (i < s.length && ' \t\n\r'.includes(s[i])) i++;
  };
  const eat = (re: RegExp) => {
    re.lastIndex = i;
    if (!re.test(s)) return false;
    i = re.lastIndex;
    return true;
  };
  const value = (): boolean => {
    ws();
    const open = s[i];
    if (open !== '{' && open !== '[') return eat(STRING) || eat(NUMBER) || eat(LITERAL);
    const close = open === '{' ? '}' : ']';
    i++;
    ws();
    if (s[i] === close) return ++i > 0;
    for (;;) {
      if (open === '{') {
        ws();
        if (!eat(STRING)) return false;
        ws();
        if (s[i] !== ':') return false;
        i++;
      }
      if (!value()) return false;
      ws();
      if (s[i] === close) return ++i > 0;
      if (s[i] !== ',') return false;
      i++;
    }
  };
  if (value()) {
    ws();
    if (i === s.length) return -1;
  }
  return i;
}

/**
 * Turns a JSON.parse error into a short message with a line and column.
 * Browser messages differ: V8 appends "(line L column C)" or "at position P",
 * or quotes part of the input with no position at all; Firefox says
 * "at line L column C"; Safari gives no position. Where the engine gives none,
 * jsonErrorIndex finds it. The quoted input must not be shown back.
 */
export function describeJsonError(err: unknown, source: string): string {
  const raw = err instanceof Error ? err.message : String(err);
  const message = raw.replace(/(?:^|,\s*)(?:\.\.\.)?".*"(?:\.\.\.)?\s*is not valid JSON$/s, '').replace(/\s+/g, ' ').trim() || 'Not valid JSON';

  const lineCol = message.match(/\(?line (\d+) column (\d+)\)?$/) ?? message.match(/at line (\d+) column (\d+)/);
  if (lineCol) return `Line ${lineCol[1]}, column ${lineCol[2]}: ${message.replace(/\s*(?:at position \d+\s*)?(?:\(line.*\)|at line.*)$/, '')}`;

  const pos = message.match(/at position (\d+)/);
  let index = pos ? Number(pos[1]) : -1;
  if (index < 0) {
    try {
      index = jsonErrorIndex(source);
    } catch {
      // Nesting too deep to walk: the message goes out without a position.
    }
  }
  if (index < 0) return message;
  const before = source.slice(0, index);
  return `Line ${before.split('\n').length}, column ${index - before.lastIndexOf('\n')}: ${message.replace(/\s*at position \d+.*$/, '')}`;
}

/* ---- Formatting that leaves the values alone ---------------------------- */

const JSON_TOKEN = /"[^"\\]*(?:\\[^][^"\\]*)*"|[{}[\],:]|[^\s{}[\],:"]+/g;

export interface Formatted {
  out: string;
  /** Keys that occur more than once in the same object, each listed once. */
  duplicates: string[];
}

/**
 * Re-spaces JSON text without turning it into JavaScript values and back, so
 * 12345678901234567890, 1.0, "\u00e9" and repeated keys come out as they went
 * in. `indent` is the text of one level, or '' to minify. The source must
 * already be valid JSON.
 */
export function formatJson(source: string, indent: string): Formatted {
  const tokens = source.match(JSON_TOKEN) ?? [];
  const out: string[] = [];
  const duplicates = new Set<string>();
  // One set of seen keys per open object; arrays hold an empty one.
  const open: Set<string>[] = [];
  const line = () => {
    if (indent) out.push('\n', indent.repeat(open.length));
  };
  for (let i = 0; i < tokens.length; i++) {
    const t = tokens[i];
    if (t === '{' || t === '[') {
      if (tokens[i + 1] === '}' || tokens[i + 1] === ']') {
        out.push(t, tokens[++i]);
        continue;
      }
      open.push(new Set());
      out.push(t);
      line();
    } else if (t === '}' || t === ']') {
      open.pop();
      line();
      out.push(t);
    } else if (t === ',') {
      out.push(t);
      line();
    } else if (t === ':') {
      out.push(indent ? ': ' : ':');
    } else {
      if (tokens[i + 1] === ':') {
        const key = JSON.parse(t) as string;
        const seen = open[open.length - 1];
        if (seen.has(key)) duplicates.add(key);
        seen.add(key);
      }
      out.push(t);
    }
  }
  return { out: out.join(''), duplicates: [...duplicates] };
}

const OUTSIDE_STRINGS = (what: string) => new RegExp(`("[^"\\\\]*(?:\\\\[^][^"\\\\]*)*")|${what}`, 'g');

/** Removes what JSONC and JSON5 files commonly add: a BOM, comments and trailing commas. Strings are left alone. */
export const relaxJson = (source: string): string =>
  source
    .replace(/^\uFEFF/, '')
    .replace(OUTSIDE_STRINGS(String.raw`\/\/[^\n]*|\/\*[^]*?\*\/`), (_, str: string | undefined) => str ?? '')
    .replace(OUTSIDE_STRINGS(String.raw`,(?=\s*[}\]])`), (_, str: string | undefined) => str ?? '');
