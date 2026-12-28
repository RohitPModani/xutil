// Checks for the calculator and webmaster pages: px/rem, percentage, aspect ratio, download time,
// meta tags, robots.txt, redirects and UTM links. Expected values are worked by hand or taken from
// the syntax each server documents; none of them is produced by the code under test.
import ts from 'typescript';
import { readFileSync } from 'node:fs';

const transpile = (src) =>
  ts.transpileModule(src, { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2020 } }).outputText;
const importSource = (src) => import('data:text/javascript,' + encodeURIComponent(transpile(src)));

const numbersSrc = readFileSync('src/utils/numberInput.ts', 'utf8');
const numbers = await importSource(numbersSrc);
const textSrc = readFileSync('src/utils/text.ts', 'utf8');

/** Pure helpers from a page: the code between the Logic and Page banners, with the number helpers in scope. */
async function load(file, names) {
  const src = readFileSync(file, 'utf8');
  const start = src.indexOf('/* ---- Logic');
  const end = src.indexOf('/* ---- Page');
  if (start < 0 || end < start) throw new Error(`${file}: Logic / Page banners not found`);
  return importSource((numbersSrc + textSrc).replace(/^export /gm, '') + src.slice(start, end) + `\nexport { ${names.join(', ')} };`);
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
const throws = (name, fn, re) => {
  total++;
  try {
    const got = fn();
    bad++;
    console.log('FAIL', name, 'got', JSON.stringify(got), 'want an error');
  } catch (e) {
    if (re && !re.test(e.message)) {
      bad++;
      console.log('FAIL', name, 'error', JSON.stringify(e.message), 'did not match', re);
    }
  }
};

/* ---- Number helpers ---------------------------------------------------- */
const { readNumber, tidy, formatPlain, positiveError } = numbers;

eq('read blank', readNumber('  '), { n: null, error: '' });
eq('read decimal', readNumber('12.5'), { n: 12.5, error: '' });
eq('read negative, padded', readNumber(' -3 '), { n: -3, error: '' });
eq('read exponent', readNumber('1e3'), { n: 1000, error: '' });
eq('read leading dot', readNumber('.5'), { n: 0.5, error: '' });
eq('read zero', readNumber('0'), { n: 0, error: '' });
for (const partial of ['-', '+', '.', '-.', '1e', '1.5e-']) eq(`unfinished ${partial} is not an error`, readNumber(partial), { n: null, error: '' });
for (const wrong of ['abc', '1,5', '0x10', '1 2', '--1', '1e5e']) eq(`wrong ${wrong}`, [readNumber(wrong).n, /Enter a number/.test(readNumber(wrong).error)], [null, true]);
eq('read overflow', [readNumber('1e999').n, /too large/.test(readNumber('1e999').error)], [null, true]);
eq('0.1 + 0.2 tidies to 0.3', tidy(0.1 + 0.2), 0.3);
eq('tidy keeps 12 significant digits', tidy(1 / 3), 0.333333333333);
eq('tidy turns -0 into 0', Object.is(tidy(-0), 0), true);
eq('plain 0.1 + 0.2', formatPlain(0.1 + 0.2), '0.3');
eq('plain has no grouping', formatPlain(1234567.891), '1234567.891');
eq('plain has no exponent', [formatPlain(1e21), formatPlain(1e-9)], ['1000000000000000000000', '0.000000001']);
eq('positiveError', [positiveError(readNumber('0'), 'Width'), positiveError(readNumber('-2'), 'Width'), positiveError(readNumber('2'), 'Width'), positiveError(readNumber(''), 'Width')], [
  'Width must be greater than zero.',
  'Width must be greater than zero.',
  '',
  '',
]);

/* ---- PX to REM --------------------------------------------------------- */
const { convertSize } = await load('src/pages/Calculators/PxRemConverter.tsx', ['convertSize']);

eq('24px at 16', convertSize(24, 'px', 16), { px: 24, rem: 1.5, em: 1.5, pt: 18 });
eq('1px at 16', convertSize(1, 'px', 16), { px: 1, rem: 0.0625, em: 0.0625, pt: 0.75 });
eq('1rem at 10', convertSize(1, 'rem', 10), { px: 10, rem: 1, em: 1, pt: 7.5 });
eq('2em at 20', convertSize(2, 'em', 20), { px: 40, rem: 2, em: 2, pt: 30 });
eq('12pt is 16px (96 / 72)', convertSize(12, 'pt', 16), { px: 16, rem: 1, em: 1, pt: 12 });
eq('zero', convertSize(0, 'px', 16), { px: 0, rem: 0, em: 0, pt: 0 });
eq('negative (margins)', convertSize(-8, 'px', 16), { px: -8, rem: -0.5, em: -0.5, pt: -6 });
eq('0.7rem at 16 has no float noise', convertSize(0.7, 'rem', 16), { px: 11.2, rem: 0.7, em: 0.7, pt: 8.4 });
eq('10px at base 3 repeats', convertSize(10, 'px', 3).rem, 3.33333333333);
eq('decimal base', convertSize(18, 'px', 22.5).rem, 0.8);
throws('base zero', () => convertSize(16, 'px', 0), /greater than zero/);
throws('base negative', () => convertSize(16, 'px', -16), /greater than zero/);
throws('base NaN', () => convertSize(16, 'px', NaN), /greater than zero/);

/* ---- Percentage -------------------------------------------------------- */
const { solvePercentage } = await load('src/pages/Calculators/PercentageCalculator.tsx', ['solvePercentage']);
const pct = (mode, x, y) => solvePercentage(mode, x, y, formatPlain);
const values = (mode, x, y) => pct(mode, x, y).map((a) => a.value);

eq('15% of 200', values('of', 15, 200), [30]);
eq('10% of 3 (0.1 × 3 in floating point)', values('of', 10, 3), [0.3]);
eq('10% of 3 formula', pct('of', 10, 3)[0].formula, '10 ÷ 100 × 3 = 0.3');
eq('0% of 50', values('of', 0, 50), [0]);
eq('200% of 50', values('of', 200, 50), [100]);
eq('7.5% of 80', values('of', 7.5, 80), [6]);
eq('-20% of 50', [values('of', -20, 50), pct('of', -20, 50)[0].formula], [[-10], '(-20) ÷ 100 × 50 = -10']);
eq('25 is what % of 200', [values('is', 25, 200), pct('is', 25, 200)[0].display, pct('is', 25, 200)[0].formula], [[12.5], '12.5%', '25 ÷ 200 × 100 = 12.5%']);
eq('1 is what % of 3', values('is', 1, 3), [33.3333333333]);
eq('0 is what % of 5', values('is', 0, 5), [0]);
eq('-5 is what % of 20', values('is', -5, 20), [-25]);
eq('0.1 + 0.2 is 100% of 0.3', values('is', 0.1 + 0.2, 0.3), [100]);
throws('x is what % of 0', () => pct('is', 5, 0), /zero/);
eq('50 → 75', pct('change', 50, 75), [
  { label: 'Increase', value: 50, display: '+50%', formula: '(75 − 50) ÷ 50 × 100 = 50%' },
  { label: 'Difference', value: 25, display: '+25', formula: '75 − 50 = 25' },
]);
eq('80 → 60', pct('change', 80, 60).map((a) => [a.label, a.value, a.display]), [['Decrease', -25, '-25%'], ['Difference', -20, '-20']]);
eq('100 → 100', pct('change', 100, 100).map((a) => [a.label, a.value, a.display]), [['Change', 0, '0%'], ['Difference', 0, '0']]);
eq('200 → 0', values('change', 200, 0), [-100, -200]);
eq('-50 → -25 is a rise, measured against |−50|', [values('change', -50, -25), pct('change', -50, -25)[0].formula], [[50, 25], '((-25) − (-50)) ÷ 50 × 100 = 50%']);
eq('0.1 → 0.3 is 200%, not 199.99999999999997', values('change', 0.1, 0.3), [200, 0.2]);
throws('change from 0', () => pct('change', 0, 10), /zero/);
eq('200 ± 15%', pct('adjust', 200, 15), [
  { label: 'Increased by 15%', value: 230, display: '230', formula: '200 × (1 + 15 ÷ 100) = 230' },
  { label: 'Decreased by 15%', value: 170, display: '170', formula: '200 × (1 − 15 ÷ 100) = 170' },
]);
eq('19.99 ± 20%', values('adjust', 19.99, 20), [23.988, 15.992]);
eq('1.1 ± 10% (1.1 × 1.1 in floating point)', values('adjust', 1.1, 10), [1.21, 0.99]);
eq('100 ± -10%', values('adjust', 100, -10), [90, 110]);
eq('0 ± 50%', values('adjust', 0, 50), [0, 0]);
eq('50 ± 100%', values('adjust', 50, 100), [100, 0]);

/* ---- Aspect ratio ------------------------------------------------------ */
const { simplifyRatio, ratioDecimal, otherSide, fitBox, RATIO_PRESETS } = await load('src/pages/Calculators/AspectRatioCalculator.tsx', [
  'simplifyRatio',
  'ratioDecimal',
  'otherSide',
  'fitBox',
  'RATIO_PRESETS',
]);

const ratios = {
  '1920x1080': [16, 9],
  '1280x1024': [5, 4],
  '1024x768': [4, 3],
  '2560x1080': [64, 27], // sold as "21:9"
  '3440x1440': [43, 18],
  '1366x768': [683, 384],
  '1080x1920': [9, 16],
  '1080x1080': [1, 1],
  '21x9': [7, 3],
  '2.35x1': [47, 20],
  '1.85x1': [37, 20],
  '0.5x0.25': [2, 1],
  '1000000000x1': [1000000000, 1],
  '0.000001x1': [1, 1000000],
};
for (const [dims, want] of Object.entries(ratios)) eq(`simplify ${dims}`, simplifyRatio(...dims.split('x').map(Number)), want);
eq('simplify 0.1 + 0.2 by 0.1', simplifyRatio(0.1 + 0.2, 0.1), [3, 1]);
throws('zero width', () => simplifyRatio(0, 1080), /greater than zero/);
throws('zero height', () => simplifyRatio(1920, 0), /greater than zero/);
throws('negative side', () => simplifyRatio(-16, 9), /greater than zero/);
throws('NaN side', () => simplifyRatio(NaN, 9), /greater than zero/);
throws('too large', () => simplifyRatio(1e10, 1), /up to/);
throws('seven decimal places', () => simplifyRatio(0.0000001, 1), /six decimal/);
eq('decimals', [ratioDecimal(16, 9), ratioDecimal(4, 3), ratioDecimal(1, 1), ratioDecimal(9, 16), ratioDecimal(21, 9)], [1.7778, 1.3333, 1, 0.5625, 2.3333]);
eq('16:9 at width 1280', otherSide(16, 9, 1280, 'width'), 720);
eq('16:9 at height 1080', otherSide(16, 9, 1080, 'height'), 1920);
eq('4:3 at width 1000', otherSide(4, 3, 1000, 'width'), 750);
eq('3:2 at width 1000', otherSide(3, 2, 1000, 'width'), 666.666666667);
eq('1920×1080 at width 100', otherSide(1920, 1080, 100, 'width'), 56.25);
eq('9:16 at height 1920', otherSide(9, 16, 1920, 'height'), 1080);
throws('scale to zero', () => otherSide(16, 9, 0, 'width'), /greater than zero/);
throws('scale to a negative', () => otherSide(16, 9, -5, 'height'), /greater than zero/);
throws('scale a zero ratio', () => otherSide(0, 9, 100, 'height'), /greater than zero/);
eq('preview 16:9', fitBox(16, 9, 240, 144), [240, 135]);
eq('preview 4:3', fitBox(4, 3, 240, 144), [192, 144]);
eq('preview 1:1', fitBox(1, 1, 240, 144), [144, 144]);
eq('preview 9:16', fitBox(9, 16, 240, 144), [81, 144]);
eq('preview of a sliver stays visible', fitBox(1000, 1, 240, 144), [240, 1]);
eq('presets', RATIO_PRESETS.map((p) => p.join(':')), ['16:9', '4:3', '1:1', '21:9', '9:16', '3:2']);

/* ---- Download time ----------------------------------------------------- */
const { transferSeconds, requiredBps, formatDuration, formatRate } = await load('src/pages/Calculators/DownloadTimeCalculator.tsx', [
  'transferSeconds',
  'requiredBps',
  'formatDuration',
  'formatRate',
]);
const secs = (...args) => tidy(transferSeconds(...args));

eq('1 GB at 100 Mbps: 8e9 bits / 1e8', secs(1, 'GB', 100, 'Mbps'), 80);
eq('1 GiB at 100 Mbps: 8 × 2^30 / 1e8', secs(1, 'GiB', 100, 'Mbps'), 85.89934592);
eq('700 MB at 8 Mbps', secs(700, 'MB', 8, 'Mbps'), 700);
eq('4.7 GB at 10 MB/s', secs(4.7, 'GB', 10, 'MB/s'), 470);
eq('100 MB at 100 Mbps (bits) is 8 s', secs(100, 'MB', 100, 'Mbps'), 8);
eq('100 MB at 100 MB/s (bytes) is 1 s', secs(100, 'MB', 100, 'MB/s'), 1);
eq('50 GB at 50 Mbps', secs(50, 'GB', 50, 'Mbps'), 8000);
eq('1 KB at 1 kB/s', secs(1, 'KB', 1, 'kB/s'), 1);
eq('1 KiB at 1 kB/s', secs(1, 'KiB', 1, 'kB/s'), 1.024);
eq('1.5 MiB at 1 Mbps', secs(1.5, 'MiB', 1, 'Mbps'), 12.582912);
eq('2 TB at 1 Gbps', secs(2, 'TB', 1, 'Gbps'), 16000);
eq('very large: 1 TB at 1 kbps', secs(1, 'TB', 1, 'kbps'), 8e9);
eq('very large: 1 TiB at 56 kbps: 8 × 2^40 / 56000', secs(1, 'TiB', 56, 'kbps'), 157073089.682);
throws('size zero', () => transferSeconds(0, 'GB', 100, 'Mbps'), /File size must be greater than zero/);
throws('size negative', () => transferSeconds(-1, 'GB', 100, 'Mbps'), /File size must be greater than zero/);
throws('speed zero would divide by zero', () => transferSeconds(1, 'GB', 0, 'Mbps'), /Speed must be greater than zero/);
throws('speed negative', () => transferSeconds(1, 'GB', -5, 'Mbps'), /Speed must be greater than zero/);
throws('size overflows', () => transferSeconds(1e300, 'TB', 1, 'Mbps'), /too large/);
throws('unknown size unit', () => transferSeconds(1, 'XB', 1, 'Mbps'), /Unknown size unit/);
throws('unknown speed unit', () => transferSeconds(1, 'GB', 1, 'mph'), /Unknown speed unit/);
eq('1 GB in 80 s needs 100 Mbps', requiredBps(1, 'GB', 80), 1e8);
eq('10 GB in an hour', tidy(requiredBps(10, 'GB', 3600)), 22222222.2222);
eq('1 GiB in 1 s', requiredBps(1, 'GiB', 1), 8589934592);
throws('no time would divide by zero', () => requiredBps(1, 'GB', 0), /Time must be greater than zero/);
throws('negative time', () => requiredBps(1, 'GB', -10), /Time must be greater than zero/);

const durations = [
  [0, '0 seconds'],
  [0.004, 'less than 0.01 seconds'],
  [0.8, '0.8 seconds'],
  [1, '1 second'],
  [12.5, '12.5 seconds'],
  [59.999, '1 minute'],
  [60, '1 minute'],
  [80, '1 minute 20 seconds'],
  [85.89934592, '1 minute 26 seconds'],
  [700, '11 minutes 40 seconds'],
  [3599.6, '1 hour'],
  [3600, '1 hour'],
  [3661, '1 hour 1 minute 1 second'],
  [8000, '2 hours 13 minutes 20 seconds'],
  [86400, '1 day'],
  [90061, '1 day 1 hour 1 minute'], // three largest units; the odd second is rounded away
  [31536000, '1 year'],
  [8e9, '253 years 247 days 14 hours'], // 253 × 31,536,000 + 247 × 86,400 + 14 × 3,600 = 7,999,999,200
  [157073089.682, '4 years 357 days 23 hours'],
];
for (const [s, want] of durations) eq(`duration ${s}`, formatDuration(s), want);
eq('duration of nonsense', [formatDuration(NaN), formatDuration(-5), formatDuration(Infinity)], ['', '', '']);
eq('rate 100 Mbps', [formatRate(1e8, 'bit'), formatRate(1e8, 'byte')], ['100 Mbps', '12.5 MB/s']);
eq('rate for 10 GB in an hour', [formatRate(22222222.2222, 'bit'), formatRate(22222222.2222, 'byte')], ['22.22 Mbps', '2.778 MB/s']);
eq('rate 56k', [formatRate(56000, 'bit'), formatRate(56000, 'byte')], ['56 kbps', '7 kB/s']);
eq('rate 2.5 Gbps', [formatRate(2.5e9, 'bit'), formatRate(2.5e9, 'byte')], ['2.5 Gbps', '312.5 MB/s']);
eq('rate under a kilobit', [formatRate(500, 'bit'), formatRate(4, 'byte')], ['500 bps', '0.5 B/s']);
eq('rate 8 Gbps is 1 GB/s', formatRate(8e9, 'byte'), '1 GB/s');

/* ---- Meta tags --------------------------------------------------------- */
const meta = await load('src/pages/Webmaster/MetaTagGenerator.tsx', ['escapeHtmlText', 'escapeHtmlAttr', 'absoluteUrl', 'twitterHandle', 'buildMetaTags', 'truncateAt']);
const TRICKY = `Tom & Jerry's "Best" <Show>`;

eq('attribute escaping', meta.escapeHtmlAttr(TRICKY), 'Tom &amp; Jerry\'s &quot;Best&quot; &lt;Show&gt;');
eq('text escaping leaves quotes', meta.escapeHtmlText(TRICKY), 'Tom &amp; Jerry\'s "Best" &lt;Show&gt;');
eq('input is plain text, so &amp; is escaped again', meta.escapeHtmlAttr('Fish &amp; Chips'), 'Fish &amp;amp; Chips');
eq('blank URL', meta.absoluteUrl('  '), '');
eq('URL is trimmed and normalised', meta.absoluteUrl(' https://example.com '), 'https://example.com/');
eq('URL query kept', meta.absoluteUrl('https://example.com/a?x=1&y=2'), 'https://example.com/a?x=1&y=2');
for (const wrong of ['/relative', 'example.com', 'javascript:alert(1)', 'ftp://example.com/x']) throws(`URL ${wrong}`, () => meta.absoluteUrl(wrong), /absolute URL/);
eq('handles', ['', 'xutil', '@xutil', 'https://twitter.com/xutil', 'https://x.com/xutil?s=20', 'x.com/xutil/'].map(meta.twitterHandle), ['', '@xutil', '@xutil', '@xutil', '@xutil', '@xutil']);
for (const wrong of ['two words', '@way_too_long_handle', '@bad-dash']) throws(`handle ${wrong}`, () => meta.twitterHandle(wrong), /handle/);

eq(
  'full snippet',
  meta.buildMetaTags({
    title: TRICKY,
    description: 'Line one\n  line two & more',
    canonical: 'https://example.com/shows?a=1&b=2',
    robots: 'noindex, follow',
    image: 'https://cdn.example.com/card image.png',
    siteName: 'Acme "TV"',
    twitter: 'acme',
  }),
  [
    '<title>Tom &amp; Jerry\'s "Best" &lt;Show&gt;</title>',
    '<meta name="description" content="Line one line two &amp; more">',
    '<link rel="canonical" href="https://example.com/shows?a=1&amp;b=2">',
    '<meta name="robots" content="noindex, follow">',
    '',
    '<meta property="og:type" content="website">',
    '<meta property="og:title" content="Tom &amp; Jerry\'s &quot;Best&quot; &lt;Show&gt;">',
    '<meta property="og:description" content="Line one line two &amp; more">',
    '<meta property="og:url" content="https://example.com/shows?a=1&amp;b=2">',
    '<meta property="og:image" content="https://cdn.example.com/card%20image.png">',
    '<meta property="og:site_name" content="Acme &quot;TV&quot;">',
    '',
    '<meta name="twitter:card" content="summary_large_image">',
    '<meta name="twitter:title" content="Tom &amp; Jerry\'s &quot;Best&quot; &lt;Show&gt;">',
    '<meta name="twitter:description" content="Line one line two &amp; more">',
    '<meta name="twitter:image" content="https://cdn.example.com/card%20image.png">',
    '<meta name="twitter:site" content="@acme">',
  ].join('\n')
);
const blank = { title: '', description: '', canonical: '', robots: 'index, follow', image: '', siteName: '', twitter: '' };
eq(
  'title only: blank fields leave no tags, and the card falls back to summary',
  meta.buildMetaTags({ ...blank, title: 'Hello' }),
  [
    '<title>Hello</title>',
    '<meta name="robots" content="index, follow">',
    '',
    '<meta property="og:type" content="website">',
    '<meta property="og:title" content="Hello">',
    '',
    '<meta name="twitter:card" content="summary">',
    '<meta name="twitter:title" content="Hello">',
  ].join('\n')
);
const invalid = meta.buildMetaTags({ ...blank, title: 'Hello', canonical: '/relative', image: 'javascript:alert(1)', twitter: 'not a handle' });
eq('invalid URLs and handles are left out', [/canonical|og:url|og:image|twitter:image|twitter:site|javascript/.test(invalid), invalid.includes('content="summary"')], [false, true]);
const breakout = meta.buildMetaTags({ ...blank, description: '"><script>alert(1)</script>' });
eq('a value cannot break out of its attribute', [breakout.includes('<script'), breakout.includes('content="&quot;&gt;&lt;script&gt;alert(1)&lt;/script&gt;"')], [false, true]);
eq('truncate: short text is untouched', meta.truncateAt('short', 60), 'short');
eq('truncate: exactly at the limit', meta.truncateAt('abcde', 5), 'abcde');
eq('truncate: at a word boundary', meta.truncateAt('The quick brown fox jumps over the lazy dog', 20), 'The quick brown fox…');
eq('truncate: mid-word backs up', meta.truncateAt('The quick brown fox jumps over the lazy dog', 12), 'The quick…');
eq('truncate: one long word', meta.truncateAt('aaaaaaaaaaaaaaa', 10), 'aaaaaaaaaa…');
eq('truncate: drops trailing punctuation', meta.truncateAt('Hello, world again', 8), 'Hello…');
eq('truncate: counts characters, not UTF-16 units', meta.truncateAt('😀😀😀', 2), '😀😀…');

/* ---- robots.txt -------------------------------------------------------- */
const robots = await load('src/pages/Webmaster/RobotsTxtGenerator.tsx', ['robotsPath', 'buildRobotsTxt', 'ROBOTS_PRESETS', 'AI_CRAWLERS']);
const group = (g) => ({ agents: '*', allow: '', disallow: '', crawlDelay: '', ...g });
const preset = (name) => robots.buildRobotsTxt(robots.ROBOTS_PRESETS.find((p) => p.name === name).groups, '');

const paths = {
  '/admin/': '/admin/',
  admin: '/admin',
  '*.pdf$': '*.pdf$',
  '/*.pdf$': '/*.pdf$',
  '/my files/': '/my%20files/',
  '/caf%C3%A9': '/caf%C3%A9',
  '/café': '/caf%C3%A9',
  '/search?q=*': '/search?q=*',
  'https://example.com/private?x=1': '/private?x=1',
  'https://example.com': '/',
  '  /padded  ': '/padded',
};
for (const [raw, want] of Object.entries(paths)) eq(`robots path ${raw}`, robots.robotsPath(raw), want);

eq('preset: allow everything', preset('Allow everything'), { text: 'User-agent: *\nDisallow:\n', problems: [] });
eq('preset: block everything', preset('Block everything'), { text: 'User-agent: *\nDisallow: /\n', problems: [] });
const ai = preset('Block AI crawlers').text;
eq('preset: AI crawlers share one group, everyone else is allowed', [ai.startsWith('User-agent: GPTBot\nUser-agent: ChatGPT-User\n'), ai.endsWith('\nDisallow: /\n\nUser-agent: *\nDisallow:\n')], [true, true]);
eq('preset: AI crawlers named in the brief', ['GPTBot', 'ClaudeBot', 'CCBot', 'Google-Extended', 'PerplexityBot'].filter((bot) => !ai.includes(`User-agent: ${bot}\n`)), []);
eq('preset: one User-agent line per AI crawler, plus *', ai.match(/^User-agent: /gm).length, robots.AI_CRAWLERS.length + 1);

eq(
  'two groups and sitemaps',
  robots.buildRobotsTxt(
    [group({ agents: 'Googlebot, Bingbot', allow: '/admin/help/', disallow: '/admin/\ncart\n\n', crawlDelay: '10' }), group({ agents: '' })],
    'https://example.com/sitemap.xml\n\nhttps://example.com/news.xml'
  ),
  {
    text: [
      'User-agent: Googlebot',
      'User-agent: Bingbot',
      'Allow: /admin/help/',
      'Disallow: /admin/',
      'Disallow: /cart',
      'Crawl-delay: 10',
      '',
      'User-agent: *',
      'Disallow:',
      '',
      'Sitemap: https://example.com/sitemap.xml',
      'Sitemap: https://example.com/news.xml',
      '',
    ].join('\n'),
    problems: [],
  }
);
eq('agents one per line', robots.buildRobotsTxt([group({ agents: 'GPTBot\nCCBot', disallow: '/' })], '').text, 'User-agent: GPTBot\nUser-agent: CCBot\nDisallow: /\n');
eq('an Allow-only group gets no empty Disallow', robots.buildRobotsTxt([group({ allow: '/' })], '').text, 'User-agent: *\nAllow: /\n');
eq('fractional crawl delay', robots.buildRobotsTxt([group({ crawlDelay: '0.5' })], '').text, 'User-agent: *\nDisallow:\nCrawl-delay: 0.5\n');
for (const delay of ['fast', '-1', '1e3']) {
  const out = robots.buildRobotsTxt([group({ crawlDelay: delay })], '');
  eq(`crawl delay ${delay} is reported and left out`, [out.text, out.problems.length, /Group 1/.test(out.problems[0])], ['User-agent: *\nDisallow:\n', 1, true]);
}
const maps = robots.buildRobotsTxt([group({})], '/sitemap.xml\nftp://example.com/sitemap.xml\nhttps://example.com/sitemap.xml');
eq('relative and non-http sitemaps are reported and left out', [maps.text, maps.problems.length], ['User-agent: *\nDisallow:\n\nSitemap: https://example.com/sitemap.xml\n', 2]);

/* ---- Redirects --------------------------------------------------------- */
const rd = await load('src/pages/Webmaster/RedirectGenerator.tsx', ['encodeUrl', 'parseRedirectLines', 'cleanRedirects', 'toApache', 'toNginx', 'toVercel', 'toNetlify', 'toHtml']);
const rule = (from, to, status = 301) => ({ from, to, status });
const clean = (...raw) => rd.cleanRedirects(raw).rules;

eq('encodeUrl', ['/new page?x=1&y=2', '/already%20done', '/100%', 'https://example.com/ü#top', '/q?a="b"', '/a\\b{c}'].map(rd.encodeUrl), [
  '/new%20page?x=1&y=2',
  '/already%20done',
  '/100%25',
  'https://example.com/%C3%BC#top',
  '/q?a=%22b%22',
  '/a%5Cb%7Bc%7D',
]);

const pasted = rd.parseRedirectLines(
  ['/old /new 301', '', '# a comment', '/a /b', '/my page -> /my-page 302', '/x\t/y\t308', '/one /two /three /four', 'lonely', '/u → /v', '  /p   /q   307  '].join('\n')
);
eq('pasted lines', pasted, [
  { from: '/old', to: '/new', status: 301, line: 1 },
  { from: '/a', to: '/b', status: 301, line: 4 },
  { from: '/my page', to: '/my-page', status: 302, line: 5 },
  { from: '/x', to: '/y', status: 308, line: 6 },
  { from: '/one /two /three /four', to: '', status: 301, line: 7 },
  { from: 'lonely', to: '', status: 301, line: 8 },
  { from: '/u', to: '/v', status: 301, line: 9 },
  { from: '/p', to: '/q', status: 307, line: 10 },
]);
const pastedClean = rd.cleanRedirects(pasted, 'Line');
eq('pasted lines that do not split are kept whole, then reported by line number', [pastedClean.rules.length, pastedClean.problems.map((p) => p.slice(0, 12)), /->/.test(pastedClean.problems[0])], [6, ['Line 7 needs', 'Line 8 needs'], true]);

eq('checked rule: source trimmed and kept as typed, destination encoded', clean(rule(' /my%20page ', '/new page?x=1&y=2', '302')), [{ from: '/my%20page', to: '/new%20page?x=1&y=2', status: 302 }]);
eq('blank rows are skipped without comment', rd.cleanRedirects([rule('', ''), rule('  ', ' ')]), { rules: [], problems: [] });
const rejects = [
  [rule('/old', ''), /Rule 1 needs both/],
  [rule('old', '/new'), /must be a path that starts with "\/"/],
  [rule('https://example.com/old', '/new'), /without the domain/],
  [rule('/old?id=1', '/new'), /query string/],
  [rule('/old#top', '/new'), /query string or fragment/],
  [rule('/old', 'new'), /destination must start with/],
  [rule('/old', 'javascript:alert(1)'), /destination must start with/],
  [rule('/old', '/new', 303), /status 303/],
  [rule('/old', '/new', 'abc'), /status abc/],
  [rule('/same', '/same'), /to itself/],
  [rule('/my%20page', '/my page'), /to itself/],
];
for (const [raw, re] of rejects) {
  const out = rd.cleanRedirects([raw]);
  eq(`rejected: ${raw.from} → ${raw.to} ${raw.status}`, [out.rules.length, out.problems.length, re.test(out.problems[0])], [0, 1, true]);
}
eq('the same source spelled two ways counts as a repeat', rd.cleanRedirects([rule('/my page', '/a'), rule('/my%20page', '/b')]).rules.length, 1);
const dupes = rd.cleanRedirects([rule('/a', '/b'), rule('/a', '/c'), rule('/d', '/e')], 'Line');
eq('a repeated source keeps the first rule', [dupes.rules.map((r) => r.to), dupes.problems.length, /^Line 2:/.test(dupes.problems[0])], [['/b', '/e'], 1, true]);

// Apache: RedirectMatch takes a regex and a target; httpd.apache.org/docs/2.4/mod/mod_alias.html#redirectmatch
eq('apache: plain', rd.toApache(clean(rule('/old-page', '/new-page'))), 'RedirectMatch 301 "^/old-page$" "/new-page"');
eq('apache: space in the path', rd.toApache(clean(rule('/my page', '/my-page', 302))), 'RedirectMatch 302 "^/my page$" "/my-page"');
eq('apache: dot is escaped', rd.toApache(clean(rule('/file.html', '/file'))), 'RedirectMatch 301 "^/file\\.html$" "/file"');
eq('apache: every regex metacharacter', rd.toApache(clean(rule('/a+b(1)[x]|c^d$e*f', '/g'))), 'RedirectMatch 301 "^/a\\+b\\(1\\)\\[x\\]\\|c\\^d\\$e\\*f$" "/g"');
eq('apache: $ and & in the target are not back-references', rd.toApache(clean(rule('/search', '/find?q=a&b=$1', 307))), 'RedirectMatch 307 "^/search$" "/find?q=a\\&b=\\$1"');
eq('apache: quote in the path', rd.toApache(clean(rule('/say"hi"', '/hi'))), 'RedirectMatch 301 "^/say\\"hi\\"$" "/hi"');
eq('apache: backslash survives the config parser and the regex', rd.toApache(clean(rule('/a%5Cb', '/c'))), 'RedirectMatch 301 "^/a\\\\\\\\b$" "/c"');
eq('apache: full URL target, 308', rd.toApache(clean(rule('/old', 'https://example.com/new', 308))), 'RedirectMatch 308 "^/old$" "https://example.com/new"');
eq('apache: %20 in the source is matched as a real space', rd.toApache(clean(rule('/my%20page', '/my-page'))), 'RedirectMatch 301 "^/my page$" "/my-page"');
eq('apache: %25 in the source is a literal percent sign', rd.toApache(clean(rule('/100%25', '/all'))), 'RedirectMatch 301 "^/100%$" "/all"');
eq('apache: one line per rule', rd.toApache(clean(rule('/a', '/b'), rule('/c', '/d', 302))), 'RedirectMatch 301 "^/a$" "/b"\nRedirectMatch 302 "^/c$" "/d"');

// Nginx: exact-match location with return; nginx.org/en/docs/http/ngx_http_rewrite_module.html#return
eq('nginx: plain', rd.toNginx(clean(rule('/old-page', '/new-page'))), 'location = /old-page { return 301 /new-page; }');
eq('nginx: space needs quotes', rd.toNginx(clean(rule('/my page', '/my-page', 302))), 'location = "/my page" { return 302 /my-page; }');
eq('nginx: exact match is literal, so a dot is left alone', rd.toNginx(clean(rule('/file.html', '/file'))), 'location = /file.html { return 301 /file; }');
eq('nginx: regex metacharacters are literal but quoted', rd.toNginx(clean(rule('/a+b(1)[x]|c^d$e*f', '/g'))), 'location = "/a+b(1)[x]|c^d$e*f" { return 301 /g; }');
eq('nginx: $ in the target would be a variable', rd.toNginx(clean(rule('/search', '/find?q=a&b=$1', 307))), 'location = /search { return 307 /find?q=a&b=%241; }');
eq('nginx: quote and backslash', rd.toNginx(clean(rule('/say"hi"', '/hi'), rule('/a%5Cb', '/c'))), 'location = "/say\\"hi\\"" { return 301 /hi; }\nlocation = "/a\\\\b" { return 301 /c; }');
eq('nginx: %20 in the source is matched as a real space', rd.toNginx(clean(rule('/my%20page', '/my-page'))), 'location = "/my page" { return 301 /my-page; }');
eq('nginx: semicolon and braces cannot end the directive', rd.toNginx(clean(rule('/a;b', '/new;v=2'), rule('/c{d}', '/e'))), 'location = "/a;b" { return 301 "/new;v=2"; }\nlocation = "/c{d}" { return 301 /e; }');

// Vercel: vercel.com/docs/project-configuration#redirects (permanent true = 308, false = 307, else statusCode)
eq(
  'vercel: status mapping and encoded space',
  JSON.parse(rd.toVercel(clean(rule('/old-page', '/new-page'), rule('/my page', '/my-page', 302), rule('/perm', '/p', 308), rule('/temp', 'https://example.com/t?a=1&b=2', 307)))),
  {
    redirects: [
      { source: '/old-page', destination: '/new-page', statusCode: 301 },
      { source: '/my%20page', destination: '/my-page', statusCode: 302 },
      { source: '/perm', destination: '/p', permanent: true },
      { source: '/temp', destination: 'https://example.com/t?a=1&b=2', permanent: false },
    ],
  }
);
eq('vercel: path-to-regexp characters are escaped', JSON.parse(rd.toVercel(clean(rule('/a+b(1)*:id', '/c')))).redirects[0].source, '/a\\+b\\(1\\)\\*\\:id');
eq('vercel: the backslash is doubled in the JSON text', rd.toVercel(clean(rule('/v1.0(beta)', '/v1'))).includes('"source": "/v1.0\\\\(beta\\\\)"'), true);
eq('vercel: braces arrive percent-encoded', JSON.parse(rd.toVercel(clean(rule('/c{d}', '/e')))).redirects[0].source, '/c%7Bd%7D');

// Netlify: docs.netlify.com/routing/redirects (from, to, status separated by whitespace)
eq(
  'netlify: columns, encoded space, literal * and :name',
  rd.toNetlify(clean(rule('/old-page', '/new-page'), rule('/my page', 'https://example.com/my-page', 302), rule('/docs/*', '/manual'), rule('/user/:id', '/u'))),
  ['/old-page    /new-page  301', '/my%20page   https://example.com/my-page  302', '/docs/%2A    /manual  301', '/user/%3Aid  /u  301'].join('\n')
);
// The Netlify docs list 301 and 302 and say: "Use this status code [302] instead of 307, which is currently unsupported."
const downgraded = rd.toNetlify(clean(rule('/a', '/b', 307), rule('/c', '/d', 308))).split('\n');
eq('netlify: 307 and 308 fall back to 302 and 301, with a comment saying so', [downgraded[0].startsWith('# '), downgraded.slice(1)], [true, ['/a  /b  302', '/c  /d  301']]);
eq('netlify and vercel: an encoded source is not encoded twice', [rd.toNetlify(clean(rule('/my%20page', '/p'))), JSON.parse(rd.toVercel(clean(rule('/caf%C3%A9', '/p')))).redirects[0].source], ['/my%20page  /p  301', '/caf%C3%A9']);
eq('netlify and vercel: a non-ASCII source is encoded', [rd.toNetlify(clean(rule('/café', '/p'))), JSON.parse(rd.toVercel(clean(rule('/café', '/p')))).redirects[0].source], ['/caf%C3%A9  /p  301', '/caf%C3%A9']);
eq('netlify: no line has a raw space inside a path', rd.toNetlify(clean(rule('/a b c', '/d e'))), '/a%20b%20c  /d%20e  301');

const html = rd.toHtml(clean(rule('/old', '/new?a=1&b="x"'), rule('/gone/', 'https://example.com/')));
eq('html: refresh and canonical are attribute-escaped', [
  html.includes('<meta http-equiv="refresh" content="0; url=/new?a=1&amp;b=%22x%22">'),
  html.includes('<link rel="canonical" href="/new?a=1&amp;b=%22x%22">'),
  html.includes('<a href="/new?a=1&amp;b=%22x%22">/new?a=1&amp;b=%22x%22</a>'),
], [true, true, true]);
eq('html: one document per rule, named after the source', [html.match(/<!doctype html>/g).length, html.includes('<!-- Save as /old/index.html -->'), html.includes('<!-- Save as /gone/index.html -->')], [2, true, true]);
eq('no rules, no output', [rd.toApache([]), rd.toNginx([]), rd.toNetlify([]), rd.toHtml([]), JSON.parse(rd.toVercel([]))], ['', '', '', '', { redirects: [] }]);

/* ---- UTM links --------------------------------------------------------- */
const { buildUtmUrl, parseUtmUrl } = await load('src/pages/Webmaster/UtmBuilder.tsx', ['buildUtmUrl', 'parseUtmUrl']);
const utm = (v) => ({ source: '', medium: '', campaign: '', term: '', content: '', ...v });

eq('bare domain', buildUtmUrl('https://example.com', utm({ source: 'newsletter', medium: 'email', campaign: 'spring sale' })), 'https://example.com/?utm_source=newsletter&utm_medium=email&utm_campaign=spring%20sale');
eq('all five, in the standard order', buildUtmUrl('https://example.com/p', utm({ content: 'e', term: 'd', campaign: 'c', medium: 'b', source: 'a' })), 'https://example.com/p?utm_source=a&utm_medium=b&utm_campaign=c&utm_term=d&utm_content=e');
eq('existing query and fragment are kept as written', buildUtmUrl('https://example.com/pricing?plan=pro&ref=a%20b&q=x+y#faq', utm({ source: 'google' })), 'https://example.com/pricing?plan=pro&ref=a%20b&q=x+y&utm_source=google#faq');
eq('fragment only', buildUtmUrl('https://example.com/docs#install', utm({ source: 'x' })), 'https://example.com/docs?utm_source=x#install');
eq('hash route: the query still goes before the #', buildUtmUrl('https://example.com/#/page?x=1', utm({ source: 'x' })), 'https://example.com/?utm_source=x#/page?x=1');
eq('an existing utm value is replaced, not repeated', buildUtmUrl('https://example.com/?utm_source=old&x=1', utm({ source: 'new' })), 'https://example.com/?x=1&utm_source=new');
eq('an existing utm value is kept when its field is blank', buildUtmUrl('https://example.com/?utm_source=old&x=1', utm({ medium: 'email' })), 'https://example.com/?utm_source=old&x=1&utm_medium=email');
eq('reserved characters and non-ASCII are encoded', buildUtmUrl('https://example.com/', utm({ campaign: 'a&b=c#d é?/+' })), 'https://example.com/?utm_campaign=a%26b%3Dc%23d%20%C3%A9%3F%2F%2B');
eq('values are trimmed; blank ones are left out', buildUtmUrl('https://example.com/', utm({ source: '  google  ', medium: '   ' })), 'https://example.com/?utm_source=google');
eq('nothing to add leaves the URL alone', buildUtmUrl('https://example.com/pricing?plan=pro#faq', utm({})), 'https://example.com/pricing?plan=pro#faq');
eq('missing scheme becomes https', buildUtmUrl('example.com/page', utm({ source: 'x' })), 'https://example.com/page?utm_source=x');
eq('host:port without a scheme', buildUtmUrl('localhost:3000/a', utm({ source: 'x' })), 'https://localhost:3000/a?utm_source=x');
eq('port, credentials and path survive', buildUtmUrl('http://user:pw@localhost:3000/a/b/', utm({ source: 'x' })), 'http://user:pw@localhost:3000/a/b/?utm_source=x');
eq(
  'custom parameters follow the UTM ones; incomplete pairs are dropped',
  buildUtmUrl('https://example.com/', utm({ source: 'x' }), [{ key: 'utm_id', value: '42' }, { key: 'ref', value: 'a b' }, { key: '', value: 'orphan' }, { key: 'empty', value: '' }]),
  'https://example.com/?utm_source=x&utm_id=42&ref=a%20b'
);
eq('a custom parameter replaces one of the same name', buildUtmUrl('https://example.com/?ref=old', utm({}), [{ key: 'ref', value: 'new' }]), 'https://example.com/?ref=new');
for (const wrong of ['', '   ', 'not a url', 'ftp://example.com/file', 'mailto:a@example.com', 'javascript:alert(1)', 'https://']) throws(`base ${JSON.stringify(wrong)}`, () => buildUtmUrl(wrong, utm({ source: 'x' })), /URL/);

eq('split a tagged URL', parseUtmUrl('https://example.com/pricing?plan=pro&utm_source=google&utm_medium=cpc&utm_campaign=spring+sale&utm_content=a%26b&utm_id=42#faq'), {
  base: 'https://example.com/pricing?plan=pro#faq',
  utm: { source: 'google', medium: 'cpc', campaign: 'spring sale', term: '', content: 'a&b' },
  custom: [{ key: 'utm_id', value: '42' }],
});
eq('split: nothing to take out', parseUtmUrl('https://example.com/a?b=1#c'), { base: 'https://example.com/a?b=1#c', utm: utm({}), custom: [] });
eq('split: only UTM parameters leaves no question mark', parseUtmUrl('https://example.com/a?utm_source=x').base, 'https://example.com/a');
eq('split: a broken escape is kept as text', parseUtmUrl('https://example.com/?utm_source=100%').utm.source, '100%');
const round = parseUtmUrl('https://example.com/pricing?plan=pro&utm_source=google&utm_campaign=spring%20sale&utm_id=42#faq');
eq('split then build gives the same link', buildUtmUrl(round.base, round.utm, round.custom), 'https://example.com/pricing?plan=pro&utm_source=google&utm_campaign=spring%20sale&utm_id=42#faq');
throws('split: not a URL', () => parseUtmUrl('nope nope'), /URL/);

/* ---- Figures quoted in the explainers (src/data/seo) --------------------- */
eq('copy: 24px at base 10', convertSize(24, 'px', 10), { px: 24, rem: 2.4, em: 2.4, pt: 18 });
eq('copy: 9pt is 12px', convertSize(9, 'pt', 16).px, 12);
eq('copy: undoing a 50% increase', [values('adjust', 100, 50)[0], values('of', 50, 150), values('change', 150, 100)[0]], [150, [75], -33.3333333333]);
eq('copy: 1 GB at 50 and 10 Mbps', [formatDuration(transferSeconds(1, 'GB', 50, 'Mbps')), formatDuration(transferSeconds(1, 'GB', 10, 'Mbps'))], ['2 minutes 40 seconds', '13 minutes 20 seconds']);
eq(
  'copy: meta tag example',
  meta.buildMetaTags({ ...blank, title: 'Blue Widgets | Acme', description: 'Hand-built widgets, shipped in two days.', canonical: 'https://example.com/widgets' }),
  [
    '<title>Blue Widgets | Acme</title>',
    '<meta name="description" content="Hand-built widgets, shipped in two days.">',
    '<link rel="canonical" href="https://example.com/widgets">',
    '<meta name="robots" content="index, follow">',
    '',
    '<meta property="og:type" content="website">',
    '<meta property="og:title" content="Blue Widgets | Acme">',
    '<meta property="og:description" content="Hand-built widgets, shipped in two days.">',
    '<meta property="og:url" content="https://example.com/widgets">',
    '',
    '<meta name="twitter:card" content="summary">',
    '<meta name="twitter:title" content="Blue Widgets | Acme">',
    '<meta name="twitter:description" content="Hand-built widgets, shipped in two days.">',
  ].join('\n')
);
eq(
  'copy: robots.txt example',
  robots.buildRobotsTxt([group({ agents: 'GPTBot\nCCBot', disallow: '/' }), group({ allow: '/admin/help/', disallow: '/admin/' })], 'https://example.com/sitemap.xml').text,
  'User-agent: GPTBot\nUser-agent: CCBot\nDisallow: /\n\nUser-agent: *\nAllow: /admin/help/\nDisallow: /admin/\n\nSitemap: https://example.com/sitemap.xml\n'
);
eq('copy: redirect example', [rd.toApache, rd.toNginx, rd.toNetlify].map((render) => render(clean(rule('/old-page', '/new-page')))), [
  'RedirectMatch 301 "^/old-page$" "/new-page"',
  'location = /old-page { return 301 /new-page; }',
  '/old-page  /new-page  301',
]);
eq(
  'copy: UTM example',
  buildUtmUrl('https://example.com/pricing?plan=pro#faq', utm({ source: 'newsletter', medium: 'email', campaign: 'spring sale' })),
  'https://example.com/pricing?plan=pro&utm_source=newsletter&utm_medium=email&utm_campaign=spring%20sale#faq'
);

console.log(bad ? `${bad} of ${total} checks failed` : `all ${total} checks pass`);
process.exit(bad ? 1 : 0);
