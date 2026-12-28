import { fix, num, pairs, pos, select, showNumber, text, unit, type Cell, type Specs } from './engine';
import { ELEMENTS } from '../data/elements';
import { tidy } from '../utils/numberInput';

const G = 9.80665;
const R = 8.314462618;
const C = 299792458;
const BIG_G = 6.6743e-11;
const rad = (d: number) => (d * Math.PI) / 180;
const deg = (r: number) => (r * 180) / Math.PI;
const nan = Number.isNaN;

export const ok = (n: number) => {
  if (!Number.isFinite(n)) throw new Error('The result is out of range. Check the size of the numbers.');
  return n;
};
/** 0.0047, 'F' → 4.7 mF. Copies the plain number. */
const PREFIX: [number, string][] = [[1e12, 'T'], [1e9, 'G'], [1e6, 'M'], [1e3, 'k'], [1, ''], [1e-3, 'm'], [1e-6, 'µ'], [1e-9, 'n'], [1e-12, 'p']];
export const si = (n: number, u: string): Cell => {
  ok(n);
  const a = Math.abs(n);
  const [k, p] = PREFIX.find(([f]) => a >= f * 0.9999999) ?? (a === 0 ? [1, ''] : PREFIX[PREFIX.length - 1]);
  return { show: `${showNumber(Number((n / k).toPrecision(5)))} ${p}${u}`, copy: String(tidy(n)) };
};
const scale = (k: string, label: string, options: [string, string][], opts = {}) => select(k, label, options, undefined, opts);
/** Exactly `want` of the optional fields must be filled in. */
export const known = (n: Record<string, number>, keys: string[], want: number, what: string) => {
  const have = keys.filter((k) => !nan(n[k]));
  if (have.length !== want) throw new Error(`Fill in ${what}, and leave the rest blank.`);
};
const list = (s: string, what: string) => {
  const v = s.split(/[\s,;]+/).filter(Boolean).map((t) => {
    const m = /^(\d*\.?\d+(?:e[-+]?\d+)?)([pnuµmkMG]?)(?:Ω|ohms?|F|H)?$/.exec(t);
    if (!m) throw new Error(`“${t.slice(0, 30)}” is not a value. Write ${what} like 220, 4.7k or 1M.`);
    return Number(m[1]) * ({ p: 1e-12, n: 1e-9, u: 1e-6, µ: 1e-6, m: 1e-3, k: 1e3, M: 1e6, G: 1e9 }[m[2]] ?? 1);
  });
  if (!v.length) throw new Error('Enter at least one value.');
  if (v.length > 200) throw new Error('Enter at most 200 values.');
  if (v.some((x) => !(x > 0))) throw new Error('Every value must be greater than zero.');
  return v;
};
export const optional = { optional: true, gt: 0 };

/* ---- Resistors ---------------------------------------------------------------- */

const COLOURS = pairs(['Black', 'Brown', 'Red', 'Orange', 'Yellow', 'Green', 'Blue', 'Violet', 'Grey', 'White', 'Gold', 'Silver']);
const BANDS = COLOURS.map(([name]) => name);
const HEX = ['#1b1b1b', '#7b4a21', '#d22f27', '#ee7f1a', '#f2c81f', '#2e8b3d', '#2459b5', '#7d3fa8', '#8a8f94', '#ffffff', '#c9a227', '#b8bcc2'];
const TOL: Record<string, string> = { Brown: '1', Red: '2', Green: '0.5', Blue: '0.25', Violet: '0.1', Grey: '0.05', Gold: '5', Silver: '10' };
const digit = (k: string, label: string, at: string, when?: (r: Record<string, string>) => boolean) => select(k, label, COLOURS.slice(0, 10), at, { when });
const resistorSvg = (bands: number[]) =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 320 90" width="320" height="90"><path d="M0 45H320" stroke="#8a8f94" stroke-width="6"/><rect x="50" y="12" width="220" height="66" rx="22" fill="#e6d3ab" stroke="#b79f6b"/>${bands.map((b, i) => `<rect x="${i === bands.length - 1 ? 228 : 82 + i * 28}" y="12" width="14" height="66" fill="${HEX[b]}" stroke="#00000033"/>`).join('')}</svg>`;
const E24 = [10, 11, 12, 13, 15, 16, 18, 20, 22, 24, 27, 30, 33, 36, 39, 43, 47, 51, 56, 62, 68, 75, 82, 91];
export const nearestE24 = (v: number, up = false) => {
  const d = 10 ** Math.floor(Math.log10(v));
  const all = [...E24.map((x) => (x / 10) * d), 10 * d];
  return tidy(up ? all.find((x) => x >= v * (1 - 1e-9))! : all.reduce((a, b) => (Math.abs(b - v) < Math.abs(a - v) ? b : a)));
};

/* ---- Chemistry ------------------------------------------------------------------ */

const BY_SYMBOL = new Map(ELEMENTS.map((e) => [e[1], e]));
/** Counts atoms in H2O, Ca(OH)2, CuSO4·5H2O and [Fe(CN)6]4-. */
export function parseFormula(source: string): Map<string, number> {
  const s = source.replace(/[₀-₉]/g, (c) => String(c.charCodeAt(0) - 0x2080)).replace(/\s+/g, '').replace(/\^?[0-9]*[+-]$/, (m) => (/^\^/.test(m) ? '' : m.replace(/[+-]$/, '')));
  if (!s) throw new Error('Enter a chemical formula, such as H2O.');
  if (s.length > 200) throw new Error('Keep the formula under 200 characters.');
  const out = new Map<string, number>();
  for (const part of s.split(/[·•*.]/)) {
    const lead = /^\d+/.exec(part)?.[0] ?? '';
    let i = lead.length;
    if (i === part.length) throw new Error('Each part of the formula needs at least one element.');
    const group = (close: string): Map<string, number> => {
      const here = new Map<string, number>();
      const add = (m: Map<string, number>, k: number) => m.forEach((v, e) => here.set(e, (here.get(e) ?? 0) + v * k));
      const count = () => {
        const m = /^\d+/.exec(part.slice(i));
        i += m?.[0].length ?? 0;
        return m ? Number(m[0]) : 1;
      };
      while (i < part.length) {
        const c = part[i];
        if (c === '(' || c === '[') {
          i++;
          const inner = group(c === '(' ? ')' : ']');
          add(inner, count());
        } else if (c === close) {
          i++;
          return here;
        } else {
          const m = /^[A-Z][a-z]?/.exec(part.slice(i))?.[0] ?? '';
          const el = BY_SYMBOL.has(m) ? m : BY_SYMBOL.has(m[0]) ? m[0] : '';
          if (!el) throw new Error(`There is no element “${part.slice(i, i + 2)}”. Symbols start with a capital letter, as in NaCl.`);
          i += el.length;
          add(new Map([[el, 1]]), count());
        }
      }
      if (close) throw new Error(`Add the missing “${close}” to the formula.`);
      return here;
    };
    group('').forEach((v, e) => out.set(e, (out.get(e) ?? 0) + v * Number(lead || 1)));
  }
  const n = [...out.values()].reduce((a, b) => a + b, 0);
  if (!(n > 0) || n > 1e6) throw new Error('Check the numbers in the formula. It needs between 1 and 1,000,000 atoms.');
  return out;
}
export const mass = (f: Map<string, number>) => [...f].reduce((a, [e, n]) => a + BY_SYMBOL.get(e)![3] * n, 0);

/* ---- DNA -------------------------------------------------------------------------- */

const CODE = 'FFLLSSSSYY**CC*WLLLLPPPPHHQQRRRRIIIMTTTTNNKKSSRRVVVVAAAADDEEGGGG';
const AMINO: Record<string, string> = { A: 'Ala', R: 'Arg', N: 'Asn', D: 'Asp', C: 'Cys', Q: 'Gln', E: 'Glu', G: 'Gly', H: 'His', I: 'Ile', L: 'Leu', K: 'Lys', M: 'Met', F: 'Phe', P: 'Pro', S: 'Ser', T: 'Thr', W: 'Trp', Y: 'Tyr', V: 'Val', '*': 'Stop' };
const sequence = (s: string) => {
  const q = s.replace(/^>.*$/gm, '').replace(/[\s\d]/g, '').toUpperCase();
  if (!q) throw new Error('Enter a DNA or RNA sequence, such as ATGGCC.');
  if (q.length > 1e6) throw new Error('Keep the sequence under 1,000,000 bases.');
  const bad = /[^ACGTUNRYSWKMBDHV]/.exec(q);
  if (bad) throw new Error(`“${bad[0]}” is not a base. Use A, C, G, T or U, or IUPAC codes such as N.`);
  return q;
};

/* ---- Weather ------------------------------------------------------------------------ */

const toC = (t: number, u: string) => (u === 'F' ? ((t - 32) * 5) / 9 : t);
const both = (c: number): Cell => ({ show: `${fix(c, 1)} °C (${fix((c * 9) / 5 + 32, 1)} °F)`, copy: String(fix(c, 1)) });

const specs: Specs = {
  'ohms-law-calculator': {
    lead: false,
    fields: [num('v', 'Voltage (V)', 12, optional), num('i', 'Current (A)', '', optional), num('r', 'Resistance (Ω)', 220, optional), num('p', 'Power (W)', '', optional)],
    run: ({ n }) => {
      known(n, ['v', 'i', 'r', 'p'], 2, 'exactly two of the four values');
      let { v, i, r, p } = n;
      if (!nan(v) && !nan(i)) { r = v / i; p = v * i; }
      else if (!nan(v) && !nan(r)) { i = v / r; p = (v * v) / r; }
      else if (!nan(v) && !nan(p)) { i = p / v; r = (v * v) / p; }
      else if (!nan(i) && !nan(r)) { v = i * r; p = i * i * r; }
      else if (!nan(i) && !nan(p)) { v = p / i; r = p / (i * i); }
      else { v = Math.sqrt(p * r); i = Math.sqrt(p / r); }
      return { rows: [['Voltage', si(v, 'V')], ['Current', si(i, 'A')], ['Resistance', si(r, 'Ω')], ['Power', si(p, 'W')]] };
    },
    about: {
      seo: 'Ohm’s Law Calculator: Volts, Amps, Ohms, Watts',
      intro: 'An Ohm’s law calculator: enter any two of voltage, current, resistance and power, and get the other two with sensible unit prefixes.',
      how: ['Fill in the two values you know and clear the other two.', 'Read all four results.', 'Copy a result to get it as a plain number in volts, amps, ohms or watts.'],
      notes: ['V = I × R and P = V × I. Every other form follows from these two.', 'For alternating current it holds as written only for purely resistive loads such as heaters.', 'Choose a resistor rated for at least twice the power shown.'],
      example: '12 V across 220 Ω\n54.545 mA, 654.55 mW',
      faq: [
        ['What is Ohm’s law?', 'The current through a conductor is proportional to the voltage across it: I = V ÷ R.'],
        ['How do I work out amps from watts?', 'Divide the watts by the volts. A 60 W lamp on 230 V draws about 0.26 A.'],
        ['Does it work for LEDs?', 'Not for the LED itself, whose resistance changes with current. Use the LED resistor calculator for the resistor next to it.'],
      ],
    },
  },
  'resistor-color-code-calculator': {
    fields: [select('n', 'Bands', [['4', '4 bands'], ['5', '5 bands']]), digit('a', '1st band', 'Yellow'), digit('b', '2nd band', 'Violet'), digit('c', '3rd band', 'Black', (r) => r.n === '5'), select('m', 'Multiplier', COLOURS, 'Red'), select('t', 'Tolerance', COLOURS.filter(([name]) => name in TOL), 'Gold')],
    run: ({ s }) => {
      const at = (x: string) => BANDS.indexOf(x);
      const digits = s.n === '5' ? [s.a, s.b, s.c] : [s.a, s.b];
      const m = at(s.m);
      const v = tidy(Number(digits.map(at).join('')) * 10 ** (m === 10 ? -1 : m === 11 ? -2 : m));
      const t = Number(TOL[s.t]) / 100;
      return { rows: [['Resistance', si(v, 'Ω')], ['Tolerance', `±${TOL[s.t]}%`], ['Lowest', si(v * (1 - t), 'Ω')], ['Highest', si(v * (1 + t), 'Ω')]], svg: resistorSvg([...digits, s.m, s.t].map(at)) };
    },
    about: {
      seo: 'Resistor Color Code Calculator: 4 and 5 Band',
      intro: 'A resistor color code calculator for 4-band and 5-band resistors that shows the resistance, tolerance and range, with a drawing to compare against.',
      how: ['Hold the resistor with the tolerance band, usually gold or silver and set apart, on the right.', 'Choose the colour of each band from left to right.', 'Read the value and check it against the drawing.'],
      notes: ['The first two bands (three on 5-band parts) are digits, the next is the number of zeros, and the last is the tolerance.', 'Gold and silver as multipliers divide by 10 and 100.', 'If the value looks odd, you may be reading the resistor backwards.'],
      example: 'Yellow, violet, red, gold\n4.7 kΩ ±5%',
      faq: [
        ['How do I know which end to start from?', 'The tolerance band is usually spaced further from the others, and gold or silver never comes first.'],
        ['What is the code for 10 kΩ?', 'Brown, black, orange on a 4-band resistor, and brown, black, black, red on a 5-band one, plus the tolerance.'],
        ['What does a sixth band mean?', 'The temperature coefficient. Read the first five bands as on a 5-band resistor.'],
      ],
    },
  },
  'led-resistor-calculator': {
    fields: [pos('v', 'Supply voltage (V)', 12), pos('f', 'LED forward voltage (V)', 2, { hint: 'Red about 2, green and blue about 3.2, white about 3.' }), pos('i', 'LED current (mA)', 20), num('k', 'LEDs in series', 1, { min: 1, max: 1000, int: true })],
    run: ({ n }) => {
      const drop = n.v - n.f * n.k;
      if (!(drop > 0)) throw new Error(`The LEDs need ${showNumber(tidy(n.f * n.k))} V, so the supply must be higher than that.`);
      const r = drop / (n.i / 1000);
      const std = nearestE24(r, true);
      const i = drop / std;
      return { rows: [['Resistor needed', si(r, 'Ω')], ['Next standard value (E24)', si(std, 'Ω')], ['Current with that value', si(i, 'A')], ['Power in the resistor', si(i * i * std, 'W')], ['Suggested rating', [0.125, 0.25, 0.5, 1, 2, 3, 5, 10].find((w) => w >= 2 * i * i * std) ? `${[0.125, 0.25, 0.5, 1, 2, 3, 5, 10].find((w) => w >= 2 * i * i * std)} W` : 'Above 10 W: use an LED driver'], ['Most LEDs in series', Math.max(0, Math.ceil(n.v / n.f) - 1)]] };
    },
    about: {
      seo: 'LED Resistor Calculator for Series LEDs',
      intro: 'An LED resistor calculator that gives the series resistor for one or more LEDs, the next standard value, the real current and the power rating.',
      notes: ['R = (supply − LED voltage × number of LEDs) ÷ current.', 'The suggested part is the next higher E24 value, so the current never exceeds the one you asked for.', 'The rating leaves a factor of two so that the resistor stays cool.'],
      example: '12 V, 2 V, 20 mA\n500 Ω, use 510 Ω',
      faq: [
        ['Why does an LED need a resistor?', 'Its current rises steeply with voltage. Without something to limit it, a small excess voltage destroys the LED.'],
        ['Can I put LEDs in parallel on one resistor?', 'Better not. Small differences between LEDs make one take most of the current. Give each branch its own resistor.'],
        ['What forward voltage should I use?', 'The one in the data sheet. Typical values are 1.8 to 2.2 V for red and yellow and 3 to 3.4 V for green, blue and white.'],
      ],
    },
  },
  'voltage-divider-calculator': {
    fields: [pos('v', 'Input voltage (V)', 5), pos('a', 'R1 (Ω)', 10000), pos('b', 'R2 (Ω)', 20000), num('l', 'Load across R2 (Ω)', '', optional)],
    run: ({ n }) => {
      const r2 = nan(n.l) ? n.b : (n.b * n.l) / (n.b + n.l);
      const i = n.v / (n.a + r2);
      return { rows: [['Output voltage', si(i * r2, 'V')], ['Ratio', fix(r2 / (n.a + r2), 6)], ['Current drawn', si(i, 'A')], ['Power in total', si(n.v * i, 'W')], ['Output resistance', si((n.a * n.b) / (n.a + n.b), 'Ω')], ...(nan(n.l) ? [] : ([['Without the load', si((n.v * n.b) / (n.a + n.b), 'V')]] as [string, Cell][]))] };
    },
    about: {
      intro: 'A voltage divider calculator for two resistors that shows the output voltage, the current drawn, and how much a load pulls the output down.',
      notes: ['Output = input × R2 ÷ (R1 + R2), with R2 between the output and ground.', 'A load in parallel with R2 lowers the output. Keep the load at least ten times R2.', 'A divider is for signals and references, not for powering anything.'],
      example: '5 V with 10 kΩ and 20 kΩ\n3.3333 V',
      faq: [
        ['How do I get 3.3 V from 5 V for a logic input?', '10 kΩ and 20 kΩ give 3.33 V, which suits a 3.3 V input on slow signals.'],
        ['Can I power a device from a voltage divider?', 'No. The output changes with every change in load. Use a voltage regulator.'],
        ['Should I use large or small resistors?', 'Large ones waste less current, small ones are less disturbed by the load. A few kΩ to 100 kΩ is common.'],
      ],
    },
  },
  'series-parallel-calculator': {
    fields: [select('kind', 'Component', [['r', 'Resistors'], ['l', 'Inductors'], ['c', 'Capacitors']]), text('list', 'Values', '100, 220, 470', { hint: 'With or without prefixes: 220, 4.7k, 100n.' })],
    run: ({ s }) => {
      const v = list(s.list, 'values');
      const sum = v.reduce((a, b) => a + b, 0);
      const par = 1 / v.reduce((a, b) => a + 1 / b, 0);
      const u = { r: 'Ω', l: 'H', c: 'F' }[s.kind]!;
      const [ser, pa] = s.kind === 'c' ? [par, sum] : [sum, par];
      return { rows: [['In series', si(ser, u)], ['In parallel', si(pa, u)], ['Components', v.length]] };
    },
    about: {
      seo: 'Series and Parallel Resistor Calculator',
      intro: 'A series and parallel resistor calculator that also combines capacitors and inductors, for any number of values typed with or without prefixes.',
      notes: ['Resistors and inductors add up in series; in parallel their reciprocals add up.', 'Capacitors are the other way round: they add up in parallel.', 'Prefixes p, n, u, m, k, M and G are understood. Lower-case m is milli and capital M is mega.'],
      example: '100, 220, 470 Ω\nSeries 790 Ω, parallel 59.976 Ω',
      faq: [
        ['How do I combine two resistors in parallel?', 'Multiply them and divide by their sum. Two equal ones give half the value.'],
        ['Why are capacitors different?', 'In parallel their plate areas add up, so the capacitance grows. In series the gaps add up, so it shrinks.'],
        ['Can I use this for a mixed circuit?', 'Yes, in steps. Work out each parallel group first, then add the results in series.'],
      ],
    },
  },
  'rc-time-constant-calculator': {
    fields: [pos('r', 'Resistance', 10), scale('ru', 'Unit', [['1e3', 'kΩ'], ['1', 'Ω'], ['1e6', 'MΩ']]), pos('c', 'Capacitance', 100), scale('cu', 'Unit of C', [['1e-6', 'µF'], ['1e-9', 'nF'], ['1e-12', 'pF'], ['1e-3', 'mF']]), pos('v', 'Supply voltage (V)', 5), num('t', 'After (seconds)', 1, { min: 0 })],
    run: ({ n, s }) => {
      const tau = n.r * Number(s.ru) * n.c * Number(s.cu);
      const f = Math.exp(-n.t / tau);
      return { rows: [['Time constant τ', si(tau, 's')], ['Fully charged (5 τ)', si(5 * tau, 's')], ['Charging voltage then', si(n.v * -Math.expm1(-n.t / tau), 'V')], ['Discharging voltage then', si(n.v * f, 'V')], ['Time to half', si(tau * Math.LN2, 's')], ['Cut-off frequency', si(1 / (2 * Math.PI * tau), 'Hz')]] };
    },
    about: {
      seo: 'RC Time Constant and Filter Cut-off Calculator',
      intro: 'An RC time constant calculator that shows how fast a capacitor charges or discharges through a resistor, and the cut-off frequency of the filter.',
      notes: ['τ = R × C. After one time constant a charging capacitor reaches 63.2% of the supply.', 'After five it is above 99%, which counts as full.', 'The cut-off frequency 1 ÷ (2πRC) is the same for a low-pass and a high-pass filter made from the two parts.'],
      example: '10 kΩ and 100 µF\nτ = 1 s, full after 5 s, cut-off 159.15 mHz',
      faq: [
        ['What is a time constant?', 'The time in which the gap to the final voltage shrinks to about 37% of what it was.'],
        ['How do I choose parts for a delay?', 'Pick a capacitor first, then R = delay ÷ C, adjusted for the threshold of the circuit that reads the voltage.'],
        ['Why does my circuit take longer?', 'Electrolytic capacitors are often 20% off their marked value, and large ones leak.'],
      ],
    },
  },
  'reactance-calculator': {
    fields: [pos('f', 'Frequency (Hz)', 1000), pos('c', 'Capacitance (µF)', 1), pos('l', 'Inductance (mH)', 10), num('r', 'Series resistance (Ω)', 50, { min: 0 })],
    run: ({ n }) => {
      const w = 2 * Math.PI * n.f;
      const xc = 1 / (w * n.c * 1e-6);
      const xl = w * n.l * 1e-3;
      const x = xl - xc;
      return { rows: [['Capacitive reactance', si(xc, 'Ω')], ['Inductive reactance', si(xl, 'Ω')], ['Net reactance', si(x, 'Ω')], ['Impedance in series', si(Math.hypot(n.r, x), 'Ω')], ['Phase angle', unit(deg(Math.atan2(x, n.r)), '°', 3)], ['Resonant frequency', si(1 / (2 * Math.PI * Math.sqrt(n.c * 1e-6 * n.l * 1e-3)), 'Hz')]], note: x > 0 ? 'The circuit is inductive: current lags voltage.' : x < 0 ? 'The circuit is capacitive: current leads voltage.' : 'The circuit is at resonance.' };
    },
    about: {
      seo: 'Reactance and Impedance Calculator (RLC)',
      intro: 'A reactance calculator for a capacitor and an inductor at a given frequency, with the impedance, phase angle and resonance of the series circuit.',
      notes: ['Xc = 1 ÷ (2πfC) falls with frequency and XL = 2πfL rises with it.', 'Impedance of the series circuit is √(R² + (XL − Xc)²).', 'At resonance the two cancel out and only the resistance is left.'],
      example: '1 kHz, 1 µF, 10 mH\nXc 159.15 Ω, XL 62.832 Ω',
      faq: [
        ['What is the difference between resistance and reactance?', 'Resistance turns energy into heat. Reactance stores it and gives it back each cycle, which shifts current against voltage.'],
        ['What is impedance?', 'The total opposition to alternating current: resistance and reactance combined at right angles.'],
        ['What is resonance used for?', 'Tuning radios, filters and wireless chargers, which all pick out one frequency.'],
      ],
    },
  },
  'lc-resonance-calculator': {
    fields: [num('l', 'Inductance (µH)', 100, optional), num('c', 'Capacitance (pF)', 253, optional), num('f', 'Frequency (kHz)', '', optional)],
    run: ({ n }) => {
      known(n, ['l', 'c', 'f'], 2, 'exactly two of the three values');
      let [l, c, f] = [n.l * 1e-6, n.c * 1e-12, n.f * 1e3];
      if (nan(f)) f = 1 / (2 * Math.PI * Math.sqrt(l * c));
      else if (nan(l)) l = 1 / ((2 * Math.PI * f) ** 2 * c);
      else c = 1 / ((2 * Math.PI * f) ** 2 * l);
      return { rows: [['Resonant frequency', si(f, 'Hz')], ['Inductance', si(l, 'H')], ['Capacitance', si(c, 'F')], ['Characteristic impedance', si(Math.sqrt(l / c), 'Ω')], ['Period', si(1 / f, 's')]] };
    },
    about: {
      seo: 'LC Resonance Calculator: Find f, L or C',
      intro: 'An LC resonance calculator that finds the resonant frequency of a coil and capacitor, or the missing part for a frequency you want to tune to.',
      how: ['Fill in two of the three values and clear the third.', 'Read the missing one, with the impedance of the tank circuit.', 'Copy a result to get it in base units: hertz, henries or farads.'],
      notes: ['f = 1 ÷ (2π√(LC)).', 'Real coils have some capacitance of their own, and boards add more, so expect to trim the result.', 'It is the same for series and parallel circuits as long as losses are small.'],
      example: '100 µH and 253 pF\n1.0006 MHz',
      faq: [
        ['What happens at resonance?', 'Energy swings between the coil and the capacitor. A series circuit then has its lowest impedance and a parallel one its highest.'],
        ['How do I tune over a range?', 'Use a variable capacitor. Halving the frequency needs four times the capacitance.'],
        ['What is the characteristic impedance?', '√(L ÷ C). Divided by the loss resistance it gives the quality factor of a series circuit.'],
      ],
    },
  },
  'decibel-calculator': {
    fields: [select('kind', 'Ratio of', [['20', 'Voltage or pressure'], ['10', 'Power']]), select('mode', 'Convert', [['to', 'Two values to dB'], ['from', 'dB to a ratio']]), pos('a', 'Reference value', 1, { when: (r) => r.mode === 'to' }), pos('b', 'Measured value', 10, { when: (r) => r.mode === 'to' }), num('d', 'Decibels', 6, { min: -3000, max: 3000, when: (r) => r.mode === 'from' })],
    run: ({ n, s }) => {
      const k = Number(s.kind);
      const db = s.mode === 'to' ? k * Math.log10(n.b / n.a) : n.d;
      return { rows: [...(s.mode === 'to' ? ([['Decibels', unit(db, 'dB', 4)]] as [string, Cell][]) : []), ['Voltage ratio', ok(10 ** (db / 20))], ['Power ratio', ok(10 ** (db / 10))], [db < 0 ? 'Loss' : 'Gain', unit(Math.abs(db), 'dB', 4)]] };
    },
    about: {
      seo: 'Decibel Calculator: dB to Ratio and Back',
      intro: 'A decibel calculator that turns two voltages, sound pressures or powers into dB, and turns dB back into a voltage ratio and a power ratio.',
      notes: ['Power uses 10 × log₁₀ of the ratio; voltage, current and sound pressure use 20 × log₁₀, because power goes with their square.', 'Positive values are a gain, negative ones a loss.', 'For dBm use 1 mW as the reference power, and for dBV use 1 V.'],
      example: 'Voltage from 1 to 10\n20 dB, power ratio 100',
      faq: [
        ['How much is 3 dB?', 'Twice the power, or 1.41 times the voltage. 6 dB is twice the voltage and four times the power.'],
        ['Is 10 dB twice as loud?', 'Roughly, to the ear. Physically it is ten times the sound power.'],
        ['Can I add decibels?', 'Gains and losses along a chain, yes. Two equal sound sources together are only 3 dB louder than one.'],
      ],
    },
  },
  'wavelength-frequency-calculator': {
    fields: [select('mode', 'Convert', [['f', 'Frequency to wavelength'], ['w', 'Wavelength to frequency']]), pos('f', 'Frequency', 100, { when: (r) => r.mode === 'f' }), scale('fu', 'Unit', [['1e6', 'MHz'], ['1', 'Hz'], ['1e3', 'kHz'], ['1e9', 'GHz'], ['1e12', 'THz']], { when: (r: Record<string, string>) => r.mode === 'f' }), pos('w', 'Wavelength', 550, { when: (r) => r.mode === 'w' }), scale('wu', 'Unit of length', [['1e-9', 'nm'], ['1e-6', 'µm'], ['1e-3', 'mm'], ['1e-2', 'cm'], ['1', 'm']], { when: (r: Record<string, string>) => r.mode === 'w' }), select('m', 'Wave', [['299792458', 'Light or radio in vacuum'], ['343', 'Sound in air at 20 °C'], ['1482', 'Sound in water']])],
    run: ({ n, s }) => {
      const v = Number(s.m);
      const f = s.mode === 'f' ? n.f * Number(s.fu) : v / (n.w * Number(s.wu));
      const w = v / f;
      const light = v > 1e6;
      const e = 6.62607015e-34 * f;
      return { rows: [['Frequency', si(f, 'Hz')], ['Wavelength', si(w, 'm')], ['Quarter wave', si(w / 4, 'm')], ['Period', si(1 / f, 's')], ...(light ? ([['Photon energy', si(e / 1.602176634e-19, 'eV')], ['Band', f < 3e9 ? 'Radio' : f < 3e11 ? 'Microwave' : w > 750e-9 ? 'Infrared' : w >= 380e-9 ? 'Visible light' : w > 1e-8 ? 'Ultraviolet' : w > 1e-11 ? 'X-ray' : 'Gamma ray']] as [string, Cell][]) : [])] };
    },
    about: {
      seo: 'Wavelength to Frequency Calculator',
      intro: 'A wavelength and frequency calculator for light, radio and sound, with the period, photon energy, spectrum band and quarter wave for antennas.',
      notes: ['Wavelength = speed ÷ frequency.', 'Light and radio use the speed of light in vacuum; in cable or glass the wave is shorter by the velocity factor or refractive index.', 'Borders between bands of the spectrum are conventions, so sources differ slightly.'],
      example: '100 MHz radio\n2.9979 m, quarter wave 749.48 mm',
      faq: [
        ['How long should a quarter-wave antenna be?', 'A quarter of the wavelength, usually about 5% shorter in practice because of the wire and its ends.'],
        ['What is the wavelength of Wi-Fi?', 'About 12.5 cm at 2.4 GHz and 6 cm at 5 GHz.'],
        ['Why do low sounds pass walls more easily?', 'Their wavelength is several metres, longer than the wall is thick, so they bend round and shake it as a whole.'],
      ],
    },
  },
  'battery-life-calculator': {
    fields: [pos('c', 'Battery capacity (mAh)', 2500), pos('i', 'Current while active (mA)', 80), num('z', 'Current while asleep (mA)', 0.01, { min: 0 }), num('d', 'Time active (%)', 5, { min: 0, max: 100 }), num('e', 'Usable capacity (%)', 85, { gt: 0, max: 100 })],
    run: ({ n }) => {
      const avg = (n.i * n.d + n.z * (100 - n.d)) / 100;
      if (!(avg > 0)) throw new Error('The average current is zero, so the battery would never run down.');
      const h = (n.c * n.e) / 100 / avg;
      return { rows: [['Runs for', h < 1 ? unit(h * 60, 'minutes', 1) : h < 72 ? unit(h, 'hours', 1) : h < 24 * 730 ? unit(h / 24, 'days', 1) : unit(h / 8766, 'years', 1)], ['Hours', fix(h, 2)], ['Average current', si(avg / 1000, 'A')], ['Usable capacity', unit((n.c * n.e) / 100, 'mAh', 1)]] };
    },
    about: {
      seo: 'Battery Life Calculator with Sleep Current',
      intro: 'A battery life calculator for gadgets and microcontrollers: capacity, active and sleep current and duty cycle in, hours, days or years out.',
      notes: ['Average current = active × share + asleep × the rest, and life = usable capacity ÷ average current.', 'Usable capacity allows for the cut-off voltage, age and cold; 70 to 85% is a fair guess.', 'Beyond a few years self-discharge decides, not your circuit.'],
      example: '2500 mAh, 80 mA for 5% of the time, 0.01 mA asleep\nAbout 22 days',
      faq: [
        ['What does mAh mean?', 'Milliampere-hours: a 1000 mAh battery gives 1000 mA for an hour or 10 mA for 100 hours.'],
        ['How do I make a sensor last longer?', 'Shorten the time awake first. Once that is small, the sleep current is what matters.'],
        ['Can I compare batteries of different voltages by mAh?', 'No. Compare watt-hours, which are amp-hours times volts.'],
      ],
    },
  },
  'wire-gauge-calculator': {
    fields: [select('mode', 'Start from', [['awg', 'AWG size'], ['mm', 'Diameter in mm'], ['mm2', 'Area in mm²']]), num('g', 'AWG', 12, { min: -3, max: 40, int: true, hint: '1/0 is 0, 2/0 is −1, 3/0 is −2 and 4/0 is −3.', when: (r) => r.mode === 'awg' }), pos('x', 'Size', 2.5, { max: 1000, when: (r) => r.mode !== 'awg' })],
    run: ({ n, s }) => {
      const d = s.mode === 'awg' ? 0.127 * 92 ** ((36 - n.g) / 39) : s.mode === 'mm' ? n.x : Math.sqrt((4 * n.x) / Math.PI);
      const g = 36 - 39 * Math.log(d / 0.127) / Math.log(92);
      const near = Math.round(g);
      const a = (Math.PI * d * d) / 4;
      const name = (k: number) => (k < 0 ? `${1 - k}/0` : k === 0 ? '1/0' : String(k));
      const ohm = 17.241 / a;
      return { rows: [[s.mode === 'awg' ? 'Size' : 'Nearest AWG', near < -3 ? 'Thicker than 4/0' : near > 40 ? 'Thinner than 40' : `${name(near)} AWG`], ['Diameter', unit(d, 'mm', 4)], ['Diameter in inches', unit(d / 25.4, 'in', 5)], ['Area', unit(a, 'mm²', 4)], ['Resistance, copper at 20 °C', unit(ohm, 'Ω/km', 4)]] };
    },
    about: {
      seo: 'Wire Gauge Calculator: AWG to mm and mm²',
      intro: 'A wire gauge calculator that converts AWG to millimetres and square millimetres and back, and gives the resistance of copper wire per kilometre.',
      notes: ['Diameter in mm = 0.127 × 92^((36 − AWG) ÷ 39).', 'Every 3 gauge numbers halve the area, and every 6 halve the diameter.', 'Figures are for solid wire; stranded wire of the same gauge is a little thicker overall.', 'For how much current a wire may carry, follow your local wiring rules, which depend on insulation and how it is laid.'],
      example: '12 AWG\n2.0525 mm, 3.3088 mm², 5.2107 Ω/km',
      faq: [
        ['What is 14 AWG in mm²?', '2.08 mm². The nearest metric cable, 2.5 mm², is slightly thicker.'],
        ['Why does a bigger number mean a thinner wire?', 'The gauge once counted how many times the wire had been drawn through a die, each time getting thinner.'],
        ['What do 1/0 and 4/0 mean?', 'Sizes thicker than 1 AWG, spoken “one aught” to “four aught”.'],
      ],
    },
  },
  'voltage-drop-calculator': {
    fields: [pos('v', 'Supply voltage (V)', 230), pos('i', 'Current (A)', 16), pos('l', 'Cable length, one way (m)', 30), pos('a', 'Conductor area (mm²)', 2.5), select('m', 'Conductor', [['0.0225', 'Copper, warm (70 °C)'], ['0.017241', 'Copper at 20 °C'], ['0.036', 'Aluminium, warm (70 °C)']]), select('ph', 'Circuit', [['2', 'Single phase or DC'], ['1.7320508075688772', 'Three phase']])],
    run: ({ n, s }) => {
      const k = Number(s.ph);
      const rho = Number(s.m);
      const drop = (k * n.i * rho * n.l) / n.a;
      const need = (k * n.i * rho * n.l) / (n.v * 0.03);
      const sizes = [0.5, 0.75, 1, 1.5, 2.5, 4, 6, 10, 16, 25, 35, 50, 70, 95, 120, 150, 185, 240, 300];
      const pc = (drop / n.v) * 100;
      return { rows: [['Voltage drop', unit(drop, 'V', 3)], ['As a share', { show: `${fix(pc, 3)}%`, copy: String(fix(pc, 3)) }], ['Voltage at the load', drop < n.v ? unit(n.v - drop, 'V', 3) : 'None left'], ['Power lost in the cable', si(drop * n.i * (k === 2 ? 1 : k), 'W')], ['Smallest cable for 3%', sizes.find((x) => x >= need - 1e-9) ? `${sizes.find((x) => x >= need - 1e-9)} mm²` : 'Above 300 mm²']], note: pc > 5 ? 'More than 5% is lost. Use a thicker cable.' : undefined, tone: pc > 5 ? 'error' : undefined };
    },
    about: {
      intro: 'A voltage drop calculator for copper and aluminium cable that shows the volts and watts lost along the run and the smallest size that keeps it to 3%.',
      notes: ['Drop = 2 × length × current × resistivity ÷ area, with √3 in place of 2 for three phase.', 'It counts resistance only. For large cables on alternating current reactance adds a little.', 'Voltage drop is one limit. The cable must also be able to carry the current safely, which your wiring rules decide.'],
      example: '230 V, 16 A, 30 m of 2.5 mm² copper\n8.64 V, 3.757%',
      faq: [
        ['How much voltage drop is allowed?', 'Often 3% for lighting and 5% for other loads, but check the rules where you live.'],
        ['Do I enter the length there and back?', 'No, only one way. The return conductor is included in the calculation.'],
        ['Why does it matter more at 12 V?', 'The same loss in volts is a much larger share, and low-voltage loads draw more current for the same power.'],
      ],
    },
  },
  'electricity-cost-calculator': {
    fields: [pos('w', 'Power (W)', 1500), num('h', 'Hours a day', 2, { min: 0, max: 24 }), num('d', 'Days a month', 30, { min: 0, max: 31 }), num('p', 'Price per kWh', 0.25, { min: 0 }), num('q', 'How many of them', 1, { min: 1, max: 100000, int: true })],
    run: ({ n }) => {
      const day = (n.w * n.h * n.q) / 1000;
      const m = day * n.d;
      const cost = (k: number): Cell => {
        const v = ok(k * n.p);
        return { show: v.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }), copy: v.toFixed(2) };
      };
      return { rows: [['Cost a month', cost(m)], ['Cost a year', cost(m * 12)], ['Cost per day used', cost(day)], ['Energy a month', unit(m, 'kWh', 2)], ['Energy a year', unit(m * 12, 'kWh', 2)]] };
    },
    about: {
      intro: 'An electricity cost calculator that turns the watts of an appliance and the hours it runs into kilowatt-hours and a cost per day, month and year.',
      notes: ['Energy in kWh = watts × hours ÷ 1000.', 'A fridge, heater or air conditioner with a thermostat does not run all the time; enter the hours it is really on.', 'The price has no currency, so use your own tariff per kWh.'],
      example: '1500 W heater, 2 hours a day, 0.25 per kWh\n22.50 a month',
      faq: [
        ['Where do I find the wattage?', 'On the label on the back or underneath. If it gives only amps, multiply them by your mains voltage.'],
        ['What uses the most electricity at home?', 'Anything that heats or cools: water heaters, tumble dryers, ovens and air conditioning.'],
        ['What does standby cost?', '5 W all day is about 44 kWh a year. Enter 5 W and 24 hours to see it with your price.'],
      ],
    },
  },
  'three-phase-power-calculator': {
    fields: [select('mode', 'Work out', [['p', 'Power from current'], ['i', 'Current from power']]), pos('v', 'Line voltage (V)', 400), pos('i', 'Line current (A)', 10, { when: (r) => r.mode === 'p' }), pos('p', 'Real power (kW)', 5.5, { when: (r) => r.mode === 'i' }), num('f', 'Power factor', 0.85, { gt: 0, max: 1 })],
    run: ({ n, s }) => {
      const k = Math.sqrt(3);
      const i = s.mode === 'p' ? n.i : (n.p * 1000) / (k * n.v * n.f);
      const S = k * n.v * i;
      return { rows: [['Real power', si(S * n.f, 'W')], ['Apparent power', si(S, 'VA')], ['Reactive power', si(S * Math.sqrt(1 - n.f * n.f), 'var')], ['Line current', si(i, 'A')], ['Phase voltage', si(n.v / k, 'V')], ['Mechanical horsepower', unit((S * n.f) / 745.6998715822702, 'hp', 3)]] };
    },
    about: {
      intro: 'A three-phase power calculator that works out real, apparent and reactive power from voltage, current and power factor, or the current for a load.',
      notes: ['Real power = √3 × line voltage × line current × power factor, for a balanced load.', 'Line voltage is measured between two phases, such as 400 V or 480 V.', 'For a motor, divide its shaft power by its efficiency before entering it.'],
      example: '400 V, 10 A, power factor 0.85\n5.889 kW, 6.9282 kVA',
      faq: [
        ['What is a power factor?', 'The share of apparent power that does work. Motors are typically 0.8 to 0.9, heaters 1.'],
        ['What is the difference between kW and kVA?', 'kW is real power. kVA is volts times amps, which cables and transformers must be sized for.'],
        ['Does star or delta change the formula?', 'Not when you use line voltage and line current. Only the voltage and current in each winding differ.'],
      ],
    },
  },
  'molar-mass-calculator': {
    fields: [text('f', 'Chemical formula', 'CuSO4·5H2O', { hint: 'Case matters: Co is cobalt, CO is carbon monoxide.' }), pos('g', 'Grams', 10, { optional: true })],
    run: ({ n, s }) => {
      const f = parseFormula(s.f);
      const m = mass(f);
      const mol = n.g / m;
      if (!nan(n.g)) ok(mol * 6.02214076e23);
      return { rows: [['Molar mass', unit(m, 'g/mol', 3)], ['Atoms per unit', [...f.values()].reduce((a, b) => a + b, 0)], ...(nan(n.g) ? [] : ([['Moles', fix(mol, 6)], ['Molecules or units', { show: `${(mol * 6.02214076e23).toExponential(4).replace('e+', ' × 10^')}`, copy: String(mol * 6.02214076e23) }]] as [string, Cell][]))], table: { caption: 'Composition', head: ['Element', 'Atoms', 'Mass (g/mol)', 'Share'], rows: [...f].map(([e, k]) => [`${BY_SYMBOL.get(e)![2]} (${e})`, k, fix(BY_SYMBOL.get(e)![3] * k, 3), `${fix(((BY_SYMBOL.get(e)![3] * k) / m) * 100, 2)}%`]) } };
    },
    about: {
      seo: 'Molar Mass Calculator with Percent Composition',
      intro: 'A molar mass calculator for any chemical formula, with brackets and hydrates, that gives the percent composition and turns grams into moles.',
      notes: ['Reads round and square brackets, subscripts, and hydrates written with a dot such as `CuSO4·5H2O`.', 'Atomic weights are the IUPAC abridged values. For elements with no stable isotope the mass number of a long-lived one is used.', 'A charge at the end such as `^2-` or `+` is ignored, because electrons weigh almost nothing.'],
      example: 'H2O    18.015 g/mol\nCa(OH)2  74.092 g/mol',
      faq: [
        ['How do I calculate molar mass by hand?', 'Multiply the atomic weight of each element by how often it occurs and add the results: 2 × 1.008 + 15.999 is 18.015 for water.'],
        ['How do I turn grams into moles?', 'Divide the mass by the molar mass. 10 g of water is 0.555 mol.'],
        ['Why is my formula rejected?', 'Symbols are case-sensitive. Write NaCl, not nacl or NACL.'],
      ],
    },
  },
  'molarity-calculator': {
    lead: false,
    fields: [text('f', 'Solute formula', 'NaCl', { hint: 'Leave blank to type the molar mass instead.', optional: true }), pos('mm', 'Molar mass (g/mol)', 58.44, { when: (r) => !r.f?.trim() }), pos('v', 'Volume of solution (mL)', 500), num('c', 'Concentration (mol/L)', 0.15, optional), num('g', 'Mass of solute (g)', '', optional)],
    run: ({ n, s }) => {
      known(n, ['c', 'g'], 1, 'either the concentration or the mass');
      const m = s.f.trim() ? mass(parseFormula(s.f)) : n.mm;
      const mol = nan(n.g) ? (n.c * n.v) / 1000 : n.g / m;
      return { rows: [['Mass of solute', unit(ok(mol * m), 'g', 5)], ['Concentration', unit(ok((mol / n.v) * 1000), 'mol/L', 6)], ['Moles', ok(mol)], ['Mass concentration', unit(((mol * m) / n.v) * 1000, 'g/L', 4)], ['Molar mass used', unit(m, 'g/mol', 3)]] };
    },
    about: {
      seo: 'Molarity Calculator: Grams to mol/L',
      intro: 'A molarity calculator that tells you how many grams to weigh out for a solution, or its concentration from the mass, straight from the formula.',
      how: ['Type the formula of the solute, or clear it and enter the molar mass.', 'Enter the final volume, and either the concentration you want or the mass you have.', 'Read the other value, with the moles and g/L.'],
      notes: ['Molarity = moles of solute ÷ litres of solution.', 'The volume is that of the finished solution: dissolve first, then fill up to the mark.', 'For a hydrated salt include the water in the formula, as in `CuSO4·5H2O`.'],
      example: '500 mL of 0.15 mol/L NaCl\n4.383 g',
      faq: [
        ['What is the difference between molarity and molality?', 'Molarity is per litre of solution; molality is per kilogram of solvent and does not change with temperature.'],
        ['How do I make 1 litre of 1 M NaOH?', 'Weigh 40 g, dissolve it slowly in about 800 mL of water, let it cool, and fill up to 1 litre. It gets hot, so wear protection.'],
        ['What does 0.9% saline come to?', '9 g/L, about 0.154 mol/L.'],
      ],
    },
  },
  'dilution-calculator': {
    lead: false,
    fields: [num('c1', 'Stock concentration (C₁)', 10, optional), num('v1', 'Stock volume (V₁)', '', optional), num('c2', 'Final concentration (C₂)', 1, optional), num('v2', 'Final volume (V₂)', 100, optional)],
    run: ({ n }) => {
      known(n, ['c1', 'v1', 'c2', 'v2'], 3, 'three of the four values');
      let { c1, v1, c2, v2 } = n;
      if (nan(c1)) c1 = (c2 * v2) / v1;
      else if (nan(v1)) v1 = (c2 * v2) / c1;
      else if (nan(c2)) c2 = (c1 * v1) / v2;
      else v2 = (c1 * v1) / c2;
      if (c2 > c1 * (1 + 1e-12) || v1 > v2 * (1 + 1e-12)) throw new Error('The final solution cannot be stronger than the stock. Check the values.');
      return { rows: [['Stock concentration (C₁)', ok(c1)], ['Stock volume (V₁)', ok(v1)], ['Final concentration (C₂)', ok(c2)], ['Final volume (V₂)', ok(v2)], ['Solvent to add', fix(v2 - v1, 8)], ['Dilution factor', `1 : ${showNumber(tidy(c1 / c2))}`]] };
    },
    about: {
      seo: 'Dilution Calculator: C1V1 = C2V2',
      intro: 'A dilution calculator for C₁V₁ = C₂V₂: enter three values, get the fourth, and see how much solvent to add and the dilution factor.',
      notes: ['Use the same unit for both concentrations and the same unit for both volumes. Any units will do.', 'A 1 : 10 dilution here means one part of stock in ten parts in total, not one part plus ten.', 'Add acid to water, never water to acid.'],
      example: '10 M stock to 100 mL of 1 M\nTake 10 mL and add 90 mL',
      faq: [
        ['What does a 1:10 dilution mean?', 'Usually 1 part made up to 10 parts, so 1 mL plus 9 mL. Some fields mean 1 plus 10, so check the protocol.'],
        ['How do I do a serial dilution?', 'Repeat the same step. Three 1 : 10 dilutions in a row give 1 : 1000.'],
        ['Does it work with percentages?', 'Yes, as long as both concentrations are percentages of the same kind.'],
      ],
    },
  },
  'ph-calculator': {
    fields: [select('k', 'You know the', [['ph', 'pH'], ['poh', 'pOH'], ['h', 'H⁺ concentration (mol/L)'], ['oh', 'OH⁻ concentration (mol/L)']]), num('v', 'Value', 4.5)],
    run: ({ n, s }) => {
      if ((s.k === 'h' || s.k === 'oh') && !(n.v > 0)) throw new Error('A concentration must be greater than zero.');
      const ph = s.k === 'ph' ? n.v : s.k === 'poh' ? 14 - n.v : s.k === 'h' ? -Math.log10(n.v) : 14 + Math.log10(n.v);
      if (ph < -2 || ph > 16) throw new Error('That is outside the range of real solutions, about pH −2 to 16.');
      const sci = (x: number): Cell => ({ show: `${x.toExponential(4)} mol/L`, copy: String(tidy(x)) });
      return { rows: [['pH', fix(ph, 4)], ['pOH', fix(14 - ph, 4)], ['H⁺', sci(10 ** -ph)], ['OH⁻', sci(10 ** (ph - 14))], ['Solution', Math.abs(ph - 7) < 1e-9 ? 'Neutral' : ph < 7 ? 'Acidic' : 'Basic (alkaline)']] };
    },
    about: {
      seo: 'pH Calculator: pH, pOH, H⁺ and OH⁻',
      intro: 'A pH calculator that converts between pH, pOH and the concentrations of hydrogen and hydroxide ions, and says if the solution is acidic or basic.',
      notes: ['pH = −log₁₀[H⁺], and pH + pOH = 14 at 25 °C.', 'For a strong acid with one hydrogen, [H⁺] is simply its concentration. Weak acids need their dissociation constant.', 'At other temperatures the sum is not exactly 14: about 13.0 at 60 °C.'],
      example: 'pH 4.5\n[H⁺] 3.1623e-5 mol/L, pOH 9.5',
      faq: [
        ['How much more acidic is pH 4 than pH 5?', 'Ten times. The scale is logarithmic, so each step is a factor of ten.'],
        ['Can pH be below 0 or above 14?', 'Yes, in very concentrated acids and bases. 10 mol/L hydrochloric acid is around −1.'],
        ['What is the pH of pure water?', '7 at 25 °C. Left in air it takes up carbon dioxide and drops to about 5.6.'],
      ],
    },
  },
  'ideal-gas-law-calculator': {
    lead: false,
    fields: [num('p', 'Pressure (kPa)', 101.325, optional), num('v', 'Volume (L)', '', optional), num('m', 'Amount (mol)', 1, optional), num('t', 'Temperature (°C)', 0, { optional: true, gt: -273.15 })],
    run: ({ n }) => {
      known(n, ['p', 'v', 'm', 't'], 3, 'three of the four values');
      let { p, v, m } = n;
      let T = n.t + 273.15;
      if (nan(p)) p = (m * R * T) / v;
      else if (nan(v)) v = (m * R * T) / p;
      else if (nan(m)) m = (p * v) / (R * T);
      else T = (p * v) / (m * R);
      return { rows: [['Pressure', unit(ok(p), 'kPa', 6)], ['In atmospheres', unit(ok(p / 101.325), 'atm', 6)], ['Volume', unit(ok(v), 'L', 6)], ['Amount', unit(ok(m), 'mol', 6)], ['Temperature', unit(ok(T - 273.15), '°C', 4)], ['In kelvin', unit(ok(T), 'K', 4)]] };
    },
    about: {
      seo: 'Ideal Gas Law Calculator: PV = nRT',
      intro: 'An ideal gas law calculator for PV = nRT: enter any three of pressure, volume, amount and temperature to get the fourth, in everyday units.',
      notes: ['Uses R = 8.314462618 J/(mol·K). Temperature is converted to kelvin inside.', 'Pressure is absolute, not gauge. Add about 101 kPa to a gauge reading.', 'It fits real gases well near room conditions and poorly at high pressure or close to condensing.'],
      example: '101.325 kPa, 1 mol, 0 °C\n22.413970 L',
      faq: [
        ['What volume does one mole of gas take up?', '22.414 L at 0 °C and 1 atm, and 24.465 L at 25 °C and 1 atm.'],
        ['Why must temperature be in kelvin?', 'Volume is proportional to absolute temperature. 20 °C is not twice as hot as 10 °C.'],
        ['How do I use it with grams?', 'Divide the mass by the molar mass to get moles first.'],
      ],
    },
  },
  'half-life-calculator': {
    fields: [num('a', 'Starting amount', 100, optional), num('b', 'Amount left', '', optional), num('h', 'Half-life', 5730, optional), num('t', 'Time passed', 10000, optional)],
    run: ({ n }) => {
      known(n, ['a', 'b', 'h', 't'], 3, 'three of the four values');
      let { a, b, h, t } = n;
      if (!nan(a) && !nan(b) && b >= a) throw new Error('The amount left must be smaller than the starting amount.');
      if (nan(b)) b = a * 2 ** (-t / h);
      else if (nan(a)) a = b * 2 ** (t / h);
      else if (nan(h)) h = t / Math.log2(a / b);
      else t = h * Math.log2(a / b);
      return { rows: [['Amount left', ok(b)], ['Starting amount', ok(a)], ['Half-life', ok(h)], ['Time passed', ok(t)], ['Share left', { show: `${tidy((b / a) * 100)}%`, copy: String(tidy((b / a) * 100)) }], ['Half-lives passed', ok(t / h)], ['Decay constant λ', ok(Math.LN2 / h)], ['Mean lifetime', ok(h / Math.LN2)]] };
    },
    about: {
      intro: 'A half-life calculator for radioactive decay, medicines and carbon dating: enter three of start, remaining amount, half-life and time for the fourth.',
      notes: ['Amount left = start × ½^(time ÷ half-life).', 'Use the same time unit for the half-life and the time passed.', 'Default values are for carbon-14, whose half-life is about 5,730 years.', 'Do not use it to decide on doses of medicine.'],
      example: '100 with a half-life of 5730, after 10000\n29.83 left',
      faq: [
        ['How long until it is all gone?', 'Never exactly, but after 7 half-lives less than 1% is left and after 10 less than 0.1%.'],
        ['How does carbon dating work?', 'Living things keep a steady share of carbon-14. After death it halves every 5,730 years, so the share left gives the age.'],
        ['Can I work out the half-life from two measurements?', 'Yes. Enter both amounts and the time between them, and leave the half-life blank.'],
      ],
    },
  },
  'density-calculator': {
    fields: [num('m', 'Mass (g)', 19.3, optional), num('v', 'Volume (cm³)', 1, optional), num('d', 'Density (g/cm³)', '', optional)],
    run: ({ n }) => {
      known(n, ['m', 'v', 'd'], 2, 'two of the three values');
      let { m, v, d } = n;
      if (nan(d)) d = m / v;
      else if (nan(m)) m = d * v;
      else v = m / d;
      const refs: [string, number][] = [['Ice', 0.917], ['Water', 0.998], ['Aluminium', 2.7], ['Titanium', 4.51], ['Iron', 7.87], ['Copper', 8.96], ['Silver', 10.49], ['Lead', 11.34], ['Gold', 19.3], ['Platinum', 21.45]];
      const near = refs.reduce((a, b) => (Math.abs(Math.log(b[1] / d)) < Math.abs(Math.log(a[1] / d)) ? b : a));
      return { rows: [['Density', unit(ok(d), 'g/cm³', 6)], ['In kg/m³', ok(tidy(d * 1000))], ['Mass', unit(ok(m), 'g', 6)], ['Volume', unit(ok(v), 'cm³', 6)], ['In water', d < 0.998 ? 'Floats' : 'Sinks'], ['Closest common material', `${near[0]} (${near[1]} g/cm³)`]] };
    },
    about: {
      intro: 'A density calculator that finds density, mass or volume from the other two, says if the object floats, and names the closest common material.',
      notes: ['Density = mass ÷ volume. 1 g/cm³ equals 1,000 kg/m³ and 1 kg/L.', 'For an odd shape, measure the volume by how much water it pushes out: 1 mL is 1 cm³.', 'The closest material is only a hint. Alloys and mixtures can match many densities.'],
      example: '19.3 g in 1 cm³\n19.3 g/cm³, closest to gold',
      faq: [
        ['How do I test whether something is gold?', 'Weigh it, measure the water it displaces, and compare with 19.3 g/cm³. Tungsten is almost as dense, so it is not proof.'],
        ['Why does ice float?', 'Water expands as it freezes, so ice at 0.917 g/cm³ is lighter than the water it displaces.'],
        ['Does density depend on size?', 'No. A drop and a lake of the same water at the same temperature have the same density.'],
      ],
    },
  },
  'kinetic-energy-calculator': {
    fields: [num('m', 'Mass (kg)', 1500, optional), num('v', 'Speed (m/s)', 27.78, optional), num('e', 'Energy (J)', '', optional)],
    run: ({ n }) => {
      known(n, ['m', 'v', 'e'], 2, 'two of the three values');
      let { m, v, e } = n;
      if (nan(e)) e = 0.5 * m * v * v;
      else if (nan(m)) m = (2 * e) / (v * v);
      else v = Math.sqrt((2 * e) / m);
      return { rows: [['Kinetic energy', si(e, 'J')], ['Mass', unit(ok(m), 'kg', 6)], ['Speed', unit(ok(v), 'm/s', 6)], ['Speed in km/h', unit(ok(v * 3.6), 'km/h', 4)], ['Momentum', unit(ok(m * v), 'kg·m/s', 4)], ['Same as a fall from', unit(ok((v * v) / (2 * G)), 'm', 4)]] };
    },
    about: {
      intro: 'A kinetic energy calculator that finds energy, mass or speed from the other two, with the momentum and the height of a fall with the same impact.',
      notes: ['Kinetic energy = ½ × mass × speed².', 'Twice the speed means four times the energy, which is why braking distance grows so fast.', 'The formula is accurate far below the speed of light.'],
      example: '1500 kg car at 27.78 m/s (100 km/h)\n578.8 kJ',
      faq: [
        ['How do I convert km/h to m/s?', 'Divide by 3.6. 100 km/h is 27.78 m/s.'],
        ['What is a joule?', 'The energy to push with one newton over one metre, about what it takes to lift an apple by a metre.'],
        ['What is the difference between energy and momentum?', 'Momentum is mass times speed and has a direction; it is conserved in every collision. Kinetic energy is partly turned into heat and dents.'],
      ],
    },
  },
  'potential-energy-calculator': {
    fields: [num('m', 'Mass (kg)', 70, optional), num('h', 'Height (m)', 10, optional), num('e', 'Energy (J)', '', optional), pos('g', 'Gravity (m/s²)', 9.80665)],
    run: ({ n }) => {
      known(n, ['m', 'h', 'e'], 2, 'two of mass, height and energy');
      let { m, h, e } = n;
      if (nan(e)) e = m * n.g * h;
      else if (nan(m)) m = e / (n.g * h);
      else h = e / (m * n.g);
      return { rows: [['Potential energy', si(e, 'J')], ['Mass', unit(ok(m), 'kg', 6)], ['Height', unit(ok(h), 'm', 6)], ['Speed after falling', unit(ok(Math.sqrt(2 * n.g * h)), 'm/s', 4)], ['In food calories', unit(ok(e / 4184), 'kcal', 4)]] };
    },
    about: {
      seo: 'Gravitational Potential Energy Calculator',
      intro: 'A potential energy calculator for lifting a mass: energy, mass or height from the other two, on Earth or with the gravity of another planet.',
      notes: ['Potential energy = mass × gravity × height.', 'It is measured from wherever you call height zero; only differences matter.', 'The speed after falling ignores air resistance. Gravity is 1.62 on the Moon and 3.71 on Mars.'],
      example: '70 kg raised by 10 m\n6.8647 kJ, or 1.64 kcal',
      faq: [
        ['How many calories does climbing stairs burn?', 'The lift itself needs only about 1.6 kcal per 10 m for 70 kg. Muscles are about 25% efficient, so the body burns some four times that.'],
        ['Does the path matter?', 'No. Only the difference in height counts, whether you take the stairs or a ramp.'],
        ['What about satellites?', 'Far from the surface gravity weakens, so use −GMm ÷ r instead.'],
      ],
    },
  },
  'free-fall-calculator': {
    fields: [num('h', 'Height (m)', 20, optional), num('t', 'Time (s)', '', optional), num('v', 'Final speed (m/s)', '', optional), pos('g', 'Gravity (m/s²)', 9.80665)],
    run: ({ n }) => {
      known(n, ['h', 't', 'v'], 1, 'one of height, time and speed');
      const v = !nan(n.v) ? n.v : !nan(n.t) ? n.g * n.t : Math.sqrt(2 * n.g * n.h);
      return { rows: [['Time', unit(ok(v / n.g), 's', 4)], ['Final speed', unit(ok(v), 'm/s', 4)], ['In km/h', unit(ok(v * 3.6), 'km/h', 3)], ['Height', unit(ok((v * v) / (2 * n.g)), 'm', 4)]] };
    },
    about: {
      intro: 'A free fall calculator that links height, time and speed for an object dropped from rest: enter one of them and get the other two.',
      notes: ['h = ½gt² and v = gt, starting from rest.', 'Air resistance is ignored. That is fair for a stone over a few tens of metres, not for a feather or a skydiver.', 'Change the gravity for other planets: 1.62 for the Moon, 3.71 for Mars, 24.79 for Jupiter.'],
      example: '20 m\n2.0196 s, 19.806 m/s',
      faq: [
        ['How do I measure the depth of a well?', 'Drop a stone, time the splash, and enter the time. For deep wells subtract the time sound needs to come back up.'],
        ['Do heavy things fall faster?', 'Not in a vacuum. In air, a dense object is slowed less than a light one of the same shape.'],
        ['What is terminal velocity?', 'The speed at which air resistance equals weight. A skydiver reaches about 55 m/s, or 200 km/h, lying flat.'],
      ],
    },
  },
  'projectile-motion-calculator': {
    fields: [pos('v', 'Launch speed (m/s)', 20), num('a', 'Launch angle (°)', 45, { min: -90, max: 90 }), num('h', 'Launch height (m)', 0, { min: 0 }), pos('g', 'Gravity (m/s²)', 9.80665)],
    run: ({ n }) => {
      const vx = n.a === 90 || n.a === -90 ? 0 : n.v * Math.cos(rad(n.a));
      const vy = n.v * Math.sin(rad(n.a));
      const t = (vy + Math.sqrt(vy * vy + 2 * n.g * n.h)) / n.g;
      const top = vy > 0 ? n.h + (vy * vy) / (2 * n.g) : n.h;
      const x = vx * t;
      ok(x + top + t);
      let svg: string | undefined;
      if (x > 0 && top > 0) {
        const k = Math.min(560 / x, 220 / top);
        const pts = Array.from({ length: 61 }, (_, i) => {
          const s = (t * i) / 60;
          return `${fix(20 + vx * s * k, 1)} ${fix(250 - Math.max(0, n.h + vy * s - (n.g * s * s) / 2) * k, 1)}`;
        });
        svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 600 270" width="600" height="270"><rect width="600" height="270" fill="#fff"/><path d="M10 250H590" stroke="#4e5f67" stroke-width="2"/><path d="M${pts.join('L')}" fill="none" stroke="#057da0" stroke-width="3"/></svg>`;
      }
      return { rows: [['Range', unit(x, 'm', 4)], ['Greatest height', unit(top, 'm', 4)], ['Time in the air', unit(t, 's', 4)], ['Time to the top', unit(Math.max(0, vy / n.g), 's', 4)], ['Impact speed', unit(ok(Math.sqrt(n.v * n.v + 2 * n.g * n.h)), 'm/s', 4)], ['Impact angle', unit(deg(Math.atan2(Math.sqrt(vy * vy + 2 * n.g * n.h), vx)), '° below level', 3)]], svg };
    },
    about: {
      intro: 'A projectile motion calculator that gives the range, greatest height, flight time and impact speed for a launch speed, angle and height, with a drawing.',
      notes: ['Horizontal speed stays constant while gravity acts on the vertical part.', 'Air resistance is ignored, so real balls and arrows land shorter.', 'From ground level the longest throw is at 45°; from a height the best angle is a little lower.'],
      example: '20 m/s at 45°\nRange 40.789 m, height 10.197 m',
      faq: [
        ['Why is 45° the best angle?', 'It balances time in the air with forward speed. That holds only without air resistance and when landing at launch height.'],
        ['Which two angles give the same range?', 'Angles that add up to 90°, such as 30° and 60°, on level ground.'],
        ['Does mass matter?', 'Not without air. With air, a heavier ball of the same size flies further.'],
      ],
    },
  },
  'force-calculator': {
    fields: [num('f', 'Force (N)', '', optional), num('m', 'Mass (kg)', 10, optional), num('a', 'Acceleration (m/s²)', 2, optional)],
    run: ({ n }) => {
      known(n, ['f', 'm', 'a'], 2, 'two of the three values');
      let { f, m, a } = n;
      if (nan(f)) f = m * a;
      else if (nan(m)) m = f / a;
      else a = f / m;
      return { rows: [['Force', si(f, 'N')], ['In kilograms-force', unit(ok(f / G), 'kgf', 4)], ['In pounds-force', unit(ok(f / 4.4482216152605), 'lbf', 4)], ['Mass', unit(ok(m), 'kg', 6)], ['Acceleration', unit(ok(a), 'm/s²', 6)], ['As a multiple of g', unit(ok(a / G), 'g', 4)]] };
    },
    about: {
      seo: 'Force Calculator: F = ma',
      intro: 'A force calculator for Newton’s second law, F = ma, that finds force, mass or acceleration from the other two, also in kgf, lbf and multiples of g.',
      notes: ['One newton accelerates one kilogram by one metre per second, every second.', 'For the weight of an object use its mass and 9.80665 m/s².', 'The force is the net one, after subtracting friction and anything else that pushes back.'],
      example: '10 kg at 2 m/s²\n20 N',
      faq: [
        ['What is the difference between mass and weight?', 'Mass is the amount of matter in kilograms. Weight is the force of gravity on it in newtons, which changes from planet to planet.'],
        ['How do I get acceleration from a speed change?', 'Divide the change in speed in m/s by the time in seconds. 0 to 100 km/h in 8 s is 3.47 m/s².'],
        ['How strong is one newton?', 'About the weight of a small apple.'],
      ],
    },
  },
  'momentum-calculator': {
    fields: [pos('m1', 'Mass 1 (kg)', 2), num('v1', 'Velocity 1 (m/s)', 5), pos('m2', 'Mass 2 (kg)', 3), num('v2', 'Velocity 2 (m/s)', -1, { hint: 'Negative means the opposite direction.' }), num('e', 'Bounciness (0 to 1)', 1, { min: 0, max: 1, hint: '1 is perfectly elastic, 0 sticks together.' })],
    run: ({ n: { m1, v1, m2, v2, e } }) => {
      const M = m1 + m2;
      const p = m1 * v1 + m2 * v2;
      const u1 = (p - m2 * e * (v1 - v2)) / M;
      const u2 = (p + m1 * e * (v1 - v2)) / M;
      const k = (a: number, b: number) => 0.5 * m1 * a * a + 0.5 * m2 * b * b;
      return { rows: [['Total momentum', unit(ok(p), 'kg·m/s', 6)], ['Velocity 1 after', unit(ok(u1), 'm/s', 6)], ['Velocity 2 after', unit(ok(u2), 'm/s', 6)], ['Energy before', si(k(v1, v2), 'J')], ['Energy after', si(k(u1, u2), 'J')], ['Energy lost', si(Math.max(0, tidy(k(v1, v2) - k(u1, u2))), 'J')]], note: v1 <= v2 ? 'With these velocities object 1 does not catch up with object 2 if it starts behind it.' : undefined };
    },
    about: {
      seo: 'Momentum and Collision Calculator',
      intro: 'A momentum calculator for head-on collisions: total momentum, the speed of both objects afterwards, and the energy lost for any bounciness.',
      notes: ['Momentum = mass × velocity, and the total is the same before and after.', 'The bounciness, or coefficient of restitution, is the speed of separation divided by the speed of approach.', 'Object 1 is taken to be to the left of object 2, with positive velocities to the right.'],
      example: '2 kg at 5 m/s hits 3 kg at −1 m/s, elastic\n−2.2 m/s and 3.8 m/s',
      faq: [
        ['What is an elastic collision?', 'One in which no kinetic energy is lost, such as between steel balls to a good approximation.'],
        ['What happens when they stick together?', 'Set bounciness to 0. Both move on with the total momentum divided by the total mass, and the most energy is lost.'],
        ['Where does the lost energy go?', 'Into heat, sound and bent material. Crumple zones in cars are designed to do exactly that.'],
      ],
    },
  },
  'pendulum-calculator': {
    fields: [num('l', 'Length (m)', 1, optional), num('t', 'Period (s)', '', optional), num('a', 'Swing to each side (°)', 5, { gt: 0, max: 179 }), pos('g', 'Gravity (m/s²)', 9.80665)],
    run: ({ n }) => {
      known(n, ['l', 't'], 1, 'either the length or the period');
      // Exact period by the arithmetic-geometric mean.
      let [x, y] = [1, Math.cos(rad(n.a) / 2)];
      for (let i = 0; i < 40; i++) [x, y] = [(x + y) / 2, Math.sqrt(x * y)];
      const k = (2 * Math.PI) / x;
      const l = nan(n.l) ? (n.t / k) ** 2 * n.g : n.l;
      const t = k * Math.sqrt(l / n.g);
      return { rows: [['Period', unit(ok(t), 's', 6)], ['Small-angle period', unit(ok(2 * Math.PI * Math.sqrt(l / n.g)), 's', 6)], ['Length', unit(ok(l), 'm', 6)], ['Frequency', si(1 / t, 'Hz')], ['Greatest speed', unit(ok(Math.sqrt(2 * n.g * l * (1 - Math.cos(rad(n.a))))), 'm/s', 4)]] };
    },
    about: {
      intro: 'A pendulum calculator that gives the exact period for any swing angle, not just small ones, or the length you need for a given period.',
      notes: ['The small-angle formula is T = 2π√(l ÷ g). It is 0.05% short at 5° and 4% short at 45°.', 'The exact period uses the arithmetic-geometric mean, which converges in a few steps.', 'Length is measured from the pivot to the centre of mass of the bob.'],
      example: '1 m, 5°\n2.007363 s',
      faq: [
        ['How long is a seconds pendulum?', 'About 0.994 m. It takes one second each way, so its full period is two seconds.'],
        ['Does the weight of the bob matter?', 'No. Only the length, the gravity and, slightly, the size of the swing.'],
        ['Can I measure gravity with it?', 'Yes. Time 50 swings, divide by 50, and g = 4π² × length ÷ period².'],
      ],
    },
  },
  'spring-calculator': {
    fields: [num('k', 'Spring constant (N/m)', 200, optional), num('x', 'Stretch (m)', 0.05, optional), num('f', 'Force (N)', '', optional), pos('m', 'Hanging mass for oscillation (kg)', 0.5, { optional: true })],
    run: ({ n }) => {
      known(n, ['k', 'x', 'f'], 2, 'two of constant, stretch and force');
      let { k, x, f } = n;
      if (nan(f)) f = k * x;
      else if (nan(k)) k = f / x;
      else x = f / k;
      return { rows: [['Force', si(f, 'N')], ['Spring constant', unit(ok(k), 'N/m', 6)], ['Stretch', si(x, 'm')], ['Stored energy', si(0.5 * k * x * x, 'J')], ...(nan(n.m) ? [] : ([['Period of oscillation', unit(ok(2 * Math.PI * Math.sqrt(n.m / k)), 's', 5)], ['Stretch under that mass', si((n.m * G) / k, 'm')]] as [string, Cell][]))] };
    },
    about: {
      seo: 'Hooke’s Law and Spring Constant Calculator',
      intro: 'A Hooke’s law calculator for springs: force, stretch or spring constant from the other two, with the stored energy and the period of a hanging mass.',
      notes: ['Force = spring constant × stretch, and stored energy = ½kx².', 'It holds until the spring is overstretched and no longer returns to its length.', 'Springs in parallel add their constants; in series the reciprocals add up.'],
      example: '200 N/m stretched by 5 cm\n10 N, 250 mJ',
      faq: [
        ['How do I measure a spring constant?', 'Hang a known mass, measure the extra length, and divide mass × 9.81 by the stretch in metres.'],
        ['Does a stiffer spring oscillate faster?', 'Yes. Four times the constant halves the period.'],
        ['What happens if I cut a spring in half?', 'Each half is twice as stiff, because the same force stretches half as many coils.'],
      ],
    },
  },
  'snells-law-calculator': {
    fields: [num('n1', 'Refractive index 1', 1, { min: 1, max: 10 }), num('n2', 'Refractive index 2', 1.5, { min: 1, max: 10 }), num('a', 'Angle of incidence (°)', 45, { min: 0, max: 90 })],
    run: ({ n }) => {
      const x = (n.n1 * Math.sin(rad(n.a))) / n.n2;
      const crit = n.n1 > n.n2 ? deg(Math.asin(n.n2 / n.n1)) : NaN;
      const rows: [string, Cell][] = [];
      if (x > 1 + 1e-12) rows.push(['Refracted angle', 'None: total reflection']);
      else {
        const t = Math.asin(Math.min(1, x));
        const [ci, ct] = [Math.cos(rad(n.a)), Math.cos(t)];
        const rs = ((n.n1 * ci - n.n2 * ct) / (n.n1 * ci + n.n2 * ct)) ** 2;
        const rp = ((n.n1 * ct - n.n2 * ci) / (n.n1 * ct + n.n2 * ci)) ** 2;
        const refl = nan(rs) || nan(rp) ? 0 : (rs + rp) / 2;
        rows.push(['Refracted angle', unit(deg(t), '°', 4)], ['Bent by', unit(Math.abs(n.a - deg(t)), '°', 4)], ['Light reflected', { show: `${fix(refl * 100, 3)}%`, copy: String(fix(refl * 100, 3)) }]);
      }
      rows.push(['Critical angle', nan(crit) ? 'None in this direction' : unit(crit, '°', 4)], ['Brewster’s angle', unit(deg(Math.atan2(n.n2, n.n1)), '°', 4)]);
      return { rows };
    },
    about: {
      seo: 'Snell’s Law Calculator: Refraction Angle',
      intro: 'A Snell’s law calculator for light passing from one material to another: the refracted angle, critical angle, Brewster’s angle and share reflected.',
      notes: ['n₁ × sin θ₁ = n₂ × sin θ₂, with angles measured from the perpendicular, not from the surface.', 'Typical indices: air 1.0003, water 1.333, window glass 1.52, diamond 2.417.', 'The reflected share comes from the Fresnel equations for unpolarised light.'],
      example: 'Air to glass at 45°\n28.1255°',
      faq: [
        ['What is total internal reflection?', 'Beyond the critical angle no light leaves the denser material; all of it is reflected. Optical fibres rely on it.'],
        ['Why does a straw look bent in water?', 'Light from the part under water changes direction at the surface, so it seems to come from somewhere else.'],
        ['What is Brewster’s angle?', 'The angle at which reflected light is fully polarised. Photographers use it to cut glare with a polarising filter.'],
      ],
    },
  },
  'lens-calculator': {
    fields: [num('f', 'Focal length (cm)', 10, { optional: true, hint: 'Negative for a diverging lens.' }), num('o', 'Object distance (cm)', 30, optional), num('i', 'Image distance (cm)', '', { optional: true, hint: 'Negative for a virtual image.' }), pos('h', 'Object height (cm)', 2)],
    run: ({ n }) => {
      known(n, ['f', 'o', 'i'], 2, 'two of the three distances');
      if (n.f === 0 || n.i === 0) throw new Error('A focal length or image distance of zero is not possible.');
      let { f, o, i } = n;
      const inv = (x: number, what: string) => {
        if (Math.abs(x) < 1e-15) throw new Error(what);
        return 1 / x;
      };
      if (nan(i)) i = inv(1 / f - 1 / o, 'The object is at the focal point, so the rays leave parallel and no image forms.');
      else if (nan(f)) f = inv(1 / o + 1 / i, 'With those distances the lens would have no power at all.');
      else o = inv(1 / f - 1 / i, 'The image is at the focal point, so the object is infinitely far away.');
      if (!(o > 0)) throw new Error('No object in front of the lens gives that image. Check the signs.');
      const m = -i / o;
      return { rows: [['Image distance', unit(ok(i), 'cm', 5)], ['Object distance', unit(ok(o), 'cm', 5)], ['Focal length', unit(ok(f), 'cm', 5)], ['Magnification', unit(ok(m), '×', 5)], ['Image height', unit(ok(Math.abs(m) * n.h), 'cm', 5)], ['Image is', `${i > 0 ? 'real' : 'virtual'}, ${m < 0 ? 'upside down' : 'upright'}, ${Math.abs(Math.abs(m) - 1) < 1e-9 ? 'same size' : Math.abs(m) > 1 ? 'enlarged' : 'reduced'}`], ['Lens power', unit(ok(100 / f), 'dioptres', 4)]] };
    },
    about: {
      seo: 'Thin Lens Equation Calculator',
      intro: 'A thin lens calculator that finds the image distance, object distance or focal length, and tells you the size, kind and orientation of the image.',
      notes: ['1/f = 1/object + 1/image.', 'Real images have a positive distance and can be caught on a screen; virtual ones are negative.', 'The same equation works for curved mirrors.', 'Any length unit works as long as all are the same, but the lens power assumes centimetres.'],
      example: 'f 10 cm, object at 30 cm\nImage at 15 cm, −0.5×, real and upside down',
      faq: [
        ['How does a magnifying glass work?', 'The object sits closer than the focal length, so the image is virtual, upright and enlarged.'],
        ['What is a dioptre?', 'One divided by the focal length in metres. Reading glasses of +2 have a focal length of 50 cm.'],
        ['Why is the image upside down?', 'Rays from the top of the object cross those from the bottom on their way through the lens.'],
      ],
    },
  },
  'gravity-calculator': {
    fields: [select('b', 'Body', [['5.9722e24|6371', 'Earth'], ['7.346e22|1737.4', 'Moon'], ['6.4169e23|3389.5', 'Mars'], ['3.3010e23|2439.7', 'Mercury'], ['4.8673e24|6051.8', 'Venus'], ['1.89813e27|69911', 'Jupiter'], ['5.6832e26|58232', 'Saturn'], ['8.6811e25|25362', 'Uranus'], ['1.02409e26|24622', 'Neptune'], ['1.9885e30|695700', 'Sun'], ['custom', 'Something else']]), pos('m', 'Mass (kg)', 5.9722e24, { when: (r) => r.b === 'custom' }), pos('r', 'Radius (km)', 6371, { when: (r) => r.b === 'custom' }), num('h', 'Height above the surface (km)', 0, { min: 0 })],
    run: ({ n, s }) => {
      const [m, km] = s.b === 'custom' ? [n.m, n.r] : s.b.split('|').map(Number);
      const r = (km + n.h) * 1000;
      const mu = BIG_G * m;
      const g = mu / (r * r);
      const v = Math.sqrt(mu / r);
      if (Math.SQRT2 * v >= C) throw new Error('That would be a black hole: not even light could leave. This formula does not cover it.');
      const T = (2 * Math.PI * r) / v;
      return { rows: [['Gravity there', unit(ok(g), 'm/s²', 5)], ['Compared with Earth', unit(ok(g / G), 'g', 4)], ['Escape velocity', unit(ok((Math.SQRT2 * v) / 1000), 'km/s', 4)], ['Orbital speed', unit(ok(v / 1000), 'km/s', 4)], ['Orbital period', T < 7200 ? unit(T / 60, 'minutes', 2) : T < 172800 ? unit(T / 3600, 'hours', 3) : unit(ok(T / 86400), 'days', 3)]] };
    },
    about: {
      seo: 'Gravity, Escape Velocity and Orbit Calculator',
      intro: 'A gravity calculator for the planets, the Moon, the Sun or any body: gravity at a height, escape velocity, orbital speed and the period of the orbit.',
      notes: ['g = GM ÷ r², escape velocity = √(2GM ÷ r) and orbital speed = √(GM ÷ r).', 'Mean radii are used and rotation is ignored, so the values differ slightly from those quoted at the equator.', 'Atmospheres are ignored too. A real low orbit around Earth starts at about 160 km.'],
      example: 'Earth, height 408 km (the space station)\n8.67 m/s², 7.668 km/s, 92.6 minutes',
      faq: [
        ['Why are astronauts weightless if gravity is still 90%?', 'They are falling around the Earth together with their station, so nothing presses them to the floor.'],
        ['What is escape velocity?', 'The speed at which something can coast away for ever without more thrust. From the surface of the Earth it is 11.2 km/s.'],
        ['How high is a geostationary orbit?', '35,786 km, where one orbit takes 23 hours 56 minutes, exactly one turn of the Earth.'],
      ],
    },
  },
  'coulombs-law-calculator': {
    fields: [num('a', 'Charge 1 (µC)', 1), num('b', 'Charge 2 (µC)', -2), pos('r', 'Distance (m)', 0.1), num('e', 'Relative permittivity', 1, { min: 1, hint: '1 for vacuum and air, about 80 for water.' })],
    run: ({ n }) => {
      const k = 8.9875517923e9 / n.e;
      const [q1, q2] = [n.a * 1e-6, n.b * 1e-6];
      const f = (k * q1 * q2) / (n.r * n.r);
      return { rows: [['Force', si(Math.abs(f), 'N')], ['Direction', f === 0 ? 'No force' : f > 0 ? 'Push apart' : 'Pull together'], ['Field of charge 1 there', si(Math.abs((k * q1) / (n.r * n.r)), 'V/m')], ['Potential energy', si((k * q1 * q2) / n.r, 'J')]] };
    },
    about: {
      intro: 'A Coulomb’s law calculator for two point charges that gives the force, its direction, the electric field and the potential energy in any medium.',
      notes: ['F = k × q₁ × q₂ ÷ r², with k = 8.988 × 10⁹ N·m²/C².', 'Charges with the same sign repel and with opposite signs attract.', 'It is exact for points and for spheres whose charge is spread evenly.'],
      example: '1 µC and −2 µC, 10 cm apart\n1.7975 N, pull together',
      faq: [
        ['How large is a charge of 1 µC?', 'Large for static electricity. Rubbing a balloon gives roughly 0.1 to 1 µC.'],
        ['What happens when the distance doubles?', 'The force falls to a quarter, as with gravity.'],
        ['Why is the force weaker in water?', 'Water molecules turn towards the charges and screen them, cutting the force by a factor of about 80. That is why salt dissolves.'],
      ],
    },
  },
  'specific-heat-calculator': {
    fields: [select('s', 'Substance', [['4184', 'Water'], ['2090', 'Ice'], ['897', 'Aluminium'], ['385', 'Copper'], ['449', 'Iron'], ['1005', 'Air'], ['2440', 'Ethanol'], ['880', 'Concrete'], ['custom', 'Other']]), pos('c', 'Specific heat (J/kg·K)', 1000, { when: (r) => r.s === 'custom' }), pos('m', 'Mass (kg)', 1), num('a', 'From (°C)', 20, { min: -273.15 }), num('b', 'To (°C)', 100, { min: -273.15 }), pos('p', 'Heater power (W)', 2000)],
    run: ({ n, s }) => {
      const c = s.s === 'custom' ? n.c : Number(s.s);
      const q = n.m * c * (n.b - n.a);
      const t = Math.abs(q) / n.p;
      return { rows: [[q < 0 ? 'Heat given off' : 'Heat needed', si(Math.abs(q), 'J')], ['In kWh', unit(ok(Math.abs(q) / 3.6e6), 'kWh', 6)], ['In kcal', unit(ok(Math.abs(q) / 4184), 'kcal', 4)], ['Time at that power', t < 120 ? unit(t, 's', 1) : t < 7200 ? unit(t / 60, 'minutes', 2) : unit(ok(t / 3600), 'hours', 2)], ['Specific heat used', unit(c, 'J/kg·K')]] };
    },
    about: {
      seo: 'Specific Heat Calculator: Q = mcΔT',
      intro: 'A specific heat calculator that gives the energy to heat or cool water, metals, air and more, in joules, kWh and kcal, and how long a heater takes.',
      notes: ['Q = mass × specific heat × temperature change.', 'Melting and boiling need extra energy that is not included: 334 kJ/kg to melt ice and 2,257 kJ/kg to boil water away.', 'The heating time assumes that no heat is lost. A kettle is about 85% efficient.'],
      example: '1 kg of water from 20 to 100 °C\n334.72 kJ, 2.79 minutes at 2 kW',
      faq: [
        ['How much does it cost to boil a kettle?', '1 litre from 20 °C needs 0.093 kWh, about 0.11 kWh with losses. Multiply by your price per kWh.'],
        ['Why does water heat up so slowly?', 'Its specific heat is among the highest of common substances, over ten times that of copper.'],
        ['Is a change of 1 °C the same as 1 K?', 'Yes. The scales differ only in where zero is.'],
      ],
    },
  },
  'dew-point-calculator': {
    fields: [num('t', 'Air temperature', 25), select('u', 'Unit', [['C', '°C'], ['F', '°F']]), num('h', 'Relative humidity (%)', 60, { gt: 0, max: 100 })],
    run: ({ n, s }) => {
      const t = toC(n.t, s.u);
      if (t < -45 || t > 60) throw new Error('Enter an air temperature from −45 to 60 °C (−49 to 140 °F).');
      const sat = (x: number) => 6.112 * Math.exp((17.62 * x) / (243.12 + x));
      const g = Math.log(n.h / 100) + (17.62 * t) / (243.12 + t);
      const dew = (243.12 * g) / (17.62 - g);
      const e = (sat(t) * n.h) / 100;
      return { rows: [['Dew point', both(dew)], ['Absolute humidity', unit((216.7 * e) / (273.15 + t), 'g/m³', 2)], ['Vapour pressure', unit(e, 'hPa', 2)], ['Feels', dew < 10 ? 'Dry' : dew < 16 ? 'Comfortable' : dew < 18 ? 'Slightly humid' : dew < 21 ? 'Humid' : dew < 24 ? 'Very humid' : 'Oppressive']], note: dew > 0 ? `Surfaces colder than ${fix(dew, 1)} °C will collect condensation.` : undefined };
    },
    about: {
      seo: 'Dew Point Calculator with Absolute Humidity',
      intro: 'A dew point calculator that turns temperature and relative humidity into the dew point, absolute humidity and a comfort rating, in °C or °F.',
      notes: ['Uses the Magnus formula with the constants 17.62 and 243.12 °C, accurate to about 0.35 °C between −45 and 60 °C.', 'Below the dew point moisture condenses. A wall or window colder than that gets wet and can grow mould.', 'Dew point tells you more about comfort than relative humidity, because it does not change when air is warmed.'],
      example: '25 °C at 60%\n16.7 °C, 13.78 g/m³',
      faq: [
        ['What dew point is comfortable?', 'Below about 16 °C. Above 20 °C most people find the air sticky.'],
        ['How do I stop condensation on windows?', 'Lower the dew point by airing the room, or warm the glass above it.'],
        ['Should I air the cellar in summer?', 'Only if the dew point outside is below the temperature of the cellar walls. Otherwise you bring moisture in.'],
      ],
    },
  },
  'heat-index-calculator': {
    fields: [num('t', 'Air temperature', 32), select('u', 'Unit', [['C', '°C'], ['F', '°F']]), num('h', 'Relative humidity (%)', 70, { min: 0, max: 100 })],
    run: ({ n, s }) => {
      const T = s.u === 'F' ? n.t : (n.t * 9) / 5 + 32;
      if (T < 40 || T > 130) throw new Error('Enter a temperature from 5 to 54 °C (40 to 130 °F).');
      const h = n.h;
      const simple = 0.5 * (T + 61 + (T - 68) * 1.2 + h * 0.094);
      let hi = (simple + T) / 2;
      if (hi >= 80) {
        hi = -42.379 + 2.04901523 * T + 10.14333127 * h - 0.22475541 * T * h - 0.00683783 * T * T - 0.05481717 * h * h + 0.00122874 * T * T * h + 0.00085282 * T * h * h - 0.00000199 * T * T * h * h;
        if (h < 13 && T >= 80 && T <= 112) hi -= ((13 - h) / 4) * Math.sqrt((17 - Math.abs(T - 95)) / 17);
        else if (h > 85 && T >= 80 && T <= 87) hi += ((h - 85) / 10) * ((87 - T) / 5);
      } else hi = simple;
      const c = ((hi - 32) * 5) / 9;
      const [level, tone] = hi >= 125 ? ['Extreme danger', 'error'] : hi >= 103 ? ['Danger', 'error'] : hi >= 90 ? ['Extreme caution', 'error'] : hi >= 80 ? ['Caution', undefined] : ['No special risk', undefined];
      return { rows: [['Feels like', both(c)], ['Risk level', level]], note: hi >= 125 ? 'Heat stroke is highly likely. Stay out of the heat.' : hi >= 103 ? 'Heat cramps and exhaustion are likely, and heat stroke is possible with activity.' : hi >= 90 ? 'Heat cramps and exhaustion are possible. Drink and rest in the shade.' : undefined, tone: tone as 'error' | undefined };
    },
    about: {
      intro: 'A heat index calculator that shows how hot it feels when humidity is taken into account, with the risk levels of the US National Weather Service.',
      notes: ['Uses the Rothfusz regression with the two official adjustments, as published by the US National Weather Service.', 'The values are for shade and a light breeze. Full sun can add up to 8 °C.', 'Below about 27 °C the index is close to the air temperature.'],
      example: '32 °C at 70%\n40.4 °C, danger',
      faq: [
        ['Why does humid air feel hotter?', 'Sweat cools you by evaporating, and it evaporates more slowly when the air is already moist.'],
        ['What are the signs of heat stroke?', 'Confusion, hot skin, a body temperature above 40 °C and collapse. Call an ambulance and cool the person at once.'],
        ['Is it the same as the “feels like” in my weather app?', 'Often in warm weather. Some services use other formulas that include wind and sun, so the figures can differ.'],
      ],
    },
  },
  'wind-chill-calculator': {
    fields: [num('t', 'Air temperature', -5), select('u', 'Unit', [['C', '°C'], ['F', '°F']]), num('w', 'Wind speed', 30, { min: 0 }), select('wu', 'Unit of wind', [['1', 'km/h'], ['1.609344', 'mph'], ['3.6', 'm/s'], ['1.852', 'knots']])],
    run: ({ n, s }) => {
      const t = toC(n.t, s.u);
      const v = n.w * Number(s.wu);
      if (t < -90 || t > 60) throw new Error('Enter an air temperature from −90 to 60 °C.');
      if (v > 400) throw new Error('Enter a wind speed below 400 km/h.');
      if (t > 10 || v < 4.8) return { rows: [['Feels like', both(t)]], note: 'Wind chill applies at 10 °C or colder with a wind of at least 4.8 km/h. Here the air temperature stands.' };
      const w = 13.12 + 0.6215 * t - 11.37 * v ** 0.16 + 0.3965 * t * v ** 0.16;
      return { rows: [['Feels like', both(w)], ['Colder by', unit(t - w, '°C', 1)], ['Frostbite risk', w > -28 ? 'Low' : w > -40 ? 'Skin can freeze in 10 to 30 minutes' : w > -48 ? 'Skin can freeze in 5 to 10 minutes' : w > -55 ? 'Skin can freeze in 2 to 5 minutes' : 'Skin can freeze in under 2 minutes']] };
    },
    about: {
      intro: 'A wind chill calculator that shows how cold it feels in the wind and how quickly bare skin can freeze, for °C or °F and four units of wind speed.',
      notes: ['Uses the formula adopted by the US and Canada in 2001, with wind measured at a height of 10 m.', 'It is defined for 10 °C and below with wind from 4.8 km/h.', 'Frostbite times are those published by Environment Canada for exposed skin.'],
      example: '−5 °C with 30 km/h\n−13.0 °C',
      faq: [
        ['Can wind chill freeze my pipes or car?', 'Not below the air temperature. Wind cools things faster, but never colder than the air around them.'],
        ['Why does wind feel cold?', 'It blows away the thin layer of air your skin has warmed.'],
        ['Does it work for cyclists and skiers?', 'Yes, use your own speed through the air. 30 km/h on a still day at 0 °C feels like −6.5 °C.'],
      ],
    },
  },
  'periodic-table-lookup': {
    fields: [text('q', 'Element', 'Fe', { hint: 'Symbol, name or atomic number. Leave blank for all.', optional: true }), select('sort', 'Sort by', [['0', 'Atomic number'], ['2', 'Name'], ['3', 'Atomic weight']])],
    run: ({ s }) => {
      const q = s.q.trim().toLowerCase();
      const exact = ELEMENTS.filter((e) => String(e[0]) === q || e[1].toLowerCase() === q || e[2].toLowerCase() === q);
      const hits = exact.length ? exact : ELEMENTS.filter((e) => e[2].toLowerCase().includes(q));
      if (!hits.length) throw new Error(`No element matches “${s.q.trim().slice(0, 30)}”.`);
      const k = Number(s.sort) as 0 | 2 | 3;
      const list = [...hits].sort((a, b) => (k === 2 ? a[2].localeCompare(b[2]) : a[k] - b[k]));
      const e = hits[0];
      return { rows: hits.length === 1 ? [['Name', e[2]], ['Symbol', e[1]], ['Atomic number', e[0]], ['Atomic weight', unit(e[3], 'u')], ['Group', e[4] || 'None (f-block)'], ['Period', e[5]], ['Category', e[6]], ['Protons and electrons', e[0]]] : [['Matches', hits.length]], table: hits.length === 1 ? undefined : { caption: 'Elements', head: ['No.', 'Symbol', 'Name', 'Weight', 'Group', 'Period', 'Category'], rows: list.map((x) => [x[0], x[1], x[2], x[3], x[4] || '–', x[5], x[6]]) } };
    },
    about: {
      seo: 'Periodic Table Lookup: All 118 Elements',
      intro: 'A periodic table lookup for all 118 elements: search by symbol, name or atomic number for the weight, group, period and category, or export the list.',
      how: ['Type a symbol such as `Fe`, a name such as `iron`, or a number such as `26`.', 'Clear the box to list all 118 elements and choose how they are sorted.', 'Copy the list as CSV for a spreadsheet.'],
      notes: ['Atomic weights are IUPAC abridged values. For elements with no stable isotope the figure is the mass number of a long-lived isotope.', 'The f-block elements have no group number.', 'Categories follow the common colouring of wall charts; chemists disagree on a few border cases.'],
      example: 'Fe\nIron, 26, 55.845, group 8, period 4, transition metal',
      faq: [
        ['How many elements are there?', '118 confirmed ones, from hydrogen to oganesson. 94 of them occur in nature, some only in traces.'],
        ['Why is the symbol for iron Fe?', 'It comes from the Latin ferrum. Similarly Au is aurum, Ag argentum, Pb plumbum and Na natrium.'],
        ['What do groups and periods mean?', 'A group is a column of elements with similar chemistry. A period is a row in which one electron shell is being filled.'],
      ],
    },
  },
  'gear-ratio-calculator': {
    fields: [num('a', 'Teeth on the driving gear', 20, { min: 1, max: 100000, int: true }), num('b', 'Teeth on the driven gear', 60, { min: 1, max: 100000, int: true }), pos('n', 'Input speed (rpm)', 1500), pos('t', 'Input torque (N·m)', 10), num('e', 'Efficiency (%)', 98, { gt: 0, max: 100 })],
    run: ({ n }) => {
      const r = n.b / n.a;
      const p = (2 * Math.PI * n.n * n.t) / 60;
      return { rows: [['Gear ratio', { show: `${tidy(r)} : 1`, copy: String(tidy(r)) }], ['Output speed', unit(ok(n.n / r), 'rpm', 4)], ['Output torque', unit(ok((n.t * r * n.e) / 100), 'N·m', 4)], ['Power in', si(p, 'W')], ['Power out', si((p * n.e) / 100, 'W')], ['Kind', r > 1 ? 'Reduction: slower, stronger' : r < 1 ? 'Overdrive: faster, weaker' : 'Direct: same speed']] };
    },
    about: {
      seo: 'Gear Ratio Calculator: Speed and Torque',
      intro: 'A gear ratio calculator that turns the number of teeth, input speed and torque into the ratio, output speed and output torque, with losses.',
      notes: ['Ratio = teeth on the driven gear ÷ teeth on the driving gear.', 'Speed is divided by the ratio and torque multiplied by it, less the losses.', 'For several stages multiply the ratios. An idler gear between two others changes only the direction.'],
      example: '20 and 60 teeth, 1500 rpm, 10 N·m\n3 : 1, 500 rpm, 29.4 N·m',
      faq: [
        ['Does it work for bicycles and belts?', 'Yes. Use the teeth of the chainring and sprocket, or the diameters of the pulleys rounded to whole numbers.'],
        ['What is a high gear ratio?', 'In a car, a numerically high ratio such as 4:1 is a low gear: strong pull, low speed.'],
        ['How efficient are gears?', 'Spur and helical gears about 98% per stage, worm gears only 50 to 90%.'],
      ],
    },
  },
  'dna-sequence-tool': {
    fields: [text('q', 'DNA or RNA sequence', 'ATGGCCATTGTAATGGGCCGCTGAAAGGGTGCCCGATAG', { hint: 'FASTA headers, spaces and numbers are ignored.' }), select('frame', 'Reading frame', ['1', '2', '3'])],
    run: ({ s }) => {
      const q = sequence(s.q);
      const rna = q.includes('U');
      if (rna && q.includes('T')) throw new Error('The sequence has both T and U. Use one or the other.');
      const pair: Record<string, string> = { A: rna ? 'U' : 'T', T: 'A', U: 'A', C: 'G', G: 'C', R: 'Y', Y: 'R', S: 'S', W: 'W', K: 'M', M: 'K', B: 'V', V: 'B', D: 'H', H: 'D', N: 'N' };
      const comp = [...q].map((c) => pair[c]).join('');
      const count = (c: string) => q.split(c).length - 1;
      const [a, c, g] = ['A', 'C', 'G'].map(count);
      const t = count('T') + count('U');
      const known4 = a + c + g + t;
      const start = Number(s.frame) - 1;
      const dna = q.replace(/U/g, 'T');
      let protein = '';
      for (let i = start; i + 3 <= dna.length; i += 3) {
        const k = [...dna.slice(i, i + 3)].map((x) => 'TCAG'.indexOf(x));
        protein += k.includes(-1) ? 'X' : CODE[k[0] * 16 + k[1] * 4 + k[2]];
      }
      const tm = known4 && known4 === q.length && q.length <= 60 ? (q.length < 14 ? 2 * (a + t) + 4 * (g + c) : 64.9 + (41 * (g + c - 16.4)) / q.length) : NaN;
      return { rows: [['Length', unit(q.length, 'bases')], ['GC content', known4 ? { show: `${fix(((g + c) / known4) * 100, 2)}%`, copy: String(fix(((g + c) / known4) * 100, 2)) } : 'No plain bases'], ['Bases', `A ${a}, C ${c}, G ${g}, ${rna ? 'U' : 'T'} ${t}`], ...(nan(tm) ? [] : ([['Melting temperature (basic)', unit(tm, '°C', 1)]] as [string, Cell][])), ['Protein', protein || 'Too short'], ...(protein && protein.length <= 60 ? ([['Three-letter', [...protein].map((x) => AMINO[x] ?? 'Xaa').join('-')]] as [string, Cell][]) : []), ['Complement', comp], [rna ? 'As DNA' : 'As RNA', rna ? dna : q.replace(/T/g, 'U')]], text: [...comp].reverse().join(''), textLabel: 'Reverse complement', file: 'reverse-complement.txt' };
    },
    about: {
      seo: 'DNA Reverse Complement and Translation Tool',
      intro: 'A DNA sequence tool for the reverse complement, GC content, RNA transcript, protein translation and primer melting temperature, all in your browser.',
      how: ['Paste a DNA or RNA sequence. FASTA headers are skipped.', 'Choose the reading frame for the translation.', 'Copy the reverse complement, the protein or any other row.'],
      notes: ['The sequence is read 5′ to 3′, and the reverse complement is written 5′ to 3′ too.', 'Translation uses the standard genetic code; * marks a stop codon and X an unclear one.', 'The melting temperature is the Wallace rule below 14 bases and the basic GC formula up to 60. Use a nearest-neighbour tool for final primer design.', 'IUPAC codes such as N, R and Y are complemented correctly.'],
      example: 'ATGGCC\nReverse complement GGCCAT, protein MA',
      faq: [
        ['What is a reverse complement?', 'The opposite strand read in its own 5′ to 3′ direction: swap A with T and C with G, then reverse the order.'],
        ['What GC content should a primer have?', 'Usually 40 to 60%, with a G or C at the 3′ end.'],
        ['Is my sequence uploaded?', 'No. It never leaves the page, which matters for unpublished work and patient data.'],
      ],
    },
  },
  'punnett-square-calculator': {
    fields: [text('a', 'Parent 1', 'AaBb', { hint: 'Two letters per gene. Capital is dominant.' }), text('b', 'Parent 2', 'AaBb')],
    run: ({ s }) => {
      const read = (x: string, who: string) => {
        const t = x.replace(/\s/g, '');
        if (!/^(?:([a-z])\1){1,4}$/i.test(t)) throw new Error(`${who} needs two letters per gene, such as Aa or AaBb, for up to four genes.`);
        return t.match(/../g)!;
      };
      const [p, q] = [read(s.a, 'Parent 1'), read(s.b, 'Parent 2')];
      const genes = p.map((g) => g[0].toLowerCase());
      if (genes.join() !== q.map((g) => g[0].toLowerCase()).join()) throw new Error('Both parents need the same genes in the same order, such as AaBb and aabb.');
      if (new Set(genes).size !== genes.length) throw new Error('Use a different letter for each gene.');
      const gametes = (x: string[]) => x.reduce<string[]>((acc, g) => acc.flatMap((h) => [h + g[0], h + g[1]]), ['']);
      const upFirst = (x: string, y: string) => (x < y ? x + y : y + x);
      const child = (x: string, y: string) => [...x].map((c, i) => upFirst(c, y[i])).join('');
      const [ga, gb] = [gametes(p), gametes(q)];
      const cells = ga.map((x) => gb.map((y) => child(x, y)));
      const tally = (list: string[]) => [...list.reduce((m, x) => m.set(x, (m.get(x) ?? 0) + 1), new Map<string, number>())].sort((x, y) => y[1] - x[1] || (x[0] < y[0] ? -1 : 1));
      const all = cells.flat();
      const look = (g: string) => genes.map((_, i) => (g[2 * i] < 'a' ? `${g[2 * i]}–` : g.slice(2 * i, 2 * i + 2))).join(' ');
      const share = (k: number) => `${fix((k / all.length) * 100, 4)}%`;
      const pheno = tally(all.map(look));
      return { rows: [...pheno.map(([k, c]): [string, Cell] => [`Looks like ${k}`, `${share(c)} (${c} of ${all.length})`]), ['Phenotype ratio', pheno.map(([, c]) => c / pheno.reduce((g, [, d]) => gcd(g, d), 0)).join(' : ')], ['Genotypes', tally(all).slice(0, 81).map(([k, c]) => `${k} ${share(c)}`).join(', ')]], table: genes.length <= 3 ? { caption: 'Punnett square', head: ['', ...gb], rows: ga.map((x, i) => [x, ...cells[i]]) } : undefined };
    },
    about: {
      seo: 'Punnett Square Calculator: up to 4 Genes',
      intro: 'A Punnett square calculator for one to four genes that draws the square and gives genotype and phenotype ratios for the offspring of two parents.',
      notes: ['A capital letter is the dominant form of a gene, so AA and Aa look the same and only aa shows the recessive trait.', 'Genes are assumed to be on different chromosomes. Linked genes do not follow these ratios.', 'The square itself is drawn for up to three genes, which is 8 by 8.'],
      example: 'Aa × Aa\nAA 25%, Aa 50%, aa 25%, looks 3 : 1',
      faq: [
        ['What is the ratio for two heterozygous parents?', '3 : 1 for one gene and 9 : 3 : 3 : 1 for two.'],
        ['What do homozygous and heterozygous mean?', 'Homozygous is two copies of the same form, AA or aa. Heterozygous is one of each, Aa.'],
        ['Do these percentages hold for my four children?', 'They are chances for each child separately. Small families often differ, as with coin tosses.'],
      ],
    },
  },
  'time-dilation-calculator': {
    fields: [num('v', 'Speed as a share of light speed (%)', 90, { min: 0, max: 99.9999999999 }), pos('t', 'Time for the traveller (years)', 1), pos('l', 'Length at rest (m)', 100)],
    run: ({ n }) => {
      const b = n.v / 100;
      const g = 1 / Math.sqrt((1 - b) * (1 + b));
      return { rows: [['Time that passes on Earth', unit(ok(g * n.t), 'years', 6)], ['Lorentz factor γ', ok(g)], ['Length seen from Earth', unit(n.l / g, 'm', 6)], ['Speed', unit(b * 299792.458, 'km/s', 3)], ['Distance covered', unit(ok(g * n.t * b), 'light-years', 6)], ['Kinetic energy per kg', si(ok((g - 1) * C * C), 'J')]] };
    },
    about: {
      seo: 'Time Dilation Calculator (Special Relativity)',
      intro: 'A time dilation calculator for special relativity: how much time passes on Earth during a fast journey, and how much the ship appears shortened.',
      notes: ['γ = 1 ÷ √(1 − v²/c²). Earth time = traveller time × γ.', 'Lengths along the direction of travel shrink by the same factor.', 'Only constant speed is covered. Gravity also slows time, which GPS satellites have to correct for.'],
      example: '90% of light speed for 1 year\n2.294157 years on Earth',
      faq: [
        ['Is time dilation real?', 'Yes. It has been measured with atomic clocks on planes and with muons that live longer because they move fast.'],
        ['What is the twin paradox?', 'One twin travels at high speed and comes home younger. It is no contradiction, because only the traveller turns around and changes frame.'],
        ['Do I age more slowly in a plane?', 'By nanoseconds. Over a long flight, height and speed pull in opposite directions and partly cancel.'],
      ],
    },
  },
  'speed-distance-time-calculator': {
    fields: [num('d', 'Distance (km)', 120, optional), num('h', 'Hours', 1, { optional: true, min: 0 }), num('m', 'Minutes', 30, { optional: true, min: 0 }), num('v', 'Speed (km/h)', '', optional)],
    run: ({ n }) => {
      const typed = !nan(n.h) || !nan(n.m);
      const given = [!nan(n.d), typed, !nan(n.v)].filter(Boolean).length;
      if (given !== 2) throw new Error('Fill in two of distance, time and speed, and leave the third blank.');
      let t = (n.h || 0) + (n.m || 0) / 60;
      let { d, v } = n;
      if (typed && !(t > 0)) throw new Error('The time must be greater than zero.');
      if (nan(v)) v = d / t;
      else if (nan(d)) d = v * t;
      else t = d / v;
      ok(t + d + v);
      const s = Math.round(t * 3600);
      return { rows: [['Speed', unit(v, 'km/h', 4)], ['Speed in mph', unit(v / 1.609344, 'mph', 4)], ['Speed in m/s', unit(v / 3.6, 'm/s', 4)], ['Distance', unit(d, 'km', 4)], ['Distance in miles', unit(d / 1.609344, 'mi', 4)], ['Time', `${Math.floor(s / 3600).toLocaleString('en-US')} h ${Math.floor((s % 3600) / 60)} min ${s % 60} s`]] };
    },
    about: {
      seo: 'Speed, Distance and Time Calculator',
      intro: 'A speed, distance and time calculator: enter any two and get the third, with the speed also in mph and m/s and the distance in miles.',
      notes: ['Speed = distance ÷ time.', 'Leave both time boxes blank to work out the time.', 'The result is an average. It includes any stops that are part of the time.'],
      example: '120 km in 1 h 30 min\n80 km/h',
      faq: [
        ['How do I turn minutes into hours?', 'Divide by 60. 30 minutes is 0.5 hours, and 20 minutes is one third of an hour.'],
        ['Can I average two speeds?', 'Only if you drove each for the same time. For equal distances the average is lower: 60 km/h out and 40 km/h back averages 48.'],
        ['How do I convert km/h to mph?', 'Divide by 1.609. 100 km/h is about 62 mph.'],
      ],
    },
  },
  'capacitor-energy-calculator': {
    fields: [pos('c', 'Capacitance', 1000), scale('u', 'Unit', [['1e-6', 'µF'], ['1e-9', 'nF'], ['1e-12', 'pF'], ['1e-3', 'mF'], ['1', 'F']]), pos('v', 'Voltage (V)', 25), pos('r', 'Bleed resistor (Ω)', 1000, { optional: true })],
    run: ({ n, s }) => {
      const c = n.c * Number(s.u);
      const tau = n.r * c;
      return { rows: [['Stored energy', si(0.5 * c * n.v * n.v, 'J')], ['Charge', si(c * n.v, 'C')], ...(nan(n.r) ? [] : ([['Time to discharge to 1%', si(tau * Math.log(100), 's')], ['Peak current', si(n.v / n.r, 'A')], ['Peak power in the resistor', si((n.v * n.v) / n.r, 'W')], ...(n.v > 50 ? [['Time to fall below 50 V', si(tau * Math.log(n.v / 50), 's')] as [string, Cell]] : [])] as [string, Cell][]))], note: n.v > 50 && 0.5 * c * n.v * n.v > 1 ? 'This is enough to hurt or kill. Discharge it through a resistor and check with a meter before touching anything.' : undefined, tone: n.v > 50 && 0.5 * c * n.v * n.v > 1 ? 'error' : undefined };
    },
    about: {
      seo: 'Capacitor Energy and Discharge Calculator',
      intro: 'A capacitor energy calculator for the joules and charge stored at a voltage, and for how long a bleed resistor needs to discharge it safely.',
      notes: ['Energy = ½ × C × V², and charge = C × V.', 'Discharging to 1% takes about 4.6 time constants.', 'Choose a bleed resistor that can take the peak power, at least for a moment, and is rated for the voltage.'],
      example: '1000 µF at 25 V\n312.5 mJ, 25 mC, 4.6052 s to 1% through 1 kΩ',
      faq: [
        ['Can a capacitor be dangerous after unplugging?', 'Yes. Power supplies, microwaves and camera flashes hold a lethal charge for minutes or longer.'],
        ['Can I discharge it with a screwdriver?', 'It works with a loud bang, damages the terminals and can hurt you. Use a resistor.'],
        ['Why does the voltage matter more than the capacitance?', 'Energy grows with the square of the voltage, so twice the voltage stores four times the energy.'],
      ],
    },
  },
  'op-amp-gain-calculator': {
    fields: [select('k', 'Circuit', [['non', 'Non-inverting'], ['inv', 'Inverting']]), pos('f', 'Feedback resistor Rf (Ω)', 90000), pos('g', 'Input or ground resistor (Ω)', 10000), num('v', 'Input voltage (V)', 0.2), pos('s', 'Supply, ± volts', 12), pos('b', 'Gain-bandwidth product (MHz)', 1)],
    run: ({ n, s }) => {
      const a = s.k === 'non' ? 1 + n.f / n.g : -n.f / n.g;
      const want = a * n.v;
      const out = Math.max(-n.s, Math.min(n.s, want));
      const noise = 1 + n.f / n.g;
      return { rows: [['Gain', unit(ok(a), '×', 6)], ['Gain in dB', unit(20 * Math.log10(Math.abs(a)), 'dB', 3)], ['Output voltage', si(out, 'V')], ['Bandwidth', si((n.b * 1e6) / noise, 'Hz')], ['Largest input before clipping', si(n.s / Math.abs(a), 'V')], ['Input resistance', s.k === 'non' ? 'Very high' : si(n.g, 'Ω')]], note: Math.abs(want) > n.s ? 'The output hits the supply rail and clips.' : undefined };
    },
    about: {
      intro: 'An op-amp gain calculator for inverting and non-inverting amplifiers: gain, output voltage, bandwidth and the input at which the output clips.',
      notes: ['Non-inverting gain is 1 + Rf ÷ Rg; inverting gain is −Rf ÷ Rin.', 'Bandwidth is the gain-bandwidth product divided by the noise gain, 1 + Rf ÷ Rg, in both circuits.', 'Many op-amps stop 1 to 2 V short of the supply unless they are rail-to-rail types.'],
      example: 'Non-inverting, 90 kΩ and 10 kΩ, 0.2 V in\nGain 10, 2 V out, 100 kHz',
      faq: [
        ['Should I use inverting or non-inverting?', 'Non-inverting for sources that cannot supply current, such as sensors. Inverting for mixing several signals or for gains below 1.'],
        ['What resistor values should I choose?', 'Between about 1 kΩ and 100 kΩ. Smaller wastes current, larger adds noise and offset.'],
        ['Why is the gain lower at high frequency?', 'The gain-bandwidth product is fixed, so ten times the gain leaves a tenth of the bandwidth.'],
      ],
    },
  },
  'ne555-calculator': {
    fields: [select('m', 'Mode', [['a', 'Astable (oscillator)'], ['o', 'Monostable (one pulse)']]), pos('ra', 'R1 (kΩ)', 10), pos('rb', 'R2 (kΩ)', 68, { when: (r) => r.m === 'a' }), pos('c', 'C (µF)', 10)],
    run: ({ n, s }) => {
      const [ra, rb, c] = [n.ra * 1e3, n.rb * 1e3, n.c * 1e-6];
      if (s.m === 'o') return { rows: [['Pulse length', si(Math.log(3) * ra * c, 's')], ['Time constant', si(ra * c, 's')]] };
      const [hi, lo] = [Math.LN2 * (ra + rb) * c, Math.LN2 * rb * c];
      return { rows: [['Frequency', si(1 / (hi + lo), 'Hz')], ['Period', si(hi + lo, 's')], ['High time', si(hi, 's')], ['Low time', si(lo, 's')], ['Duty cycle', { show: `${fix((hi / (hi + lo)) * 100, 3)}%`, copy: String(fix((hi / (hi + lo)) * 100, 3)) }]] };
    },
    about: {
      seo: '555 Timer Calculator: Astable and Monostable',
      intro: 'A 555 timer calculator for astable and monostable circuits: frequency, duty cycle and high and low times, or the length of a single pulse.',
      notes: ['Astable: high time = ln 2 × (R1 + R2) × C and low time = ln 2 × R2 × C.', 'Monostable: pulse = ln 3 × R1 × C, about 1.1 RC.', 'The duty cycle of the plain astable circuit is always above 50%. A diode across R2 gets around that.', 'Keep R1 at 1 kΩ or more so that the discharge pin is not overloaded.'],
      example: '10 kΩ, 68 kΩ, 10 µF\n0.98814 Hz, duty cycle 53.425%',
      faq: [
        ['How do I get a 50% duty cycle?', 'Make R2 much larger than R1, or put a diode across R2 and use equal resistors.'],
        ['Why is my timing off?', 'Electrolytic capacitors vary by 20% or more. Use a film capacitor or a trimmer for accuracy.'],
        ['What is the capacitor on pin 5 for?', '10 nF to ground keeps supply noise from shifting the thresholds.'],
      ],
    },
  },
};

function gcd(a: number, b: number): number {
  return b ? gcd(b, a % b) : a;
}

export default specs;
