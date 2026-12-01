/**
 * Splits a command line into words the way a shell would, for the cURL
 * converter and the shell mode of the string unescaper. Nothing is executed
 * or expanded: `$VAR` stays as text and the word is flagged.
 */

export type Shell = 'bash' | 'cmd';

export interface Word {
  value: string;
  /** Any part of the word was quoted or escaped, so `|` here is data, not a pipe. */
  quoted: boolean;
  /** Contains `$NAME`, `${…}`, `$(…)` or a backtick that a real shell would expand. */
  expands: boolean;
}

/** "Copy as cURL (cmd)" marks itself with `^"` quoting or `^` line endings. */
export const detectShell = (input: string): Shell => (/\^"|\^[ \t]*\r?\n/.test(input) ? 'cmd' : 'bash');

const ANSI_C = new Map([
  ['a', '\x07'],
  ['b', '\b'],
  ['e', '\x1b'],
  ['E', '\x1b'],
  ['f', '\f'],
  ['n', '\n'],
  ['r', '\r'],
  ['t', '\t'],
  ['v', '\v'],
  ['\\', '\\'],
  ["'", "'"],
  ['"', '"'],
  ['?', '?'],
]);

const match = (re: RegExp, s: string, at: number) => {
  re.lastIndex = at;
  return re.exec(s);
};
const HEX_BYTE = /x([0-9a-fA-F]{1,2})/y;
const OCT_BYTE = /[0-7]{1,3}/y;
const UNI_4 = /u([0-9a-fA-F]{1,4})/y;
const UNI_8 = /U([0-9a-fA-F]{1,8})/y;
const CONTINUATION = /\\[ \t]*\r?\n/y;
const EXPANSION = /\$[A-Za-z_{(]/y;

/** POSIX shell words with bash's `$'…'` quoting. Throws on an unclosed quote. */
export function tokenizeBash(input: string): Word[] {
  const words: Word[] = [];
  const n = input.length;
  let cur = '';
  let open = false;
  let quoted = false;
  let expands = false;
  let i = 0;

  const push = () => {
    if (open) words.push({ value: cur, quoted, expands });
    cur = '';
    open = quoted = expands = false;
  };

  while (i < n) {
    const c = input[i];
    if (c === ' ' || c === '\t' || c === '\n' || c === '\r') {
      push();
      i++;
    } else if (c === '\\') {
      // A backslash before the line end joins the lines. Trailing blanks after
      // it are a paste accident a real shell would choke on; forgive them.
      const cont = match(CONTINUATION, input, i);
      if (cont) i += cont[0].length;
      else if (i + 1 < n) {
        cur += input[i + 1];
        open = quoted = true;
        i += 2;
      } else i++;
    } else if (c === "'") {
      const end = input.indexOf("'", i + 1);
      if (end < 0) throw new Error('A single quote is opened but never closed.');
      cur += input.slice(i + 1, end);
      open = quoted = true;
      i = end + 1;
    } else if (c === '"') {
      open = quoted = true;
      i++;
      for (;;) {
        if (i >= n) throw new Error('A double quote is opened but never closed.');
        const d = input[i];
        if (d === '"') {
          i++;
          break;
        }
        if (d === '\\' && i + 1 < n) {
          const e = input[i + 1];
          if (e === '\n') i += 2;
          else if (e === '\r' && input[i + 2] === '\n') i += 3;
          else if (e === '$' || e === '`' || e === '"' || e === '\\') {
            cur += e;
            i += 2;
          } else {
            // Any other backslash is kept, as the shell keeps it.
            cur += d;
            i++;
          }
          continue;
        }
        if (d === '`' || match(EXPANSION, input, i)) expands = true;
        cur += d;
        i++;
      }
    } else if (c === '$' && input[i + 1] === "'") {
      open = quoted = true;
      i += 2;
      // \xHH and \NNN are bytes; runs of them are decoded together as UTF-8.
      let bytes: number[] = [];
      const flush = () => {
        if (bytes.length) cur += new TextDecoder().decode(new Uint8Array(bytes));
        bytes = [];
      };
      for (;;) {
        if (i >= n) throw new Error("A $'…' quote is opened but never closed.");
        const d = input[i];
        if (d === "'") {
          i++;
          break;
        }
        if (d !== '\\' || i + 1 >= n) {
          flush();
          cur += d;
          i++;
          continue;
        }
        const e = input[i + 1];
        const byte = match(HEX_BYTE, input, i + 1);
        const octal = byte ? null : match(OCT_BYTE, input, i + 1);
        if (byte || octal) {
          bytes.push(byte ? parseInt(byte[1], 16) : parseInt(octal![0], 8) & 0xff);
          i += 1 + (byte ?? octal!)[0].length;
          continue;
        }
        flush();
        const uni = match(UNI_4, input, i + 1) ?? match(UNI_8, input, i + 1);
        if (uni) {
          const cp = parseInt(uni[1], 16);
          cur += cp > 0x10ffff ? '\ufffd' : String.fromCodePoint(cp);
          i += 1 + uni[0].length;
        } else if (e === 'c' && i + 2 < n) {
          cur += String.fromCharCode(input.charCodeAt(i + 2) & 0x1f);
          i += 3;
        } else if (ANSI_C.has(e)) {
          cur += ANSI_C.get(e);
          i += 2;
        } else {
          cur += d;
          i++;
        }
      }
      flush();
    } else if (c === '#' && !open) {
      const eol = input.indexOf('\n', i);
      i = eol < 0 ? n : eol;
    } else {
      if (c === '`' || match(EXPANSION, input, i)) expands = true;
      cur += c;
      open = true;
      i++;
    }
  }
  push();
  return words;
}

/**
 * Windows: cmd.exe first strips `^` escapes (outside its own double quotes),
 * then the C runtime splits the line into arguments with its backslash-quote
 * rules. Chrome's "Copy as cURL (cmd)" is written for exactly that pair.
 */
export function tokenizeCmd(input: string): Word[] {
  const n = input.length;
  let line = '';
  let inQuote = false;
  let i = 0;
  const skipNewline = () => {
    if (input[i] === '\r' && input[i + 1] === '\n') i++;
    if (input[i] !== '\n') return false;
    i++;
    return true;
  };
  while (i < n) {
    const c = input[i];
    if (c === '^' && !inQuote) {
      i++;
      // `^` at a line end joins the lines; the character after it is literal,
      // which is how `^` + two newlines carries a real newline.
      if (skipNewline() && input[i] === '\r' && input[i + 1] === '\n') i++;
      if (i < n) line += input[i++];
    } else {
      if (c === '"') inQuote = !inQuote;
      line += c;
      i++;
    }
  }

  const words: Word[] = [];
  let cur = '';
  let open = false;
  let quoted = false;
  inQuote = false;
  const push = () => {
    if (open) words.push({ value: cur, quoted, expands: false });
    cur = '';
    open = quoted = false;
  };
  i = 0;
  while (i < line.length) {
    const c = line[i];
    if (c === '\\') {
      let k = 0;
      while (line[i] === '\\') {
        k++;
        i++;
      }
      open = true;
      if (line[i] === '"') {
        // 2n backslashes + quote: n backslashes, the quote is syntax.
        // 2n+1: n backslashes and a literal quote.
        cur += '\\'.repeat(k >> 1);
        if (k % 2) {
          cur += '"';
          i++;
        }
      } else cur += '\\'.repeat(k);
    } else if (c === '"') {
      inQuote = !inQuote;
      open = quoted = true;
      i++;
    } else if (!inQuote && (c === ' ' || c === '\t' || c === '\n' || c === '\r')) {
      push();
      i++;
    } else {
      cur += c;
      open = true;
      i++;
    }
  }
  if (inQuote) throw new Error('A double quote is opened but never closed.');
  push();
  return words;
}
