// Checks for the CIDR Splitter, IP Range to CIDR, Unicode Inspector, Hex Viewer,
// Markdown to HTML Converter and Markdown Table of Contents Generator:
// `node scripts/check-inspectors.mjs`.
//
// The pure helpers in src/utils are transpiled into node_modules/.cache so that
// marked and dompurify resolve as they do in the app. Expected values are worked
// by hand, or come from somewhere other than the code under test: `hexdump -C`
// for the dump rows, Node's Buffer for UTF-8 and UTF-16, zlib and the repo's own
// PNG for magic bytes, the github-slugger README and fixtures for GitHub
// anchors, and the GitLab Markdown documentation for GitLab anchors.
//
// DOMPurify needs a DOM. Node has none, so the sanitising checks run DOMPurify
// on domino, the DOM that turndown already installs, with the few accessors
// DOMPurify reads from prototypes added below. The browser's own parser is not
// exercised here.
import ts from 'typescript';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { gzipSync } from 'node:zlib';
import domino from '@mixmark-io/domino';

const OUT = resolve('node_modules/.cache/check-inspectors');
mkdirSync(OUT, { recursive: true });
const load = (name) => import(`${pathToFileURL(resolve(OUT, `${name}.mjs`)).href}?${Date.now()}`);
for (const name of ['ipAddress', 'unicodeInspect', 'hexDump', 'markdownToc', 'markdown']) {
  const js = ts.transpileModule(readFileSync(`src/utils/${name}.ts`, 'utf8'), { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 } }).outputText;
  writeFileSync(resolve(OUT, `${name}.mjs`), js.replace(/from '\.\/(\w+)'/g, "from './$1.mjs'"));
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
const throws = (name, fn, re) => {
  total++;
  try {
    const got = fn();
    bad++;
    console.log('FAIL', name, 'got', JSON.stringify(got), 'want an error');
  } catch (e) {
    if (!re.test(e.message)) {
      bad++;
      console.log('FAIL', name, 'error', JSON.stringify(e.message), 'did not match', re);
    }
  }
};

/* ---- CIDR Splitter --------------------------------------------------------- */
{
  const { parseIpv4, parseIpv4Cidr, splitIpv4, prefixForSubnetCount, ipv4Mask, ipv4BlockSize } = await load('ipAddress');
  const split = (cidr, prefix, limit) => splitIpv4(parseIpv4Cidr(cidr), prefix, limit);

  eq('mask /0, /1, /24, /32', [0, 1, 24, 32].map(ipv4Mask), [0, 0x80000000, 0xffffff00, 0xffffffff]);
  eq('block size /0, /16, /31, /32', [0, 16, 31, 32].map(ipv4BlockSize), [4294967296, 65536, 2, 1]);

  const a = split('10.0.0.0/16', 20);
  eq('10.0.0.0/16 into /20: 16 subnets', [a.total, a.subnets.length], [16, 16]);
  eq('first /20', a.subnets[0], { cidr: '10.0.0.0/20', network: '10.0.0.0', broadcast: '10.0.15.255', firstHost: '10.0.0.1', lastHost: '10.0.15.254', usable: 4094, total: 4096 });
  eq('second /20', a.subnets[1].cidr, '10.0.16.0/20');
  eq('last /20', a.subnets[15], { cidr: '10.0.240.0/20', network: '10.0.240.0', broadcast: '10.0.255.255', firstHost: '10.0.240.1', lastHost: '10.0.255.254', usable: 4094, total: 4096 });

  const b = split('192.168.1.0/24', 26);
  eq('/24 into /26: networks', b.subnets.map((s) => s.cidr), ['192.168.1.0/26', '192.168.1.64/26', '192.168.1.128/26', '192.168.1.192/26']);
  eq('/24 into /26: broadcasts', b.subnets.map((s) => s.broadcast), ['192.168.1.63', '192.168.1.127', '192.168.1.191', '192.168.1.255']);
  eq('/24 into /26: 62 usable hosts each', b.subnets.map((s) => s.usable), [62, 62, 62, 62]);
  eq('/24 into /26: host range of the third', [b.subnets[2].firstHost, b.subnets[2].lastHost], ['192.168.1.129', '192.168.1.190']);

  // RFC 3021: both addresses of a /31 are hosts. A /32 is a single host.
  const p2p = split('192.0.2.0/30', 31);
  eq('/30 into /31', p2p.subnets, [
    { cidr: '192.0.2.0/31', network: '192.0.2.0', broadcast: '192.0.2.1', firstHost: '192.0.2.0', lastHost: '192.0.2.1', usable: 2, total: 2 },
    { cidr: '192.0.2.2/31', network: '192.0.2.2', broadcast: '192.0.2.3', firstHost: '192.0.2.2', lastHost: '192.0.2.3', usable: 2, total: 2 },
  ]);
  const hosts = split('192.0.2.0/30', 32);
  eq('/30 into /32: four hosts', hosts.subnets.map((s) => s.cidr), ['192.0.2.0/32', '192.0.2.1/32', '192.0.2.2/32', '192.0.2.3/32']);
  eq('/32: one usable address, which is the network', hosts.subnets[3], { cidr: '192.0.2.3/32', network: '192.0.2.3', broadcast: '192.0.2.3', firstHost: '192.0.2.3', lastHost: '192.0.2.3', usable: 1, total: 1 });
  eq('255.255.255.255/32 into /32', split('255.255.255.255/32', 32).subnets.map((s) => [s.cidr, s.broadcast]), [['255.255.255.255/32', '255.255.255.255']]);

  // /0: nothing may go negative or wrap.
  eq('/0 into /1', split('0.0.0.0/0', 1).subnets, [
    { cidr: '0.0.0.0/1', network: '0.0.0.0', broadcast: '127.255.255.255', firstHost: '0.0.0.1', lastHost: '127.255.255.254', usable: 2147483646, total: 2147483648 },
    { cidr: '128.0.0.0/1', network: '128.0.0.0', broadcast: '255.255.255.255', firstHost: '128.0.0.1', lastHost: '255.255.255.254', usable: 2147483646, total: 2147483648 },
  ]);
  eq('/0 into /0 is itself', split('0.0.0.0/0', 0), {
    total: 1,
    subnets: [{ cidr: '0.0.0.0/0', network: '0.0.0.0', broadcast: '255.255.255.255', firstHost: '0.0.0.1', lastHost: '255.255.255.254', usable: 4294967294, total: 4294967296 }],
  });
  const huge = split('0.0.0.0/0', 32, 1024);
  eq('/0 into /32: true total, capped list', [huge.total, huge.subnets.length, huge.subnets[1023].cidr], [4294967296, 1024, '0.0.3.255/32']);
  eq('/0 into /2: the last quarter', split('0.0.0.0/0', 2).subnets[3].cidr, '192.0.0.0/2');
  const capped = split('10.0.0.0/8', 24, 1024);
  eq('/8 into /24: 65,536 in all, 1,024 listed', [capped.total, capped.subnets.length, capped.subnets[1023].cidr], [65536, 1024, '10.3.255.0/24']);

  eq('host bits are dropped and flagged', parseIpv4Cidr('10.0.5.9/16'), { network: parseIpv4('10.0.0.0'), prefix: 16, aligned: false });
  eq('an aligned block is not flagged', parseIpv4Cidr(' 172.16.0.0/12 ').aligned, true);
  eq('a bare address is a /32', parseIpv4Cidr('192.0.2.7'), { network: parseIpv4('192.0.2.7'), prefix: 32, aligned: true });
  throws('prefix 33', () => parseIpv4Cidr('10.0.0.0/33'), /0 to 32/);
  throws('three octets', () => parseIpv4Cidr('10.0.0/8'), /four numbers/);
  throws('two slashes', () => parseIpv4Cidr('10.0.0.0/8/9'), /one slash/);
  throws('octet 256', () => parseIpv4Cidr('10.0.0.256/24'), /0 to 255/);
  throws('IPv6', () => parseIpv4Cidr('2001:db8::/32'), /IPv4/);
  throws('splitting into a larger block', () => split('10.0.0.0/24', 16), /cannot be split/);
  throws('prefix above 32', () => split('10.0.0.0/24', 33), /up to 32/);

  eq('5 subnets of a /16 need /19 (8 subnets)', prefixForSubnetCount(16, 5), 19);
  eq('16 subnets of a /16 need /20', prefixForSubnetCount(16, 16), 20);
  eq('1 subnet keeps the prefix', prefixForSubnetCount(24, 1), 24);
  eq('256 subnets of a /24 are /32s', prefixForSubnetCount(24, 256), 32);
  eq('3 subnets of a /30 round up to 4', prefixForSubnetCount(30, 3), 32);
  throws('257 subnets do not fit in a /24', () => prefixForSubnetCount(24, 257), /cannot be split/);
  throws('zero subnets', () => prefixForSubnetCount(24, 0), /1 or more/);
  throws('half a subnet', () => prefixForSubnetCount(24, 2.5), /whole number/);
}

/* ---- IP Range to CIDR ------------------------------------------------------ */
{
  const { parseIpv4, formatIpv4, ipv4RangeToCidrs, parseIpv4Range } = await load('ipAddress');
  const cidrs = (text) => {
    const { start, end } = parseIpv4Range(text);
    return ipv4RangeToCidrs(start, end).map((b) => `${formatIpv4(b.network)}/${b.prefix}`);
  };

  eq('192.168.0.1 - 192.168.0.254', cidrs('192.168.0.1 - 192.168.0.254'), [
    '192.168.0.1/32', '192.168.0.2/31', '192.168.0.4/30', '192.168.0.8/29', '192.168.0.16/28', '192.168.0.32/27', '192.168.0.64/26',
    '192.168.0.128/26', '192.168.0.192/27', '192.168.0.224/28', '192.168.0.240/29', '192.168.0.248/30', '192.168.0.252/31', '192.168.0.254/32',
  ]);
  eq('a single address', cidrs('10.1.2.3'), ['10.1.2.3/32']);
  eq('the same address twice', cidrs('10.1.2.3 - 10.1.2.3'), ['10.1.2.3/32']);
  eq('the whole address space', cidrs('0.0.0.0 - 255.255.255.255'), ['0.0.0.0/0']);
  eq('the top half', cidrs('128.0.0.0 - 255.255.255.255'), ['128.0.0.0/1']);
  eq('the last address', cidrs('255.255.255.255'), ['255.255.255.255/32']);
  eq('an exact /22', cidrs('10.0.0.0 - 10.0.3.255'), ['10.0.0.0/22']);
  eq('10.0.0.5 - 10.0.0.20', cidrs('10.0.0.5 - 10.0.0.20'), ['10.0.0.5/32', '10.0.0.6/31', '10.0.0.8/29', '10.0.0.16/30', '10.0.0.20/32']);
  eq('across the sign bit', cidrs('127.255.255.255 - 128.0.0.0'), ['127.255.255.255/32', '128.0.0.0/32']);
  eq('172.16.0.0 - 172.31.255.255 is the RFC 1918 /12', cidrs('172.16.0.0 - 172.31.255.255'), ['172.16.0.0/12']);

  eq('separators: hyphen, dashes, comma, to, space', ['10.0.0.0-10.0.0.3', '10.0.0.0 – 10.0.0.3', '10.0.0.0 — 10.0.0.3', '10.0.0.0, 10.0.0.3', '10.0.0.0 to 10.0.0.3', '  10.0.0.0   10.0.0.3 '].map(cidrs), Array(6).fill(['10.0.0.0/30']));
  throws('end below start', () => cidrs('10.0.0.9 - 10.0.0.1'), /below the start/);
  throws('end below start, as numbers', () => ipv4RangeToCidrs(5, 4), /below the start/);
  throws('a bad address', () => cidrs('10.0.0.1 - 10.0.0.300'), /0 to 255/);
  throws('three addresses', () => cidrs('10.0.0.1 - 10.0.0.2 - 10.0.0.3'), /two addresses/);
  throws('CIDR in a range', () => cidrs('10.0.0.0/24'), /CIDR notation/);

  // Properties that hold for any correct answer: the blocks are aligned, follow one
  // another without a gap from start to end, add up to the size of the range, and no
  // two neighbours could have been written as one larger block.
  const verify = (start, end) => {
    const blocks = ipv4RangeToCidrs(start, end);
    let at = start;
    let sum = 0;
    for (const [i, b] of blocks.entries()) {
      const size = 2 ** (32 - b.prefix);
      if (b.network !== at || b.network % size !== 0 || !Number.isInteger(b.prefix) || b.prefix < 0 || b.prefix > 32) return `block ${i} of ${formatIpv4(start)}-${formatIpv4(end)} is misplaced`;
      const next = blocks[i + 1];
      if (next && next.prefix === b.prefix && b.network % (size * 2) === 0) return `blocks ${i} and ${i + 1} of ${formatIpv4(start)}-${formatIpv4(end)} could be merged`;
      at += size;
      sum += size;
    }
    return sum === end - start + 1 && at === end + 1 ? '' : `${formatIpv4(start)}-${formatIpv4(end)} covers ${sum} addresses, not ${end - start + 1}`;
  };
  const edge = verify(parseIpv4('0.0.0.1'), parseIpv4('255.255.255.254'));
  ok('0.0.0.1 - 255.255.255.254: exact cover', edge === '', edge);
  eq('0.0.0.1 - 255.255.255.254: 62 blocks', ipv4RangeToCidrs(1, 0xfffffffe).length, 62);
  for (const [a, b] of [['192.168.0.1', '192.168.0.254'], ['0.0.0.0', '255.255.255.255'], ['10.1.2.3', '10.1.2.3'], ['9.255.255.255', '11.0.0.0'], ['127.0.0.1', '224.0.0.5']]) {
    const problem = verify(parseIpv4(a), parseIpv4(b));
    ok(`${a} - ${b}: exact cover`, problem === '', problem);
  }
  // 2,000 pseudo-random ranges from a fixed seed (mulberry32), so a failure can be reproduced.
  let seed = 0x9e3779b9;
  const rand = () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  let randomProblem = '';
  for (let i = 0; i < 2000 && !randomProblem; i++) {
    const x = Math.floor(rand() * 2 ** 32);
    const y = i % 2 ? Math.floor(rand() * 2 ** 32) : Math.min(2 ** 32 - 1, x + Math.floor(rand() * 5000));
    randomProblem = verify(Math.min(x, y), Math.max(x, y));
  }
  ok('2,000 random ranges: exact, minimal cover', randomProblem === '', randomProblem);
}

/* ---- Unicode Inspector ----------------------------------------------------- */
{
  const { utf8Bytes, utf16Units, describeCodePoint, unicodeBlock, inspect, parseCodePoints } = await load('unicodeInspect');

  eq('UTF-8: A (1 byte)', utf8Bytes(0x41), [0x41]);
  eq('UTF-8: é (2 bytes)', utf8Bytes(0xe9), [0xc3, 0xa9]);
  eq('UTF-8: € (3 bytes)', utf8Bytes(0x20ac), [0xe2, 0x82, 0xac]);
  eq('UTF-8: 😀 (4 bytes)', utf8Bytes(0x1f600), [0xf0, 0x9f, 0x98, 0x80]);
  eq('UTF-8: boundaries U+007F, U+0080, U+07FF, U+0800, U+FFFF, U+10000, U+10FFFF', [0x7f, 0x80, 0x7ff, 0x800, 0xffff, 0x10000, 0x10ffff].map(utf8Bytes), [
    [0x7f], [0xc2, 0x80], [0xdf, 0xbf], [0xe0, 0xa0, 0x80], [0xef, 0xbf, 0xbf], [0xf0, 0x90, 0x80, 0x80], [0xf4, 0x8f, 0xbf, 0xbf],
  ]);
  eq('UTF-8: a lone surrogate has no encoding', utf8Bytes(0xd800), []);
  eq('UTF-16: A, é, €', [0x41, 0xe9, 0x20ac].map(utf16Units), [[0x41], [0xe9], [0x20ac]]);
  eq('UTF-16: 😀 is D83D DE00', utf16Units(0x1f600), [0xd83d, 0xde00]);
  eq('UTF-16: U+10000 and U+10FFFF', [0x10000, 0x10ffff].map(utf16Units), [[0xd800, 0xdc00], [0xdbff, 0xdfff]]);

  // Every 61st code point against Node's own encoders.
  let mismatch = '';
  for (let cp = 0; cp <= 0x10ffff && !mismatch; cp += 61) {
    if (cp >= 0xd800 && cp <= 0xdfff) continue;
    const s = String.fromCodePoint(cp);
    const le = Buffer.from(s, 'utf16le');
    const units = Array.from({ length: le.length / 2 }, (_, i) => le.readUInt16LE(i * 2));
    if (JSON.stringify(utf8Bytes(cp)) !== JSON.stringify([...Buffer.from(s, 'utf8')]) || JSON.stringify(utf16Units(cp)) !== JSON.stringify(units)) mismatch = `U+${cp.toString(16)}`;
  }
  ok('UTF-8 and UTF-16 agree with Buffer across the code space', mismatch === '', mismatch);

  eq('describe 😀', describeCodePoint(0x1f600), {
    cp: 128512, char: '😀', code: 'U+1F600', utf8: 'F0 9F 98 80', utf16: 'D83D DE00', html: '&#x1F600;', js: '\\u{1F600}', css: '\\1F600',
    category: 'So (Other symbol)', script: 'Common', block: 'Emoticons',
  });
  eq('describe é', describeCodePoint(0xe9), {
    cp: 233, char: 'é', code: 'U+00E9', utf8: 'C3 A9', utf16: '00E9', html: '&#xE9;', js: '\\u00E9', css: '\\E9',
    category: 'Ll (Lowercase letter)', script: 'Latin', block: 'Latin-1 Supplement',
  });
  const props = (cp) => {
    const d = describeCodePoint(cp);
    return [d.category.slice(0, 2), d.script, d.block];
  };
  eq('A', props(0x41), ['Lu', 'Latin', 'Basic Latin']);
  eq('5', props(0x35), ['Nd', 'Common', 'Basic Latin']);
  eq('space', props(0x20), ['Zs', 'Common', 'Basic Latin']);
  eq('tab', props(0x09), ['Cc', 'Common', 'Basic Latin']);
  eq('€', props(0x20ac), ['Sc', 'Common', 'Currency Symbols']);
  eq('я', props(0x44f), ['Ll', 'Cyrillic', 'Cyrillic']);
  eq('Ω', props(0x3a9), ['Lu', 'Greek', 'Greek and Coptic']);
  eq('א', props(0x5d0), ['Lo', 'Hebrew', 'Hebrew']);
  eq('ب', props(0x628), ['Lo', 'Arabic', 'Arabic']);
  eq('क', props(0x915), ['Lo', 'Devanagari', 'Devanagari']);
  eq('中', props(0x4e2d), ['Lo', 'Han', 'CJK Unified Ideographs']);
  eq('あ', props(0x3042), ['Lo', 'Hiragana', 'Hiragana']);
  eq('カ', props(0x30ab), ['Lo', 'Katakana', 'Katakana']);
  eq('한', props(0xd55c), ['Lo', 'Hangul', 'Hangul Syllables']);
  eq('combining acute', props(0x301), ['Mn', 'Inherited', 'Combining Diacritical Marks']);
  eq('zero width joiner', props(0x200d), ['Cf', 'Inherited', 'General Punctuation']);
  eq('private use', props(0xe000).slice(0, 1).concat(unicodeBlock(0xe000)), ['Co', 'Private Use Area']);
  eq('unassigned U+0378', props(0x378)[0], 'Cn');
  eq('lone surrogate', [describeCodePoint(0xd800).category, describeCodePoint(0xd800).utf8, unicodeBlock(0xd800)], ['Cs (Surrogate)', 'none (lone surrogate)', 'High Surrogates']);
  eq('block edges', [0x7f, 0x80, 0xff, 0x100, 0x1f64f, 0x1f650, 0x10ffff].map(unicodeBlock), [
    'Basic Latin', 'Latin-1 Supplement', 'Latin-1 Supplement', 'Latin Extended-A', 'Emoticons', 'Ornamental Dingbats', 'Supplementary Private Use Area-B',
  ]);
  eq('a block that is not in the table', unicodeBlock(0x0800), 'Not in the built-in table');

  eq('totals: aé€😀', inspect('aé€😀').totals, { graphemes: 4, codePoints: 4, utf16: 5, utf8: 10 });
  // 👩‍💻 is U+1F469 U+200D U+1F4BB: one grapheme, 4 + 3 + 4 bytes.
  const coder = inspect('\u{1F469}‍\u{1F4BB}');
  eq('ZWJ emoji: totals', coder.totals, { graphemes: 1, codePoints: 3, utf16: 5, utf8: 11 });
  eq('ZWJ emoji: one cluster of three code points', [coder.clusters.length, coder.clusters[0].points.map((p) => p.code)], [1, ['U+1F469', 'U+200D', 'U+1F4BB']]);
  eq('ZWJ emoji: UTF-8 of each part', coder.clusters[0].points.map((p) => p.utf8), ['F0 9F 91 A9', 'E2 80 8D', 'F0 9F 92 BB']);
  eq('ZWJ emoji: UTF-16 of each part', coder.clusters[0].points.map((p) => p.utf16), ['D83D DC69', '200D', 'D83D DCBB']);
  eq('family emoji: 7 code points, 25 bytes', inspect('\u{1F468}‍\u{1F469}‍\u{1F467}‍\u{1F466}').totals, { graphemes: 1, codePoints: 7, utf16: 11, utf8: 25 });
  eq('e + combining acute is one grapheme', inspect('é').totals, { graphemes: 1, codePoints: 2, utf16: 2, utf8: 3 });
  eq('a flag is one grapheme of two regional indicators', inspect('\u{1F1EC}\u{1F1E7}').totals, { graphemes: 1, codePoints: 2, utf16: 4, utf8: 8 });
  eq('CRLF is one grapheme', inspect('\r\n').totals, { graphemes: 1, codePoints: 2, utf16: 2, utf8: 2 });
  eq('empty text', inspect(''), { clusters: [], totals: { graphemes: 0, codePoints: 0, utf16: 0, utf8: 0 }, shown: 0 });
  const long = inspect('a'.repeat(600), 500);
  eq('the list is capped, the totals are not', [long.shown, long.clusters.length, long.totals.codePoints], [500, 500, 600]);

  eq('U+1F600', parseCodePoints('U+1F600'), '😀');
  eq('\\u{1F600}', parseCodePoints('\\u{1F600}'), '😀');
  eq('a surrogate pair written as \\uD83D\\uDE00', parseCodePoints('\\uD83D\\uDE00'), '😀');
  eq('several, mixed, any case', parseCodePoints(' u+0041, U+42 \\u{63}\\u0064 '), 'ABcd');
  eq('ordinary text is left alone', [parseCodePoints('Hello'), parseCodePoints('Under U+0041'), parseCodePoints('U+0041 is A'), parseCodePoints('')], [null, null, null, null]);
  throws('above U+10FFFF', () => parseCodePoints('U+110000'), /above U\+10FFFF/);
}

/* ---- Hex Viewer ------------------------------------------------------------ */
{
  const { hexDump, detectType, offsetWidth, parseOffset } = await load('hexDump');
  // printf 'Hello, world\n\x00\x01\x02\xff\x7f~ ABCDEFGHIJKLMNOP' | hexdump -C
  const bytes = Uint8Array.from([72, 101, 108, 108, 111, 44, 32, 119, 111, 114, 108, 100, 10, 0, 1, 2, 255, 127, 126, 32, 65, 66, 67, 68, 69, 70, 71, 72, 73, 74, 75, 76, 77, 78, 79, 80]);
  const classic = { perRow: 16, offsetBase: 'hex', upper: false };
  const reference = [
    '00000000  48 65 6c 6c 6f 2c 20 77  6f 72 6c 64 0a 00 01 02  |Hello, world....|',
    '00000010  ff 7f 7e 20 41 42 43 44  45 46 47 48 49 4a 4b 4c  |..~ ABCDEFGHIJKL|',
    '00000020  4d 4e 4f 50                                       |MNOP|',
  ];
  eq('16 per row matches hexdump -C', hexDump(bytes, 0, classic).split('\n'), reference);
  eq('a page from the middle keeps the file offsets', hexDump(bytes.subarray(16, 32), 16, classic), reference[1]);
  eq('upper case', hexDump(bytes.subarray(16, 32), 16, { ...classic, upper: true }), '00000010  FF 7F 7E 20 41 42 43 44  45 46 47 48 49 4A 4B 4C  |..~ ABCDEFGHIJKL|');
  eq('decimal offsets', hexDump(bytes, 0, { ...classic, offsetBase: 'dec' }).split('\n').map((l) => l.slice(0, 8)), ['00000000', '00000016', '00000032']);
  eq('8 per row', hexDump(bytes.subarray(0, 12), 0, { ...classic, perRow: 8 }).split('\n'), ['00000000  48 65 6c 6c 6f 2c 20 77  |Hello, w|', '00000008  6f 72 6c 64              |orld|']);
  eq('32 per row', hexDump(bytes, 0, { ...classic, perRow: 32 }).split('\n'), [
    '00000000  48 65 6c 6c 6f 2c 20 77  6f 72 6c 64 0a 00 01 02  ff 7f 7e 20 41 42 43 44  45 46 47 48 49 4a 4b 4c  |Hello, world......~ ABCDEFGHIJKL|',
    `00000020  4d 4e 4f 50${' '.repeat(87)}  |MNOP|`,
  ]);
  eq('a wider offset column for large files', hexDump(Uint8Array.from([0x41]), 0x100000000, { ...classic, offsetWidth: 9 }).slice(0, 14), '100000000  41 ');
  eq('upper case offsets', hexDump(Uint8Array.from([0x41]), 0xabc, { ...classic, upper: true }).slice(0, 8), '00000ABC');
  eq('no bytes, no rows', hexDump(new Uint8Array(0), 0, classic), '');
  eq('every byte value prints as two hex digits and one ASCII cell', hexDump(Uint8Array.from({ length: 256 }, (_, i) => i), 0, classic).split('\n').map((l) => l.length), Array(16).fill(78));
  eq('printable range is 0x20 to 0x7e', hexDump(Uint8Array.from([0x1f, 0x20, 0x7e, 0x7f, 0x80]), 0, classic).slice(-7), '|. ~..|');
  eq('offset width', [offsetWidth(100, 'hex'), offsetWidth(2 ** 32 + 5, 'hex'), offsetWidth(100, 'dec'), offsetWidth(10 ** 9, 'dec')], [8, 9, 8, 10]);

  const sig = (...parts) => Uint8Array.from(parts.flatMap((p) => (typeof p === 'string' ? [...Buffer.from(p, 'latin1')] : p)).concat(Array(16).fill(0)).slice(0, 16));
  eq('PNG', detectType(sig([0x89], 'PNG\r\n', [0x1a, 0x0a])), 'PNG image');
  eq('JPEG', detectType(sig([0xff, 0xd8, 0xff, 0xe0])), 'JPEG image');
  eq('GIF87a and GIF89a', [detectType(sig('GIF87a')), detectType(sig('GIF89a'))], ['GIF image', 'GIF image']);
  eq('PDF', detectType(sig('%PDF-1.7')), 'PDF document');
  ok('ZIP', /^ZIP archive/.test(detectType(sig('PK', [3, 4])) ?? ''));
  ok('empty ZIP', /^ZIP archive/.test(detectType(sig('PK', [5, 6])) ?? ''));
  eq('GZIP', detectType(sig([0x1f, 0x8b, 0x08])), 'GZIP compressed data');
  eq('WebP', detectType(sig('RIFF', [0x24, 0, 0, 0], 'WEBP')), 'WebP image');
  eq('a RIFF file that is not WebP (WAV)', detectType(sig('RIFF', [0x24, 0, 0, 0], 'WAVE')), null);
  eq('ELF', detectType(sig([0x7f], 'ELF')), 'ELF executable or library');
  eq('Mach-O 64-bit, little endian', detectType(sig([0xcf, 0xfa, 0xed, 0xfe])), 'Mach-O binary (64-bit)');
  eq('Mach-O 32-bit, big endian', detectType(sig([0xfe, 0xed, 0xfa, 0xce])), 'Mach-O binary (32-bit)');
  eq('Mach-O universal: CAFEBABE with two architectures', detectType(sig([0xca, 0xfe, 0xba, 0xbe, 0, 0, 0, 2])), 'Mach-O universal binary');
  eq('Java class: CAFEBABE with version 52', detectType(sig([0xca, 0xfe, 0xba, 0xbe, 0, 0, 0, 52])), 'Java class file');
  ok('PE', /^PE executable/.test(detectType(sig('MZ', [0x90, 0])) ?? ''));
  eq('plain text', detectType(sig('Hello, world')), null);
  eq('no bytes', detectType(new Uint8Array(0)), null);
  // Real data, not hand-written signatures.
  eq('zlib output is detected as GZIP', detectType(gzipSync('hello').subarray(0, 16)), 'GZIP compressed data');
  eq("the site's own icon is detected as PNG", detectType(readFileSync('public/icon-192.png').subarray(0, 16)), 'PNG image');

  eq('offsets: decimal, 0x, trailing h, separators', ['4096', '0x1000', '1000h', '1,024', ' 0XfF '].map(parseOffset), [4096, 4096, 4096, 1024, 255]);
  throws('offset: words', () => parseOffset('start'), /decimal number/);
  throws('offset: negative', () => parseOffset('-1'), /decimal number/);
  throws('offset: empty', () => parseOffset(''), /decimal number/);
}

/* ---- Markdown Table of Contents Generator ---------------------------------- */
{
  const { githubSlug, gitlabSlug, createSlugger, extractHeadings, buildToc, hasTocMarkers, insertToc } = await load('markdownToc');

  // github-slugger README and test fixtures.
  eq('github: punctuation', githubSlug('Hello, World!'), 'hello-world');
  eq('github: a symbol leaves both of its spaces', githubSlug('I ♥ unicode'), 'i--unicode');
  eq('github: emoji', githubSlug('😄 emoji'), '-emoji');
  eq('github: non-Latin', [githubSlug('Привет'), githubSlug('Профили пользователей'), githubSlug('Привет non-latin 你好')], ['привет', 'профили-пользователей', 'привет-non-latin-你好']);
  eq('github: dashes', [githubSlug('Dash-dash'), githubSlug('en–dash'), githubSlug('em—dash')], ['dash-dash', 'endash', 'emdash']);
  eq('github: a spaced hyphen', githubSlug('heading with a - dash'), 'heading-with-a---dash');
  eq('github: underscore is kept', githubSlug('heading with an _ underscore'), 'heading-with-an-_-underscore');
  eq('github: full stop', githubSlug('heading with a period.txt'), 'heading-with-a-periodtxt');
  eq('github: code-like heading', githubSlug('exchange.bind_headers(exchange, routing [, bindCallback])'), 'exchangebind_headersexchange-routing--bindcallback');
  eq('github: accents and digits are kept', githubSlug('Café 2.0: Déjà vu'), 'café-20-déjà-vu');
  const gh = createSlugger('github');
  eq('github: duplicates', ['foo', 'foo', 'foo', 'foo bar', 'foo bar'].map(gh), ['foo', 'foo-1', 'foo-2', 'foo-bar', 'foo-bar-1']);
  const gh2 = createSlugger('github');
  eq('github: a duplicate never reuses a taken anchor', ['foo', 'foo', 'foo 1', 'foo-1', 'foo'].map(gh2), ['foo', 'foo-1', 'foo-1-1', 'foo-1-2', 'foo-2']);

  // The examples in GitLab's Markdown documentation (the emoji typed as a character).
  const gl = createSlugger('gitlab');
  eq(
    'gitlab: documentation examples',
    [
      'This heading has spaces in it',
      'This heading has a 👍 in it',
      'This heading has Unicode in it: 한글',
      'This heading has spaces in it',
      'This heading has spaces in it',
      'This heading has 3.5 in it (and parentheses)',
      'This heading has  multiple spaces and --- hyphens',
    ].map(gl),
    [
      'this-heading-has-spaces-in-it',
      'this-heading-has-a-in-it',
      'this-heading-has-unicode-in-it-한글',
      'this-heading-has-spaces-in-it-1',
      'this-heading-has-spaces-in-it-2',
      'this-heading-has-35-in-it-and-parentheses',
      'this-heading-has-multiple-spaces-and-hyphens',
    ]
  );
  eq('gitlab: a number alone gets a prefix', gitlabSlug('2024'), 'anchor-2024');

  const doc = [
    '# Project **Name**',
    '',
    'Intro with a # that is not a heading.',
    '',
    '```bash',
    '# a comment in a backtick fence',
    '## still code',
    '```',
    '',
    '~~~',
    '# a comment in a tilde fence',
    '~~~',
    '',
    '    # indented code',
    '',
    '## Install ##',
    '',
    'Setext One',
    '==========',
    '',
    'Setext Two',
    '----------',
    '',
    '### [Linked](https://example.com) and `code` and _emphasis_',
    '',
    '#hashtag, not a heading',
    '',
    '####### seven hashes, not a heading',
    '',
    '> ## Install',
    '',
    '- ## Install',
    '',
    '## Install',
    '',
    '### C# and F#',
    '',
    '#### Deep',
  ].join('\n');
  eq('headings: code is ignored, Setext and closing hashes are read, formatting is stripped', extractHeadings(doc), [
    { level: 1, text: 'Project Name', slug: 'project-name' },
    { level: 2, text: 'Install', slug: 'install' },
    { level: 1, text: 'Setext One', slug: 'setext-one' },
    { level: 2, text: 'Setext Two', slug: 'setext-two' },
    { level: 3, text: 'Linked and code and emphasis', slug: 'linked-and-code-and-emphasis' },
    // The headings in the block quote and the list item took install-1 and install-2.
    { level: 2, text: 'Install', slug: 'install-3' },
    { level: 3, text: 'C# and F#', slug: 'c-and-f' },
    { level: 4, text: 'Deep', slug: 'deep' },
  ]);
  eq('headings: a fence left open runs to the end', extractHeadings('# One\n\n```\n# Two\n\n# Three'), [{ level: 1, text: 'One', slug: 'one' }]);
  eq('headings: a longer fence is not closed by a shorter one', extractHeadings('````\n```\n# no\n```\n# no\n````\n\n# Yes').map((h) => h.text), ['Yes']);
  eq('headings: Windows line endings', extractHeadings('# One\r\n\r\nTwo\r\n---\r\n').map((h) => [h.level, h.text]), [[1, 'One'], [2, 'Two']]);
  eq('headings: escaped characters and brackets', extractHeadings('## Array\\[T\\] \\*args'), [{ level: 2, text: 'Array[T] *args', slug: 'arrayt-args' }]);
  eq('headings: an image adds nothing', extractHeadings('# ![logo](a.png) Title'), [{ level: 1, text: 'Title', slug: 'title' }]);

  const options = { minLevel: 1, maxLevel: 6, ordered: false, indent: 2, style: 'github' };
  eq('toc: nested bullets', buildToc(doc, options).split('\n'), [
    '- [Project Name](#project-name)',
    '  - [Install](#install)',
    '- [Setext One](#setext-one)',
    '  - [Setext Two](#setext-two)',
    '    - [Linked and code and emphasis](#linked-and-code-and-emphasis)',
    '  - [Install](#install-3)',
    '    - [C# and F#](#c-and-f)',
    '      - [Deep](#deep)',
  ]);
  eq('toc: levels 2 to 3, numbered, 4 spaces', buildToc(doc, { ...options, minLevel: 2, maxLevel: 3, ordered: true, indent: 4 }).split('\n'), [
    '1. [Install](#install)',
    '2. [Setext Two](#setext-two)',
    '    1. [Linked and code and emphasis](#linked-and-code-and-emphasis)',
    '3. [Install](#install-3)',
    '    1. [C# and F#](#c-and-f)',
  ]);
  eq('toc: a numbered list nests by at least 3 spaces', buildToc('# A\n## B', { ...options, ordered: true }), '1. [A](#a)\n   1. [B](#b)');
  eq('toc: a skipped level indents once', buildToc('# A\n### C\n## B', options), '- [A](#a)\n  - [C](#c)\n  - [B](#b)');
  eq('toc: a document that starts at h2 is not indented', buildToc('## A\n### B\n## C', options), '- [A](#a)\n  - [B](#b)\n- [C](#c)');
  eq('toc: brackets in the link text are escaped', buildToc('## Array\\[T\\]', options), '- [Array\\[T\\]](#arrayt)');
  eq('toc: gitlab anchors', buildToc('# A - B\n# A - B', { ...options, style: 'gitlab' }), '- [A - B](#a-b)\n- [A - B](#a-b-1)');
  eq('toc: nothing in range', buildToc('# Only', { ...options, minLevel: 2 }), '');

  const marked = '# Doc\n\n<!-- toc -->\n\n- [old](#old)\n\n<!-- tocstop -->\n\n## One\n\n## Two\n';
  eq('markers: found', [hasTocMarkers(marked), hasTocMarkers('# Doc\n\n<!-- toc -->\n'), hasTocMarkers('<!--TOC-->\n<!--TOCSTOP-->')], [true, false, true]);
  eq('markers: the old list is replaced, the rest is untouched', insertToc(marked, buildToc(marked, { ...options, minLevel: 2 })), '# Doc\n\n<!-- toc -->\n\n- [One](#one)\n- [Two](#two)\n\n<!-- tocstop -->\n\n## One\n\n## Two\n');
  eq('markers: inserting twice changes nothing more', insertToc(insertToc(marked, '- x'), '- x'), insertToc(marked, '- x'));
  eq('markers: a dollar sign in a heading is not a replacement pattern', insertToc('<!-- toc --><!-- tocstop -->', '- [$1 & $&](#1--)'), '<!-- toc -->\n\n- [$1 & $&](#1--)\n\n<!-- tocstop -->');
}

/* ---- Markdown to HTML Converter -------------------------------------------- */
{
  const { markdownToHtml, sanitiseHtml, wrapHtmlDocument, createHtmlPurifier } = await load('markdown');

  // A DOM for DOMPurify. domino keeps these five as plain instance fields, and
  // DOMPurify reads them through prototype getters, so give it getters that defer.
  const win = domino.createWindow('<!doctype html><html><body></body></html>');
  win.DOMParser = class {
    parseFromString(html) {
      return domino.createDocument(html, true);
    }
  };
  for (const p of ['nodeType', 'nodeName', 'ownerDocument', 'parentNode', 'namespaceURI'])
    Object.defineProperty(win.Node.prototype, p, {
      configurable: true,
      get() {
        return this[p];
      },
      set(v) {
        Object.defineProperty(this, p, { value: v, writable: true, configurable: true, enumerable: true });
      },
    });
  const purify = createHtmlPurifier(win);
  ok('DOMPurify runs on the test DOM', purify.isSupported === true);

  const plain = { sanitise: false, headingIds: false };
  const safe = { sanitise: true, headingIds: false };
  const html = (md, options = plain) => markdownToHtml(md, options, purify);

  eq('paragraph and emphasis', html('Some **bold** and *italic* text.'), '<p>Some <strong>bold</strong> and <em>italic</em> text.</p>\n');
  eq('heading without ids', html('# Title'), '<h1>Title</h1>\n');
  eq('GFM strikethrough', html('~~gone~~'), '<p><del>gone</del></p>\n');
  eq('GFM autolink', html('See https://example.com/a?b=1 now'), '<p>See <a href="https://example.com/a?b=1">https://example.com/a?b=1</a> now</p>\n');
  const table = html('| a | b |\n|---|--:|\n| 1 | 2 |');
  ok('GFM table', /<table>[\s\S]*<th>a<\/th>[\s\S]*<th align="right">b<\/th>[\s\S]*<td align="right">2<\/td>[\s\S]*<\/table>/.test(table), table);
  const tasks = html('- [x] done\n- [ ] to do');
  ok('GFM task list', (tasks.match(/<input [^>]*type="checkbox"[^>]*>/g) ?? []).length === 2 && /<input checked=""/.test(tasks), tasks);
  eq('fenced code keeps its language and escapes HTML', html('```js\nif (a < b) {}\n```'), '<pre><code class="language-js">if (a &lt; b) {}\n</code></pre>\n');
  eq('a single line break is not a <br>', html('one\ntwo'), '<p>one\ntwo</p>\n');

  eq('heading ids follow GitHub, repeats numbered', html('# Hello, World!\n\n## Привет\n\n## Привет', { ...plain, headingIds: true }), '<h1 id="hello-world">Hello, World!</h1>\n<h2 id="привет">Привет</h2>\n<h2 id="привет-1">Привет</h2>\n');
  eq('heading ids use the text, not the markup', html('## The `code` and [link](https://example.com)', { ...plain, headingIds: true }), '<h2 id="the-code-and-link">The <code>code</code> and <a href="https://example.com">link</a></h2>\n');

  const hostile = ['# Title', '', '<script>alert(1)</script>', '', '<img src="x.png" onerror="alert(2)">', '', '[click](javascript:alert(3))', '', '<a href="https://example.com" onclick="alert(4)">ok</a>', '', '<iframe src="https://example.com"></iframe>', '', '<style>body{display:none}</style>', '', '<form action="/x"><input name="q"></form>'].join('\n');
  const raw = html(hostile, plain);
  ok('without sanitising, raw HTML passes through as written', raw.includes('<script>alert(1)</script>') && raw.includes('onerror="alert(2)"'), raw);
  const clean = html(hostile, safe);
  ok('sanitised: no <script>', !/<script/i.test(clean) && !clean.includes('alert(1)'), clean);
  ok('sanitised: no onerror, but the image stays', !/onerror/i.test(clean) && /<img src="x\.png">/.test(clean), clean);
  ok('sanitised: no javascript: link, but its text stays', !/javascript:/i.test(clean) && /<a>click<\/a>/.test(clean), clean);
  ok('sanitised: no onclick, but the href stays', !/onclick/i.test(clean) && /<a href="https:\/\/example\.com">ok<\/a>/.test(clean), clean);
  ok('sanitised: no iframe, style or form', !/<iframe|<style|<form/i.test(clean), clean);
  ok('sanitised: ordinary Markdown is untouched', clean.startsWith('<h1>Title</h1>'), clean);
  eq('sanitised: GFM output survives', html('~~a~~ **b** `c`\n\n- [x] d', safe), html('~~a~~ **b** `c`\n\n- [x] d', plain));
  ok('sanitised: a table keeps its alignment', /<th align="right">b<\/th>/.test(html('| a | b |\n|---|--:|\n| 1 | 2 |', safe)));
  // DOMPurify alone would drop id="title" and id="links", because both name properties of document.
  eq('sanitised: heading ids are kept, including ones DOMPurify would drop', html('# Title\n\n## Links\n\n## Images', { sanitise: true, headingIds: true }), '<h1 id="title">Title</h1>\n<h2 id="links">Links</h2>\n<h2 id="images">Images</h2>\n');
  eq('sanitised: an id that could shadow document is still removed elsewhere', sanitiseHtml('<img id="cookie" name="cookie" src="a.png"><p id="note">x</p>', purify), '<img src="a.png"><p id="note">x</p>');
  eq('sanitiseHtml: the same call the preview uses', sanitiseHtml('<p onmouseover="x()">hi</p><script>1</script>', purify), '<p>hi</p>');

  eq(
    'wrapped as a document, with the title escaped',
    wrapHtmlDocument('<h1>A &amp; B</h1>\n', 'A & <B>'),
    '<!doctype html>\n<html lang="en">\n<head>\n<meta charset="utf-8">\n<meta name="viewport" content="width=device-width, initial-scale=1">\n<title>A &amp; &lt;B&gt;</title>\n</head>\n<body>\n<h1>A &amp; B</h1>\n</body>\n</html>\n'
  );
}

console.log(bad ? `${bad} of ${total} checks failed` : `inspectors: ${total} checks pass`);
process.exit(bad ? 1 : 0);
