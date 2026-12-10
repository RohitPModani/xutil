// Checks for the Gitignore Generator, Semver Calculator, SQL Minifier,
// Nano ID Generator and Passphrase Generator: `node scripts/check-dev-generators.mjs`.
// Each page's pure helpers (the code between the "Logic" marker and `export
// default function`) are transpiled into node_modules/.cache so that semver
// resolves as it does in the app. Expected values come from the node-semver
// README, semver.org, the BIP39 test vectors, Nano ID's own alphabet and its
// collision calculator, and from working the SQL cases out by hand.
import ts from 'typescript';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { wordlist } from '@scure/bip39/wordlists/english.js';

const OUT = resolve('node_modules/.cache/check-dev-generators');
mkdirSync(OUT, { recursive: true });
const transpile = (src) => ts.transpileModule(src, { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2020 } }).outputText;
const write = (name, js) => {
  writeFileSync(resolve(OUT, name), js);
  return import(`${pathToFileURL(resolve(OUT, name)).href}?${Date.now()}`);
};

async function loadPage(file, names, head = '') {
  const src = readFileSync(file, 'utf8');
  const start = src.indexOf('/* ---- Logic');
  const end = src.indexOf('export default function');
  if (start < 0 || end < 0) throw new Error(`${file}: marker not found`);
  const name = file.split('/').pop().replace('.tsx', '.mjs');
  return write(name, transpile(`${head}\n${src.slice(start, end)}\nexport { ${names.join(', ')} };`));
}

let bad = 0;
let total = 0;
const eq = (name, got, want) => {
  total++;
  if (JSON.stringify(got) !== JSON.stringify(want)) {
    bad++;
    console.log('FAIL', name, '\n  got ', JSON.stringify(got), '\n  want', JSON.stringify(want));
  }
};
const ok = (name, cond, detail = '') => {
  total++;
  if (!cond) {
    bad++;
    console.log('FAIL', name, detail);
  }
};
const throws = (name, fn, pattern) => {
  total++;
  try {
    fn();
    bad++;
    console.log('FAIL', name, '\n  did not throw');
  } catch (e) {
    if (pattern && !pattern.test(e.message)) {
      bad++;
      console.log('FAIL', name, '\n  message', JSON.stringify(e.message));
    }
  }
};

/** A random-bytes function that hands out a fixed list of bytes in order, going round again at the end. */
const stream = (bytes) => {
  let at = 0;
  return (n) => Uint8Array.from({ length: n }, () => bytes[at++ % bytes.length]);
};
const cryptoBytes = (n) => crypto.getRandomValues(new Uint8Array(n));

/* ---- SQL Minifier -------------------------------------------------------- */

const { minifySql } = await loadPage('src/pages/Text-Utilities/SqlMinifier.tsx', ['minifySql']);
const std = { keepHints: true, perStatement: false, mysql: false };
const my = { ...std, mysql: true };
const min = (sql, opts = std) => minifySql(sql, opts);

eq('sql: whitespace and a line comment', min('SELECT  a ,  b\nFROM   t  -- trailing\nWHERE x = 1 ;\n'), 'SELECT a,b FROM t WHERE x = 1;');
eq('sql: comment only', min('  -- nothing here\n/* or here */  '), '');
eq('sql: -- and /* inside strings', min("SELECT '--not a comment' , 'a /* b */ c' , 'it''s  two  spaces' FROM t"), "SELECT '--not a comment','a /* b */ c','it''s  two  spaces' FROM t");
eq('sql: quoted names are kept', min('SELECT "a  --  b" , `c  /*  d` , [e  --  f] FROM t'), 'SELECT "a  --  b",`c  /*  d`,[e  --  f] FROM t');
eq('sql: doubled quotes in names', min('SELECT "a""  b" ,  `c``  d` ,  [e]]  f]'), 'SELECT "a""  b",`c``  d`,[e]]  f]');
eq('sql: T-SQL bracketed names', min('SELECT [Order  Details].[Unit  Price]\nFROM [dbo].[Order  Details]'), 'SELECT [Order  Details].[Unit  Price] FROM [dbo].[Order  Details]');
eq('sql: array subscripts are not names', min("SELECT arr[ 1 ] , ARRAY[ 'a]' ,  'b' ]"), "SELECT arr[ 1 ],ARRAY[ 'a]','b' ]");
eq('sql: block comment', min('SELECT /* c */ 1'), 'SELECT 1');
eq('sql: a comment separates tokens', min('SELECT a/**/b'), 'SELECT a b');
eq('sql: multi-line block comment', min('SELECT 1 /* one\n two -- three\n */ + 2'), 'SELECT 1 + 2');
eq('sql: nested block comment', min('SELECT /* a /* b */ c */ 1'), 'SELECT 1');
eq('sql: MySQL comments do not nest', min('SELECT /* a /* b */ 1', my), 'SELECT 1');
eq('sql: /*/ does not close itself', min('SELECT /*/ x */ 1'), 'SELECT 1');

eq('sql: dollar-quoted body is untouched', min('CREATE FUNCTION f() RETURNS int AS $$\n  SELECT 1;  -- kept\n$$ LANGUAGE sql ;'), 'CREATE FUNCTION f() RETURNS int AS $$\n  SELECT 1;  -- kept\n$$ LANGUAGE sql;');
eq('sql: tagged dollar quote', min("SELECT $fn$ a  $$  b -- x ' $fn$ , 2"), "SELECT $fn$ a  $$  b -- x ' $fn$,2");
eq('sql: $1 is a parameter', min('SELECT $1  +  $2 -- c'), 'SELECT $1 + $2');
eq('sql: $ inside a name', min('SELECT a$b$  ,  c$b$ -- x'), 'SELECT a$b$,c$b$');

eq('sql: hint kept', min('SELECT /*+  INDEX(t  idx) */ a\nFROM t'), 'SELECT /*+  INDEX(t  idx) */ a FROM t');
eq('sql: hint removed', min('SELECT /*+  INDEX(t  idx) */ a\nFROM t', { ...std, keepHints: false }), 'SELECT a FROM t');
eq('sql: conditional comment kept', min('/*!40101 SET  NAMES utf8 */ ;', my), '/*!40101 SET  NAMES utf8 */;');
eq('sql: conditional comment removed', min('/*!40101 SET  NAMES utf8 */ ;', { ...my, keepHints: false }), ';');

eq('sql: a - -b stays apart', min('SELECT a  -  -b'), 'SELECT a - -b');
eq('sql: a - -b across lines', min('SELECT a -\n-b'), 'SELECT a - -b');
eq('sql: minus, comment, minus', min('SELECT a -/* c */- b'), 'SELECT a - - b');
eq('sql: slash, comment, star', min('SELECT a / /* c */ * b'), 'SELECT a / * b');
eq('sql: 1 -- x', min('SELECT 1 -- x\n+ 2'), 'SELECT 1 + 2');
eq('sql: 1 -- x at the end', min('SELECT 1 -- x'), 'SELECT 1');
eq('sql: SELECT* is left as written', min('SELECT*FROM t'), 'SELECT*FROM t');
eq('sql: operators keep their spaces', min('SELECT  *  FROM t WHERE a  >=  1'), 'SELECT * FROM t WHERE a >= 1');
eq('sql: commas and parentheses', min('SELECT f( a , b ) FROM t WHERE x IN ( 1 , 2 )'), 'SELECT f(a,b) FROM t WHERE x IN (1,2)');
eq('sql: the space before ( is kept', min('CREATE TABLE count ( id int )'), 'CREATE TABLE count (id int)');

eq("sql: E'' string with a backslash quote", min("SELECT E'it\\'s  -- here' , 1"), "SELECT E'it\\'s  -- here',1");
eq('sql: a backslash ends a standard string', min("SELECT 'C:\\' , 1 -- c"), "SELECT 'C:\\',1");
eq('sql: a name ending in e is not an E string', min("SELECT type'a\\' -- c"), "SELECT type'a\\'");
eq('sql: MySQL backslash escape', min("SELECT 'it\\'s  # not' # c\n, 1", my), "SELECT 'it\\'s  # not',1");
eq('sql: MySQL # comment', min('SELECT 1 # c\n+ 2', my), 'SELECT 1 + 2');
eq('sql: # is an operator elsewhere', min('SELECT a  #  b'), 'SELECT a # b');
eq('sql: MySQL -- needs a space', min('SELECT 5--1', my), 'SELECT 5--1');
eq('sql: MySQL -- with a space', min('SELECT 5-- 1\n+ 2', my), 'SELECT 5 + 2');
eq('sql: standard -- needs no space', min('SELECT 5--1\n+ 2'), 'SELECT 5 + 2');

eq('sql: one line', min('SELECT 1 ;\n\nSELECT 2;\n'), 'SELECT 1;SELECT 2;');
eq('sql: one line per statement', min('SELECT 1 ;\n\nSELECT 2;\n', { ...std, perStatement: true }), 'SELECT 1;\nSELECT 2;');
eq('sql: ; inside a string is not a statement end', min("SELECT 'a;b' ; SELECT 2", { ...std, perStatement: true }), "SELECT 'a;b';\nSELECT 2");
eq('sql: string continuation keeps its line break', min("SELECT 'a'\n   'b'"), "SELECT 'a'\n'b'");
eq('sql: strings split by a comma join up', min("SELECT 'a' ,\n   'b'"), "SELECT 'a','b'");
eq('sql: CRLF input', min('SELECT 1\r\nFROM t\r\n'), 'SELECT 1 FROM t');

throws('sql: unclosed string', () => min("SELECT 1,\n 'abc"), /string that starts on line 2/);
throws('sql: unclosed comment', () => min('SELECT 1\n\n/* x'), /comment that starts on line 3/);
throws('sql: unclosed dollar quote', () => min('SELECT $body$ x $$'), /dollar-quoted string .* \$body\$/);
throws('sql: unclosed quoted name', () => min('SELECT "abc'), /quoted name/);

/* ---- Semver Calculator --------------------------------------------------- */

const S = await loadPage(
  'src/pages/Text-Utilities/SemverCalculator.tsx',
  ['describeVersion', 'nextVersions', 'testRange', 'compareVersions'],
  "import semver from 'semver';\nconst { coerce, compare, diff, inc, maxSatisfying, parse, satisfies, validRange } = semver;"
);

eq('semver: parts', S.describeVersion(' 1.2.3-beta.1+build.5 ').parts, { version: '1.2.3-beta.1', major: 1, minor: 2, patch: 3, prerelease: 'beta.1', build: 'build.5' });
eq('semver: leading v is cleaned', S.describeVersion('v1.2.3').parts.version, '1.2.3');
eq('semver: a.b.c is invalid', S.describeVersion('a.b.c'), { parts: null, suggestion: '' });
eq('semver: 1.2 is invalid, with a suggestion', S.describeVersion('1.2'), { parts: null, suggestion: '1.2.0' });
eq('semver: leading zero is invalid', S.describeVersion('1.02.3').parts, null);
eq('semver: coerce example from the README', S.describeVersion('42.6.7.9.3-alpha').suggestion, '42.6.7');

// Range expansions as documented in the node-semver README. Where the README writes ">=0.0.0 <X", the
// library prints just "<X": the lower bound is true of every version, so it leaves it out.
const expansions = {
  '^1.2.3': '>=1.2.3 <2.0.0-0',
  '^0.2.3': '>=0.2.3 <0.3.0-0',
  '^0.0.3': '>=0.0.3 <0.0.4-0',
  '^1.2.3-beta.2': '>=1.2.3-beta.2 <2.0.0-0',
  '^0.0.3-beta': '>=0.0.3-beta <0.0.4-0',
  '^1.2.x': '>=1.2.0 <2.0.0-0',
  '^0.0.x': '<0.1.0-0',
  '^0.0': '<0.1.0-0',
  '^1.x': '>=1.0.0 <2.0.0-0',
  '^0.x': '<1.0.0-0',
  '~1.2.3': '>=1.2.3 <1.3.0-0',
  '~1.2': '>=1.2.0 <1.3.0-0',
  '~1': '>=1.0.0 <2.0.0-0',
  '~0.2.3': '>=0.2.3 <0.3.0-0',
  '~0.2': '>=0.2.0 <0.3.0-0',
  '~0': '<1.0.0-0',
  '~1.2.3-beta.2': '>=1.2.3-beta.2 <1.3.0-0',
  '1.2.3 - 2.3.4': '>=1.2.3 <=2.3.4',
  '1.2 - 2.3.4': '>=1.2.0 <=2.3.4',
  '1.2.3 - 2.3': '>=1.2.3 <2.4.0-0',
  '1.2.3 - 2': '>=1.2.3 <3.0.0-0',
  '1.x': '>=1.0.0 <2.0.0-0',
  '1.2.x': '>=1.2.0 <1.3.0-0',
  '*': '*',
  '>=1 <2 || 3.x': '>=1.0.0 <2.0.0-0||>=3.0.0 <4.0.0-0',
};
for (const [range, want] of Object.entries(expansions)) eq(`semver: ${range} expands`, S.testRange(range, [], false).expanded, want);
eq('semver: a bad range is null', S.testRange('not a range', [], false), null);

const sat = (range, versions, pre = false) => S.testRange(range, versions, pre).rows.map((r) => (r.valid ? r.satisfies : 'invalid'));
eq('semver: README satisfies example', sat('1.x || >=2.5.0 || 5.0.0 - 7.2.3', ['1.2.3']), [true]);
eq('semver: caret on 1.x', sat('^1.2.3', ['1.2.2', '1.2.3', '1.9.0', '2.0.0', 'banana']), [false, true, true, false, 'invalid']);
eq('semver: caret on 0.x allows patches only', sat('^0.2.3', ['0.2.3', '0.2.9', '0.3.0']), [true, true, false]);
eq('semver: caret on 0.0.x allows nothing else', sat('^0.0.3', ['0.0.3', '0.0.4']), [true, false]);
eq('semver: tilde', sat('~1.2.3', ['1.2.3', '1.2.99', '1.3.0']), [true, true, false]);
// README: ">1.2.3-alpha.3" allows 1.2.3-alpha.7 but not 3.4.5-alpha.9, although the latter is greater.
eq('semver: prereleases match only on the same tuple', sat('>1.2.3-alpha.3', ['1.2.3-alpha.7', '3.4.5-alpha.9', '3.4.5']), [true, false, true]);
eq('semver: includePrerelease lifts that rule', sat('>1.2.3-alpha.3', ['3.4.5-alpha.9'], true), [true]);
eq('semver: 2.0.0-rc.1 is outside ^1.2.3 either way', [sat('^1.2.3', ['2.0.0-rc.1']), sat('^1.2.3', ['2.0.0-rc.1'], true)], [[false], [false]]);
eq('semver: highest match', S.testRange('^1.2.3', ['1.2.2', '1.9.0', '1.4.0', '2.0.0', 'x'], false).highest, '1.9.0');
eq('semver: no match', S.testRange('^3', ['1.2.2', '2.0.0'], false).highest, '');

// Precedence chain from semver.org section 11.
const chain = ['1.0.0-alpha', '1.0.0-alpha.1', '1.0.0-alpha.beta', '1.0.0-beta', '1.0.0-beta.2', '1.0.0-beta.11', '1.0.0-rc.1', '1.0.0'];
for (let i = 1; i < chain.length; i++) eq(`semver: ${chain[i - 1]} < ${chain[i]}`, S.compareVersions(chain[i - 1], chain[i]).order, -1);
eq('semver: README lt example', S.compareVersions('1.2.3', '9.8.7'), { order: -1, difference: 'major' });
eq('semver: numeric, not text, order', S.compareVersions('1.10.0', '1.9.3'), { order: 1, difference: 'minor' });
eq('semver: build metadata is ignored', S.compareVersions('1.0.0+a', '1.0.0+b'), { order: 0, difference: '' });
eq('semver: compare rejects a bad version', S.compareVersions('1.0', '1.0.0'), null);

const bumps = (v, preid = '') => Object.fromEntries(S.nextVersions(v, preid).map((b) => [b.bump, b.version]));
eq('semver: bumps of 1.2.3', bumps('1.2.3'), { major: '2.0.0', minor: '1.3.0', patch: '1.2.4', prerelease: '1.2.4-0', premajor: '2.0.0-0', preminor: '1.3.0-0', prepatch: '1.2.4-0' });
// README: semver.inc('1.2.3', 'prerelease', 'beta') is '1.2.4-beta.0'.
eq('semver: prerelease with an identifier', bumps('1.2.3', 'beta').prerelease, '1.2.4-beta.0');
eq('semver: prerelease counts up', bumps('1.2.4-beta.0', 'beta').prerelease, '1.2.4-beta.1');
eq('semver: a prerelease bumps to its own release', bumps('1.2.3-rc.1'), { major: '2.0.0', minor: '1.3.0', patch: '1.2.3', prerelease: '1.2.3-rc.2', premajor: '2.0.0-0', preminor: '1.3.0-0', prepatch: '1.2.4-0' });
eq('semver: no bumps for a bad version', S.nextVersions('1.2', ''), []);

/* ---- Nano ID Generator --------------------------------------------------- */

const N = await loadPage('src/pages/Encode-Decode/NanoidGenerator.tsx', ['NANOID_ALPHABETS', 'alphabetError', 'nanoid', 'entropyBits', 'idsForCollision', 'formatCount']);
const sorted = (s) => Array.from(s).sort().join('');

eq('nanoid: preset sizes', Object.fromEntries(Object.entries(N.NANOID_ALPHABETS).map(([k, a]) => [k, a.chars.length])), { url: 64, nolookalikes: 49, lowercase: 36, hex: 16, numbers: 10 });
for (const [k, a] of Object.entries(N.NANOID_ALPHABETS)) eq(`nanoid: preset ${k} is usable`, N.alphabetError(a.chars), '');
// Nano ID's own urlAlphabet, from its source.
eq('nanoid: URL-safe preset has the library symbols', sorted(N.NANOID_ALPHABETS.url.chars), sorted('useandom-26T198340PX75pxJACKVERYMINDBUSHWOLF_GQZbfghjklqvwyzrict'));
ok('nanoid: no look-alikes preset drops them', !/[0125IOSZlosuv]/.test(N.NANOID_ALPHABETS.nolookalikes.chars));

const chars = (n) => Array.from({ length: n }, (_, i) => String.fromCharCode(0x100 + i)).join('');
ok('nanoid: empty alphabet rejected', N.alphabetError('') !== '');
ok('nanoid: one symbol rejected', N.alphabetError('a') !== '');
ok('nanoid: repeated symbol rejected and named', N.alphabetError('abca').includes('"a"'));
ok('nanoid: repeated symbol rejected (two only)', N.alphabetError('aa') !== '');
ok('nanoid: whitespace rejected', N.alphabetError('ab c') !== '');
eq('nanoid: 256 symbols allowed', N.alphabetError(chars(256)), '');
ok('nanoid: 257 symbols rejected', N.alphabetError(chars(257)).includes('257'));
throws('nanoid: generating with a bad alphabet throws', () => N.nanoid(5, 'aab', cryptoBytes));

// Mask for 3 symbols is 0b11: bytes 0,1,2 map to a,b,c; 3 and 7 (index 3) are thrown away; 4,5,6 wrap under the mask to 0,1,2.
eq('nanoid: fixed bytes, rejection', N.nanoid(6, 'abc', stream([0, 1, 2, 3, 4, 5, 6, 7])), 'abcabc');
eq('nanoid: rejected bytes are skipped, not wrapped', N.nanoid(3, 'abc', stream([3, 7, 255, 2, 1, 0])), 'cba');
eq('nanoid: 64 symbols use the low six bits', N.nanoid(4, N.NANOID_ALPHABETS.url.chars, stream([0, 63, 64, 255])), 'A-A-');
eq('nanoid: symbols outside the BMP count as one', N.nanoid(4, '😀😁😂🤣', stream([0, 1, 2, 3])), '😀😁😂🤣');

// Every byte value once: with 10 symbols the mask is 15, so each digit must come out exactly 16 times (256 / 16), none favoured.
const all256 = Array.from({ length: 256 }, (_, i) => i);
const digits = N.nanoid(160, '0123456789', stream(all256));
eq('nanoid: uniform over all byte values (10 symbols)', Array.from('0123456789', (d) => digits.split(d).length - 1), Array(10).fill(16));
const threes = N.nanoid(192, 'abc', stream(all256));
eq('nanoid: uniform over all byte values (3 symbols)', ['a', 'b', 'c'].map((d) => threes.split(d).length - 1), [64, 64, 64]);
const full = N.nanoid(256, chars(256), stream(all256));
eq('nanoid: 256 symbols use every byte', full, chars(256));

for (const size of [1, 21, 128]) {
  for (const [k, a] of Object.entries(N.NANOID_ALPHABETS)) {
    const id = N.nanoid(size, a.chars, cryptoBytes);
    ok(`nanoid: ${k} length ${size}`, id.length === size && Array.from(id).every((ch) => a.chars.includes(ch)), id);
  }
}
ok('nanoid: two IDs differ', N.nanoid(21, N.NANOID_ALPHABETS.url.chars, cryptoBytes) !== N.nanoid(21, N.NANOID_ALPHABETS.url.chars, cryptoBytes));

eq('nanoid: entropy of the default', N.entropyBits(21, 64), 126);
eq('nanoid: entropy of 32 hex characters', N.entropyBits(32, 16), 128);
// Nano ID's collision calculator: 21 characters at 1,000 IDs an hour take about 149 billion years to reach a 1% chance.
eq('nanoid: 1% collision for the default', Math.round(N.idsForCollision(126) / (1000 * 24 * 365) / 1e9), 149);
// The UUID v4 figure (122 random bits): 2.71 quintillion for a 50% chance.
eq('nanoid: 50% collision for 122 bits', (N.idsForCollision(122, 0.5) / 1e18).toFixed(2), '2.71');
eq('nanoid: large counts', N.formatCount(N.idsForCollision(126)), '1.31 × 10^18');
eq('nanoid: small counts', N.formatCount(1234.4), '1,234');

/* ---- Passphrase Generator ------------------------------------------------ */

const P = await loadPage('src/pages/Encode-Decode/PassphraseGenerator.tsx', ['randomBelow', 'makePassphrase', 'passphraseBits']);
const plainOpts = { words: 4, separator: '-', capitalise: false, digit: false };

// Positions known from the BIP39 test vectors: all-zero entropy is "abandon…", 0x7f… starts "legal", 0x80… starts "letter", 0xff… is "zoo…".
eq('passphrase: word list size', wordlist.length, 2048);
eq('passphrase: known words', [wordlist[0], wordlist[1019], wordlist[1028], wordlist[2047]], ['abandon', 'legal', 'letter', 'zoo']);
eq('passphrase: words from fixed bytes', P.makePassphrase(wordlist, plainOpts, stream([0, 0, 0x03, 0xfb, 0x04, 0x04, 0x07, 0xff])), 'abandon-legal-letter-zoo');
eq('passphrase: high bits wrap evenly (65536 = 32 × 2048)', P.makePassphrase(wordlist, { ...plainOpts, words: 2 }, stream([0x08, 0x00, 0xff, 0xff])), 'abandon-zoo');
// 0xffff = 65535 is past 65530, the last multiple of 10, so it is drawn again for the digit.
eq('passphrase: capitals, separator and digit', P.makePassphrase(wordlist, { words: 2, separator: ' ', capitalise: true, digit: true }, stream([0, 0, 7, 255, 0xff, 0xff, 0, 7])), 'Abandon Zoo7');
eq('passphrase: no separator', P.makePassphrase(wordlist, { ...plainOpts, words: 2, separator: '' }, stream([0, 0, 7, 255])), 'abandonzoo');
eq('passphrase: 65529 is the last accepted value for a digit', P.randomBelow(10, stream([0xff, 0xf9])), 9);
eq('passphrase: 65530 is rejected', P.randomBelow(10, stream([0xff, 0xfa, 0, 3])), 3);

// Every 16-bit value once, in order.
const allPairs = [];
for (let v = 0; v < 65536; v++) allPairs.push(v >> 8, v & 255);
const tally = (max, draws) => {
  const random = stream(allPairs);
  const counts = new Array(max).fill(0);
  for (let i = 0; i < draws; i++) counts[P.randomBelow(max, random)]++;
  return counts;
};
ok('passphrase: every word equally likely', tally(2048, 65536).every((c) => c === 32));
ok('passphrase: every digit equally likely', tally(10, 65530).every((c) => c === 6553));

eq('passphrase: entropy of 6 words', P.passphraseBits(2048, { words: 6, digit: false }), 66);
eq('passphrase: entropy of 3 and 12 words', [P.passphraseBits(2048, { words: 3, digit: false }), P.passphraseBits(2048, { words: 12, digit: false })], [33, 132]);
eq('passphrase: a digit adds log2(10)', P.passphraseBits(2048, { words: 6, digit: true }).toFixed(2), '69.32');

const known = new Set(wordlist);
const live = Array.from({ length: 50 }, () => P.makePassphrase(wordlist, { ...plainOpts, words: 6 }, cryptoBytes).split('-'));
ok('passphrase: live output is six list words', live.every((words) => words.length === 6 && words.every((w) => known.has(w))));

/* ---- Gitignore Generator ------------------------------------------------- */

const G = await loadPage('src/pages/Text-Utilities/GitignoreGenerator.tsx', ['buildGitignore', 'searchTemplates']);
const { GITIGNORE_TEMPLATES: templates, GITIGNORE_GROUPS: groups } = await write('gitignoreTemplates.mjs', transpile(readFileSync('src/data/gitignoreTemplates.ts', 'utf8')));
const linesOf = (t) => t.body.split('\n').map((l) => l.trim()).filter(Boolean);

eq('gitignore: de-duplication across sections', G.buildGitignore([{ name: 'A', body: '\nx\ny\n' }, { name: 'B', body: 'y\n  z  \n\nx' }]), { text: '# ---- A ----\nx\ny\n\n# ---- B ----\nz\n', removed: 2 });
eq('gitignore: de-duplication inside a section', G.buildGitignore([{ name: 'A', body: 'x\nx\ny' }]), { text: '# ---- A ----\nx\ny\n', removed: 1 });
eq('gitignore: a section with nothing new says so', G.buildGitignore([{ name: 'A', body: 'x' }, { name: 'B', body: 'x' }]), {
  text: '# ---- A ----\nx\n\n# ---- B ----\n# Every pattern is already listed above.\n',
  removed: 1,
});
eq('gitignore: nothing selected', G.buildGitignore([]), { text: '', removed: 0 });
eq('gitignore: an exception keeps its place after its pattern', G.buildGitignore([{ name: 'A', body: '.env\n.env.*' }, { name: 'B', body: '.env\n.env.*\n!.env.example' }]).text, '# ---- A ----\n.env\n.env.*\n\n# ---- B ----\n!.env.example\n');

const required = ['node', 'python', 'java', 'go', 'rust', 'c-cpp', 'dotnet', 'ruby', 'php', 'swift', 'android', 'flutter', 'terraform', 'unity', 'web-build', 'django', 'laravel', 'rails', 'macos', 'windows', 'linux', 'vscode', 'jetbrains', 'vim', 'secrets'];
eq('gitignore: required templates present', required.filter((id) => !templates.some((t) => t.id === id)), []);
eq('gitignore: ids are unique', new Set(templates.map((t) => t.id)).size, templates.length);
eq('gitignore: names are unique', new Set(templates.map((t) => t.name)).size, templates.length);
for (const t of templates) {
  const lines = linesOf(t);
  ok(`gitignore: ${t.id} is not empty`, lines.length >= 3, `${lines.length} lines`);
  ok(`gitignore: ${t.id} has no comment lines`, lines.every((l) => !l.startsWith('#')));
  ok(`gitignore: ${t.id} has no repeated lines`, new Set(lines).size === lines.length);
  ok(`gitignore: ${t.id} does not open with an exception`, !lines[0].startsWith('!'));
  ok(`gitignore: ${t.id} has a known group`, groups.includes(t.group));
}

// A few patterns everyone expects, checked against the generated file rather than the data.
const one = (id) => G.buildGitignore(templates.filter((t) => t.id === id)).text.split('\n');
const expected = { node: 'node_modules/', python: '__pycache__/', java: '*.class', rust: 'target/', terraform: '*.tfstate', macos: '.DS_Store', windows: 'Thumbs.db', secrets: '.env', jetbrains: '.idea/**/workspace.xml', vscode: '.vscode/*', unity: '/[Ll]ibrary/', swift: 'xcuserdata/', flutter: '.dart_tool/' };
for (const [id, pattern] of Object.entries(expected)) ok(`gitignore: ${id} ignores ${pattern}`, one(id).includes(pattern));

const everything = G.buildGitignore(templates);
const outLines = everything.text.split('\n').filter((l) => l && !l.startsWith('#'));
const allLines = templates.flatMap(linesOf);
eq('gitignore: all templates, one heading each', everything.text.split('\n').filter((l) => l.startsWith('# ---- ')).length, templates.length);
eq('gitignore: all templates, no pattern twice', new Set(outLines).size, outLines.length);
eq('gitignore: all templates, nothing lost', [...outLines].sort(), [...new Set(allLines)].sort());
eq('gitignore: all templates, removed count', everything.removed, allLines.length - new Set(allLines).size);
const nodeAndWeb = G.buildGitignore(templates.filter((t) => t.id === 'node' || t.id === 'web-build')).text.split('\n');
eq('gitignore: node_modules/ appears once for Node plus React', nodeAndWeb.filter((l) => l === 'node_modules/').length, 1);

const found = (q) => G.searchTemplates(templates, q).map((t) => t.id);
eq('gitignore: search by name and keyword', found('python'), ['python', 'django']);
eq('gitignore: search by keyword only', found('intellij'), ['jetbrains']);
eq('gitignore: search is case-insensitive', found('DS_Store'), ['macos']);
eq('gitignore: every word must match', found('visual studio code'), ['vscode']);
eq('gitignore: no match', found('zzz'), []);
eq('gitignore: empty query lists everything', found('  ').length, templates.length);

console.log(bad ? `${bad} of ${total} checks failed` : `all ${total} checks pass`);
process.exit(bad ? 1 : 0);
