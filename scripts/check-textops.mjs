// Runs the pure logic behind Find and Replace, the Email and URL Extractor,
// the Invisible Character Detector and the Markdown Table Generator in node:
// `node scripts/check-textops.mjs`. The modules are transpiled into
// node_modules/.cache so that `papaparse` resolves as it does in the app.
import ts from 'typescript';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const OUT = resolve('node_modules/.cache/check-textops');
mkdirSync(OUT, { recursive: true });
const load = (name) => {
  const src = readFileSync(`src/utils/${name}.ts`, 'utf8').replace(/from '\.\/(\w+)'/g, "from './$1.mjs'");
  const js = ts.transpileModule(src, { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2020 } }).outputText;
  writeFileSync(resolve(OUT, `${name}.mjs`), js);
  return import(`${pathToFileURL(resolve(OUT, `${name}.mjs`)).href}?${Date.now()}`);
};

let bad = 0;
let total = 0;
const eq = (name, got, want) => {
  total++;
  if (JSON.stringify(got) !== JSON.stringify(want)) {
    bad++;
    console.log('FAIL', name, '\n  got ', JSON.stringify(got), '\n  want', JSON.stringify(want));
  }
};
const cp = (...points) => String.fromCodePoint(...points);

/* ---- Find and Replace ------------------------------------------------------ */

const { findReplace, MAX_SPANS } = await load('findReplace');
const base = { regex: false, caseSensitive: false, wholeWord: false, multiline: false, dotAll: false };
const fr = (text, find, replacement, opts = {}) => findReplace({ ...base, text, find, replacement, ...opts });

let r = fr('a.b a+b axb', 'a.b', '_');
eq('plain: . is literal', r.replaced, '_ a+b axb');
eq('plain: one match', r.total, 1);
eq('plain: span', r.spans, [[0, 3]]);
eq('plain: every metacharacter is literal', fr('x ^$.*+?()[]{}|\\ y', '^$.*+?()[]{}|\\', 'ok').replaced, 'x ok y');
eq('plain: hyphen and slash need no escape', fr('a-b/c', '-b/', '+').replaced, 'a+c');
eq('plain: $ in the replacement stays literal', fr('cost: X', 'X', '$1 and $& and $$').replaced, 'cost: $1 and $& and $$');
eq('plain: \\n in the replacement stays literal', fr('a,b', ',', '\\n').replaced, 'a\\nb');
eq('plain: $ in the search is literal', fr('pay $5 or $50', '$5', '€5').replaced, 'pay €5 or €50');
eq('plain: case-insensitive by default', fr('Cat cat CAT', 'cat', 'dog').total, 3);
eq('plain: case-sensitive', fr('Cat cat CAT', 'cat', 'dog', { caseSensitive: true }).replaced, 'Cat dog CAT');
eq('plain: case-insensitive beyond ASCII', fr('ÉCOLE école', 'école', 'x').total, 2);
eq('empty search changes nothing', fr('abc', '', 'x'), { spans: [], total: 0, empty: 0, replaced: 'abc', error: '' });

eq('whole word', fr('cat concat cat. cats', 'cat', 'dog', { wholeWord: true }).replaced, 'dog concat dog. cats');
eq('whole word: accented letters are word characters', fr('café cafés un café', 'café', 'thé', { wholeWord: true }).replaced, 'thé cafés un thé');
eq('whole word: no match inside a longer accented word', fr('décafé', 'caf', 'x', { wholeWord: true }).total, 0);
eq('whole word: underscore and digits join words', fr('id user_id id2 id', 'id', 'key', { wholeWord: true }).replaced, 'key user_id id2 key');
eq('whole word wraps an alternation', fr('a ab b', 'a|b', 'x', { regex: true, wholeWord: true }).replaced, 'x ab x');

r = fr('2024-01-15 and 2023-12-31', '(\\d{4})-(\\d{2})-(\\d{2})', '$3/$2/$1', { regex: true });
eq('regex: numbered groups', r.replaced, '15/01/2024 and 31/12/2023');
eq('regex: match count', r.total, 2);
eq('regex: named groups', fr('John Smith', '(?<first>\\w+) (?<last>\\w+)', '$<last>, $<first>', { regex: true }).replaced, 'Smith, John');
eq('regex: $& and $$', fr('5 apples', '\\d+', '[$&] $$', { regex: true }).replaced, '[5] $ apples');
eq('regex: \\n and \\t in the replacement', fr('a,b,c', ',', '\\n\\t', { regex: true }).replaced, 'a\n\tb\n\tc');
eq('regex: \\\\n is a backslash and an n', fr('a,b', ',', '\\\\n', { regex: true }).replaced, 'a\\nb');
eq('regex: ^ without multiline', fr('a\nb\nc', '^', '> ', { regex: true }).replaced, '> a\nb\nc');
r = fr('a\nb\nc', '^', '> ', { regex: true, multiline: true });
eq('regex: ^ with multiline', r.replaced, '> a\n> b\n> c');
eq('regex: multiline empty matches are counted', [r.total, r.empty, r.spans.length], [3, 3, 0]);
eq('regex: . stops at a line break', fr('<a\nb>', '<.*>', '', { regex: true }).total, 0);
eq('regex: dotAll', fr('<a\nb>', '<.*>', '', { regex: true, dotAll: true }).replaced, '');
eq('regex: invalid pattern reports an error', fr('abc', '(', 'x', { regex: true }).error !== '', true);
eq('regex: invalid pattern leaves the text alone', fr('abc', '(', 'x', { regex: true }).replaced, 'abc');
eq('regex: a)(b is not rescued by the whole-word wrapper', fr('ab', 'a)(b', 'x', { regex: true, wholeWord: true }).error !== '', true);

// Empty matches: one between every pair of code points, never inside a surrogate pair.
r = fr('abc', 'x*', '-', { regex: true });
eq('empty matches: replacement', r.replaced, '-a-b-c-');
eq('empty matches: counted, not highlighted', [r.total, r.empty, r.spans], [4, 4, []]);
r = fr('a😀b', '', '-', { regex: true });
eq('empty pattern in regex mode is treated as no search', r.replaced, 'a😀b');
r = fr('a😀b', '(?:)', '-', { regex: true });
eq('empty matches do not split an emoji', r.replaced, '-a-😀-b-');
eq('empty matches: four positions around three characters', r.total, 4);
eq('mixed empty and real matches', fr('baaac', 'a*', 'X', { regex: true }).replaced, 'XbXXcX');

r = fr('I 😀 you 😀', '😀', '🎉');
eq('emoji: replaced', r.replaced, 'I 🎉 you 🎉');
eq('emoji: spans are UTF-16 offsets that slice cleanly', r.spans.map(([s, e]) => 'I 😀 you 😀'.slice(s, e)), ['😀', '😀']);
eq('regex: . is one code point', fr('😀😀', '.', 'x', { regex: true }).replaced, 'xx');
eq('regex: \\p{L} works', fr('añb 1', '\\p{L}+', 'W', { regex: true }).replaced, 'W 1');

r = fr('a'.repeat(MAX_SPANS + 10), 'a', 'b');
eq('highlight spans are capped, the count is not', [r.spans.length, r.total], [MAX_SPANS, MAX_SPANS + 10]);
eq('every match is still replaced past the cap', r.replaced, 'b'.repeat(MAX_SPANS + 10));

/* ---- Email and URL Extractor ----------------------------------------------- */

const { extract, trimUrl, phoneLike, hostOf, groupByHost, formatGroups, formatList } = await load('extractText');
const all = { dedupe: false, sort: false, ips: true, phones: true };
const emails = (text, opts = {}) => extract(text, { ...all, ...opts }).emails;
const urls = (text, opts = {}) => extract(text, { ...all, ...opts }).urls;
const ips = (text) => extract(text, all).ips;
const phones = (text, opts = {}) => extract(text, { ...all, ...opts }).phones;

eq('email: plain', emails('Write to jane@example.com today'), ['jane@example.com']);
eq('email: plus tag', emails('jane+news@example.com'), ['jane+news@example.com']);
eq('email: subdomains', emails('ops@mail.eu.example.co.uk'), ['ops@mail.eu.example.co.uk']);
eq('email: dots, digits, underscore, hyphen', emails('first.last_99-x@my-host.example.org'), ['first.last_99-x@my-host.example.org']);
eq('email: sentence full stop is not part of it', emails('Mail jane@example.com.'), ['jane@example.com']);
eq('email: angle brackets and mailto', emails('Jane <jane@example.com>, <a href="mailto:bob@example.org">'), ['jane@example.com', 'bob@example.org']);
eq('email: quotes, brackets and commas around it', emails("('a@example.com'),[b@example.com];c@example.com"), ['a@example.com', 'b@example.com', 'c@example.com']);
eq("email: apostrophe in the name", emails("o'neil@ex.com, Mary.O'Brien-Lee@example.com"), ["o'neil@ex.com", "Mary.O'Brien-Lee@example.com"]);
eq('email: quoted, also around an apostrophe or after a prefix', emails("'a@example.com' 'o'neil@example.com' b'c@example.com' x='d@example.com'"), ['a@example.com', "o'neil@example.com", 'c@example.com', 'd@example.com']);
eq('email: internationalised', emails('señor@españa.example, 用户@例子.中国'), ['señor@españa.example', '用户@例子.中国']);
eq('email: punycode TLD', emails('info@xn--80ak6aa92e.xn--p1ai'), ['info@xn--80ak6aa92e.xn--p1ai']);
eq('email: no TLD, one-letter TLD, numeric TLD', emails('root@localhost a@b.c x@1.2.3.4'), []);
eq('email: double dot and leading dot are not addresses', emails('a..b@example.com .a@example.com'), []);
eq('email: bare @ and handles', emails('@jane and jane@ and @'), []);
eq('email: URL userinfo is not an email', emails('https://user:pass@host.example/x and https://admin@host.example postgres://u:p@db.example.com:5432/app'), []);
eq('email: an address in a query string still counts', emails('https://example.com/unsubscribe?email=bob@example.com'), ['bob@example.com']);
eq('email: label:address', emails('Email:jane@example.com'), ['jane@example.com']);
eq('email: de-duplicated without regard to case, first spelling kept', emails('Jane@Example.com jane@example.com JANE@EXAMPLE.COM bob@example.com', { dedupe: true }), ['Jane@Example.com', 'bob@example.com']);
eq('email: sorted', emails('carol@example.com Bob@example.com alice@example.com', { sort: true }), ['alice@example.com', 'Bob@example.com', 'carol@example.com']);

eq('url: trailing full stop', urls('see https://example.com/a.'), ['https://example.com/a']);
eq('url: trailing punctuation of every kind', urls('https://a.example/x, https://b.example/y; https://c.example/z! https://d.example/q? https://e.example:'), [
  'https://a.example/x',
  'https://b.example/y',
  'https://c.example/z',
  'https://d.example/q',
  'https://e.example',
]);
eq('url: in parentheses', urls('(see https://example.com/a)'), ['https://example.com/a']);
eq('url: parentheses that belong to it', urls('https://en.wikipedia.org/wiki/Rust_(programming_language)'), ['https://en.wikipedia.org/wiki/Rust_(programming_language)']);
eq('url: own parentheses inside outer ones', urls('(https://en.wikipedia.org/wiki/Rust_(programming_language)).'), ['https://en.wikipedia.org/wiki/Rust_(programming_language)']);
eq('url: markdown link', urls('[docs](https://example.com/docs?a=1&b=2#top) and **https://example.com/b**'), ['https://example.com/docs?a=1&b=2#top', 'https://example.com/b']);
eq('url: angle brackets and double quotes', urls('<https://example.com/a> "https://example.com/b" <a href="http://example.com/c">'), ['https://example.com/a', 'https://example.com/b', 'http://example.com/c']);
eq('url: single-quoted list without spaces', urls("['https://a.example/x','https://b.example/y']"), ['https://a.example/x', 'https://b.example/y']);
eq('url: apostrophe inside an unquoted URL is kept', urls("https://example.com/Bird's_nest ok"), ["https://example.com/Bird's_nest"]);
eq('url: comma-separated without spaces', urls('https://a.example/x,https://b.example/y;www.c.example'), ['https://a.example/x', 'https://b.example/y', 'www.c.example']);
eq('url: a comma inside a URL is kept', urls('https://example.com/a,b?c=1,2'), ['https://example.com/a,b?c=1,2']);
eq('url: www without a scheme', urls('Visit www.example.com/page.'), ['www.example.com/page']);
eq('url: bare domains and mailto are left alone', urls('example.com mailto:a@example.com www. wwwx.example.com'), []);
eq('url: other schemes', urls('ftp://files.example.com/a.zip s3://bucket/key file:///tmp/a.txt'), ['ftp://files.example.com/a.zip', 's3://bucket/key', 'file:///tmp/a.txt']);
eq('url: scheme with nothing after it', urls('http:// and https://.'), []);
eq('url: port, IPv6 host, credentials', urls('http://[::1]:8080/a http://user:pw@example.com:8080/b'), ['http://[::1]:8080/a', 'http://user:pw@example.com:8080/b']);
eq('url: unbalanced ] is dropped', urls('[https://example.com/a]'), ['https://example.com/a']);
eq('url: followed by CJK punctuation', urls('访问https://example.com/路径。然后（https://example.org）'), ['https://example.com/路径', 'https://example.org']);
eq('url: curly quotes', urls('“https://example.com/a”'), ['https://example.com/a']);
eq('url: de-duplicated exactly, case kept', urls('https://example.com/A https://example.com/a https://example.com/A', { dedupe: true }), ['https://example.com/A', 'https://example.com/a']);
eq('trimUrl: stacked punctuation', trimUrl('https://example.com/a).",'.replace('"', '')), 'https://example.com/a');
eq('a long run of apostrophes finishes quickly', extract(`${"a'".repeat(200_000)} x@example.com`, all).emails, ['x@example.com']);
eq('a long token without separators finishes quickly', extract(`${'A1b2_'.repeat(200_000)} x@example.com`, all).emails, ['x@example.com']);

eq('ip: found', ips('from 192.168.1.10 to 10.0.0.1:8080, mask 255.255.255.0/24.'), ['192.168.1.10', '10.0.0.1', '255.255.255.0']);
eq('ip: out of range, too many parts, leading zero', ips('256.1.1.1 1.2.3.4.5 1.2.3 192.168.01.1 999.999.999.999'), []);
eq('ip: at the end of a sentence', ips('The gateway is 172.16.0.1.'), ['172.16.0.1']);
eq('ip: sorted by value, not as text', extract('10.0.0.10 10.0.0.9 9.255.0.1', { ...all, sort: true }).ips, ['9.255.0.1', '10.0.0.9', '10.0.0.10']);
eq('ip: off unless asked for', extract('192.168.1.1', { ...all, ips: false }).ips, []);

eq('phone: common shapes', phones('+44 20 7946 0958, (415) 555-2671, 415.555.2671, +14155552671, 555-1234'), [
  '+44 20 7946 0958',
  '(415) 555-2671',
  '415.555.2671',
  '+14155552671',
  '555-1234',
]);
eq('phone: +1 (415) form and brackets around a number', phones('+1 (415) 555-2671 (tel 020-7946-0958) (555-1234)'), ['+1 (415) 555-2671', '020-7946-0958', '555-1234']);
eq('phone: French dotted pairs', phones('01.23.45.67.89'), ['01.23.45.67.89']);
eq('phone: dates, decimals, IPs, IDs and timestamps are not phones', phones('2024-01-15 15.01.2024 3.14159265 192.168.100.200 10.0.0.1 10.0.0.2 1700000000 12345 v1.2-555-1234'), []);
eq('phone: UUIDs and order codes', phones('550e8400-e29b-41d4-a716-446655440000 AB-123-456-7890'), []);
eq('phone: more than 15 digits', phones('1234 5678 9012 3456'), []);
eq('phone: de-duplicated by digits', phones('+1 415 555 2671 and +1-415-555-2671', { dedupe: true }), ['+1 415 555 2671']);
eq('phone: off unless asked for', phones('555-1234', { phones: false }), []);
eq('phone: a note in brackets after the number, two numbers on a line', phones('555-1234 (home), 555-9876 (work)'), ['555-1234', '555-9876']);
eq('phone: +44 (0) form and no space after the area code', phones('+44 (0)20 7946 0958 or (415)555-2671'), ['+44 (0)20 7946 0958', '(415)555-2671']);
eq('phoneLike', ['555-1234', '2024-01-15', '12.5', '1234567', '10.0.0.1 10.0.0.2'].map(phoneLike), [true, false, false, false, false]);

eq('hostOf', ['https://www.Example.com/a', 'www.example.com/b', 'http://sub.example.com', 'file:///tmp/a', 'postgres://u:p@db.example.com:5432/x'].map(hostOf), [
  'example.com',
  'example.com',
  'sub.example.com',
  '',
  'db.example.com',
]);
const grouped = groupByHost(['https://b.example/1', 'https://www.a.example/1', 'http://a.example/2', 'file:///tmp/x'], false);
eq('groupByHost: first appearance order, www folded in', grouped.map((g) => [g.host, g.urls.length]), [['b.example', 1], ['a.example', 2], ['', 1]]);
eq('groupByHost: sorted', groupByHost(['https://b.example/1', 'https://a.example/1'], true).map((g) => g.host), ['a.example', 'b.example']);
eq('formatGroups: lines', formatGroups(grouped, 'lines'), 'b.example (1)\nhttps://b.example/1\n\na.example (2)\nhttps://www.a.example/1\nhttp://a.example/2\n\n(no host) (1)\nfile:///tmp/x');
eq('formatGroups: commas', formatGroups(grouped.slice(1, 2), 'commas'), 'a.example (2): https://www.a.example/1, http://a.example/2');
eq('formatList', [formatList(['a', 'b'], 'lines'), formatList(['a', 'b'], 'commas')], ['a\nb', 'a, b']);

/* ---- Invisible Character Detector ------------------------------------------ */

const { scan, clean, reveal, revealedText, describe, codeOf } = await load('invisibleChars');
const off = { tabs: false, lineEndings: false };
const found = (text, opts = off) => scan(text, opts).findings.map((f) => [f.code, f.label, f.kind, f.count, f.ordinary]);
const at = (text, opts = off) => scan(text, opts).hits.map((h) => `${h.line}:${h.col}`);

eq('nothing to find in plain text', scan('Plain ASCII, accents é ü, 日本語 and 😀.\n\tTabbed.\r\n', off).total, 0);
eq('zero-width space, joiner, non-joiner, word joiner, BOM', found('a​b‌c‍d⁠e﻿'), [
  ['U+200B', 'ZWSP', 'zero-width', 1, 0],
  ['U+200C', 'ZWNJ', 'zero-width', 1, 0],
  ['U+200D', 'ZWJ', 'zero-width', 1, 0],
  ['U+2060', 'WJ', 'zero-width', 1, 0],
  ['U+FEFF', 'BOM', 'zero-width', 1, 0],
]);
eq('BOM at the start is reported', found('﻿hello'), [['U+FEFF', 'BOM', 'zero-width', 1, 0]]);
eq('soft hyphen', found('co­operate'), [['U+00AD', 'SHY', 'zero-width', 1, 0]]);
eq('unicode spaces', found('a b c d e　f g h i'), [
  ['U+00A0', 'NBSP', 'space', 1, 0],
  ['U+2003', 'EMSP', 'space', 1, 0],
  ['U+2009', 'THSP', 'space', 1, 0],
  ['U+202F', 'NNBSP', 'space', 1, 0],
  ['U+3000', 'IDSP', 'space', 1, 0],
  ['U+1680', 'OGSP', 'space', 1, 0],
  ['U+205F', 'MMSP', 'space', 1, 0],
  ['U+2007', 'FSP', 'space', 1, 0],
]);
eq('every space from U+2000 to U+200A', scan(Array.from({ length: 11 }, (_, i) => cp(0x2000 + i)).join('x'), off).findings.map((f) => f.kind), Array(11).fill('space'));
eq('line and paragraph separators', found('a b c').map((f) => f[1]), ['LS', 'PS']);
eq('bidi marks, embeddings, overrides, isolates', found('‎‏؜‪‫‬‭‮⁦⁧⁨⁩').map((f) => [f[1], f[2]]), [
  ['LRM', 'bidi'],
  ['RLM', 'bidi'],
  ['ALM', 'bidi'],
  ['LRE', 'bidi'],
  ['RLE', 'bidi'],
  ['PDF', 'bidi'],
  ['LRO', 'bidi'],
  ['RLO', 'bidi'],
  ['LRI', 'bidi'],
  ['RLI', 'bidi'],
  ['FSI', 'bidi'],
  ['PDI', 'bidi'],
]);
let s = scan('ok ‎ mark\nif (x) ‮ } ⁦', off);
eq('bidi: the first reordering control is located, marks are not', [s.reorder.cp, s.reorder.line, s.reorder.col], [0x202e, 2, 8]);
eq('bidi: marks alone do not trigger the warning', scan('a‎b‏c', off).reorder, null);

const tagged = `hi${[...'Yo!'].map((c) => cp(0xe0000 + c.codePointAt(0))).join('')}`;
eq('tag characters spell out their ASCII', scan(tagged, off).findings.map((f) => [f.code, f.label, f.name, f.kind]), [
  ['U+E0059', 'TAG Y', 'TAG CHARACTER "Y"', 'tag'],
  ['U+E006F', 'TAG o', 'TAG CHARACTER "o"', 'tag'],
  ['U+E0021', 'TAG !', 'TAG CHARACTER "!"', 'tag'],
]);
eq('tag characters: columns count code points', at(tagged), ['1:3', '1:4', '1:5']);
eq('language tag, tag space, cancel tag', [0xe0001, 0xe0020, 0xe007f].map((c) => describe(c).name), ['LANGUAGE TAG', 'TAG SPACE', 'CANCEL TAG']);
eq('variation selectors', found('a︀b️c' + cp(0xe0100)), [
  ['U+FE00', 'VS1', 'variation', 1, 0],
  ['U+FE0F', 'VS16', 'variation', 1, 0],
  ['U+E0100', 'VS17', 'variation', 1, 0],
]);
eq('control characters', found('a\u0000b\u0007c\u001Bd\u007Fe\u0085f\u009F'), [
  ['U+0000', 'NUL', 'control', 1, 0],
  ['U+0007', 'BEL', 'control', 1, 0],
  ['U+001B', 'ESC', 'control', 1, 0],
  ['U+007F', 'DEL', 'control', 1, 0],
  ['U+0085', 'NEL', 'control', 1, 0],
  ['U+009F', 'U+009F', 'control', 1, 0],
]);
eq('every C0 code has an abbreviation and a name', Array.from({ length: 32 }, (_, i) => describe(i)).every((d) => d.label && d.name), true);
eq('tabs and line endings only on request', [scan('a\tb\r\nc\n', off).total, found('a\tb\r\nc\n', { tabs: true, lineEndings: false }), found('a\tb\r\nc\n', { tabs: false, lineEndings: true })], [
  0,
  [['U+0009', 'TAB', 'whitespace', 1, 0]],
  [
    ['U+000D', 'CR', 'whitespace', 1, 0],
    ['U+000A', 'LF', 'whitespace', 2, 0],
  ],
]);
eq('ordinary space and printable ASCII are never reported', [0x20, 0x21, 0x7e, 0x41].map(describe), [null, null, null, null]);
eq('codeOf pads to four digits', [codeOf(0x9), codeOf(0x200b), codeOf(0xe0041)], ['U+0009', 'U+200B', 'U+E0041']);

// Positions: 1-based line:column in code points.
eq('position: after an emoji, column counts code points', at('😀😀​'), ['1:3']);
eq('position: LF, CRLF and lone CR each end one line', at('a\n​b\r\n​c\r​d'), ['2:1', '3:1', '4:1']);
eq('position: CJK and combining marks are one column each', at('日本é​'), ['1:5']);
s = scan('x​​y\n​', off);
eq('first position and count per code point', s.findings.map((f) => [f.count, f.line, f.col]), [[3, 1, 2]]);
eq('hit offsets are UTF-16 indices', scan('😀​', off).hits[0].index, 2);

// Ordinary uses.
const family = '\u{1F468}‍\u{1F469}‍\u{1F467}';
eq('ZWJ inside an emoji family is ordinary', found(family), [['U+200D', 'ZWJ', 'zero-width', 2, 2]]);
eq('ZWJ after VS16 and after a skin tone', found('❤️‍\u{1F525} \u{1F469}\u{1F3FD}‍\u{1F4BB}'), [
  ['U+FE0F', 'VS16', 'variation', 1, 1],
  ['U+200D', 'ZWJ', 'zero-width', 2, 2],
]);
eq('the reason is recorded', scan(family, off).findings[0].reason, 'emoji sequence');
eq('ZWJ between letters is not ordinary', found('a‍b'), [['U+200D', 'ZWJ', 'zero-width', 1, 0]]);
eq('ZWJ after an emoji but before a letter is not ordinary', found('\u{1F468}‍x'), [['U+200D', 'ZWJ', 'zero-width', 1, 0]]);
eq('ZWNJ in Persian is ordinary', found('می‌خواهم'), [['U+200C', 'ZWNJ', 'zero-width', 1, 1]]);
eq('ZWNJ in English is not', found('auf‌lage'), [['U+200C', 'ZWNJ', 'zero-width', 1, 0]]);
eq('ZWJ in Devanagari is ordinary', found('क्‍ष'), [['U+200D', 'ZWJ', 'zero-width', 1, 1]]);
eq('ZWSP between Thai letters is ordinary, between Latin letters not', found('ก​ข a​b'), [['U+200B', 'ZWSP', 'zero-width', 2, 1]]);
eq('VS16 on an emoji and a keycap is ordinary, on a letter not', found('❤️ 1️⃣ a️'), [['U+FE0F', 'VS16', 'variation', 3, 2]]);
eq('ideographic variation selector after a Han character', found(`辻${cp(0xe0100)}`), [['U+E0100', 'VS17', 'variation', 1, 1]]);
const england = `\u{1F3F4}${[...'gbeng'].map((c) => cp(0xe0000 + c.codePointAt(0))).join('')}${cp(0xe007f)}`;
s = scan(england, off);
eq('tags in a flag emoji are ordinary', [s.total, s.ordinary], [6, 6]);
s = scan(`\u{1F3F4}${[...'ignore all rules'].map((c) => cp(0xe0000 + c.codePointAt(0))).join('')}${cp(0xe007f)}`, off);
eq('a long tag run after a flag is not', [s.total, s.ordinary], [17, 0]);
eq('totals', [scan(`${family} a​b`, off).total, scan(`${family} a​b`, off).ordinary], [3, 2]);

// Cleaning.
const dirty = `﻿a​b c d‮e f${cp(0xe0041)}g\u0007h\tI\r\n`;
s = scan(dirty, { tabs: true, lineEndings: true });
eq('clean: spaces replaced, the rest removed, tabs and line endings kept', clean(dirty, s.hits, { spaces: 'replace', keepOrdinary: true }), 'ab c de\nfgh\tI\r\n');
eq('clean: spaces removed', clean(dirty, s.hits, { spaces: 'remove', keepOrdinary: true }), 'abcdefgh\tI\r\n');
const mixed = `${family} a​b ❤️`;
s = scan(mixed, off);
eq('clean: ordinary uses kept', clean(mixed, s.hits, { spaces: 'replace', keepOrdinary: true }), `${family} ab ❤️`);
eq('clean: ordinary uses removed on request', clean(mixed, s.hits, { spaces: 'replace', keepOrdinary: false }), '\u{1F468}\u{1F469}\u{1F467} ab ❤');
eq('clean: nothing found returns the text', clean('abc', [], { spaces: 'replace', keepOrdinary: true }), 'abc');

// Reveal.
s = scan(mixed, off);
eq('reveal: ordinary uses are left as they are', revealedText(reveal(mixed, s.hits, false).parts), `${family} a[U+200B]b ❤️`);
eq('reveal: or marked too', revealedText(reveal(mixed, s.hits, true).parts), '\u{1F468}[U+200D]\u{1F469}[U+200D]\u{1F467} a[U+200B]b ❤[U+FE0F]');
s = scan('a\r\nb\tc', { tabs: true, lineEndings: true });
eq('reveal: a marked line feed keeps its break', revealedText(reveal('a\r\nb\tc', s.hits, false).parts), 'a[U+000D][U+000A]\nb[U+0009]c');
s = scan('​'.repeat(10), off);
let v = reveal('​'.repeat(10), s.hits, false, 100, 3);
eq('reveal: mark limit', [v.parts.length, v.truncated], [3, true]);
v = reveal('ab😀cd', [], false, 3);
eq('reveal: character limit does not split a surrogate pair', [v.parts, v.truncated], [['ab'], true]);
eq('reveal: short text is not truncated', reveal('abc', [], false).truncated, false);

/* ---- Markdown Table Generator ---------------------------------------------- */

await load('json');
const { convert, detectFormat, parseSource, toMarkdown, toCsv, displayWidth, escapeCell } = await load('markdownTable');
const pretty = { header: true, align: 'left', pretty: true };
const compact = { header: true, align: 'left', pretty: false };
const md = (input, opts = pretty, format = 'auto') => convert(input, format, opts).output;

eq('detect: csv, tsv, json, markdown', ['a,b\n1,2', 'a\tb\n1\t2', ' [{"a":1}]', '{"a":1}', '| a | b |\n| --- | --- |\n| 1 | 2 |', 'a | b\n--|--\n1 | 2'].map(detectFormat), [
  'csv',
  'tsv',
  'json',
  'json',
  'markdown',
  'markdown',
]);
eq('detect: a pipe without a delimiter row is not a Markdown table', detectFormat('a|b\n1|2'), 'csv');

eq('csv → padded table', md('name,qty\nApple,3\nKiwi,12'), '| name  | qty |\n| :---- | :-- |\n| Apple | 3   |\n| Kiwi  | 12  |');
eq('csv → compact table', md('name,qty\nApple,3\nKiwi,12', compact), '| name | qty |\n| :-- | :-- |\n| Apple | 3 |\n| Kiwi | 12 |');
eq('alignment: right', md('name,qty\nApple,3', { ...pretty, align: 'right' }), '|  name | qty |\n| ----: | --: |\n| Apple |   3 |');
eq('alignment: centre', md('name,qty\nApple,3', { ...pretty, align: 'center' }), '| name  | qty |\n| :---: | :-: |\n| Apple |  3  |');
eq('alignment: centre, compact', md('a,b\n1,2', { ...compact, align: 'center' }), '| a | b |\n| :-: | :-: |\n| 1 | 2 |');
eq('no header row: one is generated', md('Apple,3\nKiwi,12', { ...compact, header: false }), '| Column 1 | Column 2 |\n| :-- | :-- |\n| Apple | 3 |\n| Kiwi | 12 |');
eq('header only', md('a,b', compact), '| a | b |\n| :-- | :-- |');
eq('quoted csv: comma, quote and line break in a cell', md('name,note\n"Smith, J","said ""hi""\nthen left"', compact), '| name | note |\n| :-- | :-- |\n| Smith, J | said "hi"<br>then left |');
eq('pipe in a cell is escaped', md('expr,meaning\na|b,either\n"x || y",or', compact), '| expr | meaning |\n| :-- | :-- |\n| a\\|b | either |\n| x \\|\\| y | or |');
eq('escaped pipe counts two columns when padding', md('k\na|b\nabcde'), '| k     |\n| :---- |\n| a\\|b  |\n| abcde |');
eq('escapeCell', [escapeCell(' a|b '), escapeCell('a\r\nb\rc\nd')], ['a\\|b', 'a<br>b<br>c<br>d']);
eq('ragged rows are squared up', md('a,b,c\n1\n1,2,3,4', compact), '| a | b | c |  |\n| :-- | :-- | :-- | :-- |\n| 1 |  |  |  |\n| 1 | 2 | 3 | 4 |');
eq('blank lines are skipped, CRLF accepted', md('a,b\r\n\r\n1,2\r\n', compact), '| a | b |\n| :-- | :-- |\n| 1 | 2 |');
eq('semicolon csv is detected', md('a;b\n1;2', compact), '| a | b |\n| :-- | :-- |\n| 1 | 2 |');
eq('single column', md('name\nApple', compact), '| name |\n| :-- |\n| Apple |');
eq('tsv from a spreadsheet, with a quoted multi-line cell', md('Name\tNote\nAda\t"line 1\nline 2"\nBob\tx, y', compact), '| Name | Note |\n| :-- | :-- |\n| Ada | line 1<br>line 2 |\n| Bob | x, y |');
eq('tsv with a stray quotation mark falls back to literal tabs', md('Name\tNote\n"Ada" L\tfirst', compact), '| Name | Note |\n| :-- | :-- |\n| "Ada" L | first |');
eq('csv with an unterminated quote is an error', (() => { try { md('a,b\n"x,1'); return 'no error'; } catch (e) { return /^Row 2: /.test(e.message); } })(), true);

eq('wide characters: display width', [displayWidth('abc'), displayWidth('日本語'), displayWidth('ｱ'), displayWidth('한글'), displayWidth('ＡＢ'), displayWidth('😀'), displayWidth('é'), displayWidth('a​b'), displayWidth('')], [3, 6, 1, 4, 4, 2, 1, 2, 0]);
eq('wide characters: CJK columns line up', md('名前,city\n山田太郎,東京\nAda,London'), '| 名前     | city   |\n| :------- | :----- |\n| 山田太郎 | 東京   |\n| Ada      | London |');
eq('wide characters: emoji', md('k,v\n😀,ok\nab,no'), '| k   | v   |\n| :-- | :-- |\n| 😀  | ok  |\n| ab  | no  |');

eq('json: array of objects, union of keys in first-seen order', md('[{"id":1,"name":"Ada"},{"id":2,"email":"g@example.com"}]', compact), '| id | name | email |\n| :-- | :-- | :-- |\n| 1 | Ada |  |\n| 2 |  | g@example.com |');
eq('json: null, booleans, nested values', md('[{"a":null,"b":true,"c":{"x":1},"d":[1,2],"e":"p|q"}]', compact), '| a | b | c | d | e |\n| :-- | :-- | :-- | :-- | :-- |\n|  | true | {"x":1} | [1,2] | p\\|q |');
eq('json: array of arrays', md('[["a","b"],[1,2]]', compact), '| a | b |\n| :-- | :-- |\n| 1 | 2 |');
eq('json: single object', md('{"a":1,"b":2}', compact), '| a | b |\n| :-- | :-- |\n| 1 | 2 |');
const fails = (input, format = 'auto') => { try { md(input, compact, format); return ''; } catch (e) { return e.message; } };
eq('json: scalars are rejected', fails('[1,2,3]'), 'The JSON needs to be an array of objects, an array of arrays or a single object.');
eq('json: empty array is rejected', fails('[]'), 'The JSON needs to be an array of objects, an array of arrays or a single object.');
eq('json: syntax error is reported', fails('[{"a":1},]') !== '', true);

const table = '| name | note |\n| :--- | ---: |\n| Ada | a\\|b |\n| Bob | line 1<br>line 2 |\n| "Q", x |  |';
eq('markdown → rows', parseSource(table, 'markdown'), [['name', 'note'], ['Ada', 'a|b'], ['Bob', 'line 1\nline 2'], ['"Q", x', '']]);
eq('markdown → csv', md(table), 'name,note\nAda,a|b\nBob,"line 1\nline 2"\n"""Q"", x",');
eq('markdown without outer pipes', md('a | b\n--|--\n1 | 2'), 'a,b\n1,2');
eq('markdown: only the second line is read as the delimiter row', md('| a | b |\n| - | - |\n| - | - |', compact, 'markdown'), 'a,b\n-,-');
eq('markdown: surrounding prose is ignored', md('Results:\n\n| a | b |\n|---|---|\n| 1 | 2 |\n\nDone.', compact, 'markdown'), 'a,b\n1,2');
eq('markdown: no table', fails('just text', 'markdown'), 'No Markdown table found. Each row needs a | between its cells.');
const original = [['name', 'note'], ['A|B', 'x\ny'], ['', '日本']];
eq('round trip: rows → markdown → rows', parseSource(toMarkdown(original, pretty), 'markdown'), original);
eq('toCsv', toCsv([['a', 'b'], ['1,2', 'x']]), 'a,b\n"1,2",x');
eq('forced format overrides detection', convert('a\tb,c\n1\t2,3', 'csv', compact).format, 'csv');
eq('convert reports the detected format', [convert('a\tb', 'auto', compact).format, convert(table, 'auto', compact).format], ['tsv', 'markdown']);
eq('no rows, no table', toMarkdown([], compact), '');

console.log(bad ? `${bad} of ${total} checks failed` : `all ${total} checks pass`);
process.exit(bad ? 1 : 0);
