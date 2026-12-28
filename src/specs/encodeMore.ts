import { area, check, select, type Out, type Specs } from './engine';
import { b64, fromB64, fromBase, hex, toBase } from './encode';

const enc = new TextEncoder();
/** The bytes as text where they are valid UTF-8 without control characters, otherwise null. */
const asText = (b: Uint8Array): string | null => {
  try {
    const t = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(b);
    return /[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]/.test(t) ? null : t;
  } catch {
    return null;
  }
};
/** Hex digits to bytes, with a reason when they do not pair up. */
const hexBytes = (s: string): Uint8Array => {
  const t = s.replace(/0x|[\s:,-]/gi, '');
  const bad = /[^0-9a-f]/i.exec(t);
  if (bad) throw new Error(`“${[...t.slice(bad.index)][0]}” is not a hex digit. Use 0–9 and a–f only.`);
  if (!t) throw new Error('Enter some hex digits, such as 48 65 6c 6c 6f.');
  if (t.length % 2) throw new Error(`That is ${t.length} hex digits, an odd number. Each byte needs two, so one digit is missing or extra.`);
  return Uint8Array.from(t.match(/../g)!, (x) => parseInt(x, 16));
};
const decoded = (b: Uint8Array): Out => {
  const t = asText(b);
  return { rows: [['Bytes', b.length], ['Shown as', t === null ? 'Hex' : 'Text']], text: t ?? hex(b), note: t === null ? 'The bytes are not readable text, so they are shown as hex.' : undefined };
};
const source = (m: string, t: string) => (m === 'h' ? hexBytes(t) : enc.encode(t));
const long = (t: string, max = 100_000) => {
  if (t.length > max) throw new Error(`That input is too long. Use at most ${max.toLocaleString('en-US')} characters.`);
};

const B32: Record<string, string> = {
  std: 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567',
  hex: '0123456789ABCDEFGHIJKLMNOPQRSTUV',
  crock: '0123456789ABCDEFGHJKMNPQRSTVWXYZ',
  z: 'ybndrfg8ejkmcpqxot1uwisza345h769',
};
const to32 = (b: Uint8Array, set: string) => {
  let [bits, v, out] = [0, 0, ''];
  for (const x of b) {
    v = (v << 8) | x;
    bits += 8;
    for (; bits >= 5; bits -= 5) out += set[(v >>> (bits - 5)) & 31];
    v &= (1 << bits) - 1;
  }
  return bits ? out + set[(v << (5 - bits)) & 31] : out;
};
const from32 = (s: string, kind: string) => {
  const set = B32[kind];
  let t = s.replace(/[\s=-]/g, '');
  t = kind === 'z' ? t.toLowerCase() : t.toUpperCase();
  // Crockford reads the letters that look like digits as those digits.
  if (kind === 'crock') t = t.replace(/O/g, '0').replace(/[IL]/g, '1');
  if (!t) throw new Error('Enter some Base32 characters to decode.');
  if ([1, 3, 6].includes(t.length % 8)) throw new Error(`Base32 cannot be ${t.length} characters long. A character is missing or extra.`);
  let [bits, v] = [0, 0];
  const out: number[] = [];
  for (const ch of t) {
    const i = set.indexOf(ch);
    if (i < 0) throw new Error(`“${ch}” is not a character of this Base32 alphabet. Try another alphabet.`);
    v = (v << 5) | i;
    bits += 5;
    if (bits >= 8) {
      bits -= 8;
      out.push((v >>> bits) & 255);
    }
    v &= (1 << bits) - 1;
  }
  return Uint8Array.from(out);
};

const B58: Record<string, string> = {
  btc: '123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz',
  flickr: '123456789abcdefghijkmnopqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ',
  ripple: 'rpshnaf39wBUDNEGHJKLM4PQRST7VWXYZ2bcdeCg65jkm8oFqi1tuvAxyz',
};
const from58 = (s: string, set: string) => {
  const t = [...s.replace(/\s/g, '')];
  if (!t.length) throw new Error('Enter some Base58 characters to decode.');
  const bad = t.find((c) => !set.includes(c));
  if (bad) throw new Error(`“${bad}” is not a character of this Base58 alphabet. Base58 leaves out 0, O, I and l.`);
  // Each leading "zero" character stands for one zero byte.
  const zeros = t.findIndex((c) => c !== set[0]);
  const rest = fromBase(t.slice(zeros < 0 ? t.length : zeros).join(''), set);
  return Uint8Array.from([...Array<number>(zeros < 0 ? t.length : zeros).fill(0), ...rest]);
};
const sha256 = async (b: Uint8Array) => new Uint8Array(await crypto.subtle.digest('SHA-256', b as BufferSource));
const checksum = async (b: Uint8Array) => (await sha256(await sha256(b))).slice(0, 4);

const specs: Specs = {
  'base32-encoder': {
    fields: [
      select('m', 'Convert', [['e', 'Text to Base32'], ['h', 'Hex to Base32'], ['d', 'Base32 to text or hex']]),
      area('t', 'Input', 'Hello, World!', { rows: 4 }),
      select('a', 'Alphabet', [['std', 'Standard (RFC 4648)'], ['hex', 'Base32hex (RFC 4648)'], ['crock', 'Crockford'], ['z', 'z-base-32']]),
      check('p', 'Add = padding', true, { when: (r) => r.m !== 'd' && (r.a === 'std' || r.a === 'hex') }),
    ],
    run: ({ s, b }) => {
      long(s.t);
      if (s.m === 'd') return decoded(from32(s.t, s.a));
      const src = source(s.m, s.t);
      const out = to32(src, B32[s.a]);
      const pad = b.p && (s.a === 'std' || s.a === 'hex');
      const text = pad ? out.padEnd(Math.ceil(out.length / 8) * 8, '=') : out;
      return { rows: [['Bytes', src.length], ['Characters', text.length]], text };
    },
    about: {
      seo: 'Base32 Encoder and Decoder (RFC 4648, Crockford)',
      intro: 'A Base32 encoder and decoder for text or hex bytes, with the standard, Base32hex, Crockford and z-base-32 alphabets and optional padding.',
      notes: [
        'Every five bits become one of 32 characters, so five bytes give eight characters and the result is 60% longer.',
        'Decoding ignores case, spaces, hyphens and missing = signs. Crockford also reads O as 0 and I or L as 1.',
        'Decoded bytes are shown as text when they are valid UTF-8, and as hex otherwise.',
        'The check symbol of Crockford and the Base32 of Bitcoin addresses (Bech32) are left out.',
      ],
      example: 'foobar\nMZXW6YTBOI======',
      faq: [
        ['Is a 2FA secret Base32?', 'Yes. Authenticator apps take the secret in the standard alphabet, usually without padding. Decode it here to see the bytes as hex.'],
        ['Which alphabet should I choose?', 'Standard, unless the other system names one. Base32hex keeps the sort order, Crockford avoids letters that look like digits, and z-base-32 is easier to read aloud.'],
        ['Why does my text fail to decode?', 'It may use another alphabet, or a character was lost in copying. The standard alphabet has no 0, 1, 8 or 9.'],
      ],
    },
  },
  'base58-encoder': {
    fields: [
      select('m', 'Convert', [['e', 'Text to Base58'], ['h', 'Hex to Base58'], ['d', 'Base58 to text or hex']]),
      area('t', 'Input', 'Hello World!', { rows: 4 }),
      select('a', 'Alphabet', [['btc', 'Bitcoin, Solana, IPFS'], ['flickr', 'Flickr'], ['ripple', 'Ripple (XRP)']]),
      check('c', 'Base58Check: add or verify the checksum', false),
    ],
    run: async ({ s, b }) => {
      long(s.t, 10_000);
      const set = B58[s.a];
      if (s.m === 'd') {
        const all = from58(s.t, set);
        if (!b.c) return decoded(all);
        if (all.length < 4) throw new Error('That is too short to hold a checksum. Base58Check ends with four checksum bytes.');
        const body = all.slice(0, -4);
        if (hex(await checksum(body)) !== hex(all.slice(-4))) throw new Error('The checksum does not match. A character is wrong, or this is not Base58Check.');
        return { rows: [['Checksum', 'Correct'], ['Bytes', body.length]], text: hex(body), tone: 'success' };
      }
      const src = source(s.m, s.t);
      const text = toBase(b.c ? Uint8Array.from([...src, ...(await checksum(src))]) : src, set);
      return { rows: [['Bytes', src.length], ['Characters', text.length]], text };
    },
    about: {
      seo: 'Base58 Encoder and Decoder with Base58Check',
      intro: 'A Base58 encoder and decoder for text or hex bytes with the Bitcoin, Flickr and Ripple alphabets, and Base58Check with its checksum verified.',
      notes: [
        'Base58 treats the bytes as one large number and writes it with 58 characters, leaving out 0, O, I and l because they are easy to confuse.',
        'Each zero byte at the start becomes one copy of the first character of the alphabet, which is 1 for Bitcoin.',
        'Base58Check adds the first four bytes of SHA-256 applied twice. When decoding, the checksum is tested and the bytes before it are shown as hex.',
        'It does not build an address from a public key. Give it the version byte and hash yourself.',
      ],
      example: 'Hello World!\n2NEpo7TZRRrLZSi2U',
      faq: [
        ['Is Base58 the same everywhere?', 'No. Bitcoin, Solana and IPFS share one alphabet. Flickr swaps capitals and small letters, and Ripple uses an order of its own.'],
        ['How do I check a Bitcoin address?', 'Choose Base58 to text or hex and tick Base58Check. A legacy address decodes to 21 bytes: one version byte and a 20-byte hash.'],
        ['Does it handle Ripple addresses with a checksum?', 'The alphabet is right, and Ripple uses the same double SHA-256 checksum, so the box works for those too.'],
      ],
    },
  },
  'hex-base64-converter': {
    fields: [
      select('m', 'Convert', [['h', 'Hex to Base64'], ['b', 'Base64 to hex']]),
      area('t', 'Input', '48 65 6c 6c 6f 2c 20 57 6f 72 6c 64 21', { rows: 4 }),
      select('u', 'Base64 kind', [['std', 'Standard (+ and /)'], ['url', 'Base64URL (- and _, no padding)']], 'std', { when: (r) => r.m === 'h' }),
      select('f', 'Hex style', [['plain', '48656c6c6f'], ['upper', '48656C6C6F'], ['space', '48 65 6c 6c 6f'], ['colon', '48:65:6c:6c:6f']], 'plain', { when: (r) => r.m === 'b' }),
    ],
    run: ({ s }) => {
      long(s.t);
      if (s.m === 'h') {
        const src = hexBytes(s.t);
        const out = b64(src);
        return { rows: [['Bytes', src.length]], text: s.u === 'url' ? out.replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '') : out };
      }
      const t = s.t.replace(/\s/g, '');
      const bad = /[^A-Za-z0-9+/_=-]/u.exec(t);
      if (bad) throw new Error(`“${[...t.slice(bad.index)][0]}” is not a Base64 character. Check that the text was copied completely.`);
      const src = fromB64(t);
      if (!src.length) throw new Error('Enter some Base64 to convert.');
      const h = hex(src);
      const text = s.f === 'upper' ? h.toUpperCase() : s.f === 'plain' ? h : h.match(/../g)!.join(s.f === 'space' ? ' ' : ':');
      return { rows: [['Bytes', src.length]], text };
    },
    about: {
      seo: 'Hex to Base64 Converter (and Base64 to Hex)',
      intro: 'A hex to Base64 converter that also turns Base64 or Base64URL back into hex, accepts 0x, spaces and colons, and shows the number of bytes.',
      notes: [
        'Hex writes each byte as two digits and Base64 writes three bytes as four characters, so the same data is a third shorter in Base64.',
        'Hex input may carry 0x, spaces, colons, commas or hyphens. An odd number of digits is reported, not guessed at.',
        'Base64 input may be standard or Base64URL, with or without the = signs at the end.',
        'The bytes are not read as text, so keys, hashes and other binary values pass through unchanged.',
      ],
      example: '48 65 6c 6c 6f\nSGVsbG8=',
      faq: [
        ['When do I need this?', 'When one system shows a key, hash or signature in hex and another wants Base64, as with SHA-256 digests in HTTP headers and integrity attributes.'],
        ['What is Base64URL?', 'The same encoding with - and _ in place of + and /, and without = at the end, so it is safe in links and in JWTs.'],
        ['Why is my hex rejected?', 'It has a character outside 0–9 and a–f, or an odd number of digits. A leading zero may have been dropped.'],
      ],
    },
  },
};

export default specs;
