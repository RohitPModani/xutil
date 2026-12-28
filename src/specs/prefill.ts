import { NATIVE, amounts, unitsIn } from '../utils/native';
import { defaults, readFields, visible, type FieldDef, type Raw, type Spec } from './engine';

const UNIT_WORDS: Record<string, string> = { percent: '%', yr: 'year', yrs: 'year', years: 'year', months: 'month', mo: 'month', kgs: 'kg', kilos: 'kg', kilo: 'kg', kilograms: 'kg', metres: 'm', meters: 'm', metre: 'm', meter: 'm', persons: 'people', person: 'people', guests: 'people', days: 'day', hours: 'hour', hrs: 'hour', minutes: 'min', mins: 'min', centimetres: 'cm', centimeters: 'cm', litres: 'l', liters: 'l', volts: 'v', amps: 'a', watts: 'w', ohms: 'ω', ohm: 'ω' };
const MULT: Record<string, number> = { k: 1e3, thousand: 1e3, lakh: 1e5, lakhs: 1e5, m: 1e6, million: 1e6, crore: 1e7, crores: 1e7 };
/** Money terms people use for the words on the forms. */
const SAME: Record<string, string> = { interest: 'rate', apr: 'rate', cost: 'price', costs: 'price', house: 'price', home: 'price', down: 'down', deposit: 'down', bill: 'bill', tall: 'height', weigh: 'weight', weighs: 'weight', old: 'age', aged: 'age' };

const has = (f: FieldDef, u: string) => {
  const label = f.label.normalize('NFKC').toLowerCase();
  if (u === '%') return label.includes('%');
  if (NATIVE) { const own = unitsIn(u); return unitsIn(label).some((x) => own.includes(x)); }
  // "Weight (kg)", "Term (years)", "People"
  return new RegExp(`(^|[^a-zµω])${u.replace(/[^a-zµω]/g, '')}s?($|[^a-z])`).test(label);
};

/**
 * Fields filled in from a sentence such as "loan of 250,000 at 5% for 20 years".
 * All or nothing: if one number has no clear place, nothing is filled in, so a
 * form never shows a half-understood question.
 */
export function prefill(spec: Pick<Spec, 'fields'>, query: string): Raw | null {
  const base = defaults(spec);
  const free = visible(spec, base).filter((f) => f.type === 'num');
  const found: { before: string; value: number; unit: string }[] = NATIVE ? amounts(query) : [...query.toLowerCase().matchAll(/([a-z]+)?\s*(?:of|is|at|for|with|:|=)?\s*[$€£₹¥]?(\d[\d,]*(?:\.\d+)?|\.\d+)\s*(%|[a-zµω²³/]+)?/g)].map(([, before = '', digits, unit = '']) => ({ before, value: Number(digits.replace(/,/g, '')), unit }));
  if (!found.length || found.length > 8 || !free.length) return null;
  const raw = { ...base };
  const taken = new Set<string>();
  const rest: number[] = [];
  const put = (f: FieldDef, v: number) => { raw[f.k] = String(v); taken.add(f.k); };
  const open = () => free.filter((f) => !taken.has(f.k));
  for (const { before, value, unit } of found) {
    let v = value;
    let u = unit;
    const big = NATIVE ? undefined : MULT[u];
    // "5 m" is five metres where the form asks for metres.
    if (big && !(u === 'm' && open().some((f) => has(f, 'm')))) { v *= big; u = ''; }
    u = UNIT_WORDS[u] ?? u;
    const word = SAME[before] ?? before;
    const near = open().filter((f) => word.length > (NATIVE ? 1 : 2) && f.label.toLowerCase().includes(word));
    const fits = u ? open().filter((f) => has(f, u)) : [];
    const known = NATIVE ? u === '%' || unitsIn(u).length > 0 : /^(%|year|month|kg|cm|m|km|day|hour|people|min|lb|lbs|ft|feet|in|inches|miles?)$/.test(u);
    const pick = fits.find((f) => near.includes(f)) ?? fits[0] ?? (NATIVE ? known : u && /^(%|year|month|kg|cm|m|km|day|hour|people|min)$/.test(u) ? undefined : near[0]);
    if (pick) put(pick, v);
    else if (known) return null;
    else rest.push(v);
  }
  // One bare number belongs to the first thing the form asks for.
  if (rest.length > 1 || (rest.length === 1 && taken.has(free[0].k))) return null;
  if (rest.length) put(free[0], rest[0]);
  return readFields(spec, raw).vals ? raw : null;
}
