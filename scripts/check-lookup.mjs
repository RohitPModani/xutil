// Checks for the lookup pages: emoji escapes, HTTP header data, country and
// currency rows built from packages and Intl, key event helpers, user-agent parsing.
import ts from 'typescript';
import { readFileSync } from 'node:fs';

/**
 * A data module, or the part of a page above `export default function`,
 * transpiled and imported. The transpiler drops the imports that part does not
 * use (React, the UI kit); package imports are pointed at node_modules.
 */
async function load(file, names = []) {
  const src = readFileSync(file, 'utf8');
  const end = src.indexOf('export default function');
  const body = (end === -1 ? src : src.slice(0, end)) + (names.length ? `\nexport { ${names.join(', ')} };` : '');
  const js = ts
    .transpileModule(body, { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2020 } })
    .outputText.replace(/from '([^'.][^']*)'/g, (_, spec) => `from '${import.meta.resolve(spec)}'`);
  return import('data:text/javascript,' + encodeURIComponent(js));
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
const ok = (name, cond) => eq(name, Boolean(cond), true);

/* ---- Emoji ------------------------------------------------------------- */

const E = await load('src/pages/Reference/EmojiList.tsx', ['toCodePoints', 'toHtmlEntity', 'toJsEscape', 'toUtf16Escape', 'toCssEscape', 'filterEmoji']);

// Inputs are written as escapes so the code points are unambiguous; the
// expected strings were worked out by hand (surrogates: high = 0xD800 +
// ((cp - 0x10000) >> 10), low = 0xDC00 + ((cp - 0x10000) & 0x3FF)).
const emojiCases = [
  // name, input, code points, HTML, JS, UTF-16, CSS
  ['BMP code point (watch)', '⌚', 'U+231A', '&#x231A;', '\\u{231A}', '\\u231A', '\\231A'],
  ['short code point is padded (copyright)', '©', 'U+00A9', '&#xA9;', '\\u{A9}', '\\u00A9', '\\A9'],
  ['surrogate pair (grinning face)', '\u{1F600}', 'U+1F600', '&#x1F600;', '\\u{1F600}', '\\uD83D\\uDE00', '\\1F600'],
  ['variation selector (red heart)', '❤️', 'U+2764 U+FE0F', '&#x2764;&#xFE0F;', '\\u{2764}\\u{FE0F}', '\\u2764\\uFE0F', '\\2764\\FE0F'],
  [
    'ZWJ sequence (man technologist)',
    '\u{1F468}‍\u{1F4BB}',
    'U+1F468 U+200D U+1F4BB',
    '&#x1F468;&#x200D;&#x1F4BB;',
    '\\u{1F468}\\u{200D}\\u{1F4BB}',
    '\\uD83D\\uDC68\\u200D\\uD83D\\uDCBB',
    '\\1F468\\200D\\1F4BB',
  ],
  ['flag (India)', '\u{1F1EE}\u{1F1F3}', 'U+1F1EE U+1F1F3', '&#x1F1EE;&#x1F1F3;', '\\u{1F1EE}\\u{1F1F3}', '\\uD83C\\uDDEE\\uD83C\\uDDF3', '\\1F1EE\\1F1F3'],
  [
    'skin tone (waving hand, medium)',
    '\u{1F44B}\u{1F3FD}',
    'U+1F44B U+1F3FD',
    '&#x1F44B;&#x1F3FD;',
    '\\u{1F44B}\\u{1F3FD}',
    '\\uD83D\\uDC4B\\uD83C\\uDFFD',
    '\\1F44B\\1F3FD',
  ],
];
for (const [name, input, points, html, js, utf16, css] of emojiCases) {
  eq(`emoji ${name}: code points`, E.toCodePoints(input), points);
  eq(`emoji ${name}: html`, E.toHtmlEntity(input), html);
  eq(`emoji ${name}: js`, E.toJsEscape(input), js);
  eq(`emoji ${name}: utf-16`, E.toUtf16Escape(input), utf16);
  eq(`emoji ${name}: css`, E.toCssEscape(input), css);
}

const emojiGroups = JSON.parse(readFileSync('node_modules/unicode-emoji-json/data-by-group.json', 'utf8'));
const emojis = emojiGroups.flatMap((g) => g.emojis);
ok('emoji data: nine groups', emojiGroups.length === 9 && emojiGroups.every((g) => g.name && g.emojis.length > 0));
ok('emoji data: about 1,900 entries', emojis.length > 1800 && emojis.length < 2500);
ok('emoji data: every entry has a character and a name', emojis.every((e) => e.emoji && e.name && typeof e.skin_tone_support === 'boolean' && e.emoji_version));
ok('emoji data: characters are unique', new Set(emojis.map((e) => e.emoji)).size === emojis.length);
// The UTF-16 form is JSON string syntax, so JSON.parse is an independent decoder for all of them.
ok('emoji: UTF-16 escape of every emoji decodes back to it', emojis.every((e) => JSON.parse(`"${E.toUtf16Escape(e.emoji)}"`) === e.emoji));
ok('emoji: code points of every emoji rebuild it', emojis.every((e) => String.fromCodePoint(...E.toCodePoints(e.emoji).split(' ').map((p) => parseInt(p.slice(2), 16))) === e.emoji));

const found = (q) => E.filterEmoji(emojiGroups, q).flatMap((g) => g.emojis.map((e) => e.emoji));
eq('emoji filter: empty query keeps everything', found('').length, emojis.length);
ok('emoji filter: by name', found('grinning face').includes('\u{1F600}'));
eq('emoji filter: by code point', found('1f600'), ['\u{1F600}']);
eq('emoji filter: by U+ code points', found('U+1F1EE U+1F1F3'), ['\u{1F1EE}\u{1F1F3}']);
ok('emoji filter: a code point inside a sequence', found('200d').length > 100 && found('200D').includes('\u{1F468}\u200D\u{1F4BB}'));
eq('emoji filter: pasted skin-tone variant finds the base', found('\u{1F44B}\u{1F3FD}'), ['\u{1F44B}']);
eq('emoji filter: words in any order', found('heart red'), found('red heart'));
eq('emoji filter: by group', found('flags').length, emojiGroups.find((g) => g.name === 'Flags').emojis.length);
eq('emoji filter: no match', found('zzzz'), []);

/* ---- HTTP headers ------------------------------------------------------ */

const { HTTP_HEADERS, HEADER_CATEGORIES } = await load('src/data/httpHeaders.ts');
const { filterHeaders } = await load('src/pages/Reference/HttpHeaders.tsx', ['filterHeaders']);
const headerNames = HTTP_HEADERS.map((h) => h.name.toLowerCase());

ok(`headers: at least 80 (${HTTP_HEADERS.length})`, HTTP_HEADERS.length >= 80);
eq('headers: duplicates', headerNames.filter((n, i) => headerNames.indexOf(n) !== i), []);
for (const h of HTTP_HEADERS) {
  ok(`headers: ${h.name} is a valid field name`, /^[A-Za-z][A-Za-z0-9-]*$/.test(h.name));
  ok(`headers: ${h.name} direction`, ['request', 'response', 'both'].includes(h.direction));
  ok(`headers: ${h.name} category`, HEADER_CATEGORIES.includes(h.category));
  ok(`headers: ${h.name} meaning is a sentence`, typeof h.meaning === 'string' && h.meaning.length > 20 && h.meaning.endsWith('.'));
  ok(`headers: ${h.name} example`, typeof h.example === 'string' && h.example.length > 0 && !h.example.toLowerCase().startsWith(`${h.name.toLowerCase()}:`));
  ok(`headers: ${h.name} spec`, typeof h.spec === 'string' && h.spec.length > 0);
  ok(`headers: ${h.name} deprecated flag`, h.deprecated === undefined || h.deprecated === true);
}
for (const c of HEADER_CATEGORIES) ok(`headers: category "${c}" is used`, HTTP_HEADERS.some((h) => h.category === c));
for (const n of ['Content-Type', 'Cache-Control', 'ETag', 'Authorization', 'Set-Cookie', 'Access-Control-Allow-Origin', 'Content-Security-Policy', 'Strict-Transport-Security', 'Range', 'Forwarded', 'Sec-CH-UA', 'Sec-Fetch-Site'])
  ok(`headers: has ${n}`, headerNames.includes(n.toLowerCase()));
const header = (n) => HTTP_HEADERS.find((h) => h.name === n);
for (const n of ['X-XSS-Protection', 'Pragma', 'Expect-CT']) eq(`headers: ${n} is marked deprecated`, header(n)?.deprecated, true);
for (const [n, d] of [['Host', 'request'], ['Set-Cookie', 'response'], ['Cookie', 'request'], ['Content-Type', 'both'], ['Location', 'response'], ['Authorization', 'request']])
  eq(`headers: ${n} direction`, header(n)?.direction, d);

const names = (rows) => rows.map((h) => h.name);
eq('headers filter: empty query keeps everything', filterHeaders(HTTP_HEADERS, '', 'all').length, HTTP_HEADERS.length);
ok('headers filter: words in any order', names(filterHeaders(HTTP_HEADERS, 'origin cors', 'all')).includes('Access-Control-Allow-Origin'));
ok('headers filter: "deprecated" finds the flagged rows', HTTP_HEADERS.filter((h) => h.deprecated).every((h) => names(filterHeaders(HTTP_HEADERS, 'deprecated', 'all')).includes(h.name)));
const requestView = names(filterHeaders(HTTP_HEADERS, '', 'request'));
ok('headers filter: request view drops response-only, keeps both', !requestView.includes('Set-Cookie') && requestView.includes('Cookie') && requestView.includes('Content-Type'));
eq('headers filter: no match', filterHeaders(HTTP_HEADERS, 'zzzz', 'all'), []);

/* ---- Countries --------------------------------------------------------- */

const C = await load('src/pages/Reference/CountryCodes.tsx', ['countryRows', 'filterCountries']);
const countries = C.countryRows();
const country = (a2) => countries.find((r) => r.alpha2 === a2);
const regionalIndicators = (a2) => String.fromCodePoint(...[...a2].map((ch) => 0x1f1e6 + ch.charCodeAt(0) - 65));

ok(`countries: about 250 (${countries.length})`, countries.length >= 240 && countries.length <= 260);
ok('countries: alpha-2 codes are two capitals and unique', countries.every((r) => /^[A-Z]{2}$/.test(r.alpha2)) && new Set(countries.map((r) => r.alpha2)).size === countries.length);
ok('countries: alpha-3 codes are three capitals and unique', countries.every((r) => /^[A-Z]{3}$/.test(r.alpha3)) && new Set(countries.map((r) => r.alpha3)).size === countries.length);
ok('countries: every row has a name and a continent', countries.every((r) => r.name && r.continent));
ok('countries: flag is the regional-indicator pair of the alpha-2 code', countries.every((r) => r.flag === regionalIndicators(r.alpha2)));
ok('countries: dialling codes are + and digits', countries.every((r) => r.dial.every((d) => /^\+\d+$/.test(d))));
// Well-known facts, checked against what the package returns.
for (const [a2, a3, dial, currency, continent] of [
  ['IN', 'IND', '+91', 'INR', 'Asia'],
  ['US', 'USA', '+1', 'USD', 'North America'],
  ['GB', 'GBR', '+44', 'GBP', 'Europe'],
  ['DE', 'DEU', '+49', 'EUR', 'Europe'],
  ['JP', 'JPN', '+81', 'JPY', 'Asia'],
  ['BR', 'BRA', '+55', 'BRL', 'South America'],
  ['AU', 'AUS', '+61', 'AUD', 'Oceania'],
  ['ZA', 'ZAF', '+27', 'ZAR', 'Africa'],
]) {
  const r = country(a2);
  eq(`countries: ${a2}`, r && [r.alpha3, r.dial[0], r.currencies[0], r.continent], [a3, dial, currency, continent]);
}
eq('countries: capital of India', country('IN').capital, 'New Delhi');
eq('countries: capital of Japan', country('JP').capital, 'Tokyo');
eq('countries: Kosovo is flagged user-assigned, Germany is not', [country('XK').userAssigned, country('DE').userAssigned], [true, false]);

const firstCountry = (q) => C.filterCountries(countries, q)[0]?.alpha2;
eq('countries filter: empty query keeps everything', C.filterCountries(countries, '').length, countries.length);
eq('countries filter: exact alpha-2 comes first', firstCountry('in'), 'IN');
eq('countries filter: exact alpha-3 comes first', firstCountry('deu'), 'DE');
eq('countries filter: dialling code with plus', firstCountry('+81'), 'JP');
eq('countries filter: dialling code without plus', firstCountry('91'), 'IN');
// +44 is shared: every exact match leads the list, in name order.
eq('countries filter: shared dialling code', C.filterCountries(countries, '44').slice(0, 4).map((r) => r.alpha2), ['GG', 'IM', 'JE', 'GB']);
eq('countries filter: capital', C.filterCountries(countries, 'tokyo').map((r) => r.alpha2), ['JP']);
ok('countries filter: currency', ['DE', 'FR', 'IE'].every((a2) => C.filterCountries(countries, 'eur').some((r) => r.alpha2 === a2)));
eq('countries filter: no match', C.filterCountries(countries, 'zzzz'), []);

/* ---- Currencies -------------------------------------------------------- */

const M = await load('src/pages/Reference/CurrencyCodes.tsx', ['supportedCurrencies', 'currencyRows', 'filterCurrencies']);
const codes = M.supportedCurrencies();
ok('currencies: Intl.supportedValuesOf is available in this Node', Array.isArray(codes) && codes.length > 100);
const currencies = M.currencyRows(codes ?? []);
const currency = (code) => currencies.find((r) => r.code === code);
ok('currencies: codes are three capitals', currencies.every((r) => /^[A-Z]{3}$/.test(r.code)));
ok('currencies: every row has a name, a symbol and 0 to 4 decimals', currencies.every((r) => r.name && r.symbol && Number.isInteger(r.decimals) && r.decimals >= 0 && r.decimals <= 4));
eq('currencies: USD', [currency('USD').name, currency('USD').symbol, currency('USD').decimals], ['US Dollar', '$', 2]);
eq('currencies: EUR', [currency('EUR').symbol, currency('EUR').decimals], ['€', 2]);
eq('currencies: GBP', [currency('GBP').symbol, currency('GBP').decimals], ['£', 2]);
eq('currencies: INR', [currency('INR').symbol, currency('INR').decimals], ['₹', 2]);
eq('currencies: JPY has no decimals', currency('JPY').decimals, 0);
eq('currencies: KWD has three decimals', currency('KWD').decimals, 3);
// Browsers format the Iraqi dinar with no decimals; ISO 4217 gives it three. Either way the row must say three somewhere.
ok('currencies: IQD carries the ISO minor unit', currency('IQD').decimals === 3 || currency('IQD').isoDecimals === 3);
eq('currencies: no ISO note where the browser agrees', [currency('USD').isoDecimals, currency('JPY').isoDecimals], [undefined, undefined]);
ok('currencies: EUR is used in Germany and France', ['Germany', 'France'].every((n) => currency('EUR').countries.includes(n)));
ok('currencies: USD is used in the United States', currency('USD').countries.includes('United States'));
eq('currencies: INR is used in India', currency('INR').countries.includes('India'), true);
eq('currencies filter: exact code comes first', M.filterCurrencies(currencies, 'usd')[0]?.code, 'USD');
ok('currencies filter: by country', M.filterCurrencies(currencies, 'japan').some((r) => r.code === 'JPY'));
eq('currencies filter: no match', M.filterCurrencies(currencies, 'zzzz'), []);

/* ---- Key codes --------------------------------------------------------- */

const K = await load('src/pages/Reference/KeyCodeViewer.tsx', ['describeKey', 'keyLabel', 'leavesCapture', 'keyRows', 'COMMON_KEYS']);
const press = { key: 'a', code: 'KeyA', keyCode: 65, which: 65, location: 0, repeat: false, shiftKey: false, ctrlKey: false, altKey: false, metaKey: false };
eq('keys: plain key', K.describeKey(press), { key: 'a', code: 'KeyA', keyCode: 65, which: 65, location: 0, repeat: false, modifiers: [] });
eq('keys: modifiers', K.describeKey({ ...press, key: 'A', shiftKey: true, ctrlKey: true, metaKey: true }).modifiers, ['ctrlKey', 'shiftKey', 'metaKey']);
eq('keys: space is made visible', K.keyLabel(' '), '(space)');
eq('keys: other keys are shown as they are', K.keyLabel('Enter'), 'Enter');
eq('keys: Tab and Escape are never blocked', ['Tab', 'Escape', 'Enter', ' ', 'F5'].map(K.leavesCapture), [true, true, false, false, false]);
const shiftRows = K.keyRows(K.describeKey({ ...press, key: 'Shift', code: 'ShiftRight', keyCode: 16, which: 16, location: 2, shiftKey: true, repeat: true }));
eq('keys: rows', shiftRows.map((r) => r.value), ['Shift', 'ShiftRight', '16', '16', '2 (Right)', 'shiftKey', 'true']);
eq('keys: a space is copied as a space', K.keyRows(K.describeKey({ ...press, key: ' ', code: 'Space', keyCode: 32, which: 32 }))[0].copy, ' ');
eq('keys: no modifiers reads "none"', K.keyRows(K.describeKey(press))[5].value, 'none');
ok('keys table: names are unique', new Set(K.COMMON_KEYS.map((k) => k.name)).size === K.COMMON_KEYS.length);
ok('keys table: every row is complete', K.COMMON_KEYS.every((k) => k.name && k.key && k.code && /^\d+( to \d+)?$/.test(k.keyCode)));
const firstCodes = K.COMMON_KEYS.map((k) => parseInt(k.keyCode, 10));
ok('keys table: ordered by keyCode', firstCodes.every((c, i) => i === 0 || c > firstCodes[i - 1]));
for (const [code, keyCode] of [['Backspace', '8'], ['Tab', '9'], ['Enter', '13'], ['Escape', '27'], ['Space', '32'], ['ArrowLeft', '37'], ['ArrowDown', '40'], ['Delete', '46'], ['Digit0 to Digit9', '48 to 57'], ['KeyA to KeyZ', '65 to 90'], ['F1 to F12', '112 to 123']])
  eq(`keys table: ${code}`, K.COMMON_KEYS.find((k) => k.code === code)?.keyCode, keyCode);

/* ---- User agents ------------------------------------------------------- */

const U = await load('src/pages/Reference/UserAgentParser.tsx', ['UA_SAMPLES', 'parseUserAgent', 'recognised']);
const sample = (label) => U.parseUserAgent(U.UA_SAMPLES.find((s) => s.label === label)?.ua ?? '');
const pick = (p, keys) => p && keys.map((k) => p[k]);

ok('ua: sample labels are unique', new Set(U.UA_SAMPLES.map((s) => s.label)).size === U.UA_SAMPLES.length);
ok('ua: every sample is recognised', U.UA_SAMPLES.every((s) => U.recognised(U.parseUserAgent(s.ua))));
eq('ua: Chrome on Windows', pick(sample('Chrome on Windows'), ['browser', 'browserVersion', 'engine', 'os', 'osVersion', 'platform']), ['Chrome', '131.0.0.0', 'Blink', 'Windows', 'NT 10.0 (10)', 'desktop']);
eq('ua: Chrome on Android', pick(sample('Chrome on Android'), ['browser', 'engine', 'os', 'osVersion', 'platform']), ['Chrome', 'Blink', 'Android', '10', 'mobile']);
eq('ua: Edge on Windows', pick(sample('Edge on Windows'), ['browser', 'engine', 'os', 'platform']), ['Microsoft Edge', 'Blink', 'Windows', 'desktop']);
eq('ua: Safari on iPhone', pick(sample('Safari on iPhone'), ['browser', 'browserVersion', 'engine', 'os', 'osVersion', 'platform', 'vendor', 'model']), ['Safari', '18.1', 'WebKit', 'iOS', '18.1', 'mobile', 'Apple', 'iPhone']);
eq('ua: Safari on iPad', pick(sample('Safari on iPad'), ['browser', 'os', 'platform', 'model']), ['Safari', 'iOS', 'tablet', 'iPad']);
eq('ua: Safari on a Mac', pick(sample('Safari on a Mac'), ['browser', 'engine', 'os', 'osVersion', 'platform']), ['Safari', 'WebKit', 'macOS', '10.15.7 (Catalina)', 'desktop']);
eq('ua: Firefox on Linux', pick(sample('Firefox on Linux'), ['browser', 'browserVersion', 'engine', 'os', 'platform']), ['Firefox', '133.0', 'Gecko', 'Linux', 'desktop']);
eq('ua: Firefox on Windows', pick(sample('Firefox on Windows'), ['browser', 'engine', 'os', 'platform']), ['Firefox', 'Gecko', 'Windows', 'desktop']);
eq('ua: Googlebot', pick(sample('Googlebot'), ['browser', 'browserVersion', 'os', 'platform', 'vendor']), ['Googlebot', '2.1', '', 'bot', 'Google']);
eq('ua: Googlebot smartphone', pick(sample('Googlebot smartphone'), ['browser', 'os', 'osVersion', 'platform']), ['Googlebot', 'Android', '6.0.1 (Marshmallow)', 'bot']);
eq('ua: empty input', [U.parseUserAgent(''), U.parseUserAgent('   ')], [null, null]);
eq('ua: unknown string is parsed but not recognised', U.recognised(U.parseUserAgent('hello')), false);

console.log(
  bad
    ? `${bad} of ${total} checks failed`
    : `lookup OK: ${total} checks; ${emojis.length} emoji, ${HTTP_HEADERS.length} headers, ${countries.length} countries, ${currencies.length} currencies, ${K.COMMON_KEYS.length} keys, ${U.UA_SAMPLES.length} user agents`
);
process.exit(bad ? 1 : 0);
