import { CITIES } from '../data/cities';
import { compile } from './expression';
import { NATIVE, amount, cityName, inEnglish } from './native';
import { tidy } from './numberInput';
import { form } from './text';

/**
 * Answers a question straight from the search box: sums, percentages, units,
 * number bases, dates, time zones, colours and a few small jobs. No network and
 * no page load. Returns null whenever it is not sure, so the list of tools
 * speaks for itself. Cases in scripts/check-search.mjs.
 */
export interface Answer {
  /** What was understood: "5 miles in kilometres". */
  label: string;
  value: string;
  /** What Copy takes, when it differs from `value`. */
  copy?: string;
  more?: [label: string, value: string][];
  /** CSS colour to show beside the value. */
  swatch?: string;
  /** Slug of the tool that does this in full. */
  tool?: string;
  /** A new answer each time it is asked. */
  again?: boolean;
}

const nf = new Intl.NumberFormat('en-GB', { maximumSignificantDigits: 10 });
const show = (n: number) => (n !== 0 && (Math.abs(n) < 1e-6 || Math.abs(n) >= 1e15) ? n.toExponential(6).replace(/\.?0+e/, 'e').replace('+', '') : nf.format(tidy(Number(n.toPrecision(12)))));
const plain = (n: number) => String(tidy(Number(n.toPrecision(12))));
const num = (s: string) => Number(s.replace(/,/g, '').replace(/[−–]/, '-'));
const N = '([-−]?\\d[\\d,]*(?:\\.\\d+)?|[-−]?\\.\\d+)';
const re = (s: string) => new RegExp(`^${s.replace(/N/g, N).replace(/ /g, '\\s+')}$`, 'i');

/* ---- Units ---------------------------------------------------------------------- */

interface Unit { kind: string; factor: number; one: string; many: string; tool: string; other: string }
const UNITS = new Map<string, Unit>();
/** `aliases factor [other]`: the first alias is the singular, the second the plural; `other` is what a bare amount is turned into. */
const kind = (tool: string, table: [names: string, factor: number, other: string][]) => {
  for (const [names, factor, other] of table) {
    const all = names.split('|');
    for (const a of all) UNITS.set(a.toLowerCase(), { kind: tool, factor, one: all[0], many: all[1], tool, other });
  }
};
kind('length-converter', [['millimetre|millimetres|millimeter|millimeters|mm', 0.001, 'inch'], ['centimetre|centimetres|centimeter|centimeters|cm|cms', 0.01, 'inch'], ['metre|metres|meter|meters|m|mtr', 1, 'foot'], ['kilometre|kilometres|kilometer|kilometers|km|kms', 1000, 'mile'], ['inch|inches|in|"', 0.0254, 'centimetre'], ['foot|feet|ft|\'', 0.3048, 'metre'], ['yard|yards|yd|yds', 0.9144, 'metre'], ['mile|miles|mi', 1609.344, 'kilometre'], ['nautical mile|nautical miles|nmi', 1852, 'kilometre'], ['micrometre|micrometres|micron|microns|µm|um', 1e-6, 'millimetre'], ['nanometre|nanometres|nm', 1e-9, 'micrometre'], ['light-year|light-years|light year|light years|ly', 9460730472580800, 'kilometre']]);
kind('weight-converter', [['milligram|milligrams|mg', 1e-6, 'gram'], ['gram|grams|g|gm|gms|gramme|grammes', 0.001, 'ounce'], ['kilogram|kilograms|kg|kgs|kilo|kilos', 1, 'pound'], ['tonne|tonnes|metric ton|metric tons|t', 1000, 'pound'], ['pound|pounds|lb|lbs', 0.45359237, 'kilogram'], ['ounce|ounces|oz', 0.028349523125, 'gram'], ['stone|stone|st|stones', 6.35029318, 'kilogram'], ['US ton|US tons|short ton|short tons|ton|tons', 907.18474, 'kilogram'], ['carat|carats|ct', 0.0002, 'gram']]);
kind('volume-converter', [['millilitre|millilitres|milliliter|milliliters|ml', 0.001, 'US fluid ounce'], ['centilitre|centilitres|centiliter|cl', 0.01, 'US fluid ounce'], ['litre|litres|liter|liters|l|ltr', 1, 'US gallon'], ['cubic metre|cubic metres|cubic meter|cubic meters|m3|m³', 1000, 'litre'], ['cubic foot|cubic feet|ft3|ft³|cu ft', 28.316846592, 'litre'], ['US gallon|US gallons|gallon|gallons|gal', 3.785411784, 'litre'], ['imperial gallon|imperial gallons|uk gallon|uk gallons', 4.54609, 'litre'], ['US quart|US quarts|quart|quarts|qt', 0.946352946, 'litre'], ['US pint|US pints|pint|pints|pt', 0.473176473, 'millilitre'], ['US fluid ounce|US fluid ounces|fluid ounce|fluid ounces|fl oz|floz', 0.0295735295625, 'millilitre'], ['US cup|US cups|cup|cups', 0.2365882365, 'millilitre'], ['US tablespoon|US tablespoons|tablespoon|tablespoons|tbsp', 0.01478676478125, 'millilitre'], ['US teaspoon|US teaspoons|teaspoon|teaspoons|tsp', 0.00492892159375, 'millilitre']]);
kind('area-converter', [['square metre|square metres|square meter|square meters|sqm|sq m|m2|m²', 1, 'square foot'], ['square foot|square feet|sqft|sq ft|ft2|ft²', 0.09290304, 'square metre'], ['square inch|square inches|sq in|in2|in²', 0.00064516, 'square centimetre'], ['square centimetre|square centimetres|sq cm|cm2|cm²', 0.0001, 'square inch'], ['square yard|square yards|sq yd|yd2|gaj', 0.83612736, 'square metre'], ['acre|acres|ac', 4046.8564224, 'hectare'], ['hectare|hectares|ha', 10000, 'acre'], ['square kilometre|square kilometres|sq km|km2|km²', 1e6, 'square mile'], ['square mile|square miles|sq mi|mi2', 2589988.110336, 'square kilometre']]);
kind('speed-converter', [['km/h|km/h|kmh|kph|kmph|kilometres per hour|kilometers per hour', 1 / 3.6, 'mph'], ['mph|mph|miles per hour|mi/h', 0.44704, 'km/h'], ['m/s|m/s|mps|metres per second|meters per second', 1, 'km/h'], ['knot|knots|kn|kt|kts', 1852 / 3600, 'km/h'], ['ft/s|ft/s|fps|feet per second', 0.3048, 'm/s']]);
kind('time-unit-converter', [['millisecond|milliseconds|ms', 0.001, 'second'], ['second|seconds|sec|secs|s', 1, 'minute'], ['minute|minutes|min|mins', 60, 'hour'], ['hour|hours|hr|hrs|h', 3600, 'minute'], ['day|days', 86400, 'hour'], ['week|weeks|wk|wks', 604800, 'day'], ['fortnight|fortnights', 1209600, 'day'], ['year|years|yr|yrs', 31557600, 'day'], ['decade|decades', 315576000, 'year'], ['century|centuries', 3155760000, 'year']]);
kind('bits-to-bytes', [['bit|bits', 1 / 8, 'byte'], ['byte|bytes|b', 1, 'KB'], ['KB|KB|kilobyte|kilobytes', 1e3, 'MB'], ['MB|MB|megabyte|megabytes', 1e6, 'GB'], ['GB|GB|gigabyte|gigabytes', 1e9, 'GiB'], ['TB|TB|terabyte|terabytes', 1e12, 'GB'], ['PB|PB|petabyte|petabytes', 1e15, 'TB'], ['KiB|KiB|kibibyte|kibibytes', 1024, 'KB'], ['MiB|MiB|mebibyte|mebibytes', 1048576, 'MB'], ['GiB|GiB|gibibyte|gibibytes', 1073741824, 'GB'], ['TiB|TiB|tebibyte|tebibytes', 1099511627776, 'TB'], ['megabit|megabits|mbit', 125000, 'MB'], ['gigabit|gigabits|gbit', 125000000, 'MB']]);
kind('pressure-converter', [['pascal|pascals|pa', 1, 'hPa'], ['hPa|hPa|hectopascal|mbar|millibar|millibars', 100, 'psi'], ['kPa|kPa|kilopascal|kilopascals', 1000, 'psi'], ['bar|bar|bars', 1e5, 'psi'], ['psi|psi', 6894.757293168, 'bar'], ['atmosphere|atmospheres|atm', 101325, 'bar'], ['mmHg|mmHg|torr', 133.322387415, 'kPa']]);
kind('energy-converter', [['joule|joules|j', 1, 'calorie'], ['kilojoule|kilojoules|kj', 1000, 'kilocalorie'], ['calorie|calories|cal|cals', 4.184, 'joule'], ['kilocalorie|kilocalories|kcal|kcals', 4184, 'kilojoule'], ['kWh|kWh|kilowatt hour|kilowatt hours|kilowatt-hour|kilowatt-hours', 3.6e6, 'megajoule'], ['megajoule|megajoules|mj', 1e6, 'kWh'], ['BTU|BTU|btus', 1055.05585262, 'kilojoule']]);
kind('power-converter', [['watt|watts|w', 1, 'horsepower'], ['kilowatt|kilowatts|kw', 1000, 'horsepower'], ['megawatt|megawatts', 1e6, 'kilowatt'], ['horsepower|horsepower|hp|bhp', 745.69987158227, 'kilowatt'], ['metric horsepower|metric horsepower|ps', 735.49875, 'kilowatt']]);
kind('angle-converter', [['degree|degrees|deg|°', Math.PI / 180, 'radian'], ['radian|radians|rad', 1, 'degree']]);

const TEMP: Record<string, [name: string, toC: (v: number) => number, fromC: (v: number) => number, other: string]> = {
  c: ['°C', (v) => v, (c) => c, 'f'],
  f: ['°F', (v) => ((v - 32) * 5) / 9, (c) => (c * 9) / 5 + 32, 'c'],
  k: ['K', (v) => v - 273.15, (c) => c + 273.15, 'c'],
};
const temp = (s: string) => (/^(°|degrees? )?\s*(c|celsius|centigrade)$/i.test(s) ? 'c' : /^(°|degrees? )?\s*(f|fahrenheit)$/i.test(s) ? 'f' : /^(k|kelvin)$/i.test(s) ? 'k' : undefined);
const unitOf = (s: string) => UNITS.get(s.trim().toLowerCase().replace(/\s+/g, ' ').replace(/\.$/, ''));
const say = (n: number, u: Unit) => amount(n, show(n), u.one) ?? `${show(n)} ${Math.abs(n) === 1 ? u.one : u.many}`;
/** A number from the question, as the page writes numbers. */
const typed = (s: string) => (NATIVE ? show(num(s)) : s);

function convert(q: string): Answer | null {
  let m = /^how (?:many|much) (.+?) (?:is|are|are there|there are|make|makes|equals?)?\s*(?:in|to|is)?\s+(an?|one|[\d.,]+)\s+(.+?)s?$/i.exec(q);
  if (m && !unitOf(m[3])) m = /^how (?:many|much) (.+?) (?:is|are|are there|there are|make|makes|equals?)?\s*(?:in|to|is)?\s+(an?|one|[\d.,]+)\s+(.+)$/i.exec(q);
  const text = m ? [/^(an?|one)$/i.test(m[2]) ? 1 : m[2], m[3], 'to', m[1]].join(' ') : q.replace(/^convert\s+/i, '');
  // 5'11", 5 ft 11 in, 5 foot 11
  const fi = /^(\d+)\s*(?:'|′|’|ft|feet|foot)\s*(\d+(?:\.\d+)?)\s*(?:"|″|”|''|in|inch|inches)?(?:\s+(?:in|to|into|as)\s+(.+))?$/i.exec(text);
  if (fi) {
    const metres = Number(fi[1]) * 0.3048 + Number(fi[2]) * 0.0254;
    const to = fi[3] ? unitOf(fi[3]) : unitOf('cm');
    if (!to || to.kind !== 'length-converter') return null;
    return { label: `${fi[1]} ft ${fi[2]} in`, value: say(metres / to.factor, to), copy: plain(metres / to.factor), tool: 'height-converter' };
  }
  const p = new RegExp(`^${N}\\s*(.+?)(?:\\s+(?:in|to|into|as|=)\\s+(.+)|\\s*(?:->|→|=)\\s*(.+))?$`, 'i').exec(text);
  if (!p) return null;
  const v = num(p[1]);
  const [from, to] = [p[2], p[3] ?? p[4]];
  const t = temp(from);
  if (t && (to ? temp(to) : /°|deg|cels|fahr|^[fc]$/i.test(from))) {
    const o = to ? temp(to)! : TEMP[t][3];
    const c = TEMP[t][1](v);
    if (c < -273.15 - 1e-9) return null;
    const r = TEMP[o][2](c);
    return { label: `${show(v)} ${TEMP[t][0]}`, value: `${show(Number(r.toFixed(4)))} ${TEMP[o][0]}`, copy: plain(Number(r.toFixed(4))), tool: 'temperature-converter' };
  }
  const a = unitOf(from);
  if (!a) return null;
  const goal = to ? to.split(/\s*(?:,|and|&)\s*/i) : [a.other];
  // "180 cm in feet and inches"
  if (a.kind === 'length-converter' && to && /^(feet|ft|foot)\s*(and|&|,)?\s*(inches|in|inch)$/i.test(to)) {
    const inches = (v * a.factor) / 0.0254;
    const f = Math.floor(inches / 12);
    return { label: say(v, a), value: `${f} ft ${show(Number((inches - f * 12).toFixed(2)))} in`, tool: 'feet-inches-calculator' };
  }
  const b = unitOf(goal[0]);
  if (!b || b.kind !== a.kind) return null;
  const r = (v * a.factor) / b.factor;
  if (!Number.isFinite(r)) return null;
  const more: Answer['more'] = [];
  if (!to && a.kind === 'length-converter' && a.one === 'centimetre' && v >= 100 && v <= 250) more.push(['As a height', `${Math.floor(v / 30.48)} ft ${show(Number(((v / 2.54) % 12).toFixed(1)))} in`]);
  return { label: say(v, a), value: say(r, b), copy: plain(r), more, tool: a.tool };
}

/* ---- Sums and percentages ------------------------------------------------------------ */

function percentage(q: string): Answer | null {
  const s = q.replace(/percent(age)?|per cent/gi, '%').replace(/(\d)\s*%/g, '$1%').replace(/[$€£₹¥]/g, '');
  const T = 'percentage-calculator';
  let m;
  const put = (label: string, r: number, suffix = '', more?: Answer['more'], tool = T): Answer | null => (Number.isFinite(r) ? { label, value: show(r) + suffix, copy: plain(r), more, tool } : null);
  if ((m = re('N% of N').exec(s))) return put(`${typed(m[1])}% of ${typed(m[2])}`, (num(m[1]) * num(m[2])) / 100);
  if ((m = re('N% (?:off|discount on|discount off|less than) N').exec(s)) || (m = re('N% (?:off) (?:of )?N').exec(s))) return put(`${typed(m[1])}% off ${typed(m[2])}`, num(m[2]) * (1 - num(m[1]) / 100), '', [['You save', show((num(m[1]) * num(m[2])) / 100)]], 'discount-calculator');
  if ((m = re('N (?:with|minus|less|at) N% (?:off|discount)').exec(s))) return put(`${typed(m[2])}% off ${typed(m[1])}`, num(m[1]) * (1 - num(m[2]) / 100), '', [['You save', show((num(m[1]) * num(m[2])) / 100)]], 'discount-calculator');
  if ((m = re('N% (?:tip|gratuity) (?:on|for|of) N').exec(s))) return put(`${typed(m[1])}% tip on ${typed(m[2])}`, (num(m[1]) * num(m[2])) / 100, '', [['Total', show(num(m[2]) * (1 + num(m[1]) / 100))]], 'tip-calculator');
  if ((m = /^(.+?)\s*([+-]|plus|minus)\s*(\d[\d,.]*)%(?: (?:tax|vat|gst))?$/i.exec(s)) && /^[-−]?[\d,.]+$/.test(m[1])) { const up = /\+|plus/i.test(m[2]); return put(`${typed(m[1])} ${up ? '+' : '−'} ${typed(m[3])}%`, num(m[1]) * (1 + ((up ? 1 : -1) * num(m[3])) / 100), '', [['The change', show((num(m[1]) * num(m[3])) / 100)]]); }
  if ((m = re('N (?:is|as|as an?) (?:what )?(?:a )?% of N').exec(s)) || (m = re('N of N (?:in|as|as a) %').exec(s)) || (m = re('N (?:out of|of) N').exec(s))) return put(`${typed(m[1])} as a share of ${typed(m[2])}`, (num(m[1]) / num(m[2])) * 100, '%');
  if ((m = re('(?:what )?% (?:of) N is N').exec(s))) return put(`${typed(m[2])} as a share of ${typed(m[1])}`, (num(m[2]) / num(m[1])) * 100, '%');
  if ((m = re('(?:% )?(?:change|increase|decrease|difference|growth) (?:from )?N (?:to|and) N').exec(s)) || (m = re('N to N (?:in )?%(?: change| increase| decrease)?').exec(s)) || (m = re('(?:%) (?:change|increase|decrease|difference) (?:from |between )?N (?:to|and) N').exec(s))) return put(`Change from ${typed(m[1])} to ${typed(m[2])}`, ((num(m[2]) - num(m[1])) / Math.abs(num(m[1]))) * 100, '%');
  return null;
}

function sum(q: string): Answer | null {
  const s = q
    .replace(/(\d),(?=\d{3}(\D|$))/g, '$1')
    .replace(/[$€£₹¥]/g, '')
    .replace(/(\d|\))\s*x\s*(?=[\d(])/gi, '$1*')
    .replace(/\bplus\b/gi, '+').replace(/\bminus\b/gi, '-').replace(/\b(times|multiplied by)\b/gi, '*').replace(/\b(divided by|over)\b/gi, '/')
    .replace(/\bto the power( of)?\b/gi, '^').replace(/\bsquared\b/gi, '^2').replace(/\bcubed\b/gi, '^3')
    .replace(/\b(?:the )?square root( of)?\s*(\d+(?:\.\d+)?)/gi, 'sqrt($2)').replace(/\b(?:the )?cube root( of)?\s*(\d+(?:\.\d+)?)/gi, 'cbrt($2)')
    .replace(/\b(sqrt|cbrt|sin|cos|tan|log|ln)\s+(\d+(?:\.\d+)?)/gi, '$1($2)')
    .replace(/\bfactorial( of)?\s*(\d+)/gi, '$2!').replace(/(\d+)\s*factorial\b/gi, '$1!')
    .trim();
  // Dates, versions, phone numbers and addresses are not sums.
  if (!/\d/.test(s) || !/[-+*/^!%×÷√²³]|\b[a-z]+\d*\(/i.test(s.replace(/^[-+]/, '')) || /^\d{4}-\d{1,2}(-\d{1,2})?$|^\d{1,2}[/-]\d{1,2}[/-]\d{2,4}$|^[\d.]+\/\d+$/.test(s) && !/^\d+(\.\d+)?\/\d+$/.test(s) || /^\+?\d[\d -]{8,}$/.test(s) && /-.*-/.test(s) || /[?;:=<>{}[\]"'\\@#&|_~]/.test(s) || s.length > 200) return null;
  try {
    const r = compile(s.toLowerCase())({});
    if (!Number.isFinite(r)) return null;
    return { label: s.replace(/\*/g, ' × ').replace(/\//g, ' ÷ ').replace(/\+/g, ' + ').replace(/\s+/g, ' '), value: show(r), copy: plain(r), tool: 'scientific-calculator' };
  } catch {
    return null;
  }
}

/* ---- Numbers in other shapes ---------------------------------------------------------- */

const BASE: Record<string, number> = { hex: 16, hexadecimal: 16, binary: 2, bin: 2, octal: 8, oct: 8, decimal: 10, dec: 10 };
const ROMAN: [string, number][] = [['M', 1000], ['CM', 900], ['D', 500], ['CD', 400], ['C', 100], ['XC', 90], ['L', 50], ['XL', 40], ['X', 10], ['IX', 9], ['V', 5], ['IV', 4], ['I', 1]];
const toRoman = (n: number) => ROMAN.reduce(([out, left], [s, v]) => [out + s.repeat(Math.floor(left / v)), left % v] as [string, number], ['', n] as [string, number])[0];

function shapes(q: string): Answer | null {
  let m = /^(0x|0b|0o)?([0-9a-f]+)\s*(hex|hexadecimal|binary|bin|octal|decimal)?\s+(?:in|to|as|into)\s+(hex|hexadecimal|binary|bin|octal|oct|decimal|dec)$/i.exec(q);
  if (m) {
    const base = m[1] ? { '0x': 16, '0b': 2, '0o': 8 }[m[1].toLowerCase()]! : m[3] ? BASE[m[3].toLowerCase()] : /[a-f]/i.test(m[2]) ? 16 : BASE[m[4].toLowerCase()] === 10 && /^[01]{4,}$/.test(m[2]) ? 2 : 10;
    const digits = m[2].toLowerCase();
    if (![...digits].every((d) => parseInt(d, 36) < base) || digits.length > 200) return null;
    const v = [...digits].reduce((a, d) => a * BigInt(base) + BigInt(parseInt(d, 36)), 0n);
    const to = BASE[m[4].toLowerCase()];
    return { label: `${m[2]} (base ${base}) in base ${to}`, value: v.toString(to).toUpperCase(), tool: 'number-base-converter' };
  }
  m = /^(\d{1,4})\s+(?:in|to|as|into)\s+roman(?: numerals?)?$/i.exec(q) ?? /^roman (?:numerals? )?(?:for |of )?(\d{1,4})$/i.exec(q);
  if (m && Number(m[1]) > 0 && Number(m[1]) < 4000) return { label: `${m[1]} in Roman numerals`, value: toRoman(Number(m[1])), tool: 'roman-numeral-converter' };
  m = /^([MDCLXVI]+)\s+(?:in|to|as|into)\s+(?:numbers?|decimal|arabic|digits)$/i.exec(q) ?? /^([MDCLXVI]{2,})$/.exec(q);
  if (m) {
    const s = m[1].toUpperCase();
    let [n, at] = [0, 0];
    for (const [r, v] of ROMAN) while (s.startsWith(r, at)) { n += v; at += r.length; }
    if (n && toRoman(n) === s) return { label: `${s} in numbers`, value: show(n), copy: String(n), tool: 'roman-numeral-converter' };
  }
  m = /^(?:unix |epoch |timestamp )?(\d{10}|\d{13})(?: to date)?$/i.exec(q);
  if (m) {
    const d = new Date(Number(m[1]) * (m[1].length === 10 ? 1000 : 1));
    return { label: `Unix time ${m[1]}`, value: d.toLocaleString('en-GB', { dateStyle: 'full', timeStyle: 'medium' }), more: [['UTC', d.toISOString()]], copy: d.toISOString(), tool: 'unix-timestamp-converter' };
  }
  return null;
}

/* ---- Dates ------------------------------------------------------------------------------ */

const MONTHS = 'january february march april may june july august september october november december'.split(' ');
const DAYS = 'sunday monday tuesday wednesday thursday friday saturday'.split(' ');
const DAY = 86400000;
const longDate = (d: Date) => d.toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' }).replace(/,/g, '');
const at = (y: number, mo: number, d: number) => { const t = new Date(Date.UTC(y, mo, d)); if (y < 100) t.setUTCFullYear(y); return t.getUTCMonth() === mo && t.getUTCDate() === d ? t : null; };
/** Whole days are kept as midnight UTC, so no clock change gets in between. */
function day(source: string, today: Date, look: 1 | -1 | 0 = 0): Date | null {
  const s = source.toLowerCase().trim().replace(/(\d)(st|nd|rd|th)\b/g, '$1').replace(/\bthe\b|\bof\b|,/g, ' ').replace(/\s+/g, ' ').trim();
  const y = today.getUTCFullYear();
  const near = (mo: number, d: number) => { const t = at(y, mo, d); if (!t) return at(y + (look < 0 ? -4 : 4) - (y % 4), mo, d); return look > 0 && t < today ? at(y + 1, mo, d) : look < 0 && t > today ? at(y - 1, mo, d) : t; };
  if (s === 'today' || s === 'now') return today;
  if (s === 'tomorrow') return new Date(+today + DAY);
  if (s === 'yesterday') return new Date(+today - DAY);
  if (/^(christmas|xmas)( day)?$/.test(s)) return near(11, 25);
  if (/^christmas eve$/.test(s)) return near(11, 24);
  if (/^new year'?s?( day)?$/.test(s)) return look < 0 ? at(y, 0, 1) : at(y + 1, 0, 1);
  if (/^new year'?s? eve$/.test(s)) return near(11, 31);
  if (/^hallowe'?en$/.test(s)) return near(9, 31);
  if (/^valentine'?s?( day)?$/.test(s)) return near(1, 14);
  let m;
  if ((m = /^(?:(next|this|last) )?([a-z]+)$/.exec(s))) {
    const w = DAYS.findIndex((d) => d === m![2] || d.slice(0, 3) === m![2]);
    if (w >= 0) { const ahead = (w - today.getUTCDay() + 7) % 7 || 7; return new Date(+today + (m[1] === 'last' || look < 0 ? ahead - 7 - (ahead === 7 && m[1] === 'last' ? 7 : 0) : ahead) * DAY); }
  }
  const month = (w: string) => (w.length > 2 ? MONTHS.findIndex((x) => x.startsWith(w)) : -1);
  if ((m = /^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})$/.exec(s))) return at(+m[1], +m[2] - 1, +m[3]);
  if ((m = /^(\d{1,2})[-/.](\d{1,2})[-/.](\d{4})$/.exec(s))) return +m[2] > 12 ? at(+m[3], +m[1] - 1, +m[2]) : at(+m[3], +m[2] - 1, +m[1]);
  if ((m = /^(\d{1,2}) ([a-z]+)(?: (\d{4}))?$/.exec(s)) && month(m[2]) >= 0) return m[3] ? at(+m[3], month(m[2]), +m[1]) : near(month(m[2]), +m[1]);
  if ((m = /^([a-z]+) (\d{1,2})(?: (\d{4}))?$/.exec(s)) && month(m[1]) >= 0) return m[3] ? at(+m[3], month(m[1]), +m[2]) : near(month(m[1]), +m[2]);
  return null;
}
const plus = (d: Date, n: number, unit = '') => {
  const u = unit.toLowerCase();
  if (/^day/.test(u)) return new Date(+d + n * DAY);
  if (/^week/.test(u)) return new Date(+d + n * 7 * DAY);
  const months = /^year/.test(u) ? n * 12 : n;
  const t = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + months, 1));
  const last = new Date(Date.UTC(t.getUTCFullYear(), t.getUTCMonth() + 1, 0)).getUTCDate();
  t.setUTCDate(Math.min(d.getUTCDate(), last));
  return t;
};
const count = (n: number, w: string) => `${show(n)} ${form(n, w)}`;

function dates(q: string, now: Date): Answer | null {
  const today = new Date(Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()));
  const span = (n: number): Answer['more'] => (Math.abs(n) < 7 ? [] : [['In weeks', `${count(Math.floor(Math.abs(n) / 7), 'week')}${Math.abs(n) % 7 ? ` and ${count(Math.abs(n) % 7, 'day')}` : ''}`]]);
  let m;
  if ((m = /^(?:how (?:many days|long|far)|days?|countdown|time)(?: is it| are there| left| is)?\s*(?:until|till|til|to|before|is)\s+(.+)$/i.exec(q))) {
    const d = day(m[1], today, 1);
    if (!d) return null;
    const n = Math.round((+d - +today) / DAY);
    return { label: `${n < 0 ? 'Since' : 'Until'} ${longDate(d)}`, value: n === 0 ? 'Today' : `${count(Math.abs(n), 'day')}${n < 0 ? ' ago' : ''}`, copy: String(Math.abs(n)), more: span(n), tool: 'days-between-dates' };
  }
  if ((m = /^(?:how (?:many days|long)|days?)(?: is it| has it been| ago)?\s*(?:since|after|from)\s+(.+)$/i.exec(q)) && !/ (to|until|till|and) /i.test(m[1])) {
    const d = day(m[1], today, -1);
    if (!d) return null;
    const n = Math.round((+today - +d) / DAY);
    return { label: `Since ${longDate(d)}`, value: n < 0 ? `${count(-n, 'day')} to go` : count(n, 'day'), copy: String(Math.abs(n)), more: span(n), tool: 'days-between-dates' };
  }
  if ((m = /^(?:how many )?days? (?:are there )?(?:between|from)\s+(.+?)\s+(?:and|to|until|till)\s+(.+)$/i.exec(q))) {
    const [a, b] = [day(m[1], today), day(m[2], today)];
    if (!a || !b) return null;
    const n = Math.round((+b - +a) / DAY);
    return { label: `${longDate(a)} to ${longDate(b)}`, value: count(Math.abs(n), 'day'), copy: String(Math.abs(n)), more: span(n), tool: 'days-between-dates' };
  }
  if ((m = /^(?:what(?:'s| is)? (?:the )?date )?(?:is |will be )?(?:in )?(\d{1,5}|an?|one) (days?|weeks?|months?|years?)\s*(from now|from today|ago|before today|later|after (.+)|from (.+)|before (.+))$/i.exec(q)) || (m = /^(?:what(?:'s| is)? (?:the )?date )(?:is |will be )?in (\d{1,5}|an?|one) (days?|weeks?|months?|years?)$/i.exec(q))) {
    const base = m[4] ?? m[5] ?? m[6] ? day((m[4] ?? m[5] ?? m[6])!, today) : today;
    if (!base) return null;
    const n = /^\d/.test(m[1]) ? Number(m[1]) : 1;
    const d = plus(base, /ago|before/i.test(m[3] ?? '') ? -n : n, m[2]);
    return Number.isNaN(+d) ? null : { label: q.replace(/^what.*?date\s+/i, ''), value: longDate(d), copy: d.toISOString().slice(0, 10), tool: 'date-calculator' };
  }
  if ((m = /^(.+?)\s*([+-]|plus|minus)\s*(\d{1,5}) (days?|weeks?|months?|years?)$/i.exec(q))) {
    const base = day(m[1], today);
    if (!base) return null;
    const d = plus(base, /-|minus/i.test(m[2]) ? -Number(m[3]) : Number(m[3]), m[4]);
    return { label: q, value: longDate(d), copy: d.toISOString().slice(0, 10), tool: 'date-calculator' };
  }
  if ((m = /^(?:what|which) (?:week)?day (?:of the week )?(?:is|was|will be|falls? on|does) (?:it (?:on )?)?(.+?)(?: fall on)?$/i.exec(q)) || (m = /^day of (?:the )?week (?:for |of |on )?(.+)$/i.exec(q))) {
    const d = day(m[1], today);
    return d && { label: d.toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' }), value: d.toLocaleDateString('en-GB', { weekday: 'long', timeZone: 'UTC' }), tool: 'day-of-week-calculator' };
  }
  if ((m = /^(?:how old (?:am i|is (?:he|she|someone|a person)|are they) (?:if )?(?:i was |born |they were )?|age (?:of someone |if )?|i was |if )?(?:born|birthday|dob|date of birth)(?: on| in|:)?\s+(.+)$/i.exec(q))) {
    const d = day(m[1], today, -1);
    if (!d || d > today) return null;
    let months = (today.getUTCFullYear() - d.getUTCFullYear()) * 12 + today.getUTCMonth() - d.getUTCMonth();
    if (+plus(d, months) > +today) months--;
    const rest = Math.round((+today - +plus(d, months)) / DAY);
    return { label: `Born ${longDate(d)}`, value: `${count(Math.floor(months / 12), 'year')} old`, copy: String(Math.floor(months / 12)), more: [['Exactly', `${count(Math.floor(months / 12), 'year')}, ${count(months % 12, 'month')}, ${count(rest, 'day')}`], ['Days lived', show(Math.round((+today - +d) / DAY))]], tool: 'age-calculator' };
  }
  if (/^(what('s| is) )?(the |today'?s )?(date|day)( today| is it( today)?)?$/i.test(q) && / /.test(q) || /^today$/i.test(q)) return { label: 'Today', value: longDate(today), copy: today.toISOString().slice(0, 10), tool: 'calendar-generator' };
  return null;
}

/* ---- Time zones ------------------------------------------------------------------------- */

const SHORT: Record<string, string> = { utc: 'UTC', gmt: 'UTC', est: 'America/New_York', edt: 'America/New_York', et: 'America/New_York', cst: 'America/Chicago', ct: 'America/Chicago', mst: 'America/Denver', pst: 'America/Los_Angeles', pdt: 'America/Los_Angeles', pt: 'America/Los_Angeles', ist: 'Asia/Kolkata', cet: 'Europe/Paris', cest: 'Europe/Paris', bst: 'Europe/London', jst: 'Asia/Tokyo', aest: 'Australia/Sydney', india: 'Asia/Kolkata', uk: 'Europe/London', england: 'Europe/London', japan: 'Asia/Tokyo', china: 'Asia/Shanghai', germany: 'Europe/Berlin', france: 'Europe/Paris', spain: 'Europe/Madrid', italy: 'Europe/Rome', california: 'America/Los_Angeles', texas: 'America/Chicago', florida: 'America/New_York', dubai: 'Asia/Dubai', uae: 'Asia/Dubai', singapore: 'Asia/Singapore', nyc: 'America/New_York', la: 'America/Los_Angeles', sf: 'America/Los_Angeles', pakistan: 'Asia/Karachi', korea: 'Asia/Seoul', nepal: 'Asia/Kathmandu', kolkata: 'Asia/Kolkata', calcutta: 'Asia/Kolkata', kathmandu: 'Asia/Kathmandu', saigon: 'Asia/Ho_Chi_Minh' };
let zones: Map<string, string> | undefined;
function zone(name: string): string | undefined {
  if (!zones) {
    zones = new Map();
    const own = (Intl as unknown as { supportedValuesOf?: (k: string) => string[] }).supportedValuesOf?.('timeZone') ?? [];
    for (const z of own) zones.set(z.split('/').pop()!.replace(/_/g, ' ').toLowerCase(), z);
    for (const [z, list] of Object.entries(CITIES)) for (const c of list.split(' ')) zones.set(c.replace(/_/g, ' ').toLowerCase(), z);
    for (const [k, z] of Object.entries(SHORT)) zones.set(k, z);
  }
  return zones.get(name.toLowerCase().replace(/ (time|city)$/, '').trim());
}
const clock = (d: Date, z: string) => d.toLocaleString('en-GB', { timeZone: z, weekday: 'long', hour: '2-digit', minute: '2-digit' }).replace(/ at |, /, ' ');
/** Minutes this zone is ahead of UTC at that moment. */
const ahead = (z: string, d: Date) => { const p = Object.fromEntries(new Intl.DateTimeFormat('en-GB', { timeZone: z, hourCycle: 'h23', year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric' }).formatToParts(d).map((x) => [x.type, Number(x.value)])); return Math.round((Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute) - Math.floor(+d / 60000) * 60000) / 60000); };
const title = (s: string) => cityName(s) ?? (s.length < 5 && SHORT[s.toLowerCase()] ? s.toUpperCase() : s.replace(/\b[a-z]/g, (c) => c.toUpperCase()));

function clocks(q: string, now: Date): Answer | null {
  let m = /^(?:what(?:'s| is)? (?:the )?)?(?:current )?time(?: is it)?(?: now)?(?: right now)? in (.+?)(?: now| right now)?$/i.exec(q) ?? /^(.+) time(?: now)?$/i.exec(q);
  const local = Intl.DateTimeFormat().resolvedOptions().timeZone;
  if (m) {
    const z = zone(m[1]);
    if (!z) return null;
    const gap = ahead(z, now) - ahead(local, now);
    const h = `${Math.floor(Math.abs(gap) / 60)} h${gap % 60 ? ` ${Math.abs(gap) % 60} min` : ''}`;
    return { label: `Now in ${title(m[1])}`, value: clock(now, z), more: [['Compared with you', gap === 0 ? 'The same time' : `${h} ${gap > 0 ? 'ahead' : 'behind'}`]], tool: 'world-clock' };
  }
  m = /^(\d{1,2})(?:[:.](\d{2}))?\s*(am|pm)?\s+(?:in )?(.+?)(?: time)?\s+(?:in|to|into)\s+(.+?)(?: time)?$/i.exec(q);
  if (m && (m[2] || m[3])) {
    const [a, b] = [zone(m[4]), zone(m[5])];
    let h = Number(m[1]);
    const min = Number(m[2] ?? 0);
    if (m[3]) { if (h < 1 || h > 12) return null; h = (h % 12) + (/p/i.test(m[3]) ? 12 : 0); }
    if (!a || !b || h > 23 || min > 59) return null;
    const p = Object.fromEntries(new Intl.DateTimeFormat('en-GB', { timeZone: a, year: 'numeric', month: 'numeric', day: 'numeric' }).formatToParts(now).map((x) => [x.type, Number(x.value)]));
    const wall = Date.UTC(p.year, p.month - 1, p.day, h, min);
    let t = new Date(wall - ahead(a, new Date(wall)) * 60000);
    t = new Date(wall - ahead(a, t) * 60000);
    return { label: `${clock(t, a)} in ${title(m[4])}`, value: `${clock(t, b)} in ${title(m[5])}`, tool: 'timezone-converter' };
  }
  return null;
}

/* ---- Colours, chance and small text jobs ---------------------------------------------------- */

function colour(q: string): Answer | null {
  let rgb: number[] | undefined;
  let m = /^#?([0-9a-f]{6})$/i.exec(q) ?? /^#([0-9a-f]{3})$/i.exec(q);
  if (m && (q[0] === '#' || /[a-f]/i.test(m[1]) && /\d/.test(m[1]))) { const h = m[1].length === 3 ? [...m[1]].map((c) => c + c).join('') : m[1]; rgb = [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16)); }
  m = /^rgba?\(?\s*(\d{1,3})[\s,]+(\d{1,3})[\s,]+(\d{1,3})\s*\)?$/i.exec(q);
  if (m) rgb = m.slice(1, 4).map(Number);
  if (!rgb || rgb.some((v) => v > 255)) return null;
  const [r, g, b] = rgb.map((v) => v / 255);
  const [hi, lo] = [Math.max(r, g, b), Math.min(r, g, b)];
  const l = (hi + lo) / 2;
  const d = hi - lo;
  const s = d ? d / (1 - Math.abs(2 * l - 1)) : 0;
  const h = d ? (hi === r ? ((g - b) / d + 6) % 6 : hi === g ? (b - r) / d + 2 : (r - g) / d + 4) * 60 : 0;
  const hex = `#${rgb.map((v) => v.toString(16).padStart(2, '0')).join('')}`;
  return { label: 'Colour', value: hex, swatch: hex, more: [['RGB', `rgb(${rgb.join(', ')})`], ['HSL', `hsl(${Math.round(h)}, ${Math.round(s * 100)}%, ${Math.round(l * 100)}%)`]], tool: 'color-converter' };
}

/** 0 to n - 1, evenly. */
const below = (n: number) => { const limit = Math.floor(2 ** 32 / n) * n; const a = new Uint32Array(1); do crypto.getRandomValues(a); while (a[0] >= limit); return a[0] % n; };

function chance(q: string): Answer | null {
  if (/^(flip|toss)( a)? coin|^heads or tails$/i.test(q)) return { label: 'Coin flip', value: below(2) ? 'Heads' : 'Tails', again: true, tool: 'coin-flipper' };
  let m = /^(?:roll )?(?:a )?(\d{0,2})d(\d{1,4})$/i.exec(q) ?? /^(?:roll|throw)( a| the| two| 2)? (?:dice|die)$/i.exec(q);
  if (m) {
    const [n, s] = m[2] ? [Number(m[1] || 1), Number(m[2])] : [/two|2/.test(m[1] ?? '') ? 2 : 1, 6];
    if (n < 1 || s < 2) return null;
    const rolls = Array.from({ length: n }, () => below(s) + 1);
    return { label: `${n} × ${s}-sided dice`, value: String(rolls.reduce((a, b) => a + b, 0)), more: n > 1 ? [['Rolls', rolls.join(' + ')]] : [], again: true, tool: 'dice-roller' };
  }
  m = /^(?:pick |choose |generate |give me )?(?:a )?(?:random )?number (?:between|from) (\d{1,9}) (?:and|to|-) (\d{1,9})$/i.exec(q) ?? /^random (?:number )?(\d{1,9})\s*(?:-|to)\s*(\d{1,9})$/i.exec(q);
  if (m && Number(m[2]) > Number(m[1])) return { label: `Random number, ${m[1]} to ${m[2]}`, value: String(Number(m[1]) + below(Number(m[2]) - Number(m[1]) + 1)), again: true, tool: 'random-number-generator' };
  if (/^(new |generate |random |make )*(a )?(uuid|guid)( v?4)?$/i.test(q)) { const b = crypto.getRandomValues(new Uint8Array(16)); b[6] = (b[6] & 15) | 64; b[8] = (b[8] & 63) | 128; const h = [...b].map((x) => x.toString(16).padStart(2, '0')).join(''); return { label: 'New UUID', value: `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`, again: true, tool: 'uuid-generator' }; }
  if (/^(new |generate |random |strong |secure |make |create |me )*(a )?(new |random |strong |secure )*password( generator)?$/i.test(q)) { const set = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789!@#$%*-_=+'; return { label: 'New password, 18 characters', value: Array.from({ length: 18 }, () => set[below(set.length)]).join(''), again: true, tool: 'password-generator' }; }
  return null;
}

const MORSE: Record<string, string> = Object.fromEntries('a.- b-... c-.-. d-.. e. f..-. g--. h.... i.. j.--- k-.- l.-.. m-- n-. o--- p.--. q--.- r.-. s... t- u..- v...- w.-- x-..- y-.-- z--.. 0----- 1.---- 2..--- 3...-- 4....- 5..... 6-.... 7--... 8---.. 9----.'.split(' ').map((x) => [x[0], x.slice(1)]));
function jobs(q: string): Answer | null {
  const m = /^(base64 encode|base64 decode|base64|decode base64|encode base64|uppercase|upper case|lowercase|lower case|reverse|url encode|url decode|morse|morse code|length of|count letters in|count characters in)[ :]+(.{1,2000})$/is.exec(q);
  if (!m) return null;
  const [job, t] = [m[1].toLowerCase(), m[2]];
  // "base64 decoder" and "reverse string" are names of tools, not jobs.
  if (/^(string|text|image|images|to image|encoder?|decoder?|tool|converter|translator|generator|online|audio|dns|file)\b/i.test(t)) return null;
  const chars = [...t];
  try {
    if (/base64/.test(job)) {
      if (/decode/.test(job)) return { label: 'Base64 decoded', value: new TextDecoder('utf-8', { fatal: true }).decode(Uint8Array.from(atob(t.trim().replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0))), tool: 'base64' };
      return { label: `“${t}” in Base64`, value: btoa(String.fromCharCode(...new TextEncoder().encode(t))), tool: 'base64' };
    }
    if (/upper/.test(job)) return { label: 'Upper case', value: t.toUpperCase(), tool: 'case-converter' };
    if (/lower/.test(job)) return { label: 'Lower case', value: t.toLowerCase(), tool: 'case-converter' };
    if (job === 'reverse') return { label: 'Reversed', value: chars.reverse().join(''), tool: 'reverse-string' };
    if (job === 'url encode') return { label: 'URL encoded', value: encodeURIComponent(t), tool: 'url-encoder' };
    if (job === 'url decode') return { label: 'URL decoded', value: decodeURIComponent(t), tool: 'url-encoder' };
    if (/morse/.test(job)) { const w = t.toLowerCase().split(/\s+/).map((x) => [...x].map((c) => MORSE[c])); return w.flat().every(Boolean) ? { label: 'Morse code', value: w.map((x) => x.join(' ')).join(' / '), tool: 'morse-code-translator' } : null; }
    return { label: 'Length', value: count(chars.length, 'character'), copy: String(chars.length), more: [['Words', String(t.trim().split(/\s+/).length)]], tool: 'word-counter' };
  } catch {
    return null;
  }
}

/** The converter for "cm to inches", where no amount has been typed yet. */
export function converterFor(q: string): string | undefined {
  const own = NATIVE && !/\d/.test(q) ? inEnglish(`1 ${q}`, [...UNITS.keys()]) : null;
  return [...(own?.split('\n').map((x) => x.replace(/^1 /, '')) ?? []), q].map(pair).find(Boolean);
}
function pair(q: string): string | undefined {
  const m = /^(?:convert )?(.+?)\s+(?:to|into|in|and|vs)\s+(.+?)(?: converter| conversion)?$/i.exec(q.trim());
  if (!m) return undefined;
  if (temp(m[1]) && temp(m[2])) return 'temperature-converter';
  const [a, b] = [unitOf(m[1]), unitOf(m[2])];
  return a && b && a.kind === b.kind ? a.tool : undefined;
}

/** What a pasted value is, so that the right tool comes first. */
export function recognise(q: string): { what: string; tool: string } | null {
  const s = q.trim();
  const is = (what: string, tool: string) => ({ what, tool });
  if (/^eyJ[\w-]+\.[\w-]+\.[\w-]*$/.test(s)) return is('a JWT', 'jwt-decoder');
  if (/^-----BEGIN CERTIFICATE/.test(s)) return is('a certificate', 'certificate-decoder');
  if (/^[[{][\s\S]*[\]}]$/.test(s) && s.length > 4) { try { JSON.parse(s); return is('JSON', 'json-formatter'); } catch { if (/^\{\s*"|^\[\s*[{["]/.test(s)) return is('JSON with a mistake in it', 'json-formatter'); } }
  if (/^curl\s+/i.test(s) && s.length > 12) return is('a curl command', 'curl-converter');
  if (/^(select|insert into|update|delete from|create table)\s[\s\S]+\s(from|values|set|where|\()/i.test(s)) return is('SQL', 'sql-formatter');
  if (/^data:image\//i.test(s)) return is('an image as Base64', 'base64-to-image');
  if (/^https?:\/\/\S+$/i.test(s)) return is('a web address', 'url-parser');
  if (/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(s)) return is('a UUID', 'uuid-decoder');
  if (/^(\d{1,3}\.){3}\d{1,3}\/\d{1,2}$/.test(s)) return is('an IPv4 block', 'cidr-calculator');
  if (/^(\d{1,3}\.){3}\d{1,3}$/.test(s)) return is('an IPv4 address', 'ipv4-address-converter');
  if (/^([0-9a-f]{2}[:-]){5}[0-9a-f]{2}$/i.test(s)) return is('a MAC address', 'mac-address-formatter');
  if (/^[0-9a-f]{0,4}(:[0-9a-f]{0,4}){3,7}(\/\d{1,3})?$/i.test(s) && s.includes(':')) return is('an IPv6 address', 'ipv6-expander');
  if (/^(\S+ ){4}\S+$/.test(s) && /^[\d*/,-]+ [\d*/,-]+ [\d*/,?LW-]+ [\d*/,A-Z-]+ [\d*/,?A-Z#-]+$/i.test(s) && /[*\d]/.test(s) && s.includes('*')) return is('a cron expression', 'cron-parser');
  if (/^<\?xml|^<svg[\s>]/i.test(s)) return /^<svg|<svg[\s>]/i.test(s) ? is('an SVG', 'svg-optimizer') : is('XML', 'xml-formatter');
  if (/^<(!doctype|html|div|p|body|head|table|ul|section)[\s>]/i.test(s)) return is('HTML', 'html-formatter');
  if (/^[.\-\s/]{5,}$/.test(s) && /[.]/.test(s) && /-/.test(s)) return is('Morse code', 'morse-code-translator');
  if (/^[01]{8}(\s?[01]{8})+$/.test(s)) return is('binary text', 'text-to-binary');
  if (/^[A-Z]{2}\d{2}[A-Z0-9]{11,30}$/.test(s.replace(/\s/g, ''))) return is('an IBAN', 'iban-validator');
  return null;
}

/** The whole box, in order of how sure each reader can be. */
export function answer(query: string, now = new Date()): Answer | null {
  for (const own of inEnglish(query, [...UNITS.keys()])?.split('\n') ?? []) {
    const got = read(own, now);
    // A label that repeats the question repeats it as it was typed.
    if (got) return got.label === own ? { ...got, label: query.trim() } : got;
  }
  return read(query, now);
}
/** The question without its opening words: "how tall is 180 cm in feet" asks what "180 cm in feet" asks. */
export const asked = (q: string) => q.replace(/^(?:what(?:'s| is| are)|calculate|work out|compute|how (?:much|tall|long|far|heavy|big|large|wide|high|deep|hot|cold|fast) (?:is|are)|solve|tell me)\s+/i, '');
function read(query: string, now: Date): Answer | null {
  const q = query.trim().replace(/\s+/g, ' ').replace(/[?？]+$/, '').replace(/^(?:hey |hi |please )+/i, '').replace(/\s*=\s*$/, '');
  if (!q || q.length > 2200) return null;
  const bare = asked(q);
  return chance(q) ?? dates(q, now) ?? clocks(q, now) ?? shapes(bare) ?? colour(q) ?? percentage(bare) ?? convert(q) ?? convert(bare) ?? sum(bare) ?? jobs(q);
}
