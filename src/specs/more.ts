import { area, check, fix, linesOf, money, num, percent, plainNumber, pos, select, showNumber, text, unit, type Cell, type Specs } from './engine';
import { normalCdf } from './math';
import { parseCoordinates } from './units';

const C = 299792458;
const R = 6371.0088;
const sci = (n: number, u: string) => {
  if (!Number.isFinite(n)) throw new Error('The result is too large to show. Use smaller numbers.');
  const r = Number(n.toPrecision(6));
  return { show: `${showNumber(r)} ${u}`, copy: String(r) };
};
/** Six digits are enough for odds, and whole numbers keep all of theirs. */
const short = (n: number) => showNumber(n >= 1e6 ? Math.round(n) : Number(n.toPrecision(6)));
const dms = (x: number, a: string, b: string) => `${fix(Math.abs(x), 5)}° ${x < 0 ? b : a}`;
const norm = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '');

export const soundex = (w: string): string => {
  const s = norm(w).toUpperCase().replace(/[^A-Z]/g, '');
  if (!s) return '';
  const code = (c: string) => ({ B: 1, F: 1, P: 1, V: 1, C: 2, G: 2, J: 2, K: 2, Q: 2, S: 2, X: 2, Z: 2, D: 3, T: 3, L: 4, M: 5, N: 5, R: 6 }[c] ?? 0);
  let [out, last] = [s[0], code(s[0])];
  for (const c of s.slice(1)) { const k = code(c); if (k && k !== last) out += k; if (!/[HW]/.test(c)) last = k; }
  return out.slice(0, 4).padEnd(4, '0');
};
/** Kölner Phonetik (Postel 1969), for German names. */
export const cologne = (w: string): string => {
  const s = w.toUpperCase().replace(/Ä/g, 'A').replace(/Ö/g, 'O').replace(/Ü/g, 'U').replace(/ß|ẞ/g, 'S').normalize('NFD').replace(/[^A-Z]/g, '');
  let r = '';
  for (let i = 0; i < s.length; i++) {
    const [c, p, n] = [s[i], s[i - 1] ?? '', s[i + 1] ?? ''];
    if (/[AEIOUJY]/.test(c)) r += '0';
    else if (c === 'B' || (c === 'P' && n !== 'H')) r += '1';
    else if (/[DT]/.test(c)) r += /[CSZ]/.test(n) && n ? '8' : '2';
    else if (/[FVWP]/.test(c)) r += '3';
    else if (/[GKQ]/.test(c)) r += '4';
    else if (c === 'C') r += (i === 0 ? /[AHKLOQRUX]/.test(n) && n : /[AHKOQUX]/.test(n) && n && !/[SZ]/.test(p)) ? '4' : '8';
    else if (c === 'X') r += /[CKQ]/.test(p) && p ? '8' : '48';
    else if (c === 'L') r += '5';
    else if (/[MN]/.test(c)) r += '6';
    else if (c === 'R') r += '7';
    else if (/[SZ]/.test(c)) r += '8';
  }
  return r.replace(/(.)\1+/g, '$1').replace(/(?!^)0/g, '');
};
export const nysiis = (w: string): string => {
  let s = norm(w).toUpperCase().replace(/[^A-Z]/g, '');
  if (!s) return '';
  s = s.replace(/^MAC/, 'MCC').replace(/^KN/, 'NN').replace(/^K/, 'C').replace(/^P[HF]/, 'FF').replace(/^SCH/, 'SSS').replace(/(EE|IE)$/, 'Y').replace(/(DT|RT|RD|NT|ND)$/, 'D');
  let out = s[0];
  const V = /[AEIOU]/;
  for (let i = 1; i < s.length; i++) {
    let c = s[i];
    let rep = c;
    if (s.startsWith('EV', i)) { rep = 'AF'; } else if (V.test(c)) rep = 'A';
    else if (c === 'Q') rep = 'G'; else if (c === 'Z') rep = 'S'; else if (c === 'M') rep = 'N';
    else if (s.startsWith('KN', i)) rep = 'NN'; else if (c === 'K') rep = 'C';
    else if (s.startsWith('SCH', i)) rep = 'SSS'; else if (s.startsWith('PH', i)) rep = 'FF';
    else if (c === 'H' && (!V.test(s[i - 1]) || !V.test(s[i + 1] ?? ''))) rep = s[i - 1];
    else if (c === 'W' && V.test(s[i - 1])) rep = s[i - 1];
    s = s.slice(0, i) + rep + s.slice(i + rep.length);
    c = s[i];
    if (c !== out[out.length - 1]) out += c;
  }
  return (out.replace(/S$/, '').replace(/AY$/, 'Y').replace(/A$/, '') || out[0]);
};
/** Black–Scholes with a continuous dividend yield. */
export const blackScholes = (S: number, K: number, T: number, r: number, v: number, q = 0) => {
  const d1 = (Math.log(S / K) + (r - q + (v * v) / 2) * T) / (v * Math.sqrt(T));
  const d2 = d1 - v * Math.sqrt(T);
  const [a, b] = [S * Math.exp(-q * T), K * Math.exp(-r * T)];
  const pdf = Math.exp((-d1 * d1) / 2) / Math.sqrt(2 * Math.PI);
  return { d1, d2, call: a * normalCdf(d1) - b * normalCdf(d2), put: b * normalCdf(-d2) - a * normalCdf(-d1), dc: Math.exp(-q * T) * normalCdf(d1), dp: -Math.exp(-q * T) * normalCdf(-d1), gamma: (Math.exp(-q * T) * pdf) / (S * v * Math.sqrt(T)), vega: (a * pdf * Math.sqrt(T)) / 100, tc: (-(a * pdf * v) / (2 * Math.sqrt(T)) - r * b * normalCdf(d2) + q * a * normalCdf(d1)) / 365, tp: (-(a * pdf * v) / (2 * Math.sqrt(T)) + r * b * normalCdf(-d2) - q * a * normalCdf(-d1)) / 365 };
};
const list = (s: string, what = 'number') => { const v = s.split(/[\s;]+|,(?=\s|$)|,(?=\S)/).filter(Boolean).map(Number); if (v.some((x) => !(Math.abs(x) < 1e15))) throw new Error(`Enter each ${what} as a plain number, separated by spaces or commas.`); return v; };
const comb = (n: number, k: number) => { let r = 1; for (let i = 1; i <= Math.min(k, n - k); i++) r = (r * (n - Math.min(k, n - k) + i)) / i; return k < 0 || k > n ? 0 : Math.round(r) < 2 ** 53 ? Math.round(r) : r; };

const specs: Specs = {
  /* ---- Words and society ------------------------------------------------------ */
  'soundex-calculator': {
    lead: false,
    fields: [area('w', 'Names or words', 'Robert\nRupert\nMeyer\nMaier\nSchmidt\nSmith', { rows: 6 })],
    run: ({ s }) => {
      const w = s.w.split(/[\s,;]+/).filter((x) => /\p{L}/u.test(x));
      if (!w.length) throw new Error('Enter at least one name.');
      const rows = w.map((x): Cell[] => [x, soundex(x) || '–', nysiis(x) || '–', cologne(x) || '–']);
      const by = new Map<string, string[]>();
      rows.forEach((r) => { if (r[1] !== '–') by.set(String(r[1]), [...(by.get(String(r[1])) ?? []), String(r[0])]); });
      return { rows: [...by].filter(([, v]) => new Set(v).size > 1).slice(0, 50).map(([k, v]) => [`Sound alike (${k})`, [...new Set(v)].join(', ')]), table: { caption: 'Codes', head: ['Name', 'Soundex', 'NYSIIS', 'Cologne'], rows } };
    },
    about: {
      seo: 'Soundex Calculator: Soundex, NYSIIS, Cologne',
      intro: 'A Soundex calculator that gives names a code by their sound, also in NYSIIS and Cologne phonetics for German, and finds names that sound alike.',
      notes: ['Soundex keeps the first letter and turns the next consonants into three digits.', 'NYSIIS is more exact for English names, and the Cologne code is made for German ones.', 'Family researchers and databases use such codes to find Meyer, Maier and Mayer at once.'],
      example: 'Robert and Rupert\nR163',
      faq: [['Why do very different names share a code?', 'Soundex has only four signs. It is meant to find too many rather than too few.'], ['Does MySQL use the same code?', 'Nearly. MySQL does not stop after four signs and treats H and W a little differently.'], ['Does it work with other scripts?', 'No, only with Latin letters. Accents are taken off first.']],
    },
  },
  'price-elasticity-calculator': {
    fields: [pos('p', 'Old price', 10, { max: 1e12 }), pos('q', 'New price', 12, { max: 1e12 }), pos('a', 'Sold before', 100, { max: 1e15 }), num('b', 'Sold after', 80, { min: 0, max: 1e15 })],
    run: ({ n }) => {
      if (n.p === n.q) throw new Error('The two prices must differ.');
      const mid = ((n.b - n.a) / ((n.a + n.b) / 2)) / ((n.q - n.p) / ((n.p + n.q) / 2));
      const pt = ((n.b - n.a) / n.a) / ((n.q - n.p) / n.p);
      const e = Math.abs(mid);
      return { rows: [['Elasticity (midpoint)', fix(mid, 3)], ['From the old price', fix(pt, 3)], ['Demand is', mid > 0 ? 'rising with the price' : e > 1.0005 ? 'elastic' : e < 0.9995 ? 'inelastic' : 'unit elastic'], ['Sales before', money(n.p * n.a)], ['Sales after', money(n.q * n.b)], ['Change in sales', percent((n.q * n.b) / (n.p * n.a) * 100 - 100, 2)]], note: mid > 0 ? 'Demand usually falls when the price rises. Something else has probably changed as well, such as the season.' : e > 1 ? 'Buyers react strongly. A lower price brings in more money.' : 'Buyers hardly react. A higher price brings in more money.' };
    },
    about: {
      seo: 'Price Elasticity of Demand Calculator',
      intro: 'A price elasticity calculator that shows how strongly demand reacts to a new price, by the midpoint method, and what happens to your sales.',
      notes: ['Elasticity = change in demand in per cent ÷ change in price in per cent.', 'The midpoint method divides by the average, so the way up and the way down give the same value.', 'Above 1 demand is elastic, below 1 inelastic. The minus sign is often left out.'],
      example: '10 to 12, 100 to 80 sold\n-1.222, elastic',
      faq: [['Which goods are inelastic?', 'Things people need or have no other choice for, such as salt, petrol or medicine.'], ['Does higher sales mean higher profit?', 'No. Take off the costs. Fewer pieces also cost less.'], ['How do I measure it well?', 'Change only the price, for long enough, and compare with a group where it stays.']],
    },
  },
  'gini-coefficient-calculator': {
    fields: [area('v', 'Incomes or amounts', '10, 20, 30, 40, 100', { rows: 5 })],
    run: ({ s }) => {
      const v = list(s.v, 'amount').sort((a, b) => a - b);
      if (v.length < 2) throw new Error('Enter at least two amounts.');
      if (v[0] < 0) throw new Error('Amounts below zero do not work here.');
      const sum = v.reduce((a, b) => a + b, 0);
      if (!sum) throw new Error('The amounts add up to zero.');
      const n = v.length;
      const g = (2 * v.reduce((a, x, i) => a + (i + 1) * x, 0)) / (n * sum) - (n + 1) / n;
      const share = (from: number, to: number) => { let t = 0; for (let i = 0; i < n; i++) t += v[i] * Math.max(0, Math.min(i + 1, to * n) - Math.max(i, from * n)); return percent((t / sum) * 100, 1); };
      let c = 0;
      const pts = v.map((x, i) => `${fix(20 + ((i + 1) / n) * 260, 2)},${fix(280 - ((c += x) / sum) * 260, 2)}`);
      return { rows: [['Gini coefficient', fix(g, 4)], ['Corrected for small groups', fix((g * n) / (n - 1), 4)], ['Average', showNumber(sum / n)], ['Median', showNumber(n % 2 ? v[n >> 1] : (v[n / 2 - 1] + v[n / 2]) / 2)], ['Poorest fifth has', share(0, 0.2)], ['Richest fifth has', share(0.8, 1)], ['Richest tenth has', share(0.9, 1)]], svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 300 300" width="300" height="300"><rect width="300" height="300" fill="#fff"/><path d="M20 20V280H280" fill="none" stroke="#555"/><path d="M20 280L280 20" stroke="#999" stroke-dasharray="4 4"/><polyline points="20,280 ${n > 2000 ? pts.filter((_, i) => i % Math.ceil(n / 1000) === 0 || i === n - 1).join(' ') : pts.join(' ')}" fill="#1f6f5433" stroke="#1f6f54" stroke-width="2"/></svg>` };
    },
    about: {
      seo: 'Gini Coefficient Calculator with Lorenz Curve',
      intro: 'A Gini coefficient calculator that measures how unevenly incomes, wealth or any amounts are shared out, draws the Lorenz curve and shows the shares.',
      notes: ['0 means that all have the same, 1 that one has everything.', 'The curve shows which share the poorest part of the group holds. The dashed line is perfect equality.', 'For small groups the corrected value is fairer, since the plain one cannot reach 1.'],
      example: '10, 20, 30, 40, 100\n0.4',
      faq: [['What are usual values?', 'Incomes after tax lie around 0.25 to 0.30 in northern Europe, 0.39 in the USA and above 0.6 in South Africa.'], ['Can I use it for other things?', 'Yes, such as sales per customer, visits per page or trees per hectare.'], ['Is the same value always the same picture?', 'No. Different curves can have the same Gini value.']],
    },
  },
  'black-scholes-calculator': {
    fields: [pos('s', 'Price of the share', 100, { max: 1e9 }), pos('k', 'Strike price', 105, { max: 1e9 }), pos('t', 'Days to expiry', 90, { max: 36500 }), num('r', 'Interest rate (%)', 4, { min: -20, max: 100 }), pos('v', 'Volatility (% a year)', 25, { max: 1000 }), num('q', 'Dividend yield (%)', 0, { min: 0, max: 100 })],
    run: ({ n }) => {
      const x = blackScholes(n.s, n.k, n.t / 365, n.r / 100, n.v / 100, n.q / 100);
      const f = (y: number) => fix(y, 4);
      return { rows: [['Call', fix(x.call, 4)], ['Put', fix(x.put, 4)], ['Chance of ending above the strike', percent(normalCdf(x.d2) * 100, 1)], ['d₁, d₂', `${f(x.d1)}, ${f(x.d2)}`]], table: { caption: 'Greeks', head: ['', 'Call', 'Put', 'Change for'], rows: [['Delta', f(x.dc), f(x.dp), '1 more in the share price'], ['Gamma', fix(x.gamma, 5), fix(x.gamma, 5), 'Delta, per 1 in the share price'], ['Vega', f(x.vega), f(x.vega), '1 point more volatility'], ['Theta', f(x.tc), f(x.tp), 'one day passing']] } };
    },
    about: {
      seo: 'Black–Scholes Calculator: Option Price, Greeks',
      intro: 'A Black–Scholes calculator that works out the theoretical price of European call and put options with delta, gamma, vega and theta, and dividends.',
      notes: ['The model assumes a steady volatility and no early exercise. Real markets keep to neither.', 'The chance shown is the one within the model, not a forecast.', 'Time is counted in calendar days, with 365 in a year.'],
      example: '100, strike 105, 90 days, 25%\nCall 3.31, put 7.28',
      faq: [['Which volatility should I enter?', 'The implied one of similar options shows what the market expects. The past one is only a guide.'], ['Does it fit American options?', 'For calls without dividends, yes. For puts the real value is somewhat higher.'], ['Is this advice?', 'No. It is a formula for learning and checking.']],
    },
  },
  'expected-value-calculator': {
    fields: [area('v', 'Outcomes: value and chance', '100 10%\n20 30%\n-15 60%', { rows: 5 })],
    run: ({ s }) => {
      const o = linesOf(s.v).filter((l) => l.trim()).map((l, i) => { const m = /^\s*(-?\d+(?:\.\d+)?)[\s,;:x]+(\d+(?:\.\d+)?)\s*(%?)(?:\s*\/\s*(\d+(?:\.\d+)?))?\s*$/.exec(l); if (!m || Number(m[4] ?? 1) === 0) throw new Error(`Line ${i + 1} must be a value and a chance, such as 100 10% or 100 1/6.`); return { v: Number(m[1]), p: Number(m[2]) / (m[3] ? 100 : Number(m[4] ?? 1)) }; });
      if (!o.length) throw new Error('Enter at least one outcome.');
      if (o.some((x) => Math.abs(x.v) > 1e100 || x.p > 1e9)) throw new Error('One of the numbers is too large.');
      const t = o.reduce((a, x) => a + x.p, 0);
      if (!t) throw new Error('At least one chance must be above zero.');
      const off = Math.abs(t - 1) > 1e-6;
      const e = o.reduce((a, x) => a + (x.v * x.p) / t, 0);
      const va = o.reduce((a, x) => a + ((x.v - e) ** 2 * x.p) / t, 0);
      return { rows: [['Expected value', showNumber(e)], ['Standard deviation', showNumber(Math.sqrt(va))], ['Variance', showNumber(va)], ['Chance of a value above zero', percent((o.filter((x) => x.v > 0).reduce((a, x) => a + x.p, 0) / t) * 100, 2)]], note: off ? `The chances add up to ${fix(t * 100, 2)}%, so they were scaled to 100%.` : undefined };
    },
    about: {
      seo: 'Expected Value Calculator with Variance',
      intro: 'An expected value calculator that weighs every outcome by its chance and gives the long-run average, the variance and the standard deviation.',
      notes: ['Expected value = sum of value × chance.', 'Write chances as per cent, as a decimal or as a fraction such as 1/6.', 'It is the average over many tries. A single try can turn out very differently.'],
      example: '100 at 10%, 20 at 30%, -15 at 60%\n7',
      faq: [['What does a negative value tell me?', 'That you lose on average, as with every lottery and casino game.'], ['Is a positive value always worth it?', 'Not if the possible loss would ruin you. Look at the spread too.'], ['What if the chances do not add up to 100%?', 'They are scaled, and you are told so. Something may be missing.']],
    },
  },
  'lottery-odds-calculator': {
    fields: [num('n', 'Numbers in the drum', 49, { min: 2, max: 1000, int: true }), num('k', 'Numbers drawn', 6, { min: 1, max: 50, int: true }), num('b', 'Extra ball out of', 0, { min: 0, max: 1000, int: true, hint: '0 if there is none.' }), num('g', 'Tickets per week', 1, { min: 1, max: 1e6, int: true })],
    run: ({ n }) => {
      if (n.k >= n.n) throw new Error('Fewer numbers must be drawn than there are in the drum.');
      const all = comb(n.n, n.k);
      const extra = Math.max(1, n.b);
      const rows = Array.from({ length: n.k + 1 }, (_, i) => n.k - i).filter((m) => comb(n.n - n.k, n.k - m) > 0).map((m): Cell[] => { const p = (comb(n.k, m) * comb(n.n - n.k, n.k - m)) / all; return [m, `1 in ${short(1 / p)}`, ...(n.b ? [`1 in ${short(extra / p)}`] : []), percent(p * 100, 7)]; });
      const p = 1 / (all * extra);
      const years = Math.LN2 / (-Math.log1p(-p) * n.g * 52.1775);
      return { rows: [['Jackpot', `1 in ${showNumber(1 / p)}`], ['Different tickets', plainNumber(all * extra)], ['Years for an even chance', short(years)]], table: { caption: 'Right numbers', head: ['Right', 'Chance', ...(n.b ? ['With the extra ball'] : []), 'In per cent'], rows } };
    },
    about: {
      seo: 'Lottery Odds Calculator: 6/49, Powerball Style',
      intro: 'A lottery odds calculator that works out the chance of the jackpot and of every smaller match for any draw, with or without an extra ball.',
      notes: ['The number of tickets is n over k: for 6 out of 49 there are 13,983,816.', 'An extra ball multiplies it, since it is drawn from a drum of its own.', '“Years for an even chance” is how long you would have to play for a chance of one half.'],
      example: '6 out of 49\n1 in 13,983,816',
      faq: [['Are some numbers more likely?', 'No. Every draw starts afresh, and 1 2 3 4 5 6 is as likely as any other.'], ['Do more tickets help?', 'Two tickets double the chance, but it stays tiny, and you lose twice as much on average.'], ['How do I enter Powerball?', '69 numbers, 5 drawn, extra ball out of 26: 1 in 292,201,338.']],
    },
  },
  'dice-probability-calculator': {
    fields: [num('n', 'Dice', 2, { min: 1, max: 100, int: true }), num('s', 'Sides', 6, { min: 2, max: 100, int: true }), num('t', 'Sum', 7, { min: 1, max: 10000, int: true }), num('m', 'Added to the throw', 0, { min: -1000, max: 1000, int: true })],
    run: ({ n }) => {
      let d = [1];
      for (let i = 0; i < n.n; i++) { const r = Array<number>(d.length + n.s - 1).fill(0); d.forEach((p, j) => { for (let k = 0; k < n.s; k++) r[j + k] += p / n.s; }); d = r; }
      const lo = n.n + n.m;
      const i = n.t - lo;
      const exact = d[i] ?? 0;
      const least = i <= 0 ? 1 : d.slice(i).reduce((a, b) => a + b, 0);
      const pc = (p: number) => percent(p * 100, 3);
      return { rows: [['Exactly', pc(exact)], ['At least', pc(Math.min(1, least))], ['At most', pc(Math.min(1, Math.max(0, 1 - least + exact)))], ['Average', fix((n.n * (n.s + 1)) / 2 + n.m, 2)], ['Lowest and highest', `${lo} to ${n.n * n.s + n.m}`], ['Spread (standard deviation)', fix(Math.sqrt((n.n * (n.s ** 2 - 1)) / 12), 3)]], ...(d.length <= 200 ? { table: { caption: 'All sums', head: ['Sum', 'Chance (%)', 'At least (%)'], rows: d.map((p, j): Cell[] => [j + lo, Number(fix(p * 100, 4)), Number(fix(d.slice(j).reduce((a, b) => a + b, 0) * 100, 4))]) } } : {}) };
    },
    about: {
      seo: 'Dice Probability Calculator: 2d6, 3d6, d20',
      intro: 'A dice probability calculator that gives the chance to throw exactly, at least or at most a sum with any number of dice of any kind, plus a bonus.',
      notes: ['With two dice 7 is the most common sum: 6 of 36 throws.', 'More dice bring the sums closer to the average.', 'In game terms 2d6+3 means two dice with six sides, plus 3.'],
      example: '2 dice, sum 7\n16.667%',
      faq: [['What is the chance of a double six?', '1 in 36, about 2.8%.'], ['Is a six due after a long wait?', 'No. Dice have no memory, and each throw has the same chances.'], ['How do I work out advantage with a d20?', 'The chance for at least one success is 1 − (1 − p)², with p from this tool.']],
    },
  },
  'birthday-paradox-calculator': {
    fields: [num('n', 'People', 23, { min: 2, max: 1e6, int: true }), num('d', 'Possible days or values', 365, { min: 2, max: 1e300 })],
    run: ({ n }) => {
      let l = 0;
      if (n.n > n.d) l = -1e9; else for (let i = 0; i < n.n; i++) l += Math.log1p(-i / n.d);
      const p = -Math.expm1(l);
      return { rows: [['Chance that two share one', percent(p * 100, p < 1e-4 ? 10 : 4)], ['Chance that all differ', percent((1 - p) * 100, 4)], ['Expected pairs', short((n.n * (n.n - 1)) / 2 / n.d)], ['People for an even chance', showNumber(Math.ceil(n.d < 1e12 ? 0.5 + Math.sqrt(0.25 + 2 * n.d * Math.LN2) : Math.sqrt(2 * n.d * Math.LN2)))]] };
    },
    about: {
      seo: 'Birthday Paradox and Hash Collision Calculator',
      intro: 'A birthday paradox calculator that shows how likely it is that two people share a birthday, or that two random ids or hash values are the same.',
      notes: ['With 23 people the chance is already above one half.', 'What counts is the number of pairs: 23 people make 253 of them.', 'For hashes enter the number of values: 4294967296 for 32 bits, 1.8e19 for 64 bits.'],
      example: '23 people\n50.7297%',
      faq: [['Why does it feel wrong?', 'We think of our own birthday. The question is about any two people.'], ['How many ids are safe with 32 bits?', 'Not many: after about 77,000 a clash is as likely as not.'], ['Are birthdays spread evenly?', 'Not quite, which makes a match slightly more likely.']],
    },
  },
  'sharpe-ratio-calculator': {
    fields: [area('v', 'Returns in per cent', '2.1, -0.5, 1.8, 3.2, -1.4, 0.9, 2.5, -0.2, 1.1, 1.9, -0.8, 2.2', { rows: 4 }), select('p', 'Each is for', [['12', 'A month'], ['252', 'A trading day'], ['52', 'A week'], ['4', 'A quarter'], ['1', 'A year']]), num('r', 'Safe interest (% a year)', 3, { min: -50, max: 100 })],
    run: ({ n, s }) => {
      const v = list(s.v, 'return').map((x) => x / 100);
      if (v.length < 2) throw new Error('Enter at least two returns.');
      if (v.some((x) => x < -1 || x > 1e6)) throw new Error('A return cannot be below -100%.');
      const k = Number(s.p);
      const rf = n.r / 100 / k;
      const m = v.reduce((a, b) => a + b, 0) / v.length;
      const sd = Math.sqrt(v.reduce((a, b) => a + (b - m) ** 2, 0) / (v.length - 1));
      if (sd < 1e-12) throw new Error('All returns are the same, so there is no risk to measure.');
      const down = Math.sqrt(v.reduce((a, b) => a + Math.min(0, b - rf) ** 2, 0) / v.length);
      let [w, top, dd] = [1, 1, 0];
      for (const x of v) { w *= 1 + x; top = Math.max(top, w); dd = Math.max(dd, 1 - w / top); }
      return { rows: [['Sharpe ratio (a year)', fix(((m - rf) / sd) * Math.sqrt(k), 3)], ['Sortino ratio (a year)', down ? fix(((m - rf) / down) * Math.sqrt(k), 3) : 'No losses'], ['Average return (a year)', percent(m * k * 100, 2)], ['Volatility (a year)', percent(sd * Math.sqrt(k) * 100, 2)], ['Total return', percent((w - 1) * 100, 2)], ['Largest drop', percent(dd * 100, 2)]] };
    },
    about: {
      seo: 'Sharpe Ratio Calculator with Sortino, Drawdown',
      intro: 'A Sharpe ratio calculator that sets the return of an investment against its ups and downs, and also shows Sortino ratio, volatility and largest drop.',
      notes: ['Sharpe = (average return − safe interest) ÷ standard deviation, brought to a year.', 'Sortino counts only the falls, not the rises.', 'Compare only figures for the same time span and the same steps.'],
      example: '12 monthly returns\nThe ratio for a year',
      faq: [['What is a good value?', 'Broad share markets have reached about 0.4 to 0.5 over many decades. Values above 2 rarely last.'], ['How many returns do I need?', 'Three years of monthly figures at least. With fewer, chance decides.'], ['Is this advice?', 'No. Past returns do not tell what comes next.']],
    },
  },
  /* ---- Earth and maps ------------------------------------------------------- */
  'map-scale-calculator': {
    fields: [text('s', 'Scale', '1:25000'), num('m', 'On the map', 4, { min: 0, max: 1e6 }), select('u', 'Unit', [['cm', 'cm'], ['mm', 'mm'], ['in', 'inches']]), num('r', 'Or in reality (km)', '', { min: 0, max: 1e6, optional: true })],
    run: ({ n, s }) => {
      const m = /^\s*(?:(\d+(?:\.\d+)?)\s*[:/]\s*)?(\d[\d,. ']*)\s*$/.exec(s.s);
      const k = m ? Number(m[2].replace(/[,. ']/g, '')) / Number(m[1] ?? 1) : NaN;
      if (!(k > 0) || k > 1e12) throw new Error('Write the scale like 1:25000.');
      const cm = n.m * { cm: 1, mm: 0.1, in: 2.54 }[s.u]!;
      const km = (cm * k) / 1e5;
      const rows: [string, Cell][] = [['In reality', km < 1 ? unit(km * 1000, 'm', 2) : unit(km, 'km', 4)], ['In miles', unit(km / 1.609344, 'mi', 4)], ['1 cm on the map is', k < 1e5 ? unit(k / 100, 'm', 2) : unit(k / 1e5, 'km', 3)], ['1 cm² on the map is', showNumber((k / 100) ** 2 / 1e4) + ' ha']];
      if (!Number.isNaN(n.r)) rows.push([`${plainNumber(n.r)} km on the map`, unit((n.r * 1e5) / k, 'cm', 3)]);
      return { rows };
    },
    about: {
      seo: 'Map Scale Calculator: Distance on the Ground',
      intro: 'A map scale calculator that turns centimetres or inches on a map into kilometres and miles, and the other way round, for any scale such as 1:25000.',
      notes: ['1:25,000 means that 1 cm on the map is 25,000 cm, so 250 m.', 'A “large” scale shows a small area with much detail.', 'Areas grow with the square of the scale.'],
      example: '4 cm at 1:25000\n1 km',
      faq: [['Which scale suits hiking?', '1:25,000 or 1:50,000.'], ['Is it exact for a map of the world?', 'No. Flat maps stretch, so the scale holds only in some places. Use the GPS distance calculator.'], ['What if I print or copy the map?', 'The number no longer fits, but a drawn scale bar grows along with it.']],
    },
  },
  'antipode-calculator': {
    fields: [text('p', 'Place (latitude, longitude)', '51.5074, -0.1278')],
    run: ({ s }) => {
      const [la, lo] = parseCoordinates(s.p);
      const [a, b] = [-la, lo > 0 ? lo - 180 : lo + 180];
      return { rows: [['Other side of the Earth', { show: `${dms(a, 'N', 'S')}, ${dms(b, 'E', 'W')}`, copy: `${fix(a, 6)}, ${fix(b, 6)}` }], ['As numbers', `${fix(a, 6)}, ${fix(b, 6)}`], ['Distance on the surface', unit(Math.PI * R, 'km', 0)], ['Straight through the Earth', unit(2 * R, 'km', 0)]] };
    },
    about: {
      seo: 'Antipode Calculator: Other Side of the Earth',
      intro: 'An antipode calculator that finds the point on the exact other side of the Earth for any coordinates: where you would come out if you dug straight down.',
      notes: ['The latitude changes its sign, and the longitude moves by 180°.', 'Only about 15 per cent of all land lies opposite to other land. The rest faces the sea.', 'Take the coordinates from a map: a right click in Google Maps shows them.'],
      example: 'London, 51.5074, -0.1278\n51.5074 S, 179.8722 E, near New Zealand',
      faq: [['Which cities are opposite to each other?', 'Nearly so: Madrid and Wellington, Taipei and Asunción, Shanghai and Buenos Aires.'], ['What lies opposite the USA?', 'Mostly the Indian Ocean.'], ['How long would a fall through the Earth take?', 'About 42 minutes, without air and with a very good drill.']],
    },
  },
  'horizon-distance-calculator': {
    fields: [num('h', 'Height of your eyes (m)', 1.7, { min: 0, max: 1e6 }), num('t', 'Height of the far object (m)', 0, { min: 0, max: 1e6 }), num('d', 'Distance to it (km)', '', { min: 0, max: 5000, optional: true }), check('r', 'Count the bending of light', true)],
    run: ({ n, b }) => {
      const Re = (R * 1000) / (b.r ? 1 - 0.13 : 1);
      const hor = (h: number) => Re * Math.acos(Re / (Re + h)) / 1000;
      const [a, c] = [hor(n.h), hor(n.t)];
      const rows: [string, Cell][] = [['Horizon', unit(a, 'km', 2)], ['In miles', unit(a / 1.609344, 'mi', 2)], ['In nautical miles', unit(a / 1.852, 'nmi', 2)], ['You see the object up to', unit(a + c, 'km', 2)]];
      if (!Number.isNaN(n.d)) {
        const rest = Math.max(0, n.d - a);
        const hid = rest / (Re / 1000) >= Math.PI / 2 ? NaN : Re / Math.cos((rest * 1000) / Re) - Re;
        rows.push(['Hidden at that distance', Number.isNaN(hid) ? 'Everything' : unit(hid, 'm', 2)], ['Still to be seen', Number.isNaN(hid) || hid >= n.t ? 'Nothing' : unit(n.t - hid, 'm', 2)]);
      }
      return { rows };
    },
    about: {
      seo: 'Horizon Distance and Earth Curvature Calculator',
      intro: 'A horizon calculator that tells how far you can see from a height, from where a mountain or ship comes into view, and how much the Earth hides of it.',
      notes: ['Distance ≈ 3.57 km × √height in metres, and 3.86 with the bending of light.', 'Air bends light downwards a little, so one sees about 7 per cent further than by geometry.', 'Haze often limits the view long before the curve of the Earth does.'],
      example: '1.7 m\nHorizon at 4.99 km',
      faq: [['How far do I see from 100 m?', 'About 38 km.'], ['Why do ships vanish from below?', 'The hull goes behind the curve of the Earth first, and the mast last.'], ['How far does radar or radio reach?', 'A little further than light, since radio waves bend more. Engineers count with 4.12 instead of 3.86.']],
    },
  },
  /* ---- Waves and rooms -------------------------------------------------------- */
  'antenna-length-calculator': {
    fields: [pos('f', 'Frequency (MHz)', 145, { max: 1e6 }), num('v', 'Shortening factor', 0.95, { min: 0.1, max: 1 })],
    run: ({ n }) => {
      const l = C / (n.f * 1e6);
      const m = (x: number) => (x < 1 ? unit(x * 100, 'cm', 2) : unit(x, 'm', 3));
      const k = l * n.v;
      return { rows: [['Wavelength', m(l)], ['Half-wave dipole', m(k / 2)], ['Each arm', m(k / 4)], ['Quarter-wave (ground plane)', m(k / 4)], ['5/8 wave', m(k * 0.625)], ['Full-wave loop', m(l * 1.02)], ['In feet: dipole', unit(k / 2 / 0.3048, 'ft', 2)]] };
    },
    about: {
      seo: 'Antenna Length Calculator: Dipole, 1/4 Wave',
      intro: 'An antenna length calculator for half-wave dipoles, quarter-wave and 5/8 antennas and loops, from the frequency, with a shortening factor.',
      notes: ['A real antenna is a little shorter than the wave in space, by about 5 per cent for wire.', 'Rule of thumb for a dipole: 143 ÷ MHz in metres, or 468 ÷ MHz in feet.', 'Cut it slightly too long, measure, and shorten it step by step.'],
      example: '145 MHz\nDipole 98.21 cm',
      faq: [['Which length for Wi-Fi with 2.4 GHz?', 'About 3 cm for a quarter wave.'], ['Is longer better?', 'Not in general. An antenna works best when its length fits the wave.'], ['May I transmit with it?', 'Only on frequencies you are allowed to use, for example with an amateur radio licence.']],
    },
  },
  'link-budget-calculator': {
    fields: [pos('f', 'Frequency (MHz)', 2400, { max: 1e6 }), pos('d', 'Distance (km)', 1, { max: 1e9 }), num('p', 'Transmitter power (dBm)', 20, { min: -100, max: 100 }), num('a', 'Gain of the transmitting antenna (dBi)', 5, { min: -50, max: 100 }), num('b', 'Gain of the receiving antenna (dBi)', 5, { min: -50, max: 100 }), num('l', 'Losses in cables (dB)', 2, { min: 0, max: 200 }), num('s', 'Receiver needs (dBm)', -85, { min: -200, max: 50 })],
    run: ({ n }) => {
      const loss = 20 * Math.log10((4 * Math.PI * n.d * 1000 * n.f * 1e6) / C);
      const rx = n.p + n.a + n.b - n.l - loss;
      const far = n.d * 10 ** ((rx - n.s) / 20);
      return { rows: [['Loss on the way', `${fix(loss, 2)} dB`], ['Received', `${fix(rx, 2)} dBm`], ['Reserve', `${fix(rx - n.s, 2)} dB`], ['Transmitter power', sci(10 ** (n.p / 10), 'mW')], ['Farthest in free space', sci(far, 'km')], ['Fresnel zone in the middle', sci(0.5 * Math.sqrt((C / (n.f * 1e6)) * n.d * 1000), 'm')]], note: rx < n.s ? 'The signal is too weak. Use better antennas, more power or a shorter way.' : rx - n.s < 10 ? 'The link works, but 10 to 20 dB of reserve are wise for rain and trees.' : undefined, tone: rx < n.s ? 'error' : undefined };
    },
    about: {
      seo: 'Link Budget and Free Space Path Loss Calculator',
      intro: 'A link budget calculator for radio, Wi-Fi and LoRa links: free space path loss, received power, reserve, greatest distance and Fresnel zone.',
      notes: ['Free space loss = 20·log₁₀(4πd/λ). Double the distance costs 6 dB.', 'Received power = power + both gains − losses.', 'Keep 60 per cent of the Fresnel zone free of trees and roofs, not just the line of sight.'],
      example: '2,400 MHz over 1 km\n100.05 dB loss',
      faq: [['How do I turn watts into dBm?', '1 W is 30 dBm, 100 mW is 20 dBm. The decibel calculator does the rest.'], ['Why is my real range shorter?', 'Walls, trees and the ground take far more than free space.'], ['What does a LoRa receiver need?', 'About −137 dBm at spreading factor 12, and −123 dBm at 7.']],
    },
  },
  'room-mode-calculator': {
    fields: [pos('l', 'Length (m)', 5, { max: 1000 }), pos('w', 'Width (m)', 4, { max: 1000 }), pos('h', 'Height (m)', 2.5, { max: 1000 }), pos('r', 'Reverberation time (s)', 0.4, { max: 60 })],
    run: ({ n }) => {
      const c = 343.2;
      const v = n.l * n.w * n.h;
      const m: [number, string, string][] = [];
      for (let x = 0; x < 9; x++) for (let y = 0; y < 9; y++) for (let z = 0; z < 9; z++) { const k = [x, y, z].filter(Boolean).length; if (k) m.push([(c / 2) * Math.hypot(x / n.l, y / n.w, z / n.h), `${x}-${y}-${z}`, k === 1 ? 'Axial, strongest' : k === 2 ? 'Tangential' : 'Oblique, weakest']); }
      m.sort((a, b) => a[0] - b[0]);
      const ax = m.filter((x) => x[2][0] === 'A').slice(0, 12);
      const clash = ax.find((x, i) => i && x[0] - ax[i - 1][0] < x[0] * 0.05 && x[0] < 200);
      return { rows: [['Lowest resonance', unit(m[0][0], 'Hz', 1)], ['Schroeder frequency', unit(2000 * Math.sqrt(n.r / v), 'Hz', 0)], ['Volume', unit(v, 'm³', 2)]], table: { caption: 'Resonances', head: ['Frequency (Hz)', 'Mode', 'Kind'], rows: m.slice(0, 40).map(([f, a, b]) => [Number(fix(f, 1)), a, b]) }, note: clash ? `Two strong resonances lie close together near ${fix(clash[0], 0)} Hz. That note will boom.` : undefined };
    },
    about: {
      seo: 'Room Mode Calculator: Resonances and Bass',
      intro: 'A room mode calculator that lists the resonances of a room from its length, width and height, finds booming notes and gives the Schroeder frequency.',
      notes: ['The strongest resonances run between two opposite walls: f = 343 ÷ (2 × length).', 'Trouble comes where several fall on nearly the same frequency, as in a square room.', 'Above the Schroeder frequency there are so many that they no longer stand out.'],
      example: '5 × 4 × 2.5 m\nLowest at 34.3 Hz',
      faq: [['How do I tame them?', 'Move the speakers and the seat, then put thick bass absorbers in the corners.'], ['Which room is good?', 'One whose sides are no multiples of each other, such as 1 : 1.4 : 1.9.'], ['Does foam on the wall help?', 'Against echoes, yes. Against bass it is far too thin.']],
    },
  },
  'reverberation-time-calculator': {
    fields: [pos('v', 'Volume (m³)', 50, { max: 1e7 }), area('a', 'Surfaces: m² and absorption', '20 0.30 carpet\n20 0.05 plaster ceiling\n40 0.05 plaster walls\n5 0.10 windows\n6 0.50 curtains', { rows: 6 })],
    run: ({ n, s }) => {
      const x = linesOf(s.a).filter((l) => l.trim()).map((l, i) => { const m = /^\s*(\d+(?:\.\d+)?)[\s;,x]+(\d*\.?\d+)\s*(.*)$/.exec(l); if (!m || !(Number(m[1]) > 0) || !(Number(m[2]) <= 1)) throw new Error(`Line ${i + 1} must be an area and a value from 0 to 1, such as 20 0.30 carpet.`); return { s: Number(m[1]), a: Number(m[2]), t: m[3].trim() || `Surface ${i + 1}` }; });
      const S = x.reduce((a, b) => a + b.s, 0);
      const A = x.reduce((a, b) => a + b.s * b.a, 0);
      if (!(A > 0)) throw new Error('At least one surface must absorb some sound.');
      if (S > 1e12) throw new Error('The surfaces are too large.');
      const mean = A / S;
      const say = (t: number) => (t < 0.3 ? 'Very dry, as in a studio' : t < 0.6 ? 'Good for speech' : t < 1 ? 'Lively, still fine for speech' : t < 2.2 ? 'Good for music, tiring for speech' : 'Echoing, as in a church');
      const t = (0.161 * n.v) / A;
      return { rows: [['Reverberation time (Sabine)', unit(t, 's', 2)], ['By Eyring, for damped rooms', mean < 1 ? unit((0.161 * n.v) / (-S * Math.log(1 - mean)), 's', 2) : '0 s'], ['Sounds', say(t)], ['Absorption', unit(A, 'm²', 2)], ['Average absorption', fix(mean, 3)]], table: { caption: 'Share of each surface', head: ['Surface', 'Area (m²)', 'Value', 'Absorbs (m²)', 'Share (%)'], rows: x.map((y) => [y.t, y.s, y.a, Number(fix(y.s * y.a, 2)), Number(fix(((y.s * y.a) / A) * 100, 1))]) } };
    },
    about: {
      seo: 'Reverberation Time (RT60) Calculator',
      intro: 'A reverberation time calculator by Sabine and Eyring that shows how long sound lasts in a room and which surface takes away most of it.',
      notes: ['RT60 is the time until sound has fallen by 60 dB. Sabine: 0.161 × volume ÷ absorption.', 'Typical values at 500 Hz: concrete 0.02, plaster 0.05, wood floor 0.10, carpet 0.30, heavy curtain 0.50, acoustic panel 0.80 to 0.95.', 'Every material absorbs high notes and bass differently. Look up the values for the pitch that matters.'],
      example: '50 m³ with 12.5 m² of absorption\n0.64 s',
      faq: [['Which time is right for a classroom?', 'About 0.4 to 0.6 s, so that speech stays clear.'], ['Does furniture count?', 'Yes. A sofa takes about 1 m² per seat, a person 0.5 m². Add them as lines.'], ['Why are there two formulas?', 'Sabine gives too long a time for strongly damped rooms. Eyring corrects that.']],
    },
  },
  'bragg-law-calculator': {
    fields: [select('m', 'Work out', [['a', 'The angle'], ['d', 'The spacing']]), pos('l', 'Wavelength (nm)', 0.15406, { max: 1000 }), pos('d', 'Spacing of the planes (nm)', 0.3135, { max: 1000, when: (r) => r.m !== 'd' }), pos('t', 'Angle 2θ (degrees)', 28.44, { max: 180, when: (r) => r.m === 'd' })],
    run: ({ n, s }) => {
      if (s.m === 'd') { const d = n.l / (2 * Math.sin((n.t / 2) * (Math.PI / 180))); return { rows: [['Spacing', unit(d, 'nm', 5)], ['In ångström', unit(d * 10, 'Å', 4)]] }; }
      const rows: Cell[][] = [];
      for (let k = 1; k <= 20; k++) { const x = (k * n.l) / (2 * n.d); if (x > 1) break; const t = (Math.asin(x) * 180) / Math.PI; rows.push([k, Number(fix(t, 3)), Number(fix(2 * t, 3))]); }
      if (!rows.length) throw new Error('The wavelength is more than twice the spacing, so there is no reflection.');
      return { rows: [['Angle θ', `${fix(Number(rows[0][1]), 3)}°`], ['Angle 2θ', `${fix(Number(rows[0][2]), 3)}°`]], table: { caption: 'All orders', head: ['Order', 'θ (°)', '2θ (°)'], rows } };
    },
    about: {
      seo: 'Bragg’s Law Calculator for X-Ray Diffraction',
      intro: 'A Bragg’s law calculator that finds the angles of X-ray reflections from the spacing of crystal planes, or the spacing from a measured angle.',
      notes: ['nλ = 2d·sin θ. Waves from neighbouring planes strengthen each other at these angles.', 'Copper Kα radiation, the most common, has 0.15406 nm.', 'Diffractometers show 2θ, twice the angle in the formula.'],
      example: '0.15406 nm, spacing 0.3135 nm (silicon 111)\n2θ = 28.45°',
      faq: [['How do I get the lattice constant?', 'For cubic crystals a = d × √(h² + k² + l²).'], ['Why does visible light not work?', 'Its waves are over a thousand times longer than the spacing in crystals.'], ['What is the order n?', 'How many whole waves the longer way holds. Mostly only the first is seen clearly.']],
    },
  },
  'radiation-dose-calculator': {
    fields: [pos('r', 'Dose rate', 10, { max: 1e12 }), select('u', 'Unit', [['1', 'µSv/h'], ['1000', 'mSv/h'], ['10', 'mrem/h']]), pos('a', 'Measured at (m)', 1, { max: 1e6 }), pos('d', 'You are at (m)', 2, { max: 1e6 }), pos('t', 'For (hours)', 1, { max: 1e6 }), num('h', 'Shield: half-value layers', 0, { min: 0, max: 100 })],
    run: ({ n, s }) => {
      const rate = (n.r * Number(s.u) * (n.a / n.d) ** 2) / 2 ** n.h;
      const dose = rate * n.t;
      const cmp: [number, string][] = [[0.1, 'a banana'], [5, 'a dental X-ray'], [20, 'an X-ray of the chest'], [50, 'a flight across the Atlantic'], [2400, 'a year of natural radiation'], [7000, 'a CT scan of the chest'], [20000, 'the yearly limit for workers']];
      const near = cmp.reduce((a, b) => (Math.abs(Math.log(b[0] / dose)) < Math.abs(Math.log(a[0] / dose)) ? b : a));
      const show = (x: number) => (x >= 1e6 ? sci(x / 1e6, 'Sv') : x >= 1000 ? sci(x / 1000, 'mSv') : sci(x, 'µSv'));
      return { rows: [['Dose', show(dose)], ['Dose rate at your place', { ...show(rate), show: `${show(rate).show}/h` }], ['Compared', `${showNumber(dose / near[0])} × ${near[1]}`], ['Time until 1 mSv', sci(1000 / rate, 'h')]], note: dose > 100_000 ? 'Such a dose harms health at once. This is a sum for learning, not for planning real work.' : undefined, tone: dose > 100_000 ? 'error' : undefined };
    },
    about: {
      seo: 'Radiation Dose Calculator: Distance, Time, Shield',
      intro: 'A radiation dose calculator that shows how distance, time and shielding change the dose from a small source, and compares it with everyday doses.',
      notes: ['Twice the distance gives a quarter of the dose. That holds for small sources, without scattered radiation.', 'A half-value layer halves the radiation: for cobalt-60 about 1.2 cm of lead or 6 cm of concrete.', 'The limit for the public is 1 mSv a year on top of nature and medicine.'],
      example: '10 µSv/h at 1 m, you at 2 m for 1 h\n2.5 µSv',
      faq: [['How much radiation do we get anyway?', 'About 2.4 mSv a year on average, from the ground, the air, food and space.'], ['What is the difference between sievert and gray?', 'Gray measures the energy taken up, sievert the harm it does. For gamma rays both numbers are equal.'], ['Can I use this for safety at work?', 'No. Ask the radiation protection officer. Real sources need measurements.']],
    },
  },
  'photon-energy-calculator': {
    fields: [select('m', 'You know', [['nm', 'Wavelength (nm)'], ['ev', 'Energy (eV)'], ['thz', 'Frequency (THz)']]), pos('v', 'Value', 550, { max: 1e30 })],
    run: ({ n, s }) => {
      const [h, e] = [6.62607015e-34, 1.602176634e-19];
      const J = s.m === 'nm' ? (h * C) / (n.v * 1e-9) : s.m === 'ev' ? n.v * e : h * n.v * 1e12;
      const l = (h * C) / J;
      if (!(l > 0) || !Number.isFinite(J) || J < 1e-60) throw new Error('This value lies outside of what can be worked out.');
      const nm = l * 1e9;
      const bands: [number, string][] = [[0.01, 'Gamma rays'], [10, 'X-rays'], [380, 'Ultraviolet'], [450, 'Violet light'], [495, 'Blue light'], [570, 'Green light'], [590, 'Yellow light'], [620, 'Orange light'], [750, 'Red light'], [1e6, 'Infrared'], [1e9, 'Microwaves']];
      return { rows: [['Energy', sci(J / e, 'eV')], ['In joules', sci(J, 'J')], ['Per mole', sci((J * 6.02214076e23) / 1000, 'kJ/mol')], ['Wavelength', sci(nm, 'nm')], ['Frequency', sci(J / h / 1e12, 'THz')], ['Kind', bands.find(([x]) => nm < x)?.[1] ?? 'Radio waves']] };
    },
    about: {
      seo: 'Photon Energy Calculator: nm to eV and THz',
      intro: 'A photon energy calculator that converts between wavelength, frequency and energy in eV, joules and kJ per mole, and names the kind of radiation.',
      notes: ['E = h·c ÷ λ. In handy units: energy in eV = 1239.84 ÷ wavelength in nm.', 'The shorter the wave, the more energy each photon carries.', 'From about 10 eV on, light can knock electrons out of molecules.'],
      example: '550 nm\n2.254 eV, green light',
      faq: [['Is brighter light more energetic?', 'It has more photons. Each single one has the same energy at the same colour.'], ['Can phone radiation break molecules?', 'No. Its photons carry about 0.00001 eV, while chemical bonds need several eV.'], ['How many photons does a lamp send out?', 'Divide its light power in watts by the energy of one photon in joules.']],
    },
  },
  'laser-beam-calculator': {
    fields: [pos('l', 'Wavelength (nm)', 632.8, { max: 1e6 }), pos('w', 'Beam diameter (mm)', 1, { max: 1e4 }), pos('d', 'Distance (m)', 100, { max: 1e10 }), num('m', 'Beam quality M²', 1, { min: 1, max: 1000 }), pos('p', 'Power (mW)', 1, { max: 1e9 })],
    run: ({ n }) => {
      const w0 = (n.w / 2) * 1e-3;
      const zr = (Math.PI * w0 ** 2) / (n.m * n.l * 1e-9);
      const w = w0 * Math.hypot(1, n.d / zr);
      return { rows: [['Diameter at that distance', sci(2 * w * 1000, 'mm')], ['Divergence (full angle)', sci((2000 * n.m * n.l * 1e-9) / (Math.PI * w0), 'mrad')], ['Stays narrow for (Rayleigh)', sci(zr, 'm')], ['Peak intensity at the start', sci((2 * n.p) / (Math.PI * (w0 * 100) ** 2), 'mW/cm²')], ['Peak intensity there', sci((2 * n.p) / (Math.PI * (w * 100) ** 2), 'mW/cm²')]] };
    },
    about: {
      seo: 'Laser Beam Calculator: Spread and Divergence',
      intro: 'A laser beam calculator that shows how wide a Gaussian beam gets with distance, with divergence, Rayleigh length and intensity.',
      notes: ['A thin beam spreads faster than a wide one. That is why beams are widened before they travel far.', 'The Rayleigh length is where the area of the beam has doubled.', 'Diameters are measured where the intensity has dropped to 13.5 per cent (1/e²).'],
      example: '632.8 nm, 1 mm, 100 m\n80.6 mm',
      faq: [['What is M²?', 'How close the beam is to the ideal. Good lasers have 1.0 to 1.3, strong diodes 20 or more.'], ['How wide is a laser on the Moon?', 'Several kilometres, even if a telescope widens the beam first.'], ['Is 1 mW safe?', 'It is the limit of class 2 for visible light, where blinking protects the eye. Never point it at people or aircraft.']],
    },
  },
  'heat-transfer-calculator': {
    fields: [area('l', 'Layers: cm and conductivity (W/mK)', '1.5 0.5 plaster\n24 0.8 brick\n14 0.035 insulation\n1 0.9 render', { rows: 6 }), pos('a', 'Area (m²)', 10, { max: 1e7 }), num('i', 'Inside (°C)', 20, { min: -273, max: 5000 }), num('o', 'Outside (°C)', -5, { min: -273, max: 5000 })],
    run: ({ n, s }) => {
      const x = linesOf(s.l).filter((l) => l.trim()).map((l, i) => { const m = /^\s*(\d+(?:\.\d+)?)[\s;,]+(\d*\.?\d+)\s*(.*)$/.exec(l); if (!m || !(Number(m[1]) > 0) || !(Number(m[2]) > 0)) throw new Error(`Line ${i + 1} must be a thickness and a conductivity, such as 14 0.035 insulation.`); return { d: Number(m[1]) / 100, k: Number(m[2]), t: m[3].trim() || `Layer ${i + 1}` }; });
      if (!x.length) throw new Error('Enter at least one layer.');
      const [ri, ro] = [0.13, 0.04];
      const Rt = ri + ro + x.reduce((a, b) => a + b.d / b.k, 0);
      if (!Number.isFinite(Rt)) throw new Error('One of the layers is too thick.');
      const q = (n.i - n.o) / Rt;
      let t = n.i - q * ri;
      const rows = x.map((y): Cell[] => { const t0 = t; t -= (q * y.d) / y.k; return [y.t, Number(fix(y.d / y.k, 3)), Number(fix(t0, 1)), Number(fix(t, 1))]; });
      return { rows: [['U-value', unit(1 / Rt, 'W/m²K', 3)], ['R-value (metric)', unit(Rt, 'm²K/W', 3)], ['R-value (US)', fix(Rt * 5.678263, 1)], ['Heat lost now', unit(q * n.a, 'W', 0)], ['In a day', unit((q * n.a * 24) / 1000, 'kWh', 2)], ['Inner surface', unit(n.i - q * ri, '°C', 1)]], table: { caption: 'Through the wall', head: ['Layer', 'Resistance', 'Warm side (°C)', 'Cold side (°C)'], rows } };
    },
    about: {
      seo: 'Wall Temperature Calculator: Layer by Layer',
      intro: 'A wall temperature calculator that shows how warm each layer of a wall is and its inner surface, to judge mould and condensation, with the heat lost.',
      notes: ['Resistance = thickness ÷ conductivity. The U-value is 1 ÷ the sum of all, with 0.13 inside and 0.04 outside for the air.', 'Typical W/mK: insulation 0.035, wood 0.13, aerated concrete 0.12, brick 0.8, concrete 2.1.', 'If the inner surface is below about 12.6 °C at 20 °C, mould can grow.'],
      example: 'Brick wall with 14 cm of insulation\nU = 0.222 W/m²K',
      faq: [['What is a good U-value?', 'New walls have about 0.15 to 0.28, old brick walls 1.4 and more, triple glazing 0.7.'], ['Does twice the insulation halve the loss?', 'Nearly, for the part that comes from insulation. Each further centimetre brings less.'], ['Where does water condense?', 'Where the temperature inside the wall falls below the dew point. The table shows the course.']],
    },
  },
};

export default specs;
