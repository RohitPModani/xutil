import { area, select, text, type Cell, type Specs } from './engine';
import { fromHex } from './encode';

/* ---- JSON: one tolerant reader for both tools ---------------------------- */

/** Scalars are kept as JSON text, so long numbers and odd keys pass through untouched. */
type Node = string | { a: Node[] } | { o: [string, Node][] };

const print = (n: Node, ind: string, pad = ''): string => {
  if (typeof n === 'string') return n;
  const items = 'a' in n ? n.a.map((x) => print(x, ind, pad + ind)) : n.o.map(([k, x]) => `${k}:${ind ? ' ' : ''}${print(x, ind, pad + ind)}`);
  const [l, r] = 'a' in n ? '[]' : '{}';
  if (!items.length) return l + r;
  return ind ? `${l}\n${items.map((x) => pad + ind + x).join(',\n')}\n${pad}${r}` : l + items.join(',') + r;
};

const INDENT: Record<string, string> = { 2: '  ', 4: '    ', t: '\t', 0: '' };
const indent = () => select('i', 'Indentation', [['2', '2 spaces'], ['4', '4 spaces'], ['t', 'Tab'], ['0', 'Minified']]);

const NUM = /[+-]?(?:0[xX][0-9a-fA-F]+|(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?|Infinity|NaN)/y;
const NUM_ALL = new RegExp(`^${NUM.source}$`);
const IDENT = /[$_\p{L}][$_\p{L}\p{N}\u200c\u200d]*/uy;
const BARE = /[^\s,:{}[\]"']+/y;
const SMART = '“”‘’';
const ESC: Record<string, string> = { b: '\b', f: '\f', n: '\n', r: '\r', t: '\t', v: '\v', 0: '\0' };

/**
 * JSON5 when `lax` is off: every real syntax error is reported with its place.
 * With `lax` on it mends what it can and counts each kind of repair.
 */
function read(src: string, lax: boolean, nullify: boolean): { node: Node; fixes: Map<string, number> } {
  let i = 0;
  const fixes = new Map<string, number>();
  const note = (what: string) => fixes.set(what, (fixes.get(what) ?? 0) + 1);
  const bad = (msg: string, at = i): never => {
    const before = src.slice(0, at).split('\n');
    throw new Error(`${msg} at line ${before.length}, column ${before[before.length - 1].length + 1}.`);
  };
  const ws = () => {
    for (;;) {
      const c = src[i];
      if (c === undefined) return;
      if (c === '\ufeff' || /\s/.test(c)) i++;
      else if ((c === '/' && src[i + 1] === '/') || (c === '#' && lax)) {
        const e = src.indexOf('\n', i);
        i = e < 0 ? src.length : e;
        note('Removed comments');
      } else if (c === '/' && src[i + 1] === '*') {
        const e = src.indexOf('*/', i + 2);
        if (e < 0 && !lax) bad('This comment is never closed');
        i = e < 0 ? src.length : e + 2;
        note('Removed comments');
      } else return;
    }
  };
  const number = (t: string, at: number): string => {
    const neg = t[0] === '-';
    let s = t.replace(/^[+-]/, '');
    if (s === 'Infinity' || s === 'NaN') {
      if (!nullify) bad('JSON has no Infinity or NaN. Choose to write them as null, or change the value', at);
      note('Replaced a value JSON cannot hold with null');
      return 'null';
    }
    if (/^0x/i.test(s)) {
      note('Rewrote numbers in the JSON form');
      return (neg ? '-' : '') + BigInt(s).toString();
    }
    if (/^0\d/.test(s)) {
      if (!lax) bad('A number cannot start with a zero', at);
      s = s.replace(/^0+(?=\d)/, '');
    }
    const fixed = s.replace(/^\./, '0.').replace(/\.(?=$|[eE])/, '');
    if (fixed !== t) note('Rewrote numbers in the JSON form');
    return (neg ? '-' : '') + fixed;
  };
  const string = (): string => {
    const start = i;
    const q = src[i];
    const close = q === '“' || q === '”' ? '“”' : q === '‘' || q === '’' ? '‘’' : q;
    let out = '';
    i++;
    for (;;) {
      const c = src[i];
      if (c === undefined) {
        if (!lax) bad('This string is never closed', start);
        note('Closed a string that was cut off');
        break;
      }
      if (close.includes(c)) {
        i++;
        break;
      }
      if (c === '\\') {
        const n = src[i + 1];
        if (n === undefined) i++;
        else if (n === '\n' || n === '\r' || n === '\u2028' || n === '\u2029') i += n === '\r' && src[i + 2] === '\n' ? 3 : 2;
        else if (n === 'u' || n === 'x') {
          const len = n === 'u' ? 4 : 2;
          const h = src.slice(i + 2, i + 2 + len);
          if (h.length !== len || !/^[0-9a-fA-F]+$/.test(h)) bad(`This escape needs ${len} hex digits`);
          out += String.fromCharCode(parseInt(h, 16));
          i += 2 + len;
        } else {
          out += ESC[n] ?? n;
          i += 2;
        }
        continue;
      }
      if (c === '\n' || c === '\r') {
        if (!lax) bad('A string cannot run over a line. Write \\n, or end the line with a backslash');
        note('Escaped line breaks inside strings');
      }
      out += c;
      i++;
    }
    if (q !== '"') note(q === "'" ? 'Changed single quotes to double quotes' : 'Changed curly quotes to straight quotes');
    return JSON.stringify(out);
  };
  const quoted = (c: string | undefined) => c === '"' || c === "'" || (lax && c !== undefined && SMART.includes(c));
  const value = (depth: number): Node => {
    ws();
    const c = src[i];
    if (depth > 200) bad('The nesting goes deeper than 200 levels');
    if (c === '{') return object(depth);
    if (c === '[') return array(depth);
    if (quoted(c)) return string();
    const at = i;
    if (lax) {
      BARE.lastIndex = i;
      const t = BARE.exec(src)?.[0];
      if (!t) return bad(c === undefined ? 'The text ends where a value should be' : `Unexpected “${c}”`);
      i += t.length;
      if (NUM_ALL.test(t)) return number(t, at);
      if (t === 'true' || t === 'false' || t === 'null') return t;
      const low = t.toLowerCase();
      if (low === 'true' || low === 'false' || low === 'null' || low === 'none' || low === 'nil') {
        note('Replaced True, False or None with the JSON words');
        return low === 'true' || low === 'false' ? low : 'null';
      }
      if (t === 'undefined') {
        note('Replaced a value JSON cannot hold with null');
        return 'null';
      }
      note('Put quotes round bare words');
      return JSON.stringify(t);
    }
    NUM.lastIndex = i;
    const m = NUM.exec(src)?.[0];
    if (m && !/[\w$]/.test(src[i + m.length] ?? '')) {
      i += m.length;
      return number(m, at);
    }
    IDENT.lastIndex = i;
    const w = IDENT.exec(src)?.[0];
    if (w === 'true' || w === 'false' || w === 'null') {
      i += w.length;
      return w;
    }
    if (w) bad(`“${w}” is not a value. Put text in quotes`);
    return bad(c === undefined ? 'The text ends where a value should be' : `Unexpected “${c}”`);
  };
  const object = (depth: number): Node => {
    const start = i++;
    const o: [string, Node][] = [];
    const cut = () => {
      if (!lax) bad('This { is never closed', start);
      note('Closed brackets that were left open');
    };
    for (;;) {
      ws();
      const c = src[i];
      if (c === undefined) {
        cut();
        break;
      }
      if (c === '}') {
        i++;
        break;
      }
      if (c === ',' && lax) {
        i++;
        note('Removed extra commas');
        continue;
      }
      let k: string;
      if (quoted(c)) k = string();
      else {
        const re = lax ? BARE : IDENT;
        re.lastIndex = i;
        const m = re.exec(src)?.[0];
        if (!m) return bad(`Expected a key, found “${c}”`);
        i += m.length;
        k = JSON.stringify(m);
        note('Put quotes round keys');
      }
      ws();
      if (src[i] === ':') i++;
      else if (src[i] !== undefined || !lax) bad('Expected a colon after the key');
      ws();
      if (src[i] === undefined && lax) {
        o.push([k, 'null']);
        cut();
        break;
      }
      o.push([k, value(depth + 1)]);
      ws();
      const d = src[i];
      if (d === ',') {
        i++;
        ws();
        if (src[i] === '}') note('Removed trailing commas');
      } else if (d !== '}' && d !== undefined) {
        if (!lax) bad('Expected a comma or }');
        note('Added missing commas');
      }
    }
    return { o };
  };
  const array = (depth: number): Node => {
    const start = i++;
    const a: Node[] = [];
    for (;;) {
      ws();
      const c = src[i];
      if (c === undefined) {
        if (!lax) bad('This [ is never closed', start);
        note('Closed brackets that were left open');
        break;
      }
      if (c === ']') {
        i++;
        break;
      }
      if (c === ',' && lax) {
        i++;
        note('Removed extra commas');
        continue;
      }
      a.push(value(depth + 1));
      ws();
      const d = src[i];
      if (d === ',') {
        i++;
        ws();
        if (src[i] === ']') note('Removed trailing commas');
      } else if (d !== ']' && d !== undefined) {
        if (!lax) bad('Expected a comma or ]');
        note('Added missing commas');
      }
    }
    return { a };
  };

  if (!lax) {
    const node = value(0);
    ws();
    if (i < src.length) bad(`Unexpected “${src[i]}” after the value`);
    return { node, fixes };
  }
  const first = src.search(/[{[]/);
  if (first < 0) throw new Error('No object or list found. Paste text that holds { … } or [ … ].');
  if (src.slice(0, first).trim()) note('Removed text before the JSON');
  i = first;
  const all = [value(0)];
  for (;;) {
    ws();
    while (src[i] === ',') {
      i++;
      ws();
    }
    if (src[i] === '{' || src[i] === '[') all.push(value(0));
    else break;
  }
  if (src.slice(i).trim()) note('Removed text after the JSON');
  if (all.length > 1) note('Put several values in one list');
  return { node: all.length > 1 ? { a: all } : all[0], fixes };
}

const isJson = (s: string) => {
  try {
    JSON.parse(s);
    return true;
  } catch {
    return false;
  }
};

/* ---- Checksums ----------------------------------------------------------- */

const rev = (x: number, w: number) => {
  let r = 0;
  for (let k = 0; k < w; k++) if ((x >>> k) & 1) r += 2 ** (w - 1 - k);
  return r;
};
/** Bit by bit, in the terms of the Rocksoft model: width, polynomial, start value, reflected, final XOR. */
const crc = (b: Uint8Array, w: number, poly: number, init: number, refl: boolean, xor: number): number => {
  let c = init;
  if (refl) {
    const p = rev(poly, w);
    for (const x of b) {
      c ^= x;
      for (let k = 0; k < 8; k++) c = c & 1 ? (c >>> 1) ^ p : c >>> 1;
    }
  } else {
    // ponytail: the unreflected path shifts in 32-bit integers, so it holds up to 24 bits wide; every 32-bit entry here is reflected.
    const top = 1 << (w - 1);
    const mask = (1 << w) - 1;
    for (const x of b) {
      c ^= x << (w - 8);
      for (let k = 0; k < 8; k++) c = (c & top ? (c << 1) ^ poly : c << 1) & mask;
    }
  }
  return (c ^ xor) >>> 0;
};
const CRCS: [name: string, w: number, poly: number, init: number, refl: boolean, xor: number][] = [
  ['CRC-8', 8, 0x07, 0, false, 0],
  ['CRC-8/MAXIM', 8, 0x31, 0, true, 0],
  ['CRC-16/ARC', 16, 0x8005, 0, true, 0],
  ['CRC-16/MODBUS', 16, 0x8005, 0xffff, true, 0],
  ['CRC-16/CCITT-FALSE', 16, 0x1021, 0xffff, false, 0],
  ['CRC-16/XMODEM', 16, 0x1021, 0, false, 0],
  ['CRC-16/KERMIT', 16, 0x1021, 0, true, 0],
  ['CRC-32', 32, 0x04c11db7, 0xffffffff, true, 0xffffffff],
  ['CRC-32C', 32, 0x1edc6f41, 0xffffffff, true, 0xffffffff],
];
const sums = (b: Uint8Array, mod: number, start: number): [number, number] => {
  let lo = start;
  let hi = 0;
  for (const x of b) {
    lo = (lo + x) % mod;
    hi = (hi + lo) % mod;
  }
  return [hi, lo];
};

/* ---- Small helpers ------------------------------------------------------- */

const points = (s: string) => Array.from(s, (c) => `U+${c.codePointAt(0)!.toString(16).toUpperCase().padStart(4, '0')}`).join(' ');
const FORMS = ['NFC', 'NFD', 'NFKC', 'NFKD'];
const PARTITION: Record<string, string> = { aws: 'the standard AWS regions', 'aws-cn': 'the China regions', 'aws-us-gov': 'the AWS GovCloud (US) regions' };

const REPAIR_SAMPLE = `Here is the JSON:
{
  name: 'Asha Rao',  // main contact
  "active": True,
  "tags": ["admin" "billing",],
  "note": “Call after 5”,
  "limit": None,
  "address": {"city": "Pune", "pin": "411001"`;

const JSON5_SAMPLE = `// tsconfig.json
{
  compilerOptions: {
    target: 'ES2022',   /* modern browsers */
    strict: true,
    maxErrors: 0x10,
    ratio: .5,
    offset: +3,
  },
  "include": ["src", "scripts",],
}`;

const specs: Specs = {
  'json-repair': {
    fields: [area('t', 'Broken JSON', REPAIR_SAMPLE, { rows: 10 }), indent()],
    lead: false,
    run: ({ s }) => {
      const src = s.t;
      if (!src.trim()) throw new Error('Paste the JSON to mend.');
      const valid = isJson(src);
      if (valid && !/[{[]/.test(src)) return { rows: [['Repairs', 0]], text: src.trim(), file: 'repaired.json', note: 'This is already valid JSON. Nothing needed mending.', tone: 'success' };
      const { node, fixes } = read(src, true, true);
      const out = print(node, INDENT[s.i] ?? '  ');
      if (!isJson(out)) throw new Error('This could not be mended into valid JSON. Check the brackets and quotes near the start.');
      if (valid) return { rows: [['Repairs', 0]], text: out, file: 'repaired.json', note: 'This is already valid JSON. It has only been set out again.', tone: 'success' };
      const total = [...fixes.values()].reduce((a, b) => a + b, 0);
      return {
        rows: [['Repairs', total], ['Kinds of repair', fixes.size]],
        text: out,
        file: 'repaired.json',
        table: { caption: 'What was mended', head: ['Repair', 'Times'], rows: [...fixes].map(([k, n]): Cell[] => [k, n]) },
        note: 'Read the result before you rely on it. A repair is a best guess at what was meant.',
      };
    },
    about: {
      seo: 'JSON Repair: Fix Broken or Invalid JSON Online',
      intro: 'A JSON repair tool that mends single quotes, unquoted keys, trailing or missing commas, comments and cut-off ends, and lists each fix.',
      notes: [
        'It reads the text with a forgiving parser, never by running it, and writes strict JSON with the indentation you choose.',
        'It mends single and curly quotes, bare keys, missing and trailing commas, comments, Python True, False and None, and values such as undefined, which become null.',
        'JSON cut off part-way is closed, text around the JSON is dropped, and several objects in a row are put in one list.',
        'Where the text stops making sense, such as a bracket closed by the wrong kind, it gives the line and column and changes nothing.',
      ],
      example: "{name: 'Asha', tags: ['a' 'b',]}\n{\"name\": \"Asha\", \"tags\": [\"a\", \"b\"]}",
      faq: [
        ['Can it fix JSON from ChatGPT or another AI model?', 'Usually. It removes the sentence before the JSON and the code fence around it, closes a reply that was cut off and mends the quotes and commas.'],
        ['Does it change my data?', 'Only the syntax. Keys, text and numbers are kept as written, long numbers included. Values JSON cannot hold, such as undefined, become null and are listed.'],
        ['Is my JSON sent anywhere?', 'No. The repair runs in your browser, so the text never leaves your device.'],
      ],
    },
  },

  'json5-to-json-converter': {
    fields: [
      area('t', 'JSON5 or JSONC', JSON5_SAMPLE, { rows: 10 }),
      indent(),
      select('n', 'Infinity and NaN', [['error', 'Report as an error'], ['null', 'Write as null']]),
    ],
    lead: false,
    run: ({ s }) => {
      if (!s.t.trim()) throw new Error('Paste the JSON5 or JSONC to convert.');
      const { node } = read(s.t, false, s.n === 'null');
      const out = print(node, INDENT[s.i] ?? '  ');
      return { rows: [['Characters in', s.t.length], ['Characters out', out.length]], text: out, file: 'data.json' };
    },
    about: {
      seo: 'JSON5 and JSONC to JSON Converter',
      intro: 'A JSON5 and JSONC to JSON converter that strips comments and trailing commas, quotes keys, rewrites hex numbers and reports errors by line.',
      notes: [
        'It accepts comments, trailing commas, single-quoted strings, unquoted keys, hex numbers, a leading plus sign, numbers that start or end with a point, and strings continued over a line with a backslash.',
        'The result is strict JSON with two spaces, four spaces, a tab or no spacing at all.',
        'A real mistake, such as a missing comma, is not guessed at. The message gives its line and column.',
        'JSON has no Infinity or NaN, so choose whether they stop the conversion or become null.',
      ],
      example: "{unquoted: 'yes', hex: 0xFF, list: [1, 2,],}\n{\"unquoted\": \"yes\", \"hex\": 255, \"list\": [1, 2]}",
      faq: [
        ['What is the difference between JSON5 and JSONC?', 'JSONC is JSON with comments, and usually trailing commas, as in tsconfig.json and VS Code settings. JSON5 also allows single quotes, unquoted keys and more number forms. This page reads both.'],
        ['Why does my file fail here but work in my editor?', 'It probably has a real syntax error that the editor forgives. Use the line and column in the message, or try JSON Repair, which guesses at what was meant.'],
        ['Are the comments kept?', 'No. JSON has no comments, so they are removed. Keep the original file if you need them.'],
      ],
    },
  },

  'crc-calculator': {
    fields: [select('m', 'Input', [['t', 'Text (UTF-8)'], ['h', 'Hex bytes']]), area('t', 'Text or hex', '123456789', { rows: 4 })],
    lead: false,
    run: ({ s }) => {
      const b = s.m === 'h' ? fromHex(s.t) : new TextEncoder().encode(s.t);
      const [ah, al] = sums(b, 65521, 1);
      const [fh, fl] = sums(b, 255, 0);
      const row = (name: string, v: number, w: number): Cell[] => [name, `0x${v.toString(16).toUpperCase().padStart(w / 4, '0')}`, String(v)];
      return {
        rows: [['Bytes', b.length]],
        table: {
          head: ['Checksum', 'Hex', 'Decimal'],
          rows: [...CRCS.map(([name, w, ...p]) => row(name, crc(b, w, ...p), w)), row('Adler-32', ah * 65536 + al, 32), row('Fletcher-16', fh * 256 + fl, 16)],
        },
      };
    },
    about: {
      seo: 'CRC Calculator: CRC-8, CRC-16, CRC-32, Adler-32',
      intro: 'A CRC calculator for text or hex bytes that gives CRC-8, the common CRC-16 variants, CRC-32, CRC-32C, Adler-32 and Fletcher-16 in hex and decimal.',
      notes: [
        'Text is turned into UTF-8 bytes first. Hex input may carry 0x, spaces, colons or commas.',
        'Each CRC follows the published parameters for its name: polynomial, start value, bit order and final XOR. All match the standard check values for 123456789.',
        'CRC-16 has many variants that give different answers for the same bytes, so compare with the one your protocol names. Modbus sends its CRC low byte first.',
        'These sums catch accidental damage. They do not protect against tampering, which needs a hash such as SHA-256.',
      ],
      example: '123456789\nCRC-16/MODBUS 0x4B37, CRC-32 0xCBF43926',
      faq: [
        ['Which CRC-16 does Modbus use?', 'CRC-16/MODBUS: polynomial 0x8005 reflected, start value 0xFFFF and no final XOR. On the wire the low byte is sent first, so 0x4B37 travels as 37 4B.'],
        ['Why does my CRC not match?', 'Most often the variant differs, or the input does. Check whether the other side counts a line ending, and whether your bytes are text or hex.'],
        ['What is the check value of a CRC?', 'It is the CRC of the nine ASCII characters 123456789. Catalogues list it for each variant so that an implementation can be tested.'],
      ],
    },
  },

  'objectid-decoder': {
    fields: [
      select('m', 'Direction', [['d', 'ObjectId to date'], ['g', 'Date to ObjectId']]),
      text('id', 'ObjectId', '507f1f77bcf86cd799439011', { when: (r) => r.m !== 'g' }),
      text('d', 'Date and time (UTC)', '2026-01-01T00:00:00Z', { when: (r) => r.m === 'g', hint: 'Such as 2026-01-01 or 2026-01-01T09:30:00+05:30' }),
    ],
    run: ({ s }) => {
      const stamp = (sec: number) => `${new Date(sec * 1000).toISOString().slice(0, 19).replace('T', ' ')} UTC`;
      if (s.m === 'g') {
        const t = s.d.trim().toUpperCase().replace(' ', 'T');
        const m = /^\d{4}-\d{2}-\d{2}(T\d{2}:\d{2}(:\d{2}(\.\d+)?)?)?(Z|[+-]\d{2}:\d{2})?$/.exec(t);
        const ms = m ? Date.parse(m[1] && !m[4] ? `${t}Z` : t) : NaN;
        if (!Number.isFinite(ms)) throw new Error('Enter a date such as 2026-01-01 or 2026-01-01T09:30:00Z.');
        const sec = Math.floor(ms / 1000);
        if (sec < 0 || sec > 0xffffffff) throw new Error('An ObjectId holds dates from 1970 to 2106. Enter a date in that range.');
        const id = sec.toString(16).padStart(8, '0') + '0'.repeat(16);
        return { rows: [['Smallest ObjectId', id], ['Moment', stamp(sec)], ['Unix seconds', String(sec)]], text: `{ _id: { $gte: ObjectId("${id}") } }`, textLabel: 'Range query' };
      }
      const id = s.id.trim().replace(/^ObjectId\(\s*["']?|["']?\s*\)$/g, '');
      if (!/^[0-9a-f]*$/i.test(id)) throw new Error('An ObjectId holds only the digits 0–9 and the letters a–f. Remove the other characters.');
      if (id.length !== 24) throw new Error(`An ObjectId has 24 hex digits. This one has ${id.length}.`);
      const sec = parseInt(id.slice(0, 8), 16);
      return {
        rows: [
          ['Created', stamp(sec)],
          ['ISO 8601', new Date(sec * 1000).toISOString()],
          ['Unix seconds', String(sec)],
          ['Random bytes', id.slice(8, 18).toLowerCase()],
          ['Counter', `${parseInt(id.slice(18), 16)} (0x${id.slice(18).toLowerCase()})`],
        ],
      };
    },
    about: {
      seo: 'MongoDB ObjectId Decoder and Timestamp Converter',
      intro: 'A MongoDB ObjectId decoder that shows the creation time, random bytes and counter inside an id, and builds an ObjectId from any date for queries.',
      notes: [
        'An ObjectId is 12 bytes: four of Unix time in seconds, five random bytes chosen once by the process, and a three-byte counter.',
        'The other direction writes the seconds of your date followed by sixteen zeros. That is the smallest id of that second, so $gte finds everything created from then on.',
        'A date without a time zone is read as UTC. The time is the clock of the machine that made the id, to the second.',
        'Ids made before MongoDB 3.4 hold a machine id and a process id where the random bytes now sit.',
      ],
      example: '507f1f77bcf86cd799439011\n2012-10-17 21:13:27 UTC',
      faq: [
        ['How do I find documents created after a date?', 'Choose Date to ObjectId, enter the date and copy the range query. It compares _id, which is always indexed, so no separate date field is needed.'],
        ['Is the time in an ObjectId reliable?', 'It is the clock of the client or server that created the id. It is right to the second where that clock was right, and a client can supply any id it likes.'],
        ['Can I tell which server made an id?', 'No. Since MongoDB 3.4 the five middle bytes are random and stay the same only while one process runs.'],
      ],
    },
  },

  'endianness-converter': {
    fields: [
      text('h', 'Hex value', '0x12345678'),
      select('w', 'Swap', [['all', 'The whole value'], ['2', 'Each 16-bit word'], ['4', 'Each 32-bit word'], ['8', 'Each 64-bit word']]),
    ],
    run: ({ s }) => {
      const h = s.h.replace(/0x|[\s_:,-]/gi, '').toLowerCase();
      if (!h) throw new Error('Enter some hex digits, such as 12345678.');
      if (!/^[0-9a-f]+$/.test(h)) throw new Error('That is not hexadecimal. Use only 0–9 and a–f.');
      if (h.length % 2) throw new Error(`There are ${h.length} hex digits, which is an odd number. Add a leading 0 to make whole bytes.`);
      const bytes = h.match(/../g)!;
      const size = s.w === 'all' ? bytes.length : Number(s.w);
      if (bytes.length % size) throw new Error(`There are ${bytes.length} bytes, which is not a whole number of ${size * 8}-bit words. Add or remove bytes.`);
      const out: string[] = [];
      for (let k = 0; k < bytes.length; k += size) out.push(...bytes.slice(k, k + size).reverse());
      const rows: [string, Cell][] = [['Swapped', out.join('')], ['Swapped, spaced', out.join(' ')], ['Bytes', bytes.length]];
      if (bytes.length <= 8) rows.push(['Original as a number', BigInt(`0x${h}`).toString()], ['Swapped as a number', BigInt(`0x${out.join('')}`).toString()]);
      return { rows };
    },
    about: {
      seo: 'Endianness Converter: Swap Hex Byte Order',
      intro: 'An endianness converter that reverses the byte order of a hex value, whole or per 16, 32 or 64-bit word, and shows both orders as numbers.',
      notes: [
        'Big-endian stores the most significant byte first and little-endian stores it last. Swapping turns one into the other.',
        'The value may carry 0x, spaces, colons or underscores. Bytes are moved whole, so the two digits of a byte keep their order.',
        'Swapping per word reverses each group of 2, 4 or 8 bytes and leaves the groups where they are, which suits a dump of many values.',
        'For up to 8 bytes both orders are also shown as unsigned decimal numbers. Signed values and bit order within a byte are left out.',
      ],
      example: '0x12345678\n78563412',
      faq: [
        ['Which byte order does my computer use?', 'x86 and almost all ARM systems are little-endian. Network protocols are big-endian, which is why it is also called network byte order.'],
        ['Why is my value wrong after reading a file?', 'The file was probably written in the other byte order. If 0x12345678 reads as 0x78563412, swap the bytes when you read it.'],
        ['Does it reverse the bits as well?', 'No. Only whole bytes change places. The bits inside each byte stay as they are.'],
      ],
    },
  },

  'unicode-normalizer': {
    fields: [area('t', 'Text', 'Cafe\u0301 \ufb01ance\u0301 \u212b \u2460 \uff48\uff49', { rows: 4 }), select('f', 'Form', FORMS)],
    lead: false,
    run: ({ s }) => {
      const src = s.t;
      if (!src) throw new Error('Enter some text to normalise.');
      const form = FORMS.includes(s.f) ? s.f : 'NFC';
      const enc = new TextEncoder();
      // ponytail: a cluster is one character plus its combining marks; Hangul jamo that only join across clusters appear in the result but not in the table.
      const changes = new Map<string, string>();
      for (const c of src.match(/\P{M}\p{M}*|\p{M}+/gu) ?? []) {
        const n = c.normalize(form);
        if (n !== c && changes.size < 200) changes.set(c, n);
      }
      return {
        rows: FORMS.map((f) => {
          const n = src.normalize(f);
          return [f, `${Array.from(n).length} code points, ${enc.encode(n).length} bytes${n === src ? ', the text is already in this form' : ''}`];
        }),
        text: src.normalize(form),
        table: changes.size ? { caption: 'Characters that change', head: ['Before', 'Code points', 'After', 'Code points'], rows: [...changes].map(([a, b]): Cell[] => [a, points(a), b, points(b)]) } : undefined,
        note: changes.size ? undefined : 'Nothing changes: the text is already in this form.',
      };
    },
    about: {
      seo: 'Unicode Normalizer: NFC, NFD, NFKC and NFKD',
      intro: 'A Unicode normalizer that puts text into NFC, NFD, NFKC or NFKD, counts code points and UTF-8 bytes for each, and lists the characters that change.',
      notes: [
        'The same letter can be stored in more than one way: é is one code point, or e followed by a combining accent. Normalising picks one way.',
        'NFC joins letters and accents and NFD splits them. NFKC and NFKD also replace look-alikes such as ligatures, circled digits and full-width letters with plain ones.',
        'The table shows each character that changes with its code points before and after, for the form you choose.',
        'It uses the Unicode tables built into your browser, so the newest characters depend on how recent the browser is.',
      ],
      example: 'e + U+0301\né (U+00E9) in NFC',
      faq: [
        ['Which form should I use?', 'NFC for storing and sending text: it is what the web expects. Use NFKC when comparing names or search terms, since it also folds look-alike characters.'],
        ['Why are two strings that look the same not equal?', 'One probably holds a joined letter and the other a letter plus a combining mark. Put both into NFC before comparing them.'],
        ['Does normalising lose information?', 'NFC and NFD do not: one can be turned into the other. NFKC and NFKD do, because a ligature or a circled digit becomes ordinary characters.'],
      ],
    },
  },

  'arn-parser': {
    fields: [text('a', 'ARN', 'arn:aws:lambda:eu-west-1:123456789012:function:resize-images:prod')],
    lead: 'Service',
    run: ({ s }) => {
      const p = s.a.trim().split(':');
      if (p.length < 6 || p[0] !== 'arn') throw new Error('An ARN has six parts joined by colons and starts with arn, as in arn:aws:s3:::my-bucket. Check the text.');
      const [, partition, service, region, account] = p;
      const resource = p.slice(5).join(':');
      if (!partition || !service || !resource) throw new Error('The partition, service or resource is empty. An ARN looks like arn:aws:iam::123456789012:role/Admin.');
      const cut = resource.search(/[/:]/);
      const bucket = service === 's3' && !account;
      const rows: [string, Cell][] = [
        ['Partition', PARTITION[partition] ? `${partition}: ${PARTITION[partition]}` : partition],
        ['Service', service],
        ['Region', region || 'None: the resource is global or has no region in its ARN'],
        ['Account ID', account || 'None: the name is unique without it'],
      ];
      if (bucket) rows.push(['Bucket', cut < 0 ? resource : resource.slice(0, cut)], ['Object key', cut < 0 ? 'None: the ARN names the bucket itself' : resource.slice(cut + 1)]);
      else rows.push(['Resource type', cut < 0 ? 'None: the ARN gives only an id' : resource.slice(0, cut)], ['Resource ID', cut < 0 ? resource : resource.slice(cut + 1)]);
      rows.push(['Resource', resource]);
      return { rows, note: resource.includes('*') || resource.includes('?') ? 'The resource holds a wildcard, so this ARN is a pattern for a policy and can match many resources.' : undefined };
    },
    about: {
      seo: 'AWS ARN Parser: Split an Amazon Resource Name',
      intro: 'An AWS ARN parser that splits an Amazon Resource Name into partition, service, region, account ID, resource type and resource ID.',
      notes: [
        'An ARN is arn, partition, service, region, account ID and resource, joined by colons. Everything after the fifth colon is the resource.',
        'The resource is split at its first slash or colon into a type and an id, so role/Admin and function:resize both work, and paths stay whole.',
        'S3 ARNs leave the region and account empty, so the bucket and the object key are shown in place of a type and an id.',
        'It reads the text only. It does not check that the resource exists or that the service uses that format.',
      ],
      example: 'arn:aws:iam::123456789012:role/Admin\nService iam, account 123456789012, type role, id Admin',
      faq: [
        ['Why are the region and account empty in an S3 ARN?', 'Bucket names are unique across a whole partition, so neither is needed. IAM ARNs leave the region empty for the same reason: IAM is global.'],
        ['What is the partition?', 'A group of regions kept apart from the others. aws is the standard one, aws-cn covers the China regions and aws-us-gov covers GovCloud in the United States.'],
        ['What does a star in an ARN mean?', 'It is a wildcard in a policy. arn:aws:s3:::my-bucket/* matches every object in the bucket, though not the bucket itself.'],
      ],
    },
  },
};

export default specs;
