// Checks for the Date Calculator, the ASCII Art Text Generator and the
// Mermaid Diagram Editor: `node scripts/check-requested3.mjs`.
// Each page's pure helpers (the code between a marker and `export default
// function`) are transpiled into node_modules/.cache so that luxon, figlet and
// mermaid resolve exactly as they do in the app's own node_modules.
//
// Mermaid's drawing needs a browser layout engine (getBBox), so rendering is
// not run here: the examples and the error handling go through mermaid.parse,
// and the SVG sizing and PNG sizing helpers are tested on Mermaid-shaped SVG.
import ts from 'typescript';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const OUT = resolve('node_modules/.cache/check-requested3');
mkdirSync(OUT, { recursive: true });
const transpile = (src) => ts.transpileModule(src, { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2020 } }).outputText;
const write = (name, js) => {
  writeFileSync(resolve(OUT, name), js);
  return import(`${pathToFileURL(resolve(OUT, name)).href}?${Date.now()}`);
};
for (const name of ['text', 'errors', 'media']) writeFileSync(resolve(OUT, `${name}.mjs`), transpile(readFileSync(`src/utils/${name}.ts`, 'utf8')));

async function loadPage(file, marker, names, head) {
  const src = readFileSync(file, 'utf8');
  const start = src.indexOf(marker);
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

/* ---- Date Calculator ----------------------------------------------------- */

const D = await loadPage(
  'src/pages/Converters/DateCalculator.tsx',
  'const UNITS',
  ['parseStart', 'readAmounts', 'shift', 'formatElapsed', 'describe', 'epochDay', 'isoWeekday', 'parseHolidays', 'businessDays'],
  "import { DateTime } from 'luxon';\nimport { noun, plural } from './text.mjs';"
);

const zero = { years: 0, months: 0, weeks: 0, days: 0, hours: 0, minutes: 0, seconds: 0 };
const at = (value, zone) => D.parseStart(value, zone).dt;
const add = (value, zone, amounts, sign = 1) => {
  const r = D.shift(at(value, zone), { ...zero, ...amounts }, sign);
  return { iso: r.dt.toISO({ suppressMilliseconds: true }), clamped: r.clamped, gap: r.gap };
};

// Month ends and leap years.
eq('Jan 31 2024 + 1 month = Feb 29 (leap year)', add('2024-01-31T10:00', 'UTC', { months: 1 }), { iso: '2024-02-29T10:00:00Z', clamped: true, gap: false });
eq('Jan 31 2023 + 1 month = Feb 28', add('2023-01-31T10:00', 'UTC', { months: 1 }).iso, '2023-02-28T10:00:00Z');
eq('Jan 31 + 1 month + 1 day = Mar 1 (months first, then days)', add('2023-01-31T00:00', 'UTC', { months: 1, days: 1 }).iso, '2023-03-01T00:00:00Z');
eq('Mar 31 2024 - 1 month = Feb 29', add('2024-03-31T00:00', 'UTC', { months: 1 }, -1), { iso: '2024-02-29T00:00:00Z', clamped: true, gap: false });
eq('Jan 15 + 1 month is not clamped', add('2024-01-15T00:00', 'UTC', { months: 1 }).clamped, false);
eq('Feb 29 2024 + 1 year = Feb 28 2025', add('2024-02-29T00:00', 'UTC', { years: 1 }), { iso: '2025-02-28T00:00:00Z', clamped: true, gap: false });
eq('Feb 29 2024 + 4 years = Feb 29 2028', add('2024-02-29T00:00', 'UTC', { years: 4 }), { iso: '2028-02-29T00:00:00Z', clamped: false, gap: false });
eq('Dec 31 + 2 months = Feb 28', add('2022-12-31T00:00', 'UTC', { months: 2 }).iso, '2023-02-28T00:00:00Z');
eq('2 weeks = 14 days', add('2024-01-01T00:00', 'UTC', { weeks: 2 }).iso, '2024-01-15T00:00:00Z');
eq('seconds carry over', add('2024-12-31T23:59:30', 'UTC', { seconds: 45 }).iso, '2025-01-01T00:00:15Z');

// DST in Europe/London: clocks go forward at 01:00 GMT on 2024-03-31.
eq('London: +1 day across spring forward keeps 12:00', add('2024-03-30T12:00', 'Europe/London', { days: 1 }).iso, '2024-03-31T12:00:00+01:00');
eq('London: +24 hours across spring forward is 13:00', add('2024-03-30T12:00', 'Europe/London', { hours: 24 }).iso, '2024-03-31T13:00:00+01:00');
eq('London: that day is 23 hours long', D.formatElapsed(at('2024-03-31T12:00', 'Europe/London').diff(at('2024-03-30T12:00', 'Europe/London')).toMillis()), '23 hours');
eq('London: subtract 1 day back across it', add('2024-03-31T12:00', 'Europe/London', { days: 1 }, -1).iso, '2024-03-30T12:00:00Z'.replace('Z', '+00:00'));
ok('London: 01:30 on 2024-03-31 does not exist', /does not exist/.test(D.parseStart('2024-03-31T01:30', 'Europe/London').error ?? ''));
eq('London: day step into the gap is moved on', add('2024-03-30T01:30', 'Europe/London', { days: 1 }), { iso: '2024-03-31T02:30:00+01:00', clamped: false, gap: true });

// DST in America/New_York: forward on 2024-03-10 at 02:00, back on 2024-11-03 at 02:00.
eq('New York: +1 day across fall back keeps 12:00', add('2024-11-02T12:00', 'America/New_York', { days: 1 }).iso, '2024-11-03T12:00:00-05:00');
eq('New York: that day is 25 hours long', D.formatElapsed(at('2024-11-03T12:00', 'America/New_York').diff(at('2024-11-02T12:00', 'America/New_York')).toMillis()), '1 day, 1 hour');
eq('New York: +24 hours across fall back is 11:00', add('2024-11-02T12:00', 'America/New_York', { hours: 24 }).iso, '2024-11-03T11:00:00-05:00');
eq('New York: +1 day into the 02:30 gap becomes 03:30', add('2024-03-09T02:30', 'America/New_York', { days: 1 }), { iso: '2024-03-10T03:30:00-04:00', clamped: false, gap: true });
ok('New York: 02:30 on 2024-03-10 does not exist', /does not exist/.test(D.parseStart('2024-03-10T02:30', 'America/New_York').error ?? ''));
const overlap = D.parseStart('2024-11-03T01:30', 'America/New_York');
ok('New York: 01:30 on 2024-11-03 is reported as happening twice', /twice/.test(overlap.note), overlap.note);
eq('New York: the first 01:30 (EDT) is used', overlap.dt.toFormat('ZZ'), '-04:00');
eq('ordinary time has no note', D.parseStart('2024-06-01T09:00', 'Europe/London').note, '');
ok('unknown zone is an error', /not a time zone/.test(D.parseStart('2024-06-01T09:00', 'Mars/Olympus').error ?? ''));

// Amount parsing.
eq('blank amounts are 0', D.readAmounts({ years: '', months: '1', weeks: ' ', days: '-2', hours: '+3', minutes: '', seconds: '' }), { ...zero, months: 1, days: -2, hours: 3 });
ok('fractions are refused', 'error' in D.readAmounts({ years: '', months: '1.5', weeks: '', days: '', hours: '', minutes: '', seconds: '' }));
ok('huge amounts are refused', 'error' in D.readAmounts({ years: '2000000', months: '', weeks: '', days: '', hours: '', minutes: '', seconds: '' }));

// Weekday, ISO week, day of year, Unix time.
const info = (v) => D.describe(at(v, 'UTC'));
eq('2021-01-03 is a Sunday in ISO week 53 of 2020', [info('2021-01-03T00:00').weekday, info('2021-01-03T00:00').isoWeek, info('2021-01-03T00:00').dayOfYear], ['Sunday', '2020-W53', 3]);
eq('2021-01-04 starts 2021-W01', info('2021-01-04T00:00').isoWeek, '2021-W01');
eq('2024-12-30 is in 2025-W01', info('2024-12-30T00:00').isoWeek, '2025-W01');
eq('2026-01-01 is in 2026-W01', info('2026-01-01T00:00').isoWeek, '2026-W01');
eq('2027-01-01 is in 2026-W53', info('2027-01-01T00:00').isoWeek, '2026-W53');
eq('2024-12-31 is day 366', info('2024-12-31T00:00').dayOfYear, 366);
eq('2023-12-31 is day 365', info('2023-12-31T00:00').dayOfYear, 365);
eq('Unix time of 2024-01-01T00:00Z', info('2024-01-01T00:00').unix, 1704067200);
eq('Unix time is zone-independent', D.describe(at('2024-01-01T01:00', 'Europe/Paris')).unix, 1704067200);
eq('Unix time before 1970 is negative', info('1969-12-31T23:59:59').unix, -1);

// Business days (both ends included).
eq('1970-01-01 was a Thursday', D.isoWeekday(0), 4);
eq('invalid date', D.epochDay('2023-02-29'), null);
const bd = (a, b, h = '') => D.businessDays(a, b, D.parseHolidays(h).days);
eq('Mon to Sun', bd('2024-01-01', '2024-01-07'), { business: 5, calendar: 7, weekend: 2, holidays: 0, reversed: false });
eq('a weekend alone', bd('2024-01-06', '2024-01-07').business, 0);
eq('Fri to Mon', bd('2024-01-05', '2024-01-08').business, 2);
eq('same weekday counts 1', bd('2024-01-03', '2024-01-03').business, 1);
eq('all of 2024', bd('2024-01-01', '2024-12-31'), { business: 262, calendar: 366, weekend: 104, holidays: 0, reversed: false });
eq('2024 less two weekday holidays and a Saturday one', bd('2024-01-01', '2024-12-31', '2024-12-25 Christmas\n2024-12-26\n2024-12-28\n2024-12-25'), { business: 260, calendar: 366, weekend: 104, holidays: 2, reversed: false });
eq('holidays outside the range are ignored', bd('2024-01-01', '2024-01-31', '2024-12-25').holidays, 0);
eq('reversed range counts the same', bd('2024-01-08', '2024-01-05'), { business: 2, calendar: 4, weekend: 2, holidays: 0, reversed: true });
eq('UK 2025 Christmas week', bd('2025-12-22', '2025-12-31', '2025-12-25\n2025-12-26').business, 6);
eq('holiday parsing', D.parseHolidays('2024-12-25 Christmas Day\n\nnot a date\n2024-02-30\n2024-01-01, 2024-05-27'), { days: [D.epochDay('2024-12-25'), D.epochDay('2024-01-01'), D.epochDay('2024-05-27')], bad: ['not a date', '2024-02-30'] });
eq('a bad date returns null', bd('2024-01-01', '2024-13-01'), null);

/* ---- ASCII Art Text Generator -------------------------------------------- */

const A = await loadPage(
  'src/pages/Text-Utilities/AsciiArtGenerator.tsx',
  '// Every font',
  ['FONT_NAMES', 'loadFont', 'banner', 'missingChars', 'asComment', 'readWidth'],
  "import figlet from 'figlet';"
);
const { default: figlet } = await import('figlet');

ok('12 to 20 fonts', A.FONT_NAMES.length >= 12 && A.FONT_NAMES.length <= 20, A.FONT_NAMES.length);
for (const f of A.FONT_NAMES) ok(`font file exists: ${f}`, existsSync(`node_modules/figlet/importable-fonts/${f}.js`));
for (const f of A.FONT_NAMES) {
  await A.loadFont(f);
  ok(`renders with the bundled ${f}`, A.banner('Ab', f).trim().length > 0);
}

// Independently known: figlet's Standard font.
eq('Standard "Hi"', A.banner('Hi', 'Standard'), ['  _   _ _', ' | | | (_)', ' | |_| | |', ' |  _  | |', ' |_| |_|_|'].join('\n'));

// The bundled font data draws exactly what the package's own .flf files draw.
const trim = (s) => s.split('\n').map((l) => l.trimEnd()).join('\n').replace(/\n+$/, '');
for (const f of ['Standard', 'Slant', 'ANSI Shadow']) {
  figlet.parseFont(`pkg ${f}`, readFileSync(`node_modules/figlet/fonts/${f}.flf`, 'utf8'));
  for (const layout of ['default', 'full', 'fitted']) {
    eq(`${f} (${layout}) matches figlet's .flf rendering`, A.banner('XUtil', f, layout), trim(figlet.textSync('XUtil', { font: `pkg ${f}`, horizontalLayout: layout })));
  }
}
ok('full layout is wider than fitted', A.banner('Hello', 'Standard', 'full').split('\n')[0].length > A.banner('Hello', 'Standard', 'fitted').split('\n')[0].length);
const wrapped = A.banner('Hello wide world', 'Standard', 'default', 40, true);
ok('width 40 wraps onto more rows, none wider than 40', wrapped.split('\n').length > 6 && wrapped.split('\n').every((l) => l.length <= 40), wrapped);
ok('no trailing spaces', A.banner('Hi there', 'Big').split('\n').every((l) => l === l.trimEnd()));

eq('missing glyphs listed once', A.missingChars('Hé € 中 中', 'Standard'), ['中']);
eq('Calvin S has no lowercase é', A.missingChars('é', 'Calvin S'), ['é']);

eq('// comment keeps the art\'s own indent', A.asComment(' _\n|_|', '//'), '//  _\n// |_|');
eq('# comment', A.asComment('a\n\nb', '#'), '# a\n#\n# b');
eq('block comment', A.asComment('ab', '/*'), '/*\n * ab\n */');
eq('block comment cannot be closed early', A.asComment('x*/y', '/*'), '/*\n * x* /y\n */');
eq('no wrap', A.asComment('ab', 'none'), 'ab');
eq('width blank is no limit', A.readWidth(''), undefined);
eq('width 80', A.readWidth('80'), 80);
eq('width too small', A.readWidth('5'), null);
eq('width not whole', A.readWidth('80.5'), null);

/* ---- Mermaid Diagram Editor ---------------------------------------------- */

const M = await loadPage(
  'src/pages/Text-Utilities/MermaidEditor.tsx',
  'const EXAMPLES',
  ['EXAMPLES', 'sourceLine', 'describeError', 'sizeSvg', 'exportSize'],
  "import { getErrorMessage } from './errors.mjs';\nimport { capSize, svgSize } from './media.mjs';"
);
// Mermaid passes labels through DOMPurify, which needs a DOM. These checks only
// parse, so the sanitiser is stubbed to pass text through; the browser uses the real one.
const { default: DOMPurify } = await import('dompurify');
Object.assign(DOMPurify, { addHook() {}, removeHook() {}, removeHooks() {}, removeAllHooks() {}, sanitize: (s) => String(s) });
const { default: mermaid } = await import('mermaid');
mermaid.initialize({ startOnLoad: false, securityLevel: 'strict' });

eq('example names', M.EXAMPLES.map(([name]) => name), ['Flowchart', 'Sequence diagram', 'Class diagram', 'State diagram', 'Entity relationship', 'Gantt chart', 'Pie chart']);
const types = { Flowchart: 'flowchart-v2', 'Sequence diagram': 'sequence', 'Class diagram': 'classDiagram', 'State diagram': 'stateDiagram', 'Entity relationship': 'er', 'Gantt chart': 'gantt', 'Pie chart': 'pie' };
for (const [name, type] of Object.entries(types)) {
  let got;
  try {
    got = (await mermaid.parse(M.EXAMPLES.find(([n]) => n === name)[1])).diagramType;
  } catch (e) {
    got = `error: ${e.message}`;
  }
  eq(`example parses: ${name}`, got, type);
}

const errorOf = async (src) => {
  try {
    await mermaid.parse(src);
    return null;
  } catch (e) {
    return M.describeError(e, src);
  }
};
const broken = 'flowchart TD\n  A --> B\n  B -->> C\n  C --> D';
eq('error line, plain', (await errorOf(broken)).line, 3);
const fm = await errorOf(`---\ntitle: Example\n---\n${broken}`);
eq('error line after front matter', fm.line, 6);
ok('message refers to the editor line', /line 6/.test(fm.message) && !/line 3\b/.test(fm.message), fm.message);
eq('error line after a directive', (await errorOf(`%%{init: {"theme": "dark"}}%%\n${broken}`)).line, 4);
eq('error line after comments', (await errorOf('flowchart TD\n  %% a note\n  A --> B\n\n  %% another\n  B -->> C')).line, 6);
eq('error line after leading blank lines', (await errorOf(`\n\n${broken}`)).line, 5);
eq('error in a sequence diagram', (await errorOf('sequenceDiagram\n  Alice->>Bob: Hi\n  Bob->>: x')).line, 3);
eq('unclosed bracket points at its line', (await errorOf('flowchart TD\n  A --> B\n  B --> C[unclosed\n  C --> D')).line, 3);
const unknown = await errorOf('nonsense\n  a');
ok('unknown diagram type', unknown.line === 1 && /first line/.test(unknown.message), JSON.stringify(unknown));
// Langium-parsed diagrams (pie, packet, …) word their errors this way.
eq('Langium-style error', M.describeError(new Error('Parsing failed:  Parse error on line 2, column 7: Expecting token'), '---\na: b\n---\npie\n  "a" 1'), { line: 5, message: 'Parsing failed:  Parse error on line 5, column 7: Expecting token' });
eq('error with no line', M.describeError(new Error('Boom'), 'x'), { line: null, message: 'Boom' });
eq('reported line past the end clamps', M.sourceLine('a\nb', 9), 2);
eq('no preprocessing: identity', M.sourceLine('a\nb\nc', 2), 2);

const svg = '<svg id="m1" width="100%" xmlns="http://www.w3.org/2000/svg" class="flowchart" style="max-width: 154.5px;" viewBox="-8 -8 154.5 278.2" role="graphics-document document"><style>#m1{}</style><path stroke-width="2" width="9"/></svg>';
const sized = M.sizeSvg(svg, null);
eq('size from viewBox, rounded up', [sized.w, sized.h], [155, 279]);
ok('root gets width and height', sized.svg.startsWith('<svg width="155" height="279" id="m1"'), sized.svg.slice(0, 80));
ok('percentage width and max-width style removed', !/100%|max-width/.test(sized.svg));
ok('inner elements untouched', sized.svg.includes('<path stroke-width="2" width="9"/>'));
ok('white background', M.sizeSvg(svg, '#ffffff').svg.startsWith('<svg width="155" height="279" style="background-color: #ffffff" id="m1"'));
eq('fixed-size svg keeps its size', [M.sizeSvg('<svg width="40" height="20"></svg>', null).w, M.sizeSvg('<svg width="40" height="20"></svg>', null).h], [40, 20]);
eq('not an svg', M.sizeSvg('<div></div>', null), null);
eq('&nbsp; becomes an XML character reference', M.sizeSvg('<svg width="1" height="1"><text>a&nbsp;b</text></svg>', null).svg, '<svg width="1" height="1"><text>a&#160;b</text></svg>');
eq('PNG at 1×', M.exportSize(155, 279, 1), { w: 155, h: 279, capped: false });
eq('PNG at 2×', M.exportSize(155, 279, 2), { w: 310, h: 558, capped: false });
eq('PNG at 3×', M.exportSize(154.5, 278.2, 3), { w: 464, h: 835, capped: false });
const huge = M.exportSize(4000, 3000, 3);
ok('huge PNG is capped to 8192 px and 16.7 MP', huge.capped && huge.w <= 8192 && huge.w * huge.h <= 16_777_216, JSON.stringify(huge));

console.log(bad ? `${bad} of ${total} checks failed` : `${total} checks passed`);
process.exit(bad ? 1 : 0);
