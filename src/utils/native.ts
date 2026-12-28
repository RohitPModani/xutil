import table from '../data/phrases/en.json';
import { tidy } from './numberInput';
import { LANG, form } from './text';

/**
 * Questions typed in the page's own language, put into the English that
 * utils/answer.ts reads: "15% von 240" becomes "15% of 240". Month, weekday and
 * unit names come from Intl; everything else is in src/data/phrases. In a
 * translated build scripts/i18n.mjs puts that language's file in place of
 * en.json, which is empty. Cases in scripts/check-i18n.mjs.
 */
interface Phrases {
  /** English unit to its name here, in the forms of `noun`. */
  units: Record<string, string>;
  /** More spellings of a unit: "a|b" to one English name, or two with ";". */
  words: Record<string, string>;
  /** Case endings: [ending, what stands there instead]. */
  endings: [string, string][];
  of: string; off: string; tip: string; ask: string;
  /** Words that say nothing about which tool is meant. */
  stop: string;
  /** What a tool does, as data/search.ts names it: calculate, convert, compress. */
  jobs: Record<string, string>;
  rules: [string, string][];
  cities: Record<string, string>;
}
const T = table as unknown as Partial<Phrases>;
export const NATIVE = Boolean(T.rules);
/** Written without spaces between words. */
const DENSE = /^(zh|ja)/.test(LANG);
const COMMA = NATIVE && !DENSE;
export const JOBS = T.jobs ?? {};
export const STOPS = (T.stop ?? '').split(' ').filter(Boolean);

const whole = (s: string) => new RegExp(DENSE ? `(?:${s})` : `(?<![\\p{L}\\p{N}])(?:${s})(?![\\p{L}\\p{N}])`, 'giu');
const literal = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** English names in answer.ts to the names Intl uses. */
const INTL: Record<string, string> = { millimetre: 'millimeter', centimetre: 'centimeter', metre: 'meter', kilometre: 'kilometer', inch: 'inch', foot: 'foot', yard: 'yard', mile: 'mile', gram: 'gram', kilogram: 'kilogram', pound: 'pound', ounce: 'ounce', stone: 'stone', millilitre: 'milliliter', litre: 'liter', 'US gallon': 'gallon', 'US fluid ounce': 'fluid-ounce', acre: 'acre', hectare: 'hectare', 'km/h': 'kilometer-per-hour', mph: 'mile-per-hour', 'm/s': 'meter-per-second', millisecond: 'millisecond', second: 'second', minute: 'minute', hour: 'hour', day: 'day', week: 'week', year: 'year', bit: 'bit', byte: 'byte', KB: 'kilobyte', MB: 'megabyte', GB: 'gigabyte', TB: 'terabyte', PB: 'petabyte', megabit: 'megabit', gigabit: 'gigabit', degree: 'degree' };
const SIGN: Record<string, string> = { milligram: 'mg', centilitre: 'cl', micrometre: 'µm', nanometre: 'nm', 'US ton': 'US t', 'square inch': 'in²', 'square yard': 'yd²', 'cubic foot': 'ft³', 'imperial gallon': 'imp gal', 'US quart': 'US qt', 'US pint': 'US pt', pascal: 'Pa', atmosphere: 'atm', joule: 'J', kilojoule: 'kJ', megajoule: 'MJ', watt: 'W', kilowatt: 'kW', megawatt: 'MW', radian: 'rad' };

/** An amount with its unit as this language writes it; undefined where only English has a name. */
export function amount(n: number, digits: string, unit: string): string | undefined {
  if (!NATIVE) return undefined;
  if (INTL[unit]) return new Intl.NumberFormat(LANG, { style: 'unit', unit: INTL[unit], unitDisplay: 'long', maximumSignificantDigits: 10 }).format(n);
  const name = T.units![unit];
  return name || SIGN[unit] ? `${digits}${DENSE && name ? '' : ' '}${name ? form(n, name.includes('|') ? name : `${name}|${name}`) : SIGN[unit]}` : undefined;
}

/** Names of units, longest first, and what each can stand for. */
let names: { find: RegExp; of: Map<string, string[]>; full: boolean } | undefined;
function unitNames(known: string[]) {
  if (names && (names.full || !known.length)) return names;
  const of = new Map<string, string[]>();
  const put = (name: string, unit: string) => {
    const k = name.toLowerCase().replace(/\.$/, '');
    // "a", "in" and "с" are prepositions far more often than years, inches and seconds.
    if (/^([a-z]|in|с|t)$/.test(k) || of.get(k)?.includes(unit)) return;
    of.set(k, [...(of.get(k) ?? []), unit]);
    if (k.length > 2) for (const [end, to] of T.endings!) { const x = k.replace(new RegExp(end, 'u'), to); if (x !== k && !of.has(x)) of.set(x, [unit]); }
  };
  for (const [w, units] of Object.entries(T.words!)) for (const name of w.split('|')) for (const u of units.split(';')) if (u) put(name, u);
  for (const [unit, forms] of Object.entries(T.units!)) for (const f of forms.split('|')) put(f.replace(/ \(.*\)$/, ''), unit);
  for (const [unit, id] of [...Object.entries(INTL), ['c', 'celsius'], ['f', 'fahrenheit']]) for (const unitDisplay of ['long', 'short', 'narrow'] as const) for (const n of [1, 2, 5, 1.5]) {
    const parts = new Intl.NumberFormat(LANG, { style: 'unit', unit: id, unitDisplay }).formatToParts(n).filter((p) => p.type === 'unit');
    if (parts.length === 1) put(parts[0].value, unit);
  }
  for (const k of known) if (!of.has(k)) put(k, k);
  const all = [...of.keys()].sort((a, b) => b.length - a.length).map(literal);
  // A sign such as ° or ′ needs no edge; a Latin one needs it in every language.
  names = { of, full: known.length > 0, find: new RegExp(`(?<![\\p{Script=Latin}\\p{Script=Cyrillic}])(?:${all.join('|')})(?![\\p{Script=Latin}\\p{Script=Cyrillic}])`, 'giu') };
  return names;
}

let words: [RegExp, string][] | undefined;
/** Month and weekday names, then the rules of the language. */
function rules() {
  if (words) return words;
  const names: [string, string][] = [];
  const add = (options: Intl.DateTimeFormatOptions, d: Date, type: string, en: string) => {
    const name = new Intl.DateTimeFormat(LANG, { ...options, timeZone: 'UTC' }).formatToParts(d).find((p) => p.type === type)?.value.toLowerCase().replace(/\.$/, '');
    if (name && !/^\d/.test(name) && name.length > (DENSE ? 1 : 2)) names.push([`${literal(name)}\\.?`, en]);
  };
  const english = (o: Intl.DateTimeFormatOptions, d: Date) => d.toLocaleDateString('en-GB-oxendict', { ...o, timeZone: 'UTC' }).toLowerCase();
  if (!DENSE) for (let m = 0; m < 12; m++) for (const month of ['long', 'short'] as const) for (const o of [{ month }, { month, day: 'numeric' }] as const) { const d = new Date(Date.UTC(2026, m, 5)); add(o, d, 'month', english({ month: 'long' }, d)); }
  for (let w = 0; w < 7; w++) { const d = new Date(Date.UTC(2026, 1, 1 + w)); add({ weekday: 'long' }, d, 'weekday', english({ weekday: 'long' }, d)); }
  names.sort((a, b) => b[0].length - a[0].length);
  return (words = [...names, ...T.rules!].map(([from, to]) => [whole(from), to]));
}
const MONTH = 'january february march april may june july august september october november december'.split(' ');

/** "1.234,5" and "1 234,5" with a point; "250.000" ends in a nought, so it is a quarter of a million. */
const points = (s: string) => (COMMA ? s.replace(/\d{1,3}(?:[ .\u00a0\u202f]\d{3})+(?:,\d+)?(?![\d.])|\d+,\d+/g, (n) => (/,|[^\d.]|0$|\..*\./.test(n) ? n.replace(/[^\d,]/g, '').replace(',', '.') : n)) : s);
const NUMBER = /\d[\d,]*(?:\.\d+)?/g;

/** The same question in English, or null when nothing in it was understood. `known` are the unit names answer.ts reads. */
export function inEnglish(query: string, known: string[]): string | null {
  if (!NATIVE || query.length > 120) return null;
  let typed = points(query.normalize('NFKC').toLowerCase().trim().replace(/[?？。¿¡!]+/g, '').trim());
  // 摄氏30度, 华氏多少度 and 打8折, which is 20% off.
  if (DENSE) typed = typed.replace(/([摄摂])?(?:[华華])?氏(\d+(?:\.\d+)?)度/g, (_, c, n) => `${n}°${c ? 'c' : 'f'}`).replace(/[摄摂]氏(?:多少|几|何)?度?/g, '°c').replace(/[华華]氏(?:多少|几|何)?度?/g, '°f').replace(/打(\d(?:\.\d)?)折/g, (_, n) => `打折${tidy(100 - n * 10)}%`);
  let q = typed;
  if (DENSE) q = q.replace(/(\d{4})年(\d{1,2})月(\d{1,2})[日号]/g, '$1-$2-$3').replace(/(\d{1,2})月(\d{1,2})[日号]/g, (_, m, d) => ` ${d} ${MONTH[m - 1] ?? ''} `);
  for (const [city, en] of Object.entries(T.cities!)) q = q.replace(whole(city), DENSE ? ` ${en} ` : en);
  for (const [re, to] of rules()) q = q.replace(re, DENSE ? ` ${to} ` : to);
  // "1. january", "1 de enero de 2027", "1er janvier"
  q = q.replace(new RegExp(`(\\d{1,2})(?:\\.|er|º|°)? (?:de |of )?(${MONTH.join('|')})(?: de| del| of)?`, 'g'), '$1 $2').replace(/\s+/g, ' ').trim();

  const numbers = typed.match(NUMBER) ?? [];
  const { find, of } = unitNames(known);
  if (numbers.length === 2 && /%|percent/.test(q)) {
    const m = /(\d[\d,]*(?:\.\d+)?)\s*%/.exec(q);
    const other = q.replace(m?.[0] ?? '', '').match(NUMBER)?.[0];
    const has = (w: string) => whole(w).test(typed);
    if (m && other) {
      if (has(T.tip!)) return `${m[1]}% tip on ${other}`;
      if (has(T.off!)) return `${m[1]}% off ${other}`;
      const rest = typed.replace(NUMBER, ' ').replace(/%|[€$£¥₽元円]/g, ' ').replace(whole(`${T.of}|${T.ask}`), ' ');
      if (has(T.of!) && !/[\p{L}+-]/u.test(rest)) return `${m[1]}% of ${other}`;
    }
  }
  if (numbers.length === 1) {
    // The unit after the number is what there is; another of its kind anywhere else is what it should become.
    const at = typed.indexOf(numbers[0]) + numbers[0].length;
    const found = [...typed.matchAll(find)].map((m) => ({ units: of.get(m[0])!, from: m.index, to: m.index + m[0].length }));
    const own = found.find((f) => f.from >= at && !typed.slice(at, f.from).trim());
    const goals = found.filter((f) => f !== own);
    if (own && goals.length === 1) return own.units.flatMap((a) => goals[0].units.map((b) => `${numbers[0]} ${a} to ${b}`)).join('\n');
    if (own && !goals.length && !typed.slice(0, at - numbers[0].length).trim() && !typed.slice(own.to).trim()) return own.units.map((a) => `${numbers[0]} ${a}`).join('\n');
  }
  // "cm in Zoll": two units and no amount yet.
  return q === typed && q === query.toLowerCase() ? null : q;
}

/** Whether a word is the name of a unit, so that "20 Jahre" is an amount. */
let bare: Set<string> | undefined;
export const isUnit = (w: string) => NATIVE && (bare ??= new Set([...unitNames([]).of.keys()].map((k) => k.normalize('NFKD').replace(/[\u0300-\u036f]/g, '')))).has(w);
const homes = Object.fromEntries(Object.entries(T.cities ?? {}).map(([k, v]) => [v, k.split('|')[1] ?? k]));
/** The city's name in this language, or undefined. */
export const cityName = (en: string): string | undefined => homes[en.toLowerCase()]?.replace(/(^|[ -])\p{L}(?=\p{L}{2})/gu, (c) => c.toUpperCase());

const BIG: Record<string, number> = { k: 1e3, tsd: 1e3, tausend: 1e3, mil: 1e3, mille: 1e3, mila: 1e3, duizend: 1e3, tys: 1e3, тыс: 1e3, тысяч: 1e3, 千: 1e3, 万: 1e4, 萬: 1e4, 億: 1e8, 亿: 1e8, mio: 1e6, mln: 1e6, million: 1e6, millionen: 1e6, millions: 1e6, millones: 1e6, milioni: 1e6, miljoen: 1e6, млн: 1e6 };
/** Every unit named in a text, by its English name. */
export const unitsIn = (s: string): string[] => [...s.normalize('NFKC').toLowerCase().matchAll(unitNames([]).find)].flatMap((m) => unitNames([]).of.get(m[0])!);
/** The amounts in "Kredit 250.000 € 5% 20 Jahre": the word before each, its value and what follows. */
export const amounts = (query: string) =>
  [...points(query.normalize('NFKC').toLowerCase()).matchAll(/([\p{L}\s:=]*)[$€£¥₽]?(\d[\d,]*(?:\.\d+)?)\s*(%|[a-zµ²³/]+(?![\p{L}])|[\p{L}]+)?/gu)].map(([, lead, digits, after = '']) => {
    const big = Object.keys(BIG).find((k) => (DENSE ? after.startsWith(k) : after === k));
    const before = lead.split(/[\s:=]+/).map((w) => (DENSE ? w.replace(/\p{Script=Hiragana}+$/u, '') : w)).filter((w) => w && !STOPS.includes(w)).pop() ?? '';
    return { before: DENSE ? before : before.slice(0, Math.max(4, Math.ceil(before.length * 0.75))), value: Number(digits.replace(/,/g, '')) * (big ? BIG[big] : 1), unit: big ? after.slice(big.length) : after };
  });
