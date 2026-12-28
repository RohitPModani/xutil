import { adler32, createHMAC, createMD5, createSHA1, createSHA224, createSHA256, createSHA3, createSHA384, createSHA512, crc32, crc64, md5, scrypt, sha1, xxhash32, xxhash64 } from 'hash-wasm';
import { area, fix, linesOf, num, select, showNumber, text, type Cell, type FieldDef, type Specs } from './engine';
import { b64, fromB64, fromHex, hex } from './encode';

const enc = new TextEncoder();
const bytesOf = (s: string, form: string) => (form === 'hex' ? fromHex(s) : form === 'b64' ? fromB64(s) : enc.encode(s));
const url64 = (b: Uint8Array) => b64(b).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const random = (n: number) => crypto.getRandomValues(new Uint8Array(n));
const digits = (s: string) => s.replace(/[\s-]/g, '');
const list = (sample: string, hint?: string): FieldDef => area('t', 'One per line', sample, { rows: 5, hint });
const each = <T>(s: string, f: (line: string) => T): T[] => {
  const l = linesOf(s).map((x) => x.trim()).filter(Boolean);
  if (!l.length) throw new Error('Enter at least one line.');
  if (l.length > 10_000) throw new Error('Enter at most 10,000 lines.');
  return l.map(f);
};
/** One entry as a list of facts, several as a table. */
const verdicts = (head: string, rows: { input: string; ok: boolean; why: string; more?: [string, Cell][] }[]) => ({
  rows: (rows.length === 1 ? [['Valid', rows[0].ok ? 'Yes' : 'No'], ['Reason', rows[0].why], ...(rows[0].more ?? [])] : [['Valid', rows.filter((r) => r.ok).length], ['Not valid', rows.filter((r) => !r.ok).length]]) as [string, Cell][],
  table: rows.length > 1 ? { caption: 'Results', head: [head, 'Valid', 'Reason'], rows: rows.map((r) => [r.input.slice(0, 60), r.ok ? 'Yes' : 'No', r.why]) } : undefined,
});

export const luhn = (d: string) => [...d].reverse().reduce((a, c, i) => a + (i % 2 ? (Number(c) * 2 > 9 ? Number(c) * 2 - 9 : Number(c) * 2) : Number(c)), 0) % 10 === 0;
/** GS1 check digit for the digits before it. */
const gs1 = (d: string) => (10 - ([...d].reverse().reduce((a, c, i) => a + Number(c) * (i % 2 ? 1 : 3), 0) % 10)) % 10;
const isbn10 = (d: string) => {
  const r = (11 - ([...d].reduce((a, c, i) => a + Number(c) * (10 - i), 0) % 11)) % 11;
  return r === 10 ? 'X' : String(r);
};

const IBAN = 'AD24 AE23 AL28 AT20 AZ28 BA20 BE16 BG22 BH22 BR29 BY28 CH21 CR22 CY28 CZ24 DE22 DK18 DO28 EE20 EG29 ES24 FI18 FO18 FR27 GB22 GE22 GI23 GL18 GR27 GT28 HR21 HU28 IE22 IL23 IQ23 IS26 IT27 JO30 KW30 KZ20 LB28 LC32 LI21 LT20 LU20 LV21 LY25 MC27 MD24 ME22 MK19 MR27 MT31 MU30 NL18 NO15 PK24 PL28 PS29 PT25 QA29 RO24 RS22 SA24 SC31 SE24 SI19 SK24 SM27 ST25 SV28 TL23 TN24 TR26 UA29 VA22 VG24 XK20';
const ibanLength = new Map(IBAN.split(' ').map((x) => [x.slice(0, 2), Number(x.slice(2))]));

const NAMESPACES: Record<string, string> = { dns: '6ba7b810-9dad-11d1-80b4-00c04fd430c8', url: '6ba7b811-9dad-11d1-80b4-00c04fd430c8', oid: '6ba7b812-9dad-11d1-80b4-00c04fd430c8', x500: '6ba7b814-9dad-11d1-80b4-00c04fd430c8' };
const parseUuid = (s: string) => {
  const t = s.trim().replace(/^urn:uuid:/i, '').replace(/[{}\s-]/g, '').toLowerCase();
  if (!/^[0-9a-f]{32}$/.test(t)) throw new Error(`“${s.trim().slice(0, 40)}” is not a UUID. It has 32 hex digits, usually in groups of 8-4-4-4-12.`);
  return t;
};
const dashed = (h: string) => h.replace(/^(.{8})(.{4})(.{4})(.{4})(.{12})$/, '$1-$2-$3-$4-$5');
const time = (ms: number): Cell => {
  const d = new Date(ms);
  if (Number.isNaN(d.getTime())) return 'Out of range';
  return { show: d.toISOString().replace('T', ' ').replace('Z', ' UTC'), copy: d.toISOString() };
};

/* Common passwords and words, tried first by every cracking program. */
const COMMON = 'password 123456 12345678 123456789 qwerty abc123 letmein monkey dragon iloveyou admin welcome login master sunshine princess football baseball shadow superman batman trustno1 hello freedom whatever michael jennifer jordan secret summer winter spring autumn love ninja starwars computer internet google test guest root pass user access flower mustang killer pepper cookie cheese banana orange apple india london paris hunter charlie daniel thomas soccer hockey ranger buster ashley bailey jessica pokemon naruto samsung lovely angel money house tiger lion eagle silver golden diamond matrix phoenix chocolate purple forever family friends correct horse battery staple'.split(' ');
const ROWS = ['1234567890', 'qwertyuiop', 'asdfghjkl', 'zxcvbnm', 'abcdefghijklmnopqrstuvwxyz', 'azerty', 'qwertz'];
/** Cheapest cover of the password by known patterns and single random characters, in bits. */
export function passwordBits(p: string): { bits: number; found: string[] } {
  const leet: Record<string, string> = { '0': 'o', '1': 'l', '3': 'e', '4': 'a', '5': 's', '7': 't', '@': 'a', $: 's', '!': 'i' };
  const low = p.toLowerCase();
  const plain = [...low].map((c) => leet[c] ?? c).join('');
  const pool = (/[a-z]/.test(p) ? 26 : 0) + (/[A-Z]/.test(p) ? 26 : 0) + (/\d/.test(p) ? 10 : 0) + (/[^A-Za-z0-9]/.test(p) ? 33 : 0);
  const single = Math.log2(Math.max(10, pool));
  const best = [0];
  const via: { from: number; what: string }[] = [{ from: 0, what: '' }];
  for (let end = 1; end <= p.length; end++) {
    best[end] = best[end - 1] + single;
    via[end] = { from: end - 1, what: '' };
    for (let from = Math.max(0, end - 24); from <= end - 3; from++) {
      const [a, b] = [low.slice(from, end), plain.slice(from, end)];
      let cost = Infinity;
      let what = '';
      const k = COMMON.includes(a) ? COMMON.indexOf(a) : COMMON.indexOf(b);
      if (k >= 0) {
        cost = Math.log2(k + 2) + (a === b ? 0 : 1.5) + (p.slice(from, end) === a ? 0 : 1.5) + 2;
        what = `the common word “${b.length === a.length && k >= 0 ? COMMON[k] : a}”`;
      } else if (/^(.)\1+$/.test(a)) {
        cost = single + Math.log2(a.length);
        what = 'a repeated character';
      } else if (ROWS.some((r) => r.includes(a) || [...r].reverse().join('').includes(a))) {
        cost = 5 + Math.log2(a.length);
        what = `the sequence “${a}”`;
      } else if (/^(19|20)\d\d$/.test(a)) {
        cost = 7;
        what = 'a year';
      } else if (a.length >= 6 && /^(.{3,})\1+$/.test(a)) {
        const unitLen = /^(.{3,}?)\1+$/.exec(a)![1].length;
        cost = single * unitLen + Math.log2(a.length / unitLen);
        what = 'a repeated block';
      }
      if (best[from] + cost < best[end]) {
        best[end] = best[from] + cost;
        via[end] = { from, what };
      }
    }
  }
  const found: string[] = [];
  for (let i = p.length; i > 0; i = via[i].from) if (via[i].what) found.unshift(via[i].what);
  return { bits: best[p.length], found };
}
const howLong = (s: number) => {
  if (s < 1) return 'less than a second';
  const U: [number, string][] = [[31557600e9, 'billion years'], [31557600e6, 'million years'], [31557600, 'years'], [86400, 'days'], [3600, 'hours'], [60, 'minutes'], [1, 'seconds']];
  const [k, l] = U.find(([x]) => s >= x)!;
  return s / k > 1000 && l === 'billion years' ? 'far longer than the universe has existed' : `${showNumber(Math.round(s / k))} ${l}`;
};

const specs: Specs = {
  'hmac-generator': {
    fields: [area('t', 'Message', 'The quick brown fox jumps over the lazy dog', { rows: 5 }), text('k', 'Secret key', 'key'), select('kf', 'Key is', [['text', 'Text'], ['hex', 'Hex'], ['b64', 'Base64']]), select('a', 'Algorithm', ['SHA-256', 'SHA-1', 'SHA-224', 'SHA-384', 'SHA-512', 'SHA3-256', 'SHA3-512', 'MD5']), text('v', 'Compare with', '', { optional: true, hint: 'A signature in hex or Base64.' })],
    run: async ({ s }) => {
      const make = { 'SHA-256': createSHA256, 'SHA-1': createSHA1, 'SHA-224': createSHA224, 'SHA-384': createSHA384, 'SHA-512': createSHA512, 'SHA3-256': () => createSHA3(256), 'SHA3-512': () => createSHA3(512), MD5: createMD5 }[s.a]!;
      const key = bytesOf(s.k, s.kf);
      if (!key.length) throw new Error('Enter a key.');
      const h = await createHMAC(make(), key);
      const out = h.init().update(s.t).digest('binary');
      const v = s.v.trim().replace(/^sha\d+=/i, '');
      const same = v.toLowerCase() === hex(out) || v.replace(/=+$/, '') === b64(out).replace(/=+$/, '') || v === url64(out);
      return { rows: [['Hex', hex(out)], ['Base64', b64(out)], ['Base64 for URLs', url64(out)], ...(v ? ([['Signature matches', same ? 'Yes' : 'No']] as [string, Cell][]) : [])] };
    },
    about: {
      seo: 'HMAC Generator: SHA-256, SHA-512, SHA-1, MD5',
      intro: 'An HMAC generator that signs a message with a secret key using SHA-256, SHA-512, SHA-3 or older hashes, and checks a signature you received.',
      notes: ['An HMAC proves that a message was not changed and comes from someone who knows the key.', 'GitHub, Stripe, Slack and many others sign webhooks this way. Sign the raw body, byte for byte.', 'The `sha256=` in front of GitHub signatures is ignored when comparing.', 'The key never leaves your browser.'],
      example: 'Key: key\nThe quick brown fox jumps over the lazy dog\nf7bc83f430538424b13298e6aa6fb143ef4d59a14946175997479dbc2d1a3cd8',
      faq: [['Why does my signature not match?', 'Usually the body was parsed and written again, or a line break was added. Also check whether the key is text, hex or Base64.'], ['How is it different from a hash?', 'Anyone can make a hash. An HMAC needs the key.'], ['Is HMAC with SHA-1 still safe?', 'It has not been broken, but use SHA-256 for anything new.']],
    },
  },
  'crc32-checksum-calculator': {
    fields: [area('t', 'Input', '123456789', { rows: 5 }), select('f', 'Input is', [['text', 'Text (UTF-8)'], ['hex', 'Hex bytes'], ['b64', 'Base64']])],
    run: async ({ s }) => {
      const b = bytesOf(s.t, s.f);
      const crc16 = (poly: number, init: number, reflect: boolean, xor: number) => {
        let c = init;
        for (const x of b) {
          c ^= reflect ? x : x << 8;
          for (let i = 0; i < 8; i++) c = reflect ? (c & 1 ? (c >>> 1) ^ poly : c >>> 1) : (c & 0x8000 ? (c << 1) ^ poly : c << 1) & 0xffff;
        }
        return ((c ^ xor) & 0xffff).toString(16).padStart(4, '0');
      };
      const c8 = b.reduce((c, x) => {
        c ^= x;
        for (let i = 0; i < 8; i++) c = (c & 0x80 ? (c << 1) ^ 7 : c << 1) & 255;
        return c;
      }, 0);
      const h = await crc32(b);
      return { rows: [['CRC-32', h], ['CRC-32 as a number', String(parseInt(h, 16))], ['CRC-32C (Castagnoli)', await crc32(b, 0x82f63b78)], ['CRC-64 (XZ)', await crc64(b)], ['CRC-16 (ARC)', crc16(0xa001, 0, true, 0)], ['CRC-16 Modbus', crc16(0xa001, 0xffff, true, 0)], ['CRC-16 CCITT-FALSE', crc16(0x1021, 0xffff, false, 0)], ['CRC-16 XMODEM', crc16(0x1021, 0, false, 0)], ['CRC-8', c8.toString(16).padStart(2, '0')], ['Adler-32', await adler32(b)], ['xxHash32', await xxhash32(b)], ['xxHash64', await xxhash64(b)], ['Bytes', b.length]] };
    },
    about: {
      seo: 'CRC32 Checksum Calculator: CRC-16, CRC-8, Adler',
      intro: 'A CRC32 checksum calculator that also gives CRC-32C, CRC-64, four kinds of CRC-16, CRC-8, Adler-32 and xxHash for text, hex or Base64 input.',
      notes: ['CRC-32 is the one used by ZIP, PNG, gzip and Ethernet.', 'Modbus devices send the low byte of the CRC-16 first, so 4b37 appears as 37 4B on the wire.', 'Checksums find transmission errors. They do not protect against tampering.'],
      example: '123456789\nCRC-32 cbf43926, CRC-16 Modbus 4b37',
      faq: [['Which CRC-16 do I need?', 'Look up the check value for the text 123456789 in the manual of your device and compare it with the list.'], ['Can two files have the same CRC?', 'Yes, by chance once in about four billion for CRC-32, and easily on purpose. Use SHA-256 for security.'], ['Why is my hex input read as text?', 'Choose “Hex bytes” in the menu. Spaces and 0x are allowed.']],
    },
  },
  'pbkdf2-generator': {
    fields: [text('p', 'Password', 'password'), text('k', 'Salt', 'salt', { hint: 'Use a random salt for each password.' }), select('kf', 'Salt is', [['text', 'Text'], ['hex', 'Hex'], ['b64', 'Base64']]), select('a', 'Function', [['SHA-256', 'PBKDF2, SHA-256'], ['SHA-1', 'PBKDF2, SHA-1'], ['SHA-512', 'PBKDF2, SHA-512'], ['scrypt', 'scrypt']]), num('i', 'Iterations', 1000, { min: 1, max: 1_000_000, int: true, when: (r) => r.a !== 'scrypt' }), select('n', 'Cost (N)', ['1024', '4096', '16384', '32768', '65536'], '16384', { when: (r) => r.a === 'scrypt' }), num('l', 'Key length (bytes)', 32, { min: 1, max: 1024, int: true })],
    run: async ({ n, s }) => {
      const salt = bytesOf(s.k, s.kf);
      if (!salt.length) throw new Error('Enter a salt.');
      const out = s.a === 'scrypt' ? await scrypt({ password: s.p, salt, costFactor: Number(s.n), blockSize: 8, parallelism: 1, hashLength: n.l, outputType: 'binary' }) : new Uint8Array(await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: s.a, salt, iterations: n.i }, await crypto.subtle.importKey('raw', new TextEncoder().encode(s.p), 'PBKDF2', false, ['deriveBits']), n.l * 8));
      return { rows: [['Key in hex', hex(out)], ['Key in Base64', b64(out)], ['Bits', n.l * 8]], note: s.a !== 'scrypt' && n.i < 100_000 ? 'For storing real passwords OWASP asks for 600,000 iterations with SHA-256, or 210,000 with SHA-512.' : undefined };
    },
    about: {
      seo: 'PBKDF2 and scrypt Key Generator',
      intro: 'A PBKDF2 and scrypt generator that derives an encryption key from a password and salt, with the hash, iterations, cost and length you choose.',
      notes: ['The same password, salt and settings always give the same key.', 'Many iterations slow down attackers who try millions of passwords.', 'scrypt also needs memory (128 × N × 8 bytes), which makes attacks with graphics cards more expensive.'],
      example: 'password, salt, 1 iteration of SHA-1, 20 bytes\n0c60c80f961f0e71f3a9b524af6012062fe037a6',
      faq: [['Which should I use for passwords?', 'Argon2id first, then scrypt or bcrypt. PBKDF2 is right where a standard such as FIPS demands it.'], ['How long should the salt be?', 'At least 16 random bytes, different for every password.'], ['Does the page slow down with many iterations?', 'Yes. A million can take a second on a phone, and slowness is the point of the method.']],
    },
  },
  'password-strength-checker': {
    fields: [text('p', 'Password', 'Summer2024!', { hint: 'Checked on this page only. Nothing is sent.' })],
    run: ({ s }) => {
      if (s.p.length > 200) throw new Error('Enter at most 200 characters.');
      const { bits, found } = passwordBits(s.p);
      const guesses = 2 ** (bits - 1);
      const level = bits < 28 ? 'Very weak' : bits < 40 ? 'Weak' : bits < 60 ? 'Fair' : bits < 80 ? 'Strong' : 'Very strong';
      const tips = [s.p.length < 12 ? 'make it longer' : '', found.length ? 'avoid known patterns' : ''].filter(Boolean);
      return { rows: [['Strength', level], ['Entropy, about', `${fix(bits, 1)} bits`], ['Length', s.p.length], ['Cracked offline, fast hash (10 billion a second)', howLong(guesses / 1e10)], ['Cracked offline, bcrypt (10,000 a second)', howLong(guesses / 1e4)], ['Guessed online (10 a second)', howLong(guesses / 10)], ['Patterns found', found.length ? [...new Set(found)].join(', ') : 'None']], note: tips.length ? `To improve it, ${tips.join(' and ')}. Four or more random words work well.` : undefined };
    },
    about: {
      seo: 'Password Strength Checker (Works Offline)',
      intro: 'A password strength checker that looks for common words, keyboard patterns, years and repeats, and estimates how long an attacker would need.',
      notes: ['Replacing letters by signs, as in P@ssw0rd, hardly helps. Cracking programs try it first.', 'Length counts most. Four random words beat eight mixed characters and are easier to remember.', 'The check runs in your browser. Even so, never type a password you use into a website you do not trust.'],
      example: 'Summer2024!\nVery weak: a common word and a year',
      faq: [['What makes a good password?', 'It is long, random and used in one place only. Let a password manager make and remember it.'], ['How accurate are the times?', 'They are rough. They assume the attacker knows the usual tricks and has the hashed password.'], ['Has my password been leaked?', 'This page cannot tell, because it does not go online. Your password manager or haveibeenpwned.com can.']],
    },
  },
  'uuid-decoder': {
    fields: [text('u', 'UUID', '018f4e6c-7a3b-7c1d-9e2f-3a4b5c6d7e8f')],
    run: ({ s }) => {
      const h = parseUuid(s.u);
      const v = parseInt(h[12], 16);
      const variant = parseInt(h[16], 16);
      const rfc = variant >= 8 && variant < 12;
      const names: Record<number, string> = { 1: 'Time and node', 2: 'DCE security', 3: 'Name, MD5', 4: 'Random', 5: 'Name, SHA-1', 6: 'Time, sortable', 7: 'Unix time, sortable', 8: 'Custom' };
      const special = /^0+$/.test(h) ? 'Nil UUID (all zeros)' : /^f+$/.test(h) ? 'Max UUID (all ones)' : '';
      const rows: [string, Cell][] = [['Standard form', dashed(h)], ['Version', special || (rfc && names[v] ? `${v}: ${names[v]}` : 'Unknown')], ['Variant', rfc ? 'RFC 9562' : variant < 8 ? 'NCS, historic' : variant < 14 ? 'Microsoft, historic' : 'Reserved']];
      if (rfc && !special) {
        if (v === 7) rows.push(['Created', time(parseInt(h.slice(0, 12), 16))]);
        if (v === 1 || v === 6) {
          const t = v === 1 ? h.slice(13, 16) + h.slice(8, 12) + h.slice(0, 8) : h.slice(0, 12) + h.slice(13, 16);
          rows.push(['Created', time(Number((BigInt(`0x${t}`) - 122192928000000000n) / 10000n))], ['Clock sequence', parseInt(h.slice(16, 20), 16) & 0x3fff], ['Node', h.slice(20).match(/../g)!.join(':')], ['Node is', parseInt(h.slice(20, 22), 16) & 1 ? 'Random' : 'A MAC address']);
        }
      }
      rows.push(['Without dashes', h], ['As a number', String(BigInt(`0x${h}`))], ['Base64', b64(fromHex(h))], ['Upper case', dashed(h).toUpperCase()], ['URN', `urn:uuid:${dashed(h)}`]);
      return { rows };
    },
    about: {
      seo: 'UUID Decoder: Version, Time and Validity',
      intro: 'A UUID decoder that validates an ID, tells its version and variant, and reads the creation time from versions 1, 6 and 7, and the MAC address.',
      notes: ['The version is the 13th hex digit. Version 4 is random and holds no further information.', 'Versions 1, 6 and 7 reveal when they were made, and version 1 often which computer made them.', 'Forms without dashes, in braces or as a URN are accepted.'],
      example: '018f4e6c-7a3b-7c1d-9e2f-3a4b5c6d7e8f\nVersion 7, created 6 May 2024',
      faq: [['What is the difference between a UUID and a GUID?', 'None in practice. GUID is the name used by Microsoft.'], ['Which version should I use in a database?', 'Version 7, because it sorts by time and keeps indexes compact. Use version 4 if the time must stay hidden.'], ['Can two UUIDs collide?', 'With version 4 you would need to make a billion a second for about 85 years to reach a 50% chance.']],
    },
  },
  'uuid-v5-generator': {
    fields: [select('v', 'Version', [['5', '5 (SHA-1)'], ['3', '3 (MD5)']]), select('ns', 'Namespace', [['dns', 'DNS'], ['url', 'URL'], ['oid', 'OID'], ['x500', 'X.500'], ['own', 'Your own UUID']]), text('own', 'Namespace UUID', '6ba7b810-9dad-11d1-80b4-00c04fd430c8', { when: (r) => r.ns === 'own' }), area('t', 'Names, one per line', 'www.example.com\nexample.org', { rows: 5 })],
    run: async ({ s }) => {
      const ns = fromHex(parseUuid(s.ns === 'own' ? s.own : NAMESPACES[s.ns]));
      const names = each(s.t, (x) => x);
      const out = await Promise.all(names.map(async (x) => {
        const b = enc.encode(x);
        const all = new Uint8Array(16 + b.length);
        all.set(ns);
        all.set(b, 16);
        const h = (await (s.v === '5' ? sha1(all) : md5(all))).slice(0, 32);
        return dashed(h.slice(0, 12) + s.v + h.slice(13, 16) + ((parseInt(h[16], 16) & 3) | 8).toString(16) + h.slice(17));
      }));
      return { text: out.join('\n'), textLabel: 'UUIDs', table: { caption: 'By name', head: ['Name', 'UUID'], rows: names.map((x, i) => [x, out[i]]) } };
    },
    about: {
      seo: 'UUID v5 and v3 Generator from a Name',
      intro: 'A UUID v5 generator that turns names, URLs or domains into fixed UUIDs: the same name and namespace always give the same ID, in any language.',
      notes: ['Version 5 hashes the namespace and the name with SHA-1, version 3 with MD5. Prefer 5.', 'Useful for stable IDs when importing data twice, or for linking systems without a lookup table.', 'Spaces at the ends of a line are removed. Capitals matter.'],
      example: 'DNS, www.example.com\n2ed6657d-e927-568b-95e1-2665a8aea6a2',
      faq: [['Can the name be recovered?', 'Not directly, but anyone can test guesses. Do not use it to hide email addresses.'], ['Which namespace should I use?', 'DNS and URL for those, or a random UUID of your own that you use as the namespace for your project.'], ['Do other libraries give the same result?', 'Yes, all that follow RFC 9562.']],
    },
  },
  'snowflake-id-decoder': {
    fields: [text('v', 'ID', '175928847299117063'), select('e', 'From', [['d', 'Discord'], ['x', 'X (Twitter)'], ['i', 'Instagram'], ['c', 'Other epoch']]), num('ep', 'Epoch (Unix ms)', 0, { min: 0, max: 4e12, int: true, when: (r) => r.e === 'c' })],
    run: ({ n, s }) => {
      const t = s.v.trim();
      if (!/^\d{1,20}$/.test(t) || BigInt(t) >= 1n << 64n) throw new Error('Enter the ID as a whole number of up to 20 digits.');
      const id = BigInt(t);
      const insta = s.e === 'i';
      const epoch = { d: 1420070400000, x: 1288834974657, i: 1314220021721, c: n.ep }[s.e]!;
      const ms = Number(id >> (insta ? 23n : 22n)) + epoch;
      const rows: [string, Cell][] = [['Created', time(ms)], ['Unix time (ms)', String(ms)]];
      if (insta) rows.push(['Shard', Number((id >> 10n) & 0x1fffn)], ['Sequence', Number(id & 0x3ffn)]);
      else if (s.e === 'd') rows.push(['Worker', Number((id >> 17n) & 31n)], ['Process', Number((id >> 12n) & 31n)], ['Sequence', Number(id & 4095n)]);
      else rows.push(['Datacentre', Number((id >> 17n) & 31n)], ['Machine', Number((id >> 12n) & 31n)], ['Sequence', Number(id & 4095n)]);
      if (s.e === 'd') rows.push(['Discord timestamp', `<t:${Math.floor(ms / 1000)}:F>`]);
      return { rows, note: ms < epoch + 1000 ? 'This ID is very small, so it is probably not a snowflake.' : undefined };
    },
    about: {
      seo: 'Snowflake ID Decoder: Discord, X, Instagram',
      intro: 'A snowflake ID decoder that finds out when a Discord user, server or message, a post on X or an Instagram photo was created, from its ID alone.',
      notes: ['A snowflake is a 64-bit number whose first 42 bits are the time in milliseconds since a start chosen by the service.', 'To copy an ID in Discord switch on developer mode, then right-click a user, server or message.', 'X uses them since November 2010. Older IDs are simple counters.'],
      example: 'Discord 175928847299117063\n30 April 2016, 11:18:25 UTC',
      faq: [['Can I see how old an account is?', 'On Discord yes, from the user ID. On X only newer accounts have snowflake IDs.'], ['Why are IDs sent as text in JSON?', 'JavaScript numbers are exact only up to 2⁵³, so the last digits would change.'], ['Does this look anything up?', 'No. The date is part of the number itself.']],
    },
  },
  'credit-card-validator': {
    fields: [list('4111 1111 1111 1111', 'Use test numbers. Nothing leaves this page.')],
    run: ({ s }) => verdicts('Number', each(s.t, (line) => {
      const d = digits(line);
      const brand = ([['Visa', /^4/, [13, 16, 19]], ['Mastercard', /^(5[1-5]|2(22[1-9]|2[3-9]|[3-6]|7[01]|720))/, [16]], ['American Express', /^3[47]/, [15]], ['Discover', /^(6011|65|64[4-9])/, [16, 19]], ['RuPay', /^(60|81|82|508)/, [16]], ['Diners Club', /^3(0[0-5]|[689])/, [14, 15, 16, 19]], ['JCB', /^35(2[89]|[3-8])/, [16, 17, 18, 19]], ['UnionPay', /^62/, [16, 17, 18, 19]], ['Maestro', /^(5018|5020|5038|5893|6304|6759|676[1-3])/, [12, 13, 14, 15, 16, 17, 18, 19]]] as [string, RegExp, number[]][]).find(([, re]) => re.test(d));
      const shown = d.replace(/\d(?=\d{4})/g, '•');
      const more: [string, Cell][] = [['Network', brand?.[0] ?? 'Unknown'], ['Digits', d.length], ['First six (BIN)', d.slice(0, 6)]];
      if (!/^\d+$/.test(d)) return { input: line, ok: false, why: 'Only digits, spaces and dashes are allowed' };
      if (d.length < 12 || d.length > 19) return { input: shown, ok: false, why: `Has ${d.length} digits instead of 12 to 19`, more };
      if (!luhn(d)) return { input: shown, ok: false, why: 'The check digit is wrong, so a digit was probably mistyped', more };
      return { input: shown, ok: !brand || brand[2].includes(d.length), why: !brand || brand[2].includes(d.length) ? 'The check digit is right' : `The length does not fit ${brand[0]}`, more };
    })),
    about: {
      seo: 'Credit Card Number Validator (Luhn Check)',
      intro: 'A credit card number validator that checks the Luhn digit and length and names the network, for testing payment forms and finding typing errors.',
      notes: ['A valid number is only well-formed. It does not mean that the card exists or can pay.', 'Use the public test numbers of your payment provider, such as 4111 1111 1111 1111. Do not type real cards into tools you do not need.', 'The Luhn check catches every single wrong digit and nearly every swap of neighbours.'],
      example: '4111 1111 1111 1111\nValid, Visa',
      faq: [['How does the Luhn check work?', 'From the right, double every second digit, subtract 9 if the result is above 9, and add everything up. The sum must end in 0.'], ['Is the number sent anywhere?', 'No. The check is a small sum in your browser, and the page works offline.'], ['Can it tell me the bank?', 'No. That needs a database of the first six to eight digits.']],
    },
  },
  'iban-validator': {
    lead: false,
    fields: [list('DE89 3704 0044 0532 0130 00\nGB82 WEST 1234 5698 7654 32\nFR14 2004 1010 0505 0001 3M02 607')],
    run: ({ s }) => verdicts('IBAN', each(s.t, (line) => {
      const t = line.replace(/^IBAN:?/i, '').replace(/[\s.-]/g, '').toUpperCase();
      const nice = t.replace(/.{4}(?=.)/g, '$& ');
      if (!/^[A-Z]{2}\d{2}[A-Z0-9]+$/.test(t)) return { input: line, ok: false, why: 'It must start with a country code and two digits' };
      const len = ibanLength.get(t.slice(0, 2));
      if (!len) return { input: nice, ok: false, why: `${t.slice(0, 2)} does not use IBANs` };
      if (t.length !== len) return { input: nice, ok: false, why: `Has ${t.length} characters instead of ${len} for ${t.slice(0, 2)}` };
      const r = [...t.slice(4) + t.slice(0, 4)].reduce((a, c) => { const v = parseInt(c, 36); return (a * (v > 9 ? 100 : 10) + v) % 97; }, 0);
      const country = new Intl.DisplayNames(['en'], { type: 'region' }).of(t.slice(0, 2)) ?? t.slice(0, 2);
      return { input: nice, ok: r === 1, why: r === 1 ? `Well-formed, ${country}` : 'The check digits are wrong, so a character was probably mistyped', more: [['Country', country], ['Check digits', t.slice(2, 4)], ['Account part (BBAN)', t.slice(4)], ['In print', nice], ['Without spaces', t]] };
    })),
    about: {
      seo: 'IBAN Validator: Check One or a Whole List',
      intro: 'An IBAN validator that checks country, length and check digits for one account number or a whole list, and formats them in groups of four.',
      notes: ['The check digits catch practically every typing error.', 'A valid IBAN need not belong to an open account. Only the bank knows that.', 'More than 80 countries use IBANs. The US, India, China, Canada and Australia do not.'],
      example: 'DE89 3704 0044 0532 0130 00\nValid, Germany',
      faq: [['How is the check done?', 'The first four characters move to the end, letters become numbers from 10 to 35, and the result divided by 97 must leave 1.'], ['Is it safe to give out my IBAN?', 'Others need it to pay you. Direct debits with it can be disputed, but check your statements.'], ['Are my account numbers uploaded?', 'No, everything is checked in your browser.']],
    },
  },
  'isbn-converter': {
    lead: false,
    fields: [list('978-0-306-40615-7\n0-8044-2957-X')],
    run: ({ s }) => {
      const rows = each(s.t, (line) => {
        const d = digits(line.replace(/^ISBN(-1[03])?:?\s*/i, '')).toUpperCase();
        if (/^\d{9}[\dX]$/.test(d)) {
          const ok = isbn10(d.slice(0, 9)) === d[9];
          const b = `978${d.slice(0, 9)}`;
          return { input: line, ok, why: ok ? 'ISBN-10' : `The check digit should be ${isbn10(d.slice(0, 9))}`, ten: ok ? d : '', full: ok ? b + gs1(b) : '' };
        }
        if (/^97[89]\d{10}$/.test(d)) {
          const ok = gs1(d.slice(0, 12)) === Number(d[12]);
          return { input: line, ok, why: ok ? 'ISBN-13' : `The check digit should be ${gs1(d.slice(0, 12))}`, ten: ok && d.startsWith('978') ? d.slice(3, 12) + isbn10(d.slice(3, 12)) : ok ? 'None for 979' : '', full: ok ? d : '' };
        }
        return { input: line, ok: false, why: 'An ISBN has 10 digits, or 13 that start with 978 or 979', ten: '', full: '' };
      });
      const one = rows.length === 1 ? rows[0] : null;
      return { rows: one ? [['Valid', one.ok ? 'Yes' : 'No'], ['Reason', one.why], ...(one.ok ? ([['ISBN-13', one.full], ['ISBN-10', one.ten]] as [string, Cell][]) : [])] : [['Valid', rows.filter((r) => r.ok).length], ['Not valid', rows.filter((r) => !r.ok).length]], table: one ? undefined : { caption: 'Results', head: ['Input', 'Valid', 'ISBN-13', 'ISBN-10', 'Reason'], rows: rows.map((r) => [r.input.slice(0, 40), r.ok ? 'Yes' : 'No', r.full || '–', r.ten || '–', r.why]) } };
    },
    about: {
      seo: 'ISBN Converter and Validator (ISBN-10 to 13)',
      intro: 'An ISBN converter that turns ISBN-10 into ISBN-13 and back, checks the last digit, and works on one number or a whole list of books.',
      notes: ['ISBN-13 is 978 in front of the first nine digits of the ISBN-10, with a new check digit.', 'Numbers that start with 979 have no ISBN-10.', 'An X at the end of an ISBN-10 stands for 10.'],
      example: '0-306-40615-2\n9780306406157',
      faq: [['Where do I find the ISBN?', 'On the back cover above the barcode and on the copyright page.'], ['When did ISBNs get 13 digits?', 'On 1 January 2007. Older books carry ten.'], ['Can I look up the title here?', 'No, that needs an online catalogue such as Open Library.']],
    },
  },
  'barcode-check-digit-calculator': {
    fields: [list('400638133393\n4006381333931\n03600029145', 'With or without the check digit. 13 digits are read as a complete EAN-13.')],
    run: ({ s }) => {
      const kinds: Record<number, string> = { 8: 'EAN-8', 12: 'UPC-A', 13: 'EAN-13', 14: 'GTIN-14', 18: 'SSCC' };
      const rows = each(s.t, (line): Cell[] => {
        const d = digits(line);
        if (!/^\d+$/.test(d)) return [line.slice(0, 40), '–', '–', 'Only digits are allowed'];
        const full = kinds[d.length] && gs1(d.slice(0, -1)) === Number(d.at(-1));
        if (full) return [d, d, kinds[d.length], 'The check digit is right'];
        // Read by what is common: 12 digits as an EAN-13 without its last, 13 as an EAN-13 with a wrong one.
        if (kinds[d.length + 1] && d.length !== 13) return [d, d + gs1(d), kinds[d.length + 1], `Check digit ${gs1(d)} added`];
        if (kinds[d.length]) return [d, d.slice(0, -1) + gs1(d.slice(0, -1)), kinds[d.length], `Wrong: the check digit should be ${gs1(d.slice(0, -1))}`];
        return [d.slice(0, 40), '–', '–', `${d.length} digits is not a barcode length`];
      });
      return rows.length === 1 ? { rows: [['Full number', rows[0][1]], ['Type', rows[0][2]], ['Result', rows[0][3]]] } : { rows: [['Numbers', rows.length]], table: { caption: 'Results', head: ['Input', 'Full number', 'Type', 'Result'], rows } };
    },
    about: {
      seo: 'Barcode Check Digit Calculator: EAN, UPC, GTIN',
      intro: 'A barcode check digit calculator for EAN-13, EAN-8, UPC-A, GTIN-14 and SSCC that adds the missing last digit or checks the one you have.',
      notes: ['From the right, digits are multiplied by 3 and 1 in turn and added. The check digit fills the sum up to the next ten.', 'Twelve digits are read as a UPC-A if its check digit is right, and otherwise as an EAN-13 without one.', 'To make the picture, use the barcode generator.'],
      example: '400638133393\n4006381333931, EAN-13',
      faq: [['Can I make up a number for my product?', 'Only for use inside your own shop, with a number that starts with 2. For trade you need one from GS1.'], ['Do the first digits show where a product was made?', 'No, only which national GS1 office gave out the number.'], ['What is the difference between UPC and EAN?', 'UPC-A has 12 digits. With a zero in front it becomes a valid EAN-13.']],
    },
  },
  'vin-decoder': {
    lead: false,
    fields: [text('v', 'VIN', '1HGCM82633A004352')],
    run: ({ s }) => {
      const v = s.v.trim().toUpperCase().replace(/[\s-]/g, '');
      if (!/^[A-HJ-NPR-Z0-9]{17}$/.test(v)) throw new Error('A VIN has 17 letters and digits, without I, O and Q.');
      const val = (c: string) => (/\d/.test(c) ? Number(c) : '12345678_12345_7_923456789'.split('')[c.charCodeAt(0) - 65] === '_' ? 0 : Number('12345678_12345_7_923456789'[c.charCodeAt(0) - 65]));
      const r = [...v].reduce((a, c, i) => a + val(c) * [8, 7, 6, 5, 4, 3, 2, 10, 0, 9, 8, 7, 6, 5, 4, 3, 2][i], 0) % 11;
      const want = r === 10 ? 'X' : String(r);
      const c = v[0];
      const region = /[A-H]/.test(c) ? 'Africa' : /[J-R]/.test(c) ? 'Asia' : /[S-Z]/.test(c) ? 'Europe' : /[1-5]/.test(c) ? 'North America' : /[67]/.test(c) ? (c === '7' ? 'North America or Oceania' : 'Oceania') : 'South America';
      const country = ({ 1: 'United States', 2: 'Canada', 3: 'Mexico', 4: 'United States', 5: 'United States', J: 'Japan', L: 'China', W: 'Germany' } as Record<string, string>)[c] ?? ([[/^M[A-E]/, 'India'], [/^K[L-R]/, 'South Korea'], [/^S[A-M]/, 'United Kingdom'], [/^V[F-R]/, 'France'], [/^V[S-W]/, 'Spain'], [/^Z[A-R]/, 'Italy'], [/^Y[S-W]/, 'Sweden'], [/^T[M-P]/, 'Czechia'], [/^TR/, 'Hungary'], [/^SU/, 'Poland'], [/^9[A-E]/, 'Brazil'], [/^93/, 'Brazil'], [/^NM/, 'Turkey']] as [RegExp, string][]).find(([re]) => re.test(v))?.[1] ?? 'Not in the short list here';
      const makers: Record<string, string> = { '1HG': 'Honda', '1FA': 'Ford', '1FT': 'Ford trucks', '1G1': 'Chevrolet', '1C4': 'Chrysler', '2HG': 'Honda', '2T1': 'Toyota', '3VW': 'Volkswagen', '4T1': 'Toyota', '5YJ': 'Tesla', '7SA': 'Tesla', LRW: 'Tesla', XP7: 'Tesla', JHM: 'Honda', JTD: 'Toyota', JN1: 'Nissan', KMH: 'Hyundai', KNA: 'Kia', MA1: 'Mahindra', MA3: 'Maruti Suzuki', MAT: 'Tata Motors', MAL: 'Hyundai India', MBJ: 'Toyota Kirloskar', SAL: 'Land Rover', SAJ: 'Jaguar', TMB: 'Škoda', VF1: 'Renault', VF3: 'Peugeot', VF7: 'Citroën', VSS: 'SEAT', WAU: 'Audi', WBA: 'BMW', WDB: 'Mercedes-Benz', WDD: 'Mercedes-Benz', WP0: 'Porsche', WVW: 'Volkswagen', YV1: 'Volvo', ZFA: 'Fiat', ZFF: 'Ferrari' };
      const y = 'ABCDEFGHJKLMNPRSTVWXY123456789'.indexOf(v[9]);
      return { rows: [['Region', region], ['Country', country], ['Manufacturer', makers[v.slice(0, 3)] ?? `Code ${v.slice(0, 3)}`], ['Model year', y < 0 ? 'Not given' : /[1-5]/.test(c) ? (/\d/.test(v[6]) ? String(1980 + y) : String(2010 + y)) : `${1980 + y} or ${2010 + y}`], ['Check digit', v[8] === want ? 'Right' : /[1-5]/.test(c) ? `Wrong: ${v[8]} instead of ${want}` : 'Not used by this maker'], ['Vehicle part (VDS)', v.slice(3, 9)], ['Plant code', v[10]], ['Serial number', v.slice(11)]] };
    },
    about: {
      seo: 'VIN Decoder: Country, Maker, Year, Check Digit',
      intro: 'A VIN decoder that reads region, country, manufacturer, model year, plant and serial number from a vehicle number and verifies the check digit.',
      notes: ['The first three characters name the maker, the next six the model and engine, and the last eight the single car.', 'The check digit in ninth place is only required in North America. European makers often put a Z there.', 'The letter for the model year repeats every 30 years, and is not used by every maker outside North America.'],
      example: '1HGCM82633A004352\nHonda, United States, 2003, check digit right',
      faq: [['Where do I find the VIN?', 'At the bottom of the windscreen on the driver’s side, on the door frame and in the registration papers.'], ['Can I see accidents or the owner?', 'No. This page only reads what is in the number. A history report needs a paid service.'], ['Why are I, O and Q missing?', 'They look too much like 1 and 0.']],
    },
  },
  'imei-validator': {
    fields: [list('490154203237518', 'Dial *#06# to see the IMEI of a phone.')],
    run: ({ s }) => verdicts('IMEI', each(s.t, (line) => {
      const d = line.replace(/[\s/.-]/g, '');
      if (!/^\d+$/.test(d)) return { input: line, ok: false, why: 'Only digits are allowed' };
      const more: [string, Cell][] = [['Type code (TAC)', d.slice(0, 8)], ['Serial number', d.slice(8, 14)]];
      if (d.length === 14) {
        const c = [...'0123456789'].find((x) => luhn(d + x))!;
        return { input: line, ok: true, why: `Without a check digit, which would be ${c}`, more: [...more, ['Full IMEI', d + c]] };
      }
      if (d.length === 16) return { input: line, ok: true, why: 'An IMEISV, which ends in the software version and has no check digit', more: [...more, ['Software version', d.slice(14)]] };
      if (d.length !== 15) return { input: line, ok: false, why: `Has ${d.length} digits instead of 15` };
      return { input: line, ok: luhn(d), why: luhn(d) ? 'The check digit is right' : 'The check digit is wrong, so a digit was probably mistyped', more: [...more, ['Check digit', d[14]]] };
    })),
    about: {
      seo: 'IMEI Validator: Check Digit and TAC',
      intro: 'An IMEI validator that checks the last digit of a phone’s serial number, splits it into type code and serial, and adds a missing check digit.',
      notes: ['The first eight digits, the TAC, stand for the model of the phone.', 'A number can be valid and the phone still stolen or blocked. That needs the database of your network or the police.', 'An IMEISV has 16 digits and ends in the software version.'],
      example: '490154203237518\nValid, TAC 49015420',
      faq: [['How do I find my IMEI?', 'Dial *#06#, or look in the settings under “About”, on the box or in the SIM tray.'], ['Should I share it?', 'Only with your network, insurer or the police. Do not post it, for example in a sales listing.'], ['Why does my phone have two?', 'One for each SIM.']],
    },
  },
  'pkce-generator': {
    fields: [num('n', 'Verifier length', 64, { min: 43, max: 128, int: true }), text('v', 'Your own verifier', '', { optional: true, hint: 'Leave empty for a random one.' })],
    action: 'New verifier',
    run: async ({ n, s }) => {
      const set = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';
      const v = s.v.trim() || Array.from(random(n.n), (x) => set[x & 63]).join('');
      if (!/^[\w.~-]{43,128}$/.test(v)) throw new Error('A verifier has 43 to 128 letters, digits, or the signs - . _ and ~.');
      const h = (await createSHA256()).init().update(v).digest('binary');
      return { rows: [['Code verifier', v], ['Code challenge (S256)', url64(h)], ['State', url64(random(16))], ['Nonce', url64(random(16))], ['Query for the login page', `code_challenge=${url64(h)}&code_challenge_method=S256`], ['Later, for the token', `code_verifier=${encodeURIComponent(v)}`]] };
    },
    about: {
      seo: 'PKCE Generator: Code Verifier and Challenge',
      intro: 'A PKCE generator that makes a random code verifier and its S256 challenge for OAuth 2.0 logins, with state and nonce, to test your integration.',
      how: ['Take a random verifier, or enter the one you want to check.', 'Send the challenge with the login request.', 'Send the verifier with the code when you ask for the token. The server hashes it and compares.'],
      notes: ['PKCE stops someone who steals the code from using it, since they do not have the verifier.', 'The challenge is the SHA-256 of the verifier in Base64 for URLs, without padding.', 'In a real app make a new verifier for every login, in the app itself.'],
      example: 'dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk\nE9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM',
      faq: [['Do I need PKCE with a client secret?', 'Yes. OAuth 2.1 asks for it in every authorisation code flow.'], ['Should I use the plain method?', 'No, only S256. Plain sends the verifier itself.'], ['Why does the server say invalid_grant?', 'The verifier does not match the challenge. Often the app made a new one after the redirect.']],
    },
  },
  'sri-hash-generator': {
    fields: [area('t', 'Content of the file', "alert('Hello, world.');", { rows: 7, hint: 'Paste it exactly. Every space and line break counts.' }), text('u', 'URL of the file', 'https://cdn.example.com/script.js', { optional: true })],
    run: async ({ s }) => {
      const h = async (make: () => ReturnType<typeof createSHA256>) => b64((await make()).init().update(s.t).digest('binary'));
      const [a, b, c] = [await h(createSHA256), await h(createSHA384), await h(createSHA512)];
      const u = s.u.trim().replace(/&/g, '&amp;').replace(/"/g, '&quot;') || 'https://cdn.example.com/script.js';
      const css = /\.css(\?|$)/i.test(u);
      return { rows: [['SHA-384 (usual)', `sha384-${b}`], ['SHA-256', `sha256-${a}`], ['SHA-512', `sha512-${c}`]], text: css ? `<link rel="stylesheet" href="${u}" integrity="sha384-${b}" crossorigin="anonymous">` : `<script src="${u}" integrity="sha384-${b}" crossorigin="anonymous"></script>`, textLabel: 'Tag' };
    },
    about: {
      seo: 'SRI Hash Generator for Scripts and Styles',
      intro: 'An SRI hash generator that makes the integrity attribute for scripts and style sheets from a CDN, so browsers refuse a file that was changed.',
      notes: ['The browser hashes the file it receives and runs it only if the hash matches.', '`crossorigin="anonymous"` is needed for files from another domain.', 'Only use it for addresses with a fixed version. A file that is updated in place would stop working.'],
      example: "alert('Hello, world.');\nsha384-H8BRh8j48O9oYatfu5AZzq6A9RINhZO5H16dQZngK7T62em8MUt1FLm52t+eX6xO",
      faq: [['How do I hash a file on the command line?', '`openssl dgst -sha384 -binary file.js | openssl base64 -A`'], ['The hash does not match. Why?', 'Pasting can change line endings, and some CDNs send different versions to different browsers.'], ['Can I use it for the CSP header?', 'Yes. The same hashes work in script-src for inline scripts.']],
    },
  },
  'gstin-validator': {
    fields: [list('27AAPFU0939F1ZV', 'GSTIN, PAN, TAN or IFSC.')],
    run: ({ s }) => {
      const STATES: Record<string, string> = { '01': 'Jammu and Kashmir', '02': 'Himachal Pradesh', '03': 'Punjab', '04': 'Chandigarh', '05': 'Uttarakhand', '06': 'Haryana', '07': 'Delhi', '08': 'Rajasthan', '09': 'Uttar Pradesh', 10: 'Bihar', 11: 'Sikkim', 12: 'Arunachal Pradesh', 13: 'Nagaland', 14: 'Manipur', 15: 'Mizoram', 16: 'Tripura', 17: 'Meghalaya', 18: 'Assam', 19: 'West Bengal', 20: 'Jharkhand', 21: 'Odisha', 22: 'Chhattisgarh', 23: 'Madhya Pradesh', 24: 'Gujarat', 25: 'Daman and Diu (old)', 26: 'Dadra, Nagar Haveli, Daman and Diu', 27: 'Maharashtra', 28: 'Andhra Pradesh (old)', 29: 'Karnataka', 30: 'Goa', 31: 'Lakshadweep', 32: 'Kerala', 33: 'Tamil Nadu', 34: 'Puducherry', 35: 'Andaman and Nicobar Islands', 36: 'Telangana', 37: 'Andhra Pradesh', 38: 'Ladakh', 97: 'Other territory', 99: 'Centre' };
      const HOLDER: Record<string, string> = { P: 'Individual', C: 'Company', H: 'Hindu undivided family', F: 'Firm or LLP', A: 'Association of persons', T: 'Trust', B: 'Body of individuals', L: 'Local authority', J: 'Artificial juridical person', G: 'Government' };
      return verdicts('Number', each(s.t, (line) => {
        const v = line.toUpperCase().replace(/[\s-]/g, '');
        const pan = (p: string): [string, Cell][] => [['PAN', p], ['Holder', HOLDER[p[3]] ?? 'Unknown']];
        if (v.length === 15) {
          if (!/^\d{2}[A-Z]{5}\d{4}[A-Z][1-9A-Z][A-Z][0-9A-Z]$/.test(v)) return { input: v, ok: false, why: 'The letters and digits are not in the order of a GSTIN' };
          const A = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ';
          const sum = [...v.slice(0, 14)].reduce((a, c, i) => { const p = A.indexOf(c) * (i % 2 ? 2 : 1); return a + Math.floor(p / 36) + (p % 36); }, 0);
          const want = A[(36 - (sum % 36)) % 36];
          const state = STATES[v.slice(0, 2)];
          return { input: v, ok: want === v[14] && Boolean(state) && v[5] in HOLDER, why: !state ? `${v.slice(0, 2)} is not a state code` : !(v[5] in HOLDER) ? `${v[5]} is not a kind of PAN holder` : want === v[14] ? `GSTIN, ${state}` : `The last character should be ${want}`, more: [['State', state ?? 'Unknown'], ...pan(v.slice(2, 12)), ['Registration number in the state', v[12]]] };
        }
        if (v.length === 10 && /^[A-Z]{5}\d{4}[A-Z]$/.test(v)) return { input: v, ok: v[3] in HOLDER, why: v[3] in HOLDER ? 'PAN format is right' : `${v[3]} in fourth place is not a kind of holder`, more: pan(v) };
        if (v.length === 10 && /^[A-Z]{4}\d{5}[A-Z]$/.test(v)) return { input: v, ok: true, why: 'TAN format is right' };
        if (v.length === 11) return { input: v, ok: /^[A-Z]{4}0[A-Z0-9]{6}$/.test(v), why: /^[A-Z]{4}0[A-Z0-9]{6}$/.test(v) ? 'IFSC format is right' : 'An IFSC has four letters, a zero and six more characters', more: [['Bank code', v.slice(0, 4)], ['Branch code', v.slice(5)]] };
        return { input: line, ok: false, why: `${v.length} characters fit neither a GSTIN (15), PAN or TAN (10) nor IFSC (11)` };
      }));
    },
    about: {
      seo: 'GSTIN Validator: Check GST, PAN, TAN, IFSC',
      intro: 'A GSTIN validator that verifies the check character of an Indian GST number and shows state, PAN and kind of holder, and tests PAN, TAN and IFSC.',
      notes: ['A GSTIN is the state code, the PAN, a registration number, the letter Z and a check character.', 'PAN, TAN and IFSC have no public check digit, so only their format can be tested.', 'A right format does not prove that the number is registered. Look it up on the GST portal before you claim input tax.'],
      example: '27AAPFU0939F1ZV\nValid, Maharashtra, PAN AAPFU0939F, firm',
      faq: [['What does the fourth letter of a PAN mean?', 'The kind of holder: P for a person, C for a company, F for a firm, H for a Hindu undivided family.'], ['Can one business have several GSTINs?', 'Yes, one for each state, all with the same PAN.'], ['Are the numbers stored?', 'No, they never leave your browser.']],
    },
  },
};

export default specs;
