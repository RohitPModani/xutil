// Re-runs the Encode & decode pages' pure codecs in node: HTML entity decode,
// Morse word gaps, Base32 length validation, Base58 round-trip and MD5.
import ts from 'typescript';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';

async function load(file, startMark, endMark, exports) {
  const src = readFileSync(file, 'utf8');
  const slice = src.slice(src.indexOf(startMark), src.indexOf(endMark));
  const js = ts.transpileModule(`${slice}\nexport { ${exports} };`, {
    compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2020 },
  }).outputText;
  return import('data:text/javascript,' + encodeURIComponent(js));
}

let bad = 0;
let total = 0;
const check = (name, got, want) => {
  total++;
  if (got !== want) {
    bad++;
    console.log('FAIL', name, '\n  got ', JSON.stringify(got), '\n  want', JSON.stringify(want));
  }
};
const throws = (name, fn) => {
  total++;
  try {
    fn();
    bad++;
    console.log('FAIL', name, 'did not throw');
  } catch {
    /* expected */
  }
};

// ---- HTML entities ------------------------------------------------------
// Node has no HTML parser; this stand-in textarea decodes the five core
// entities and numeric references, one level. What is under test is that the
// page decodes exactly one level (no second pass on `&amp;lt;`).
const CORE = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" };
globalThis.document = {
  createElement: () => ({
    set innerHTML(v) {
      this.value = v.replace(/&(#x[\da-f]+|#\d+|[a-z]+);/gi, (m, e) =>
        e[0] === '#' ? String.fromCodePoint(e[1] === 'x' || e[1] === 'X' ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10)) : (CORE[e] ?? m)
      );
    },
  }),
};
const { htmlDecode, htmlEncode } = await load('src/pages/Encode-Decode/HTMLEntities.tsx', '// codec:start', '// codec:end', 'htmlDecode, htmlEncode');
check('double-encoded stays one level', htmlDecode('&amp;lt;'), '&lt;');
check('decimal and hex', htmlDecode('&#169; &#xA9;'), '© ©');
check('escape round trip', htmlDecode(htmlEncode('<a href="/">Tom & Jerry</a>')), '<a href="/">Tom & Jerry</a>');

// ---- Morse ---------------------------------------------------------------
const { textToMorse, morseToText } = await load('src/pages/Encode-Decode/MorseCodeTranslator.tsx', '// codec:start', '// codec:end', 'textToMorse, morseToText');
check('three-space word gap', morseToText('... --- ...   ... --- ...'), 'SOS SOS');
check('slash word gap', morseToText('... --- ... / ... --- ...'), 'SOS SOS');
check('slash with extra spaces', morseToText('... --- ...   /   ... --- ...'), 'SOS SOS');
check('underscore and pipe variants', morseToText('... ___ ... | ... --- ...'), 'SOS SOS');
check('accents folded', textToMorse('é'), '.');
check('round trip', morseToText(textToMorse('Hello world')), 'HELLO WORLD');
throws('unknown sequence', () => morseToText('.-.-.-.-'));

// ---- Base32 / Base58 / Base64 -------------------------------------------
const { base32Encode, base32Decode, nano32Encode, nano32Decode, nano32EncodeBytes, nano32DecodeBytes, base58Encode, base58Decode, base64Decode } = await load(
  'src/pages/Encode-Decode/BaseEncoderDecoder.tsx',
  '// codecs:start',
  '// codecs:end',
  'base32Encode, base32Decode, nano32Encode, nano32Decode, nano32EncodeBytes, nano32DecodeBytes, base58Encode, base58Decode, base64Decode'
);
check('base32 encode', base32Encode('Hello, world'), 'JBSWY3DPFQQHO33SNRSA====');
check('base32 decode without padding', base32Decode('JBSWY3DPFQQHO33SNRSA'), 'Hello, world');
throws('base32 length 1 mod 8', () => base32Decode('A'));
throws('base32 length 3 mod 8', () => base32Decode('ABC'));
throws('base32 length 6 mod 8', () => base32Decode('ABCDEF'));
check('base32 length 2 mod 8 is fine', base32Decode('ME'), 'a');

// Nano Base32. Vectors from the genesis account
// nano_3t6k35gi95xu6tergt6p69ck76ogmitsa8mnijtpxm9fkcm736xtoncuohr3: the first
// 52 characters are its public key, the last 8 the reversed 5-byte BLAKE2b
// checksum of that key (computed with Python's hashlib, not this code).
const toHex = (b) => Array.from(b, (x) => x.toString(16).padStart(2, '0')).join('');
const unhex = (h) => Uint8Array.from(h.match(/../g), (x) => parseInt(x, 16));
const GENESIS_KEY = 'e89208dd038fbb269987689621d52292ae9c35941a7484756ecced92a65093ba';
check('nano32 genesis key', nano32EncodeBytes(unhex(GENESIS_KEY)), '3t6k35gi95xu6tergt6p69ck76ogmitsa8mnijtpxm9fkcm736xt');
check('nano32 genesis key decode', toHex(nano32DecodeBytes('3t6k35gi95xu6tergt6p69ck76ogmitsa8mnijtpxm9fkcm736xt')), GENESIS_KEY);
check('nano32 genesis checksum', nano32EncodeBytes(unhex('ad15babf01')), 'oncuohr3');
// The page reads hex when encoding and shows hex when decoding.
check('nano32 hex encode genesis key', nano32Encode(GENESIS_KEY), '3t6k35gi95xu6tergt6p69ck76ogmitsa8mnijtpxm9fkcm736xt');
check('nano32 hex decode genesis key', nano32Decode('3t6k35gi95xu6tergt6p69ck76ogmitsa8mnijtpxm9fkcm736xt'), GENESIS_KEY);
check('nano32 hex encode checksum', nano32Encode('ad15babf01'), 'oncuohr3');
check('nano32 hex accepts 0x, upper case and whitespace', nano32Encode('0xAD15 BABF\n01'), 'oncuohr3');
check('nano32 encode', nano32Encode('48656c6c6f2c20776f726c64'), '1k57fjp8yd31gxqq6u56');
check('nano32 decode', nano32Decode('1k57fjp8yd31gxqq6u56'), '48656c6c6f2c20776f726c64');
check('nano32 one byte', nano32Encode('61'), '53');
check('nano32 leading zero bytes', nano32Encode('0000616263'), '11184rm5');
check('nano32 upper case and whitespace accepted', nano32Decode('1K57 FJP8\nYD31GXQQ6U56'), '48656c6c6f2c20776f726c64');
check('nano32 hex round trip', nano32Decode(nano32Encode('00ff10e7a9')), '00ff10e7a9');
throws('nano32 invalid hex digit', () => nano32Encode('zz'));
throws('nano32 odd number of hex digits', () => nano32Encode('abc'));
throws('nano32 full address names the prefix', () => {
  try {
    nano32Decode('nano_3t6k35gi95xu6tergt6p69ck76ogmitsa8mnijtpxm9fkcm736xtoncuohr3');
  } catch (e) {
    if (/prefix/.test(e.message)) throw e;
  }
});
throws('nano32 not in alphabet', () => nano32Decode('20lv'));
throws('nano32 length 1 mod 8', () => nano32Decode('1'));
throws('nano32 length 3 mod 8', () => nano32Decode('111'));
throws('nano32 nonzero padding bits', () => nano32Decode('z3'));

check('base58 encode', base58Encode('Hello, world'), '2NEpo7TZsLFA2wMeK');
check('base58 decode', base58Decode('2NEpo7TZsLFA2wMeK'), 'Hello, world');
check('base58 leading zero bytes', base58Decode(base58Encode('\0\0abc')), '\0\0abc');
check('base58 unicode round trip', base58Decode(base58Encode('héllo wörld ✓')), 'héllo wörld ✓');
const big = 'x'.repeat(40 * 1024);
const t0 = performance.now();
check('base58 40 KB round trip', base58Decode(base58Encode(big)), big);
console.log(`base58 40 KB round trip: ${Math.round(performance.now() - t0)} ms`);

check('base64 url-safe alphabet', base64Decode('fn5-aGk_'), '~~~hi?');
check('base64 missing padding and whitespace', base64Decode('SGVs\nbG8'), 'Hello');
throws('base64 bad alphabet', () => base64Decode('$$$$'));
throws('base64 valid but not utf-8', () => base64Decode('/w=='));
try {
  base64Decode('/w==');
} catch (e) {
  check('base64 non-utf-8 names the right failure', e.message, 'Decoded bytes are not valid UTF-8 text.');
}

// ---- MD5 -----------------------------------------------------------------
const { md5, hmacMd5, hex } = await load('src/pages/Encode-Decode/HashGenerator.tsx', '// md5:start', '// md5:end', 'md5, hmacMd5, hex');
const enc = (s) => new TextEncoder().encode(s);
for (const s of ['', 'The quick brown fox', 'a'.repeat(55), 'a'.repeat(56), 'a'.repeat(64), 'é'.repeat(1000)]) {
  check(`md5 of ${s.length} chars`, hex(md5(enc(s))), createHash('md5').update(s).digest('hex'));
}
check('hmac-md5', hex(hmacMd5(enc('key'), enc('The quick brown fox jumps over the lazy dog'))), '80070713463e7749b90c2dc24911e275');

// ---- Comparing with a published hash -------------------------------------
const { findMatch } = await load('src/pages/Encode-Decode/HashGenerator.tsx', '// compare:start', '// compare:end', 'findMatch');
const sha = (a, e) => createHash(a).update('abc').digest(e);
const digests = { MD5: sha('md5', 'hex'), 'SHA-256': sha('sha256', 'hex'), 'SHA-384': sha('sha384', 'hex') };
check('hash match: upper-case hex', findMatch(sha('md5', 'hex').toUpperCase(), digests), 'MD5');
check('hash match: prefix', findMatch(`sha256:${sha('sha256', 'hex')}`, digests), 'SHA-256');
check('hash match: SRI', findMatch(`sha384-${sha('sha384', 'base64')}`, digests), 'SHA-384');
check('hash match: checksum line', findMatch(`${sha('sha256', 'hex')}  file.zip`, digests), 'SHA-256');
check('hash match: BSD line', findMatch(`SHA256 (file.zip) = ${sha('sha256', 'hex')}`, digests), 'SHA-256');
check('hash match: wrong hash', findMatch('abc', digests), undefined);

// ---- UUID inspection (the RFC 9562 appendix A vectors share one instant) ---
const { inspectUuid } = await load('src/pages/Encode-Decode/GuidGenerator.tsx', '// inspect:start', '// inspect:end', 'inspectUuid');
for (const id of ['C232AB00-9414-11EC-B3C8-9F6BDECED846', '1EC9414C-232A-6B00-B3C8-9F6BDECED846', '{017F22E2-79B0-7CC3-98C4-DC0C0C07398F}']) {
  check(`uuid time of ${id}`, inspectUuid(id)?.time?.toISOString(), '2022-02-22T19:22:22.000Z');
}
check('uuid v4 version', inspectUuid('919108f752d143209bacf847db4148a8')?.version, '4 (random)');
check('uuid v4 has no time', inspectUuid('919108f7-52d1-4320-9bac-f847db4148a8')?.time, null);
check('uuid nil', inspectUuid('00000000-0000-0000-0000-000000000000')?.version, 'Nil UUID, all zeros');
check('uuid too short', inspectUuid('017f22e2'), null);

console.log(bad ? `${bad} of ${total} checks failed` : `all ${total} checks pass`);
process.exit(bad ? 1 : 0);
