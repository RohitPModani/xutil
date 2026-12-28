import { deflateSync, gunzipSync, gzipSync, inflateSync, unzlibSync, zlibSync } from 'fflate';
import { area, check, fix, linesOf, num, select, text, unit, type Cell, type FieldDef, type Specs } from './engine';

const enc = new TextEncoder();
const utf8 = (b: Uint8Array) => {
  try {
    return new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(b);
  } catch {
    throw new Error('The decoded bytes are not text. This input may hold a file, or be in another encoding.');
  }
};
export const hex = (b: Uint8Array) => Array.from(b, (x) => x.toString(16).padStart(2, '0')).join('');
export const fromHex = (s: string) => {
  const t = s.replace(/0x|[\s:,-]/gi, '');
  if (!/^([0-9a-f]{2})*$/i.test(t)) throw new Error('That is not hexadecimal. Use pairs of 0–9 and a–f.');
  return Uint8Array.from(t.match(/../g) ?? [], (x) => parseInt(x, 16));
};
export const b64 = (b: Uint8Array) => {
  let s = '';
  for (let i = 0; i < b.length; i += 0x8000) s += String.fromCharCode(...b.subarray(i, i + 0x8000));
  return btoa(s);
};
export const fromB64 = (s: string) => {
  try {
    return Uint8Array.from(atob(s.replace(/\s/g, '').replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));
  } catch {
    throw new Error('That is not valid Base64. Check that it was copied completely.');
  }
};
const cap = (s: string, max: number) => {
  if (s.length > max) throw new Error(`That input is too long. Use at most ${max.toLocaleString('en-US')} characters.`);
  return s;
};
const mode = (a: string, b: string) => select('m', 'Direction', [['e', a], ['d', b]]);
const flip = mode('Encode', 'Decode');
const cipher = mode('Encrypt', 'Decrypt');
/** The example for whichever direction is chosen would need two samples, so decoding shares the box. */
const input = (sample: string, rows = 5): FieldDef => area('t', 'Text', sample, { rows });
const mod = (a: number, n: number) => ((a % n) + n) % n;
const shiftLetters = (t: string, f: (index: number, i: number) => number) => {
  let i = 0;
  return t.replace(/[a-z]/gi, (c) => {
    const base = c <= 'Z' ? 65 : 97;
    return String.fromCharCode(base + mod(f(c.charCodeAt(0) - base, i++), 26));
  });
};

/** Big-integer base conversion that keeps leading zero bytes. */
const BASE62 = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz';
export function toBase(b: Uint8Array, alphabet: string): string {
  const n = alphabet.length;
  const d: number[] = [];
  for (const byte of b) {
    let c = byte;
    for (let i = 0; i < d.length; i++) {
      c += d[i] * 256;
      d[i] = c % n;
      c = Math.floor(c / n);
    }
    for (; c; c = Math.floor(c / n)) d.push(c % n);
  }
  const zeros = b.every((x) => x === 0) ? b.length : b.findIndex((x) => x !== 0);
  return alphabet[0].repeat(zeros) + d.reverse().map((x) => alphabet[x]).join('');
}
export function fromBase(s: string, alphabet: string): Uint8Array {
  const n = alphabet.length;
  const d: number[] = [];
  for (const ch of s) {
    let c = alphabet.indexOf(ch);
    if (c < 0) throw new Error(`“${ch}” is not a character of this encoding.`);
    for (let i = 0; i < d.length; i++) {
      c += d[i] * n;
      d[i] = c & 255;
      c >>= 8;
    }
    for (; c; c >>= 8) d.push(c & 255);
  }
  const zeros = /^0*/.exec(s)![0].length;
  return Uint8Array.from([...Array<number>(zeros).fill(0), ...d.reverse()]);
}

const Z85 = '0123456789abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ.-:+=^!/*?&<>()[]{}@%$#';
const A85 = Array.from({ length: 85 }, (_, i) => String.fromCharCode(33 + i)).join('');
function to85(b: Uint8Array, alphabet: string): string {
  let s = '';
  for (let i = 0; i < b.length; i += 4) {
    const k = Math.min(4, b.length - i);
    let v = 0;
    for (let j = 0; j < 4; j++) v = v * 256 + (b[i + j] ?? 0);
    if (v === 0 && k === 4 && alphabet === A85) {
      s += 'z';
      continue;
    }
    let g = '';
    for (let j = 0; j < 5; j++) {
      g = alphabet[v % 85] + g;
      v = Math.floor(v / 85);
    }
    s += g.slice(0, k + 1);
  }
  return s;
}
function from85(source: string, alphabet: string): Uint8Array {
  let s = source.trim();
  if (alphabet === A85) s = s.replace(/^<~/, '').replace(/~>$/, '');
  s = s.replace(/\s/g, '');
  if (alphabet === A85) s = s.replace(/z/g, '!!!!!');
  const out: number[] = [];
  for (let i = 0; i < s.length; i += 5) {
    const g = s.slice(i, i + 5);
    if (g.length === 1) throw new Error('One character is left over at the end. The input seems to be cut off.');
    let v = 0;
    for (let j = 0; j < 5; j++) {
      const c = j < g.length ? alphabet.indexOf(g[j]) : 84;
      if (c < 0) throw new Error(`“${g[j]}” is not a character of this alphabet. Try the other variant.`);
      v = v * 85 + c;
    }
    if (v > 0xffffffff) throw new Error(`The group “${g}” is out of range. Try the other variant.`);
    out.push(...[v / 2 ** 24, v / 65536, v / 256, v].map((x) => Math.floor(x) & 255).slice(0, g.length - 1));
  }
  return Uint8Array.from(out);
}

/* Punycode, RFC 3492. */
const adapt = (delta: number, points: number, first: boolean) => {
  let [d, k] = [first ? Math.floor(delta / 700) : delta >> 1, 0];
  d += Math.floor(d / points);
  for (; d > 455; k += 36) d = Math.floor(d / 35);
  return k + Math.floor((36 * d) / (d + 38));
};
const digit = (d: number) => String.fromCharCode(d < 26 ? 97 + d : 22 + d);
export function punyEncode(s: string): string {
  const cps = [...s].map((c) => c.codePointAt(0)!);
  const basic = cps.filter((c) => c < 128);
  let out = String.fromCharCode(...basic) + (basic.length ? '-' : '');
  let [n, delta, bias, h] = [128, 0, 72, basic.length];
  while (h < cps.length) {
    const m = Math.min(...cps.filter((c) => c >= n));
    delta += (m - n) * (h + 1);
    n = m;
    for (const c of cps) {
      if (c < n) delta++;
      if (c === n) {
        let q = delta;
        for (let k = 36; ; k += 36) {
          const t = k <= bias ? 1 : k >= bias + 26 ? 26 : k - bias;
          if (q < t) break;
          out += digit(t + ((q - t) % (36 - t)));
          q = Math.floor((q - t) / (36 - t));
        }
        out += digit(q);
        bias = adapt(delta, h + 1, h === basic.length);
        delta = 0;
        h++;
      }
    }
    delta++;
    n++;
  }
  return out;
}
export function punyDecode(s: string): string {
  const bad = () => new Error(`“${s.slice(0, 40)}” is not valid Punycode.`);
  const cut = s.lastIndexOf('-');
  const out = [...s.slice(0, Math.max(0, cut))].map((c) => c.charCodeAt(0));
  if (out.some((c) => c > 127)) throw bad();
  let [n, i, bias] = [128, 0, 72];
  for (let p = cut + 1; p < s.length; ) {
    const old = i;
    for (let w = 1, k = 36; ; k += 36) {
      if (p >= s.length) throw bad();
      const c = s.charCodeAt(p++);
      const d = c >= 48 && c <= 57 ? c - 22 : c >= 65 && c <= 90 ? c - 65 : c >= 97 && c <= 122 ? c - 97 : 99;
      if (d >= 36) throw bad();
      i += d * w;
      const t = k <= bias ? 1 : k >= bias + 26 ? 26 : k - bias;
      if (d < t) break;
      w *= 36 - t;
      if (i > 2 ** 40) throw bad();
    }
    bias = adapt(i - old, out.length + 1, old === 0);
    n += Math.floor(i / (out.length + 1));
    i %= out.length + 1;
    if (n > 0x10ffff) throw bad();
    out.splice(i++, 0, n);
  }
  return String.fromCodePoint(...out);
}

const BRAILLE = Object.fromEntries(Object.entries({ a: '1', b: '12', c: '14', d: '145', e: '15', f: '124', g: '1245', h: '125', i: '24', j: '245', k: '13', l: '123', m: '134', n: '1345', o: '135', p: '1234', q: '12345', r: '1235', s: '234', t: '2345', u: '136', v: '1236', w: '2456', x: '1346', y: '13456', z: '1356', ',': '2', ';': '23', ':': '25', '.': '256', '!': '235', '?': '236', "'": '3', '-': '36', '/': '34', '(': '2356', ')': '2356' }).map(([c, d]) => [c, String.fromCodePoint(0x2800 + [...d].reduce((a, x) => a + 2 ** (Number(x) - 1), 0))]));
const [CAPITAL, NUMBER] = ['⠠', '⠼'];

const BITS: Record<string, bigint> = { 8: 8n, 16: 16n, 32: 32n, 64: 64n };
const parseInteger = (s: string): bigint => {
  const t = s.trim().replace(/[\s_]/g, '').replace('−', '-');
  if (!/^-?(0x[0-9a-f]+|0b[01]+|0o[0-7]+|\d+)$/i.test(t) || t.length > 80) throw new Error(`“${s.trim().slice(0, 30)}” is not a whole number. Write 42, 0x2A or 0b101010.`);
  return t.startsWith('-') ? -BigInt(t.slice(1)) : BigInt(t);
};
const groups = (s: string, n: number) => s.replace(new RegExp(`(?=(?:.{${n}})+$)(?!^)`, 'g'), ' ');
const bin = (v: bigint, bits: bigint): Cell => {
  const b = BigInt.asUintN(Number(bits), v).toString(2).padStart(Number(bits), '0');
  return { show: groups(b, 4), copy: b };
};

const specs: Specs = {
  'rot13-rot47-cipher': {
    fields: [select('m', 'Cipher', [['13', 'ROT13 (letters)'], ['47', 'ROT47 (letters, digits, signs)'], ['5', 'ROT5 (digits)'], ['18', 'ROT18 (letters and digits)']]), input('Hello, World! 2027')],
    run: ({ s }) => {
      let t = s.t;
      if (s.m === '47') t = t.replace(/[!-~]/g, (c) => String.fromCharCode(33 + ((c.charCodeAt(0) - 33 + 47) % 94)));
      if (s.m === '13' || s.m === '18') t = shiftLetters(t, (x) => x + 13);
      if (s.m === '5' || s.m === '18') t = t.replace(/\d/g, (c) => String((Number(c) + 5) % 10));
      return { text: t };
    },
    about: {
      seo: 'ROT13 and ROT47 Encoder and Decoder',
      intro: 'A ROT13 and ROT47 tool that encodes and decodes in the same step, with ROT5 for digits and ROT18 for both, for spoilers, puzzles and old forums.',
      notes: ['ROT13 moves each letter by 13 places. Since the alphabet has 26, doing it twice gives the text back.', 'ROT47 covers all 94 printable ASCII characters, so digits and signs change too.', 'It hides text from a glance and offers no security at all.'],
      example: 'Hello, World!\nUryyb, Jbeyq!',
      faq: [['How do I decode ROT13?', 'Paste the text and use ROT13 again. Encoding and decoding are the same.'], ['What is it used for?', 'Hiding spoilers, punchlines and puzzle answers, and as a first exercise in cryptography.'], ['Can I use another shift?', 'Yes, with the Caesar cipher tool.']],
    },
  },
  'vigenere-cipher': {
    fields: [cipher, input('ATTACKATDAWN'), text('k', 'Key', 'LEMON', { hint: 'Letters only.' }), select('v', 'Variant', [['v', 'Vigenère'], ['b', 'Beaufort'], ['a', 'Autokey']])],
    run: ({ s }) => {
      const key = s.k.toUpperCase().replace(/[^A-Z]/g, '');
      if (!key) throw new Error('Enter a key with at least one letter from A to Z.');
      const k = [...key].map((c) => c.charCodeAt(0) - 65);
      const d = s.m === 'd';
      if (s.v === 'b') return { text: shiftLetters(s.t, (x, i) => k[i % k.length] - x) };
      if (s.v === 'a') {
        const stream = [...k];
        return { text: shiftLetters(s.t, (x, i) => {
          const y = d ? mod(x - stream[i], 26) : x + stream[i];
          stream.push(d ? y : x);
          return y;
        }) };
      }
      return { text: shiftLetters(s.t, (x, i) => x + (d ? -1 : 1) * k[i % k.length]) };
    },
    about: {
      seo: 'Vigenère Cipher: Encrypt and Decrypt',
      intro: 'A Vigenère cipher tool that encrypts and decrypts with a keyword, and also handles the Beaufort and autokey variants of the classic cipher.',
      notes: ['Each letter is shifted by the matching letter of the key, which is repeated: A shifts by 0, B by 1 and so on.', 'Spaces, digits and signs stay as they are and do not use up the key.', 'Beaufort encrypts and decrypts in the same way. Autokey continues the key with the message itself.'],
      example: 'ATTACKATDAWN with key LEMON\nLXFOPVEFRNHR',
      faq: [['Is the Vigenère cipher safe?', 'No. It was broken in the 19th century by finding the length of the key from repeated patterns.'], ['Who invented it?', 'Giovan Battista Bellaso in 1553. It was later credited to Blaise de Vigenère by mistake.'], ['What if the key is as long as the message?', 'With a random key that is used only once it becomes a one-time pad, which cannot be broken.']],
    },
  },
  'atbash-cipher': {
    fields: [input('Attack at dawn')],
    run: ({ s }) => ({ text: shiftLetters(s.t, (x) => 25 - x), rows: [['In groups of five', shiftLetters(s.t, (x) => 25 - x).replace(/[^a-z\d]/gi, '').toUpperCase().slice(0, 2000).replace(/.{5}(?=.)/g, '$& ') || 'No letters']] }),
    about: {
      seo: 'Atbash Cipher Encoder and Decoder',
      intro: 'An Atbash cipher tool that swaps A with Z, B with Y and so on, to encode and decode the ancient Hebrew cipher in one step.',
      notes: ['The alphabet is mirrored, so encoding and decoding are the same.', 'Digits, signs and letters with accents are not changed.', 'The name comes from the Hebrew letters aleph, tav, beth and shin, the first two pairs.'],
      example: 'Attack at dawn\nZggzxp zg wzdm',
      faq: [['Where was Atbash used?', 'In the Book of Jeremiah, where Sheshach stands for Babel, and later in puzzles and novels.'], ['Is it a Caesar cipher?', 'No. Caesar shifts letters, Atbash mirrors them. Both are special cases of the affine cipher.'], ['How secure is it?', 'Not at all. There is no key, so anyone who knows the method can read it.']],
    },
  },
  'affine-cipher': {
    fields: [cipher, input('AFFINE CIPHER'), num('a', 'a (multiplier)', 5, { int: true, min: 1, max: 1000 }), num('b', 'b (shift)', 8, { int: true, min: 0, max: 1000 })],
    run: ({ n, s }) => {
      const inv = Array.from({ length: 26 }, (_, i) => i).find((i) => (n.a * i) % 26 === 1);
      if (inv === undefined) throw new Error('a must have no factor in common with 26. Use 1, 3, 5, 7, 9, 11, 15, 17, 19, 21, 23 or 25.');
      return { rows: [['Encrypt', `E(x) = (${n.a}x + ${n.b}) mod 26`], ['Decrypt', `D(y) = ${inv}(y − ${n.b}) mod 26`]], text: shiftLetters(s.t, (x) => (s.m === 'e' ? n.a * x + n.b : inv * (x - n.b))) };
    },
    about: {
      seo: 'Affine Cipher Calculator with Formula',
      intro: 'An affine cipher tool that encrypts and decrypts letters with E(x) = ax + b mod 26, checks the key and shows the inverse for decryption.',
      notes: ['Letters count from A = 0 to Z = 25.', 'a must be coprime to 26, or two letters would become the same and could not be told apart.', 'With a = 1 it is a Caesar cipher, and with a = 25 and b = 25 it is Atbash.'],
      example: 'AFFINE CIPHER, a = 5, b = 8\nIHHWVC SWFRCP',
      faq: [['How many keys are there?', '12 values of a times 26 of b, 312 in total, so it can be broken by trying them all.'], ['How is the inverse of a found?', 'It is the number that gives 1 when multiplied by a, modulo 26. For 5 it is 21, because 105 = 4 × 26 + 1.'], ['How do I break one without the key?', 'Match the two most frequent letters with E and T, and solve the two equations.']],
    },
  },
  'rail-fence-cipher': {
    fields: [cipher, input('WEAREDISCOVEREDFLEEATONCE'), num('r', 'Rails', 3, { min: 2, max: 1000, int: true }), num('o', 'Offset', 0, { min: 0, max: 10000, int: true })],
    run: ({ n, s }) => {
      const c = [...cap(s.t, 200_000)];
      const p = 2 * (n.r - 1);
      const rail = c.map((_, i) => {
        const x = (i + n.o) % p;
        return x < n.r ? x : p - x;
      });
      const order = c.map((_, i) => i).sort((x, y) => rail[x] - rail[y] || x - y);
      const out = Array<string>(c.length);
      order.forEach((from, to) => {
        if (s.m === 'e') out[to] = c[from];
        else out[from] = c[to];
      });
      const plain = s.m === 'e' ? c : out;
      const show = plain.length <= 60 && n.r <= 12 ? Array.from({ length: n.r }, (_, r) => plain.map((x, i) => (rail[i] === r ? (x === '\n' ? ' ' : x) : '.')).join('')).join('\n') : '';
      return { text: out.join('') + (show ? `\n\n${show}` : ''), textLabel: 'Result and fence' };
    },
    about: {
      seo: 'Rail Fence Cipher (Zigzag) Encoder, Decoder',
      intro: 'A rail fence cipher tool that writes your message in a zigzag over any number of rails, reads it off row by row, decodes it and draws the fence.',
      notes: ['Spaces and signs are moved like letters. Remove them first if your puzzle does not use them.', 'The offset starts the zigzag somewhere other than the top left.', 'The drawing appears for short messages. Only the first line is the result.'],
      example: 'WEAREDISCOVEREDFLEEATONCE, 3 rails\nWECRLTEERDSOEEFEAOCAIVDEN',
      faq: [['How do I break a rail fence cipher?', 'Try 2, 3, 4 … rails until the text makes sense. There are only as many keys as letters.'], ['What kind of cipher is it?', 'A transposition: the letters stay the same and only change places.'], ['Can I combine it with another cipher?', 'Yes. Encrypt with Vigenère first and pass the result through the fence.']],
    },
  },
  'xor-cipher': {
    fields: [mode('Encrypt text', 'Decrypt'), input('Hello, World!'), text('k', 'Key', 'secret'), select('kf', 'Key is', [['t', 'Text'], ['h', 'Hex']]), select('f', 'Encrypted form', [['hex', 'Hex'], ['b64', 'Base64']])],
    run: ({ s }) => {
      const key = s.kf === 'h' ? fromHex(s.k) : enc.encode(s.k);
      if (!key.length) throw new Error('Enter a key.');
      const xor = (b: Uint8Array) => b.map((x, i) => x ^ key[i % key.length]);
      if (s.m === 'e') {
        const b = xor(enc.encode(s.t));
        return { text: s.f === 'hex' ? hex(b) : b64(b) };
      }
      return { text: utf8(xor(s.f === 'hex' ? fromHex(s.t) : fromB64(s.t))) };
    },
    about: {
      seo: 'XOR Cipher: Encrypt and Decrypt Online',
      intro: 'An XOR cipher tool that combines text with a repeating key byte by byte and shows the result as hex or Base64, and reverses it with the same key.',
      notes: ['The text is turned into UTF-8 bytes, and each is combined with the next byte of the key.', 'Applying the same key again restores the original.', 'A repeating key is easy to break. For real secrets use the AES tool.'],
      example: 'Hello, World! with key secret\n3b000f1e0a5853320c00091052',
      faq: [['Why is XOR used in cryptography?', 'It can be undone with the same key and leaks nothing if the key is random, as long as the message and never reused.'], ['Where will I meet XOR encryption?', 'In capture-the-flag puzzles, simple file protection and hidden strings in malware.'], ['The result says it is not text. Why?', 'The key or the format is wrong, or the hidden data is not text.']],
    },
  },
  'bacon-cipher': {
    fields: [flip, input('Bacon'), select('v', 'Alphabet', [['26', '26 letters'], ['24', '24 letters (I=J, U=V)']]), text('l', 'Two letters to use', 'AB', { hint: 'For example AB or 01.' })],
    run: ({ s }) => {
      const L = [...s.l.toUpperCase().replace(/\s/g, '')];
      if (L.length !== 2 || L[0] === L[1]) throw new Error('Enter two different characters, such as AB or 01.');
      const set = s.v === '26' ? 'ABCDEFGHIJKLMNOPQRSTUVWXYZ' : 'ABCDEFGHIKLMNOPQRSTUWXYZ';
      if (s.m === 'e') {
        const t = (s.v === '24' ? s.t.toUpperCase().replace(/J/g, 'I').replace(/V/g, 'U') : s.t.toUpperCase()).replace(/[^A-Z\s]/g, '');
        if (!t.trim()) throw new Error('Enter at least one letter from A to Z.');
        return { text: t.trim().split(/\s+/).map((w) => [...w].map((c) => set.indexOf(c).toString(2).padStart(5, '0').replace(/[01]/g, (d) => L[Number(d)])).join(' ')).join('   ') };
      }
      const bits = [...s.t.toUpperCase()].filter((c) => L.includes(c)).map((c) => L.indexOf(c)).join('');
      if (!bits || bits.length % 5) throw new Error(`Found ${bits.length} code letters. The number must be a multiple of 5.`);
      return { text: bits.match(/.{5}/g)!.map((g) => set[parseInt(g, 2)] ?? '?').join('') };
    },
    about: {
      seo: 'Bacon Cipher Encoder and Decoder',
      intro: 'A Bacon cipher tool that turns each letter into five As and Bs and back, with the original 24-letter and the modern 26-letter alphabet.',
      notes: ['It is a five-bit code: A = AAAAA, B = AAAAB, C = AAABA and so on.', 'Francis Bacon hid it in ordinary print with two typefaces, one for A and one for B.', 'To decode a message hidden in bold or capital letters, write A for one kind and B for the other first.'],
      example: 'Bacon\nAAAAB AAAAA AAABA ABBBA ABBAB',
      faq: [['Which alphabet should I choose?', 'Bacon used 24 letters, in which I and J, and U and V, share a code. Most puzzles today use 26.'], ['Is this encryption?', 'It is steganography: the aim is to hide that there is a message at all.'], ['Why do I get question marks?', 'The code is above the last letter. The two letters may be the wrong way round.']],
    },
  },
  'letter-number-converter': {
    fields: [mode('Letters to numbers', 'Numbers to letters'), input('Hello World'), select('z', 'A equals', [['1', '1 (A1Z26)'], ['0', '0']]), select('sep', 'Between numbers', [['-', '8-5-12'], ['sp', '8 5 12'], [',', '8, 5, 12']])],
    run: ({ s }) => {
      const z = Number(s.z);
      if (s.m === 'e') {
        const sep = { '-': '-', sp: ' ', ',': ', ' }[s.sep]!;
        const w = s.t.toUpperCase().split(/\s+/).map((x) => x.replace(/[^A-Z]/g, '')).filter(Boolean);
        if (!w.length) throw new Error('Enter at least one letter from A to Z.');
        const v = [...w.join('')].map((c) => c.charCodeAt(0) - 65 + z);
        return { rows: [['Sum of the letters', v.reduce((a, b) => a + b, 0)], ['Letters', v.length]], text: w.map((x) => [...x].map((c) => c.charCodeAt(0) - 65 + z).join(sep)).join(s.sep === '-' ? ' ' : ' / ') };
      }
      return { text: s.t.trim().split(/\s*\/\s*|\n+/).map((w) => w.split(s.sep === '-' ? /\s+/ : /\n/).map((x) => (x.match(/\d+/g) ?? []).map((d) => {
        const k = Number(d) - z;
        if (k < 0 || k > 25) throw new Error(`${d} is not the number of a letter. Use ${z} to ${25 + z}.`);
        return String.fromCharCode(65 + k);
      }).join('')).join(' ')).join(' ') };
    },
    about: {
      seo: 'Letters to Numbers Converter (A1Z26 Cipher)',
      intro: 'A letters to numbers converter for the A1Z26 cipher, where A is 1 and Z is 26, that works in both directions and adds up the value of a word.',
      notes: ['Words are kept apart by a space or a slash.', 'Accents, digits and signs are left out when encoding.', 'Some puzzles start counting at 0. Choose that in the menu.'],
      example: 'Hello World\n8-5-12-12-15 23-15-18-12-4, sum 124',
      faq: [['Where is A1Z26 used?', 'In escape rooms, geocaching and puzzle books.'], ['How do I find the value of my name?', 'Enter it and read the sum of the letters.'], ['What if the numbers go above 26?', 'Then it is another code, perhaps ASCII, where A is 65. Try text to binary for that.']],
    },
  },
  'polybius-square-cipher': {
    fields: [flip, input('Knock on wall'), text('k', 'Keyword', '', { optional: true, hint: 'Its letters fill the square first.' }), select('v', 'Output', [['n', 'Numbers (25 33 34)'], ['t', 'Tap code (·· ·····)']])],
    run: ({ s }) => {
      // Tap code drops K and writes C for it; the Polybius square merges I and J.
      const tap = s.v === 't';
      const base = tap ? 'ABCDEFGHIJLMNOPQRSTUVWXYZ' : 'ABCDEFGHIKLMNOPQRSTUVWXYZ';
      const norm = (t: string) => t.toUpperCase().replace(tap ? /K/g : /J/g, tap ? 'C' : 'I');
      const sq = [...new Set(norm(s.k).replace(/[^A-Z]/g, '') + base)].join('');
      const table = { caption: 'Square', head: ['', '1', '2', '3', '4', '5'], rows: Array.from({ length: 5 }, (_, i) => [String(i + 1), ...sq.slice(i * 5, i * 5 + 5)]) };
      if (s.m === 'e') {
        const words = norm(s.t).split(/\s+/).map((w) => w.replace(/[^A-Z]/g, '')).filter(Boolean);
        if (!words.length) throw new Error('Enter at least one letter from A to Z.');
        const code = (c: string) => {
          const i = sq.indexOf(c);
          const [a, b] = [Math.floor(i / 5) + 1, (i % 5) + 1];
          return tap ? `${'·'.repeat(a)} ${'·'.repeat(b)}` : `${a}${b}`;
        };
        return { text: words.map((w) => [...w].map(code).join(tap ? '  ' : ' ')).join(tap ? '   ' : '  '), table };
      }
      const t = tap || /[·.•]/.test(s.t) ? (s.t.match(/[·.•*]+/g) ?? []).map((x) => x.length).join('') : s.t.replace(/\D/g, '');
      if (!t || t.length % 2) throw new Error('Enter pairs of numbers from 1 to 5, or pairs of dot groups.');
      if (/[^1-5]/.test(t)) throw new Error('Rows and columns only run from 1 to 5.');
      return { text: t.match(/../g)!.map((p) => sq[(Number(p[0]) - 1) * 5 + Number(p[1]) - 1]).join(''), table };
    },
    about: {
      seo: 'Polybius Square and Tap Code Translator',
      intro: 'A Polybius square tool that turns letters into row and column numbers or the tap code of prisoners, with an optional keyword, in both directions.',
      notes: ['The square has 25 places. In the Polybius square I and J share one; in the tap code C and K do.', 'The first number is the row and the second the column.', 'A keyword rearranges the square, which makes it a simple cipher.'],
      example: 'Knock\n25 33 34 13 25',
      faq: [['What is the tap code?', 'A way for prisoners to talk through walls: first the row, a short pause, then the column.'], ['Who was Polybius?', 'A Greek historian of the 2nd century BC, who described sending the numbers with torches.'], ['Why do decoded words run together?', 'The numbers carry no spaces. Put them back by hand.']],
    },
  },
  'base62-encoder': {
    fields: [select('m', 'Convert', [['e', 'Text to Base62'], ['d', 'Base62 to text'], ['n', 'Number to Base62'], ['r', 'Base62 to number']]), input('Hello World', 4), select('a', 'Alphabet', [['0Aa', '0–9 A–Z a–z'], ['0aA', '0–9 a–z A–Z']])],
    run: ({ s }) => {
      const set = s.a === '0Aa' ? BASE62 : BASE62.slice(0, 10) + BASE62.slice(36) + BASE62.slice(10, 36);
      const t = s.t.trim();
      cap(t, 10_000);
      if (s.m === 'e') return { text: toBase(enc.encode(s.t), set) };
      if (s.m === 'd') return { text: utf8(fromBase(t, set)) };
      if (s.m === 'n') {
        if (!/^\d+$/.test(t)) throw new Error('Enter a whole number, zero or above.');
        let [v, out] = [BigInt(t), ''];
        do {
          out = set[Number(v % 62n)] + out;
          v /= 62n;
        } while (v);
        return { text: out };
      }
      return { text: String([...t].reduce((v, c) => {
        const i = set.indexOf(c);
        if (i < 0) throw new Error(`“${c}” is not a Base62 character.`);
        return v * 62n + BigInt(i);
      }, 0n)) };
    },
    about: {
      seo: 'Base62 Encoder and Decoder (Text, Numbers)',
      intro: 'A Base62 encoder and decoder for text and for whole numbers of any size, as used in short links and compact IDs, with both common alphabets.',
      notes: ['Base62 uses only digits and letters, so results are safe in URLs and file names.', 'There is no single standard. Some systems put capitals first and others small letters, so try both.', 'Six characters can number 56.8 billion links.'],
      example: 'Number 125\n21',
      faq: [['Why do URL shorteners use Base62?', 'It gives the shortest code that has no special characters.'], ['How does it differ from Base64?', 'Base64 adds two signs and works in fixed blocks. Base62 treats the data as one large number.'], ['Is it encryption?', 'No. Anyone can decode it, and numbers in sequence give codes in sequence.']],
    },
  },
  'base85-encoder': {
    fields: [flip, input('Hello, World!'), select('v', 'Variant', [['a', 'Ascii85 (Adobe, btoa)'], ['z', 'Z85 (ZeroMQ)']]), check('w', 'Add the <~ ~> marks', false, { when: (r) => r.v === 'a' && r.m === 'e' })],
    run: ({ s, b }) => {
      const set = s.v === 'a' ? A85 : Z85;
      if (s.m === 'd') return { text: utf8(from85(s.t, set)) };
      const src = enc.encode(s.t);
      const out = to85(src, set);
      return { rows: [['Bytes', src.length], ['Characters', out.length]], text: b.w ? `<~${out}~>` : out, note: s.v === 'z' && src.length % 4 ? 'Strict Z85 needs a length that divides by 4. The last group here is shortened, which some libraries do not accept.' : undefined };
    },
    about: {
      seo: 'Base85 Encoder and Decoder: Ascii85, Z85',
      intro: 'A Base85 encoder and decoder for Ascii85, as used in PDF and PostScript files, and for Z85 from ZeroMQ, with or without the Adobe marks.',
      notes: ['Four bytes become five characters, so the result is 25% longer, against 33% for Base64.', 'Ascii85 writes four zero bytes as a single `z`.', 'Z85 avoids quotes and backslashes, so it can be pasted into code.'],
      example: 'Hello, World!\n87cURD_*#4DfTZ)+T',
      faq: [['Where is Ascii85 used?', 'In PDF and PostScript files and in Git’s binary patches, which use a third variant.'], ['Why is it less common than Base64?', 'It contains characters that need escaping in HTML, JSON and shells.'], ['Decoding fails. What now?', 'Try the other variant. The two alphabets are different.']],
    },
  },
  'base45-encoder': {
    fields: [flip, input('Hello!!')],
    run: ({ s }) => {
      const A = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ $%*+-./:';
      if (s.m === 'e') {
        const b = enc.encode(s.t);
        let out = '';
        for (let i = 0; i < b.length; i += 2) {
          const two = i + 1 < b.length;
          const v = two ? b[i] * 256 + b[i + 1] : b[i];
          out += A[v % 45] + A[Math.floor(v / 45) % 45] + (two ? A[Math.floor(v / 2025)] : '');
        }
        return { text: out };
      }
      const t = s.t.replace(/[\r\n]+/g, '').replace(/^HC1:/, '');
      if (t.length % 3 === 1) throw new Error('One character is left over at the end. The input seems to be cut off.');
      const out: number[] = [];
      for (let i = 0; i < t.length; i += 3) {
        const d = [...t.slice(i, i + 3)].map((c) => A.indexOf(c));
        if (d.includes(-1)) throw new Error('Base45 only has digits, capital letters, space and $ % * + - . / :');
        const v = d[0] + d[1] * 45 + (d[2] ?? 0) * 2025;
        if (v > (d.length === 3 ? 65535 : 255)) throw new Error(`The group “${t.slice(i, i + 3)}” is out of range.`);
        out.push(...(d.length === 3 ? [v >> 8, v & 255] : [v]));
      }
      const bytes = Uint8Array.from(out);
      try {
        return { text: utf8(bytes) };
      } catch {
        return { text: hex(bytes), textLabel: 'Bytes in hex', note: 'The decoded data is not text, so it is shown in hex.' };
      }
    },
    about: {
      seo: 'Base45 Encoder and Decoder (RFC 9285)',
      intro: 'A Base45 encoder and decoder after RFC 9285, the encoding made for QR codes and used in the EU Digital COVID Certificate.',
      notes: ['Two bytes become three characters from a set of 45, which a QR code can store in its compact alphanumeric mode.', 'The prefix `HC1:` of health certificates is removed before decoding. What follows is compressed data, shown in hex.', 'Spaces count as data. Do not trim them.'],
      example: 'Hello!!\n%69 VD92EX0',
      faq: [['Why not use Base64 in a QR code?', 'Small letters force the QR code into byte mode, which takes more room than Base45 in alphanumeric mode.'], ['Can I read my health certificate with this?', 'Only as raw bytes. It is also compressed and signed, which needs a further program.'], ['Is it safe in a URL?', 'No. It contains spaces, % and +.']],
    },
  },
  'punycode-converter': {
    fields: [mode('To Punycode (xn--)', 'To Unicode'), input('münchen.de\n例え.jp\nfaß.example', 4)],
    run: ({ s }) => ({
      text: linesOf(cap(s.t, 50_000)).map((line) => line.replace(/[^\s/@:?#]+/g, (host) => host.split(/[.。]/).map((l) => {
        if (s.m === 'd') return /^xn--/i.test(l) ? punyDecode(l.slice(4)) : l;
        // eslint-disable-next-line no-control-regex
        return /[^\x00-\x7f]/.test(l) ? `xn--${punyEncode(l.normalize('NFKC').toLowerCase())}` : l;
      }).join('.'))).join('\n'),
    }),
    about: {
      seo: 'Punycode Converter: IDN Domains to xn--',
      intro: 'A Punycode converter that turns international domain names such as münchen.de into their xn-- form and back, for one name or a whole list.',
      notes: ['DNS only knows ASCII, so browsers send the `xn--` form.', 'Text is lower-cased and normalised first, as browsers do. ß is kept, following the current IDNA 2008 rules.', 'Look closely at names that mix alphabets: аpple with a Cyrillic а is a common phishing trick, and shows here at once.'],
      example: 'münchen.de\nxn--mnchen-3ya.de',
      faq: [['Can I use the Unicode form everywhere?', 'In browsers yes. For DNS records, certificates and server settings use the xn-- form.'], ['Does it work for email addresses?', 'The part after the @ is converted. The part before stays as it is.'], ['What is a homograph attack?', 'A domain that looks like a known one but uses letters of another alphabet. Convert it to see the difference.']],
    },
  },
  'quoted-printable-encoder': {
    fields: [flip, input('Café costs 5 € = good')],
    run: ({ s }) => {
      if (s.m === 'd') {
        const t = s.t.replace(/[ \t]+$/gm, '').replace(/=\r?\n/g, '');
        const bad = /=(?![0-9a-f]{2})/i.exec(t);
        if (bad) throw new Error('There is an = that is not followed by two hex digits. The input may be damaged or not encoded.');
        const out: number[] = [];
        for (let i = 0; i < t.length; i++) {
          if (t[i] === '=') {
            out.push(parseInt(t.slice(i + 1, i + 3), 16));
            i += 2;
          } else {
            const cp = t.codePointAt(i)!;
            out.push(...enc.encode(String.fromCodePoint(cp)));
            if (cp > 0xffff) i++;
          }
        }
        return { text: utf8(Uint8Array.from(out)) };
      }
      const lines = linesOf(cap(s.t, 2_000_000)).map((l) => {
        const parts = [...enc.encode(l)].map((b, i, all) => ((b >= 33 && b <= 126 && b !== 61) || ((b === 32 || b === 9) && i < all.length - 1) ? String.fromCharCode(b) : `=${b.toString(16).toUpperCase().padStart(2, '0')}`));
        const rows = [''];
        for (const p of parts) {
          if (rows[rows.length - 1].length + p.length > 75) rows.push('');
          rows[rows.length - 1] += p;
        }
        return rows.join('=\n');
      });
      return { text: lines.join('\n') };
    },
    about: {
      seo: 'Quoted-Printable Encoder and Decoder',
      intro: 'A quoted-printable encoder and decoder for email source text that turns =C3=A9 back into é, joins soft line breaks and wraps lines at 76.',
      notes: ['Bytes outside plain ASCII become `=` and two hex digits. An equals sign itself becomes `=3D`.', 'A single `=` at the end of a line is a soft break and disappears when decoding.', 'Text is read as UTF-8. Older mails may use another character set.'],
      example: 'Café costs 5 €\nCaf=C3=A9 costs 5 =E2=82=AC',
      faq: [['Why does my email show =20 and =3D?', 'The program did not decode it. Paste the source here to read it.'], ['When is it used instead of Base64?', 'For text that is mostly ASCII, because it stays readable and is shorter.'], ['What does =\\n mean?', 'A soft line break. Mail lines may only be 76 characters long.']],
    },
  },
  'gzip-compressor': {
    fields: [mode('Compress text', 'Decompress'), input('To be, or not to be, that is the question: To be, or not to be.', 7), select('a', 'Format', [['gzip', 'Gzip'], ['zlib', 'Zlib'], ['raw', 'Raw deflate']]), select('f', 'Compressed form', [['b64', 'Base64'], ['hex', 'Hex']]), num('l', 'Level', 9, { min: 0, max: 9, int: true, when: (r) => r.m === 'e' })],
    run: ({ n, s }) => {
      if (s.m === 'e') {
        const src = enc.encode(s.t);
        const level = n.l as 0 | 9;
        const b = s.a === 'gzip' ? gzipSync(src, { level, mtime: 0 }) : s.a === 'zlib' ? zlibSync(src, { level }) : deflateSync(src, { level });
        return { rows: [['Original', unit(src.length, 'bytes')], ['Compressed', unit(b.length, 'bytes')], ['Saved', unit((1 - b.length / src.length) * 100, '%', 1)], ['As text below', unit(s.f === 'hex' ? b.length * 2 : Math.ceil(b.length / 3) * 4, 'characters')]], text: s.f === 'hex' ? hex(b) : b64(b) };
      }
      const b = s.f === 'hex' ? fromHex(s.t) : fromB64(s.t);
      let out: Uint8Array;
      try {
        out = s.a === 'gzip' ? gunzipSync(b) : s.a === 'zlib' ? unzlibSync(b) : inflateSync(b);
      } catch {
        throw new Error('This cannot be decompressed. Try another format; Gzip in Base64 starts with H4sI.');
      }
      if (!out.length && b.length < 3) throw new Error('This cannot be decompressed. The input is too short.');
      return { rows: [['Compressed', unit(b.length, 'bytes')], ['Original', unit(out.length, 'bytes')]], text: utf8(out) };
    },
    about: {
      seo: 'Gzip Compress and Decompress Text Online',
      intro: 'A gzip tool that compresses text to Base64 or hex and decompresses it again, for gzip, zlib and raw deflate, and shows how much space it saves.',
      notes: ['Gzip in Base64 starts with `H4sI`, zlib usually with `eJ`.', 'Short texts can grow, because the header alone takes 18 bytes.', 'Web servers send HTML, CSS and JSON compressed like this, typically 60 to 80% smaller.'],
      example: 'H4sI…\nTo be, or not to be',
      faq: [['What is the difference between gzip, zlib and deflate?', 'The compression is the same. Gzip and zlib add different headers and checksums around it.'], ['Can I open a .gz file?', 'Not here, only text in Base64 or hex. On a computer use `gunzip file.gz`.'], ['Is compressed data encrypted?', 'No. Anyone can unpack it.']],
    },
  },
  'query-string-parser': {
    fields: [select('m', 'Convert', [['p', 'Query string to JSON'], ['b', 'JSON to query string']]), input('https://example.com/?q=red+shoes&size=42&tag=new&tag=sale&page=', 5), select('a', 'Repeated keys', [['r', 'tag=a&tag=b'], ['i', 'tag[]=a&tag[]=b'], ['c', 'tag=a,b']], 'r', { when: (r) => r.m === 'b' })],
    run: ({ s }) => {
      if (s.m === 'p') {
        const t = s.t.trim().replace(/#.*$/s, '');
        const q = t.includes('?') ? t.slice(t.indexOf('?') + 1) : t.replace(/^[a-z][a-z0-9+.-]*:\/\/\S*$/i, '');
        const list = [...new URLSearchParams(q)];
        if (!list.length) throw new Error('There are no parameters. Paste a URL with a ? or a string such as a=1&b=2.');
        const m = new Map<string, string | string[]>();
        for (const [k, v] of list) {
          const key = k.replace(/\[\]$/, '');
          const old = m.get(key);
          m.set(key, old === undefined ? (k.endsWith('[]') ? [v] : v) : [...(Array.isArray(old) ? old : [old]), v]);
        }
        return { rows: [['Parameters', list.length]], text: JSON.stringify(Object.fromEntries(m), null, 2), textLabel: 'JSON', file: 'query.json', table: { caption: 'Parameters', head: ['Name', 'Value'], rows: list.map(([k, v]) => [k, v]) } };
      }
      let o: unknown;
      try {
        o = JSON.parse(s.t);
      } catch {
        throw new Error('That is not valid JSON. Enter an object such as {"q": "red shoes", "page": 2}.');
      }
      if (!o || typeof o !== 'object' || Array.isArray(o)) throw new Error('Enter a JSON object, with names and values.');
      const p = new URLSearchParams();
      const str = (v: unknown) => (v === null ? '' : typeof v === 'object' ? JSON.stringify(v) : String(v));
      for (const [k, v] of Object.entries(o))
        if (Array.isArray(v) && s.a !== 'c') v.forEach((x) => p.append(s.a === 'i' ? `${k}[]` : k, str(x)));
        else p.append(k, Array.isArray(v) ? v.map(str).join(',') : str(v));
      return { text: p.toString(), textLabel: 'Query string' };
    },
    about: {
      seo: 'Query String Parser: URL Parameters to JSON',
      intro: 'A query string parser that decodes the parameters of a URL into JSON and a table, collects repeated keys in lists, and builds query strings from JSON.',
      notes: ['`+` and `%20` both become a space.', 'Keys that appear several times, or end in `[]`, become a list.', 'Everything in a URL is text, so numbers stay in quotes.'],
      example: 'q=red+shoes&tag=new&tag=sale\n{"q": "red shoes", "tag": ["new", "sale"]}',
      faq: [['Can I see tracking parameters?', 'Yes. Look for utm_source, gclid and fbclid. You can delete them from a link before you share it.'], ['How long may a query string be?', 'There is no limit in the standard, but stay below 2,000 characters to be safe.'], ['Are my links sent anywhere?', 'No, they are only read on this page.']],
    },
  },
  'basic-auth-generator': {
    fields: [mode('Make a header', 'Decode a header'), text('u', 'User name', 'aladdin', { when: (r) => r.m === 'e' }), text('p', 'Password', 'opensesame', { optional: true, when: (r) => r.m === 'e' }), text('h', 'Header', 'Basic YWxhZGRpbjpvcGVuc2VzYW1l', { when: (r) => r.m === 'd' })],
    run: ({ s }) => {
      if (s.m === 'd') {
        const t = utf8(fromB64(s.h.trim().replace(/^(authorization:\s*)?(basic\s+)?/i, '')));
        const i = t.indexOf(':');
        if (i < 0) throw new Error('There is no colon in the decoded text, so this is not a Basic auth header.');
        return { rows: [['User name', t.slice(0, i) || '(empty)'], ['Password', t.slice(i + 1) || '(empty)']] };
      }
      if (s.u.includes(':')) throw new Error('A user name for Basic auth cannot contain a colon.');
      const v = b64(enc.encode(`${s.u}:${s.p}`));
      const q = (x: string) => `'${x.replace(/'/g, "'\\''")}'`;
      return { rows: [['Header', `Authorization: Basic ${v}`], ['Value', `Basic ${v}`], ['curl', `curl -u ${q(`${s.u}:${s.p}`)} https://example.com/`], ['fetch', `fetch(url, { headers: { Authorization: 'Basic ${v}' } })`]], note: 'Base64 is not encryption. Use Basic auth only over HTTPS.' };
    },
    about: {
      seo: 'Basic Auth Header Generator and Decoder',
      intro: 'A Basic auth header generator that builds the Authorization header from a user name and password, with curl and fetch examples, and decodes one.',
      notes: ['The value is `user:password` in Base64, after the word Basic.', 'Anyone who sees the header can read the password, so it must travel over HTTPS.', 'Letters outside ASCII are encoded as UTF-8, which nearly all servers expect.'],
      example: 'aladdin and opensesame\nAuthorization: Basic YWxhZGRpbjpvcGVuc2VzYW1l',
      faq: [['Can the password contain a colon?', 'Yes, only the user name cannot, because the first colon separates them.'], ['Can I put the password into the URL?', 'Browsers ignore or block https://user:pass@host for most requests. Use the header.'], ['Is my password sent anywhere?', 'No. The header is made in your browser. Still, use a test password if you can.']],
    },
  },
  'data-url-generator': {
    fields: [mode('Make a data URL', 'Decode a data URL'), input('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10"><circle cx="5" cy="5" r="4" fill="red"/></svg>', 6), select('t2', 'Type', [['image/svg+xml', 'SVG image'], ['text/plain', 'Plain text'], ['text/html', 'HTML'], ['text/css', 'CSS'], ['text/javascript', 'JavaScript'], ['application/json', 'JSON']], undefined, { when: (r) => r.m === 'e' })],
    run: ({ s }) => {
      if (s.m === 'd') {
        const t = /^\s*(?:url\(["']?)?data:([^,;]*)((?:;[^,;]*)*),([\s\S]*?)(?:["']?\))?\s*$/i.exec(s.t);
        if (!t) throw new Error('That is not a data URL. It starts with data: and has a comma before the content.');
        const b = /;base64/i.test(t[2]);
        let bytes: Uint8Array;
        if (b) bytes = fromB64(t[3]);
        else
          try {
            bytes = enc.encode(decodeURIComponent(t[3]));
          } catch {
            throw new Error('The content has a % that is not followed by two hex digits.');
          }
        const rows: [string, Cell][] = [['Type', t[1] || 'text/plain'], ['Encoding', b ? 'Base64' : 'Percent-encoded'], ['Size', unit(bytes.length, 'bytes')]];
        try {
          return { rows, text: utf8(bytes) };
        } catch {
          return { rows, note: 'The content is binary, such as a photo. Use Base64 to image to see it.' };
        }
      }
      const small = s.t.trim().replace(/%/g, '%25').replace(/#/g, '%23').replace(/</g, '%3C').replace(/>/g, '%3E').replace(/[^\x20-\x7e]/gu, (c) => encodeURIComponent(utf8(enc.encode(c)))).replace(/`/g, '%60').replace(/\{/g, '%7B').replace(/\}/g, '%7D').replace(/\|/g, '%7C').replace(/\\/g, '%5C').replace(/\^/g, '%5E').replace(/&/g, '%26');
      const css = small.replace(/"/g, "'");
      const quoted = s.t2 === 'image/svg+xml' && !small.includes("'") ? css : small.replace(/"/g, '%22');
      const plain = `data:${s.t2}${s.t2.startsWith('text/') ? ';charset=utf-8' : ''},${quoted}`;
      const base = `data:${s.t2};base64,${b64(enc.encode(s.t.trim()))}`;
      return { rows: [['Data URL', plain], ['With Base64', base], ...(s.t2.startsWith('image/') ? ([['For CSS', `background-image: url("${plain}");`]] as [string, Cell][]) : []), ['Length', unit(plain.length, 'characters')], ['Length with Base64', unit(base.length, 'characters')]] };
    },
    about: {
      seo: 'Data URL Generator for SVG, CSS and Text',
      intro: 'A data URL generator that puts SVG, HTML, CSS, JSON or text into a link, percent-encoded or as Base64, and decodes data URLs back to their content.',
      notes: ['For SVG the percent-encoded form is shorter than Base64 and compresses better.', 'Double quotes in an SVG are swapped for single ones, so the URL fits into CSS and HTML attributes.', 'For photos use image to Base64. Data URLs suit small files of a few kilobytes.'],
      example: '<svg …>\ndata:image/svg+xml,%3Csvg …%3E',
      faq: [['When should I use a data URL?', 'For small icons that are always needed, to save a request. Larger files are better linked, so they can be cached.'], ['Why does Chrome not open my data URL?', 'Browsers block links to data URLs in the address bar for safety, but images and CSS still work.'], ['Why must # be encoded?', 'Because it would start the fragment and cut off the rest.']],
    },
  },
  'braille-translator': {
    fields: [mode('Text to Braille', 'Braille to text'), input('Hello World 2027', 4)],
    run: ({ s }) => {
      if (s.m === 'e') {
        let digits = false;
        let unknown = 0;
        const out = [...cap(s.t, 200_000).normalize('NFC')].map((c) => {
          if (/\d/.test(c)) {
            const v = (digits ? '' : NUMBER) + BRAILLE['jabcdefghi'[Number(c)]];
            digits = true;
            return v;
          }
          const was = digits;
          digits = digits && (c === '.' || c === ',');
          if (/[A-Z]/.test(c)) return CAPITAL + BRAILLE[c.toLowerCase()];
          // A small a–j straight after a number would read as a digit.
          if (Object.hasOwn(BRAILLE, c)) return (was && /[a-j]/.test(c) ? '⠰' : '') + BRAILLE[c];
          if (/\s/.test(c)) return c === '\n' ? c : '⠀';
          unknown++;
          return c;
        }).join('');
        return { text: out, note: unknown ? `${unknown} characters have no sign here and were left as they are.` : undefined };
      }
      const back = new Map(Object.entries(BRAILLE).map(([c, b]) => [b, c]));
      back.set(BRAILLE['('], '(');
      let [digits, upper, word] = [false, false, false];
      const all = [...cap(s.t, 200_000)];
      return { text: all.map((c, i) => {
        if (c === NUMBER) return ((digits = true), '');
        if (c === '⠰') return ((digits = false), '');
        if (c === CAPITAL) {
          if (upper) word = true;
          upper = true;
          return '';
        }
        if (c === '⠀' || /\s/.test(c)) {
          digits = upper = word = false;
          return c === '⠀' ? ' ' : c;
        }
        let ch = back.get(c) ?? c;
        if (ch === '(' && all.slice(0, i).filter((x) => x === c).length % 2) ch = ')';
        if (digits) {
          const k = 'jabcdefghi'.indexOf(ch);
          if (k >= 0) return String(k);
          if (ch !== '.' && ch !== ',') digits = false;
        }
        const up = upper || word;
        upper = false;
        return up ? ch.toUpperCase() : ch;
      }).join('') };
    },
    about: {
      seo: 'Braille Translator: English Text to Braille',
      intro: 'A Braille translator that turns English text into uncontracted (grade 1) Braille characters and back, with capital and number signs.',
      notes: ['Each letter has its own cell. ⠠ marks a capital and ⠼ starts a number, in which a to j stand for 1 to 0.', 'Printed books mostly use grade 2, which shortens common words. That is not covered here.', 'Screen characters cannot be felt. For labels use a Braille printer or slate, and have a reader check the result.'],
      example: 'Hello\n⠠⠓⠑⠇⠇⠕',
      faq: [['Is Braille a language?', 'No, it is a way of writing. There are versions for nearly every language.'], ['Who invented it?', 'Louis Braille, in 1824, at the age of 15. He had been blind since childhood.'], ['How large is Braille in print?', 'The dots are 2.5 mm apart and cells about 6 mm, and the size does not vary as in print.']],
    },
  },
  'bitwise-calculator': {
    lead: false,
    fields: [text('a', 'A', '12', { hint: 'Decimal, 0x hex or 0b binary.' }), text('b', 'B', '10'), select('w', 'Width', [['8', '8 bits'], ['16', '16 bits'], ['32', '32 bits'], ['64', '64 bits']], '32'), check('u', 'Unsigned', false)],
    run: ({ s, b }) => {
      const w = Number(s.w);
      const [x, y] = [parseInteger(s.a), parseInteger(s.b)];
      const lim = 1n << BITS[s.w];
      for (const v of [x, y]) if (v >= lim || v < -(lim >> 1n)) throw new Error(`${String(v).slice(0, 25)} does not fit into ${w} bits. Choose a larger width.`);
      const wrap = (v: bigint) => (b.u ? BigInt.asUintN(w, v) : BigInt.asIntN(w, v));
      const [A, B] = [wrap(x), wrap(y)];
      const sh = Number(BigInt.asUintN(w, y) % BITS[s.w]);
      const U = BigInt.asUintN(w, x);
      const ops: [string, bigint][] = [['A AND B', A & B], ['A OR B', A | B], ['A XOR B', A ^ B], ['NOT A', ~A], ['A NAND B', ~(A & B)], ['A NOR B', ~(A | B)], ['A << B', A << BigInt(sh)], ['A >> B', A >> BigInt(sh)], ['A >>> B', U >> BigInt(sh)], ['Rotate A left by B', (U << BigInt(sh)) | (U >> BigInt(w - sh))]];
      const bits = U.toString(2).replace(/0/g, '').length;
      return { rows: [...ops.map(([l, v]): [string, Cell] => [l, String(wrap(v))]), ['Bits set in A', bits]], table: { caption: 'In binary and hex', head: ['', 'Binary', 'Hex'], rows: [['A', A] as const, ['B', B] as const, ...ops].map(([l, v]) => [l, bin(v, BITS[s.w]), `0x${BigInt.asUintN(w, v).toString(16).toUpperCase().padStart(w / 4, '0')}`]) } };
    },
    about: {
      seo: 'Bitwise Calculator: AND, OR, XOR, Shift',
      intro: 'A bitwise calculator for AND, OR, XOR, NOT, shifts and rotation on 8 to 64-bit integers, signed or unsigned, shown in decimal, binary and hex.',
      notes: ['Shifts use B modulo the width, as Java, C# and x86 processors do.', '`>>` keeps the sign and `>>>` fills with zeros.', 'NOT of a signed number is −A − 1.'],
      example: '12 and 10\nAND 8, OR 14, XOR 6',
      faq: [['What is AND used for?', 'To test or clear bits: `flags & 4` is not zero if the third bit is set.'], ['How do I swap two numbers with XOR?', '`a ^= b; b ^= a; a ^= b;` works, although a normal variable is clearer.'], ['Why does JavaScript give another result?', 'Its bitwise operators cut numbers to 32 bits. Choose 32 bits here to match it.']],
    },
  },
  'twos-complement-converter': {
    lead: 'Two’s complement',
    fields: [select('m', 'Convert', [['d', 'Decimal to binary'], ['b', 'Binary or hex to decimal']]), text('v', 'Value', '-42', { hint: 'For hex start with 0x.' }), select('w', 'Width', [['8', '8 bits'], ['16', '16 bits'], ['32', '32 bits'], ['64', '64 bits']])],
    run: ({ s }) => {
      const w = Number(s.w);
      let v: bigint;
      if (s.m === 'b') {
        const t = s.v.trim().replace(/[\s_]/g, '');
        if (!/^(0b)?[01]+$|^0x[0-9a-f]+$/i.test(t)) throw new Error('Enter zeros and ones, or hex that starts with 0x.');
        v = BigInt(/^0[xb]/i.test(t) ? t : `0b${t}`);
        if (v >= 1n << BITS[s.w]) throw new Error(`That is longer than ${w} bits.`);
        v = BigInt.asIntN(w, v);
      } else {
        v = parseInteger(s.v);
        const half = 1n << (BITS[s.w] - 1n);
        if (v >= half || v < -half) throw new Error(`${w} bits hold ${-half} to ${half - 1n}. Choose a larger width.`);
      }
      const u = BigInt.asUintN(w, v);
      const abs = v < 0n ? -v : v;
      return { rows: [['Decimal', String(v)], ['Two’s complement', bin(v, BITS[s.w])], ['Hex', `0x${u.toString(16).toUpperCase().padStart(w / 4, '0')}`], ['Read as unsigned', String(u)], ['Without the sign', bin(abs, BITS[s.w])], ['All bits flipped', bin(~v, BITS[s.w])], ['One’s complement', bin(v < 0n ? ~abs : v, BITS[s.w])], ['Range', `${-(1n << (BITS[s.w] - 1n))} to ${(1n << (BITS[s.w] - 1n)) - 1n}`]] };
    },
    about: {
      seo: 'Two’s Complement Converter and Calculator',
      intro: 'A two’s complement converter between signed decimal numbers and binary or hex for 8, 16, 32 and 64 bits, with the steps in between.',
      notes: ['To make a number negative, write it in binary, flip every bit and add 1.', 'The leftmost bit is the sign: 1 means negative.', 'All modern processors store whole numbers like this, because adding then works the same for both signs.'],
      example: '-42 in 8 bits\n1101 0110, 0xD6',
      faq: [['Why is the range not symmetric?', 'Zero takes one of the places on the positive side, so 8 bits run from −128 to 127.'], ['What is overflow?', '127 + 1 in 8 bits becomes −128, because the sign bit gets set.'], ['How do I widen a number?', 'Copy the sign bit to the left. 1101 0110 becomes 1111 1111 1101 0110.']],
    },
  },
  'ieee-754-converter': {
    fields: [select('m', 'Convert', [['d', 'Decimal to bits'], ['h', 'Hex to decimal']]), text('v', 'Value', '0.1', { hint: 'A number, or hex such as 0x3DCCCCCD.' }), select('p', 'Precision', [['32', 'Single (32 bits)'], ['64', 'Double (64 bits)']])],
    run: ({ s }) => {
      const w = Number(s.p);
      const view = new DataView(new ArrayBuffer(8));
      const t = s.v.trim();
      if (s.m === 'h') {
        const h = t.replace(/^0x/i, '').replace(/[\s_]/g, '');
        if (!new RegExp(`^[0-9a-f]{1,${w / 4}}$`, 'i').test(h)) throw new Error(`Enter up to ${w / 4} hex digits.`);
        if (w === 32) view.setUint32(0, parseInt(h, 16));
        else view.setBigUint64(0, BigInt(`0x${h}`));
      } else {
        const n = /^[+-]?inf(inity)?$/i.test(t) ? (t.startsWith('-') ? -Infinity : Infinity) : Number(t);
        if (Number.isNaN(n)) throw new Error('Enter a number such as 0.1, -2.5 or 1e10.');
        if (w === 32) view.setFloat32(0, n);
        else view.setFloat64(0, n);
      }
      const bits = w === 32 ? BigInt(view.getUint32(0)) : view.getBigUint64(0);
      const value = w === 32 ? view.getFloat32(0) : view.getFloat64(0);
      const [eb, mb, bias] = w === 32 ? [8, 23, 127] : [11, 52, 1023];
      const str = bits.toString(2).padStart(w, '0');
      const [sign, e, m] = [str[0], str.slice(1, 1 + eb), str.slice(1 + eb)];
      const E = parseInt(e, 2);
      const [nan, inf] = ['Not a number', 'Infinite'];
      const kind = E === 2 ** eb - 1 ? (/1/.test(m) ? nan : inf) : E === 0 ? (/1/.test(m) ? 'Subnormal' : 'Zero') : 'Normal';
      // Exact decimal: value = mantissa × 2^k, written out with BigInt.
      let exact = '';
      if (kind !== inf && kind !== nan) {
        const M = BigInt(`0b${m}`) + (E ? 1n << BigInt(mb) : 0n);
        const k = (E || 1) - bias - mb;
        if (k >= 0) exact = String(M << BigInt(k));
        else {
          const d = (M * 5n ** BigInt(-k)).toString().padStart(-k + 1, '0');
          exact = `${d.slice(0, k)}.${d.slice(k)}`.replace(/\.?0+$/, '');
        }
        if (sign === '1') exact = `-${exact}`;
      }
      return { rows: [['Stored value', exact ? String(value === 0 && sign === '1' ? '-0' : value) : kind === inf ? `${sign === '1' ? 'minus' : 'plus'} infinite` : kind], ['Exactly', exact ? { show: exact.length > 120 ? `${exact.slice(0, 120)}…` : exact, copy: exact } : '–'], ['Hex', `0x${bits.toString(16).toUpperCase().padStart(w / 4, '0')}`], ['Bits', { show: `${sign} ${e} ${m}`, copy: str }], ['Sign', sign === '1' ? '1 (negative)' : '0 (positive)'], ['Exponent', E > 0 && kind !== inf && kind !== nan ? `${E} − ${bias} = ${E - bias}` : String(E)], ['Kind', kind]] };
    },
    about: {
      seo: 'IEEE 754 Converter: Float to Hex and Binary',
      intro: 'An IEEE 754 converter that shows how a decimal number is stored as a 32 or 64-bit float, bit by bit, with its exact value and hex, and back.',
      notes: ['A float is a sign, an exponent and a mantissa. The value is ±1.mantissa × 2^exponent.', 'Most decimal fractions cannot be stored exactly. 0.1 becomes 0.100000001490116… in single precision.', 'Single precision is right to about 7 digits, double to about 16.'],
      example: '0.1 in single precision\n0x3DCCCCCD',
      faq: [['Why is 0.1 + 0.2 not 0.3?', 'All three are rounded to the nearest binary fraction, and the errors do not cancel out.'], ['How should I store money then?', 'As whole cents, or with a decimal type.'], ['What is a subnormal number?', 'One so close to zero that the leading 1 is dropped, which loses precision step by step.']],
    },
  },
  'gray-code-converter': {
    lead: 'Gray code',
    fields: [select('m', 'Convert', [['e', 'Number to Gray code'], ['d', 'Gray code to number']]), text('v', 'Value', '10', { hint: 'A whole number, or 0b binary.' }), num('w', 'Bits', 4, { min: 1, max: 64, int: true })],
    run: ({ n, s }) => {
      const w = BigInt(n.w);
      let v: bigint;
      if (s.m === 'e') v = parseInteger(s.v);
      else {
        const t = s.v.trim().replace(/^0b|[\s_]/gi, '');
        if (!/^[01]{1,64}$/.test(t)) throw new Error('Enter the Gray code as zeros and ones.');
        let g = BigInt(`0b${t}`);
        for (v = 0n; g; g >>= 1n) v ^= g;
      }
      if (v < 0n || v >= 1n << w) throw new Error(`That does not fit into ${n.w} bits. Raise the number of bits.`);
      const gray = (x: bigint) => (x ^ (x >> 1n)).toString(2).padStart(n.w, '0');
      const from = v > 8n ? v - 8n : 0n;
      const rows = Array.from({ length: 16 }, (_, i) => from + BigInt(i)).filter((x) => x < 1n << w).map((x) => [String(x), x.toString(2).padStart(n.w, '0'), gray(x)]);
      return { rows: [['Decimal', String(v)], ['Binary', v.toString(2).padStart(n.w, '0')], ['Gray code', gray(v)]], table: { caption: 'Neighbours', head: ['Decimal', 'Binary', 'Gray'], rows } };
    },
    about: {
      seo: 'Gray Code Converter: Binary to Gray and Back',
      intro: 'A Gray code converter between decimal, binary and reflected Gray code for up to 64 bits, with a table of the neighbouring values.',
      notes: ['From one number to the next exactly one bit changes.', 'Gray = n XOR (n shifted right by one).', 'Rotary encoders and position sensors use it, because a reading taken between two steps is never far off.'],
      example: '10 = 1010\nGray code 1111',
      faq: [['Why is it better than binary for sensors?', 'In binary, 7 to 8 changes four bits at once. If they switch at slightly different moments, a wrong number appears.'], ['Who invented it?', 'Frank Gray of Bell Labs patented it in 1953 as reflected binary code.'], ['Where else is it used?', 'In Karnaugh maps and in digital radio, so that small errors spoil only one bit.']],
    },
  },
  'run-length-encoder': {
    fields: [flip, input('WWWWWWWWWWWWBWWWWWWWWWWWWBBBWWWWWWWWWWWWWWWWWWWWWWWWBWWWWWWWWWWWWWW'), check('one', 'Write 1 for single characters', true, { when: (r) => r.m === 'e' })],
    run: ({ s, b }) => {
      if (s.m === 'e') {
        if (/\d/.test(s.t)) throw new Error('Text with digits cannot be told apart from the counts. Remove them first.');
        const out = s.t.replace(/([^])\1*/gu, (x, c: string) => `${x.length / c.length === 1 && !b.one ? '' : x.length / c.length}${c}`);
        return { rows: [['Before', unit([...s.t].length, 'characters')], ['After', unit([...out].length, 'characters')], ['Ratio', `${fix([...out].length / [...s.t].length, 3)} of the original`]], text: out };
      }
      let size = 0;
      if (/\d$/.test(s.t.trim())) throw new Error('A number at the end has no character after it.');
      return { text: s.t.replace(/(\d+)?([^\d])/gu, (_, n: string | undefined, c: string) => {
        size += Number(n ?? 1);
        if (size > 1_000_000) throw new Error('That would be more than a million characters.');
        return c.repeat(Number(n ?? 1));
      }) };
    },
    about: {
      seo: 'Run-Length Encoding (RLE) Encoder, Decoder',
      intro: 'A run-length encoding tool that replaces repeated characters by their count, such as WWWB by 3W1B, decodes it again and shows the space saved.',
      notes: ['It works well for long runs, as in simple pictures and masks, and makes ordinary text longer.', 'Digits cannot be encoded in this form, because they would look like counts.', 'Fax machines, BMP and PCX images and the Game of Life format use variants of it.'],
      example: 'WWWWBBC\n4W2B1C',
      faq: [['Is it lossless?', 'Yes. Decoding gives back exactly the same text.'], ['Why is the result longer than my text?', 'Most letters appear only once in a row, and each then takes two characters. Untick the box to leave out the 1.'], ['How does it compare with gzip?', 'Gzip also finds repeated words and patterns, so it is far better for text.']],
    },
  },
};

export default specs;
