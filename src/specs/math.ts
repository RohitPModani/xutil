import { area, check, fix, num, numberList, percent, plainNumber, pos, select, showNumber, text, unit, type Cell, type Out, type Specs } from './engine';
import { compile } from '../utils/expression';
import { tidy } from '../utils/numberInput';

/* ---- Exact arithmetic ------------------------------------------------------ */

const absB = (a: bigint) => (a < 0n ? -a : a);
const gcdB = (a: bigint, b: bigint): bigint => {
  a = absB(a);
  b = absB(b);
  while (b) [a, b] = [b, a % b];
  return a;
};
interface Frac {
  n: bigint;
  d: bigint;
}
const frac = (n: bigint, d: bigint): Frac => {
  if (d === 0n) throw new Error('A fraction cannot have zero as its denominator.');
  const g = gcdB(n, d) || 1n;
  return d < 0n ? { n: -n / g, d: -d / g } : { n: n / g, d: d / g };
};
/** Reads 3, -2.75, 3/4 and 1 3/4. */
export function parseFraction(s: string): Frac {
  const t = s.trim().replace(/−/g, '-');
  let m = /^([-+]?\d{1,200})$/.exec(t);
  if (m) return frac(BigInt(t.replace('+', '')), 1n);
  m = /^([-+]?)(\d{0,100})\.(\d{1,100})$/.exec(t);
  if (m) {
    const v = frac(BigInt(m[2] + m[3]), 10n ** BigInt(m[3].length));
    return m[1] === '-' ? { n: -v.n, d: v.d } : v;
  }
  m = /^([-+]?)(?:(\d{1,100})\s+)?(\d{1,100})\s*\/\s*(\d{1,100})$/.exec(t);
  if (!m) throw new Error(`“${s.trim().slice(0, 40)}” is not a number. Write it like 3/4, 1 3/4 or 0.75.`);
  const d = BigInt(m[4]);
  const v = frac(BigInt(m[2] ?? 0) * d + BigInt(m[3]), d);
  return m[1] === '-' ? { n: -v.n, d: v.d } : v;
}
const fracText = ({ n, d }: Frac) => (d === 1n ? String(n) : `${n}/${d}`);
const mixedText = ({ n, d }: Frac) => {
  const a = absB(n);
  return d === 1n || a < d ? fracText({ n, d }) : `${n < 0n ? '-' : ''}${a / d} ${a % d}/${d}`;
};
/** Decimal digits of a fraction, with the repeating part found by its remainders. */
export function decimalOf({ n, d }: Frac, limit = 1000): { whole: string; fixed: string; repeat: string; cut: boolean } {
  const neg = n < 0n;
  let r = absB(n);
  const whole = `${neg ? '-' : ''}${r / d}`;
  r %= d;
  const seen = new Map<bigint, number>();
  let digits = '';
  while (r && !seen.has(r) && digits.length < limit) {
    seen.set(r, digits.length);
    r *= 10n;
    digits += r / d;
    r %= d;
  }
  if (!r) return { whole, fixed: digits, repeat: '', cut: false };
  const at = seen.get(r);
  return at === undefined ? { whole, fixed: digits, repeat: '', cut: true } : { whole, fixed: digits.slice(0, at), repeat: digits.slice(at), cut: false };
}
const decimalText = (f: Frac) => {
  const { whole, fixed, repeat, cut } = decimalOf(f, 60);
  return !fixed && !repeat ? whole : `${whole}.${fixed}${repeat ? `(${repeat})` : ''}${cut ? '…' : ''}`;
};
const bigInt = (s: string, what = 'number') => {
  const t = s.trim().replace(/[,_\s]/g, '').replace(/−/g, '-');
  if (!/^[-+]?\d+$/.test(t)) throw new Error(`Enter a whole ${what}, such as 360.`);
  return BigInt(t.replace(/^\+/, ''));
};

/* ---- Primes ---------------------------------------------------------------- */

const powMod = (b: bigint, e: bigint, m: bigint) => {
  let r = 1n % m;
  b = ((b % m) + m) % m;
  while (e > 0n) {
    if (e & 1n) r = (r * b) % m;
    b = (b * b) % m;
    e >>= 1n;
  }
  return r;
};
const SMALL = [2n, 3n, 5n, 7n, 11n, 13n, 17n, 19n, 23n, 29n, 31n, 37n, 41n];
/** Miller–Rabin with the first 13 primes: proven exact below 3.3 × 10²⁴. */
export function isPrime(n: bigint): boolean {
  if (n < 2n) return false;
  for (const p of SMALL) if (n % p === 0n) return n === p;
  let d = n - 1n;
  let r = 0;
  while (!(d & 1n)) {
    d >>= 1n;
    r++;
  }
  outer: for (const a of SMALL) {
    let x = powMod(a, d, n);
    if (x === 1n || x === n - 1n) continue;
    for (let i = 1; i < r; i++) {
      x = (x * x) % n;
      if (x === n - 1n) continue outer;
    }
    return false;
  }
  return true;
}
/** Pollard's rho, after trial division by small primes. */
export function factorise(n: bigint): Map<bigint, number> {
  const out = new Map<bigint, number>();
  const add = (p: bigint) => void out.set(p, (out.get(p) ?? 0) + 1);
  for (let p = 2n; p < 2000n && p * p <= n; p += p === 2n ? 1n : 2n) while (n % p === 0n) { add(p); n /= p; }
  const split = (m: bigint): void => {
    if (m === 1n) return;
    if (isPrime(m)) return add(m);
    for (let c = 1n; ; c++) {
      let x = 2n;
      let y = 2n;
      let d = 1n;
      while (d === 1n) {
        x = (x * x + c) % m;
        y = (y * y + c) % m;
        y = (y * y + c) % m;
        d = gcdB(x - y, m);
      }
      if (d !== m) {
        split(d);
        return split(m / d);
      }
    }
  };
  split(n);
  return new Map([...out].sort((a, b) => (a[0] < b[0] ? -1 : 1)));
}
const SUP = '⁰¹²³⁴⁵⁶⁷⁸⁹';
const sup = (n: number | bigint) => String(n).replace(/\d/g, (d) => SUP[Number(d)]).replace('-', '⁻');
const factorText = (f: Map<bigint, number>) => [...f].map(([p, e]) => `${p}${e > 1 ? sup(e) : ''}`).join(' × ');
const MAX_FACTOR = 10n ** 19n - 1n;
const smallEnough = (n: bigint) => {
  if (absB(n) > MAX_FACTOR) throw new Error('Enter a number of up to 19 digits.');
  return n;
};
function divisors(f: Map<bigint, number>): bigint[] {
  let list = [1n];
  for (const [p, e] of f) list = list.flatMap((d) => Array.from({ length: e + 1 }, (_, i) => d * p ** BigInt(i)));
  return list.sort((a, b) => (a < b ? -1 : 1));
}

/* ---- Statistics ------------------------------------------------------------ */

const total = (a: number[]) => a.reduce((s, x) => s + x, 0);
const mean = (a: number[]) => total(a) / a.length;
const squares = (a: number[]) => {
  const m = mean(a);
  return total(a.map((x) => (x - m) ** 2));
};
const sorted = (a: number[]) => [...a].sort((x, y) => x - y);
/** Linear interpolation between closest ranks: Excel's PERCENTILE.INC. */
const quantile = (s: number[], p: number) => {
  const at = (s.length - 1) * p;
  const lo = Math.floor(at);
  return s[lo] + (s[Math.min(lo + 1, s.length - 1)] - s[lo]) * (at - lo);
};
/** erfc by continued fraction and series, to about 15 digits. */
export function normalCdf(x: number): number {
  const a = Math.abs(x);
  if (a > 38) return x > 0 ? 1 : 0;
  let tail: number;
  if (a < 3) {
    let term = a;
    let s = a;
    for (let i = 1; i < 200 && term > 1e-18 * s; i++) {
      term *= (a * a) / (2 * i + 1);
      s += term;
    }
    tail = 0.5 - (s * Math.exp((-a * a) / 2)) / Math.sqrt(2 * Math.PI);
  } else {
    let f = 0;
    for (let i = 100; i > 0; i--) f = i / (a + f);
    tail = Math.exp((-a * a) / 2) / Math.sqrt(2 * Math.PI) / (a + f);
  }
  return x > 0 ? 1 - tail : tail;
}
export function normalInv(p: number): number {
  let lo = -40;
  let hi = 40;
  for (let i = 0; i < 200; i++) {
    const mid = (lo + hi) / 2;
    if (normalCdf(mid) < p) lo = mid;
    else hi = mid;
  }
  return (lo + hi) / 2;
}
const lnGamma = (z: number): number => {
  if (z < 0.5) return Math.log(Math.PI / Math.sin(Math.PI * z)) - lnGamma(1 - z);
  const g = [676.5203681218851, -1259.1392167224028, 771.3234287776531, -176.6150291621406, 12.507343278686905, -0.13857109526572012, 9.984369578019572e-6, 1.5056327351493116e-7];
  let x = 0.9999999999998099;
  z -= 1;
  g.forEach((c, i) => (x += c / (z + i + 1)));
  const t = z + 7.5;
  return 0.5 * Math.log(2 * Math.PI) + (z + 0.5) * Math.log(t) - t + Math.log(x);
};
/** Regularised incomplete beta, by Lentz's continued fraction. */
export function betaInc(x: number, a: number, b: number): number {
  if (x <= 0) return 0;
  if (x >= 1) return 1;
  if (x > (a + 1) / (a + b + 2)) return 1 - betaInc(1 - x, b, a);
  const front = Math.exp(lnGamma(a + b) - lnGamma(a) - lnGamma(b) + a * Math.log(x) + b * Math.log1p(-x)) / a;
  let f = 1;
  let c = 1;
  let d = 0;
  for (let i = 0; i <= 500; i++) {
    const m = i >> 1;
    const k = i === 0 ? 1 : i % 2 === 0 ? (m * (b - m) * x) / ((a + 2 * m - 1) * (a + 2 * m)) : -((a + m) * (a + b + m) * x) / ((a + 2 * m) * (a + 2 * m + 1));
    d = 1 / (Math.abs(1 + k * d) < 1e-300 ? 1e-300 : 1 + k * d);
    c = Math.abs(1 + k / c) < 1e-300 ? 1e-300 : 1 + k / c;
    f *= c * d;
    if (Math.abs(1 - c * d) < 1e-15) break;
  }
  return front * (f - 1);
}
export const tTwoTail = (t: number, df: number) => betaInc(df / (df + t * t), df / 2, 0.5);
export function tInv(conf: number, df: number): number {
  let lo = 0;
  let hi = 1e6;
  for (let i = 0; i < 200; i++) {
    const mid = (lo + hi) / 2;
    if (tTwoTail(mid, df) > 1 - conf) lo = mid;
    else hi = mid;
  }
  return (lo + hi) / 2;
}
export const lnFact = (n: number) => lnGamma(n + 1);
const choose = (n: bigint, k: bigint) => {
  if (k > n) return 0n;
  if (k > n - k) k = n - k;
  let r = 1n;
  for (let i = 1n; i <= k; i++) r = (r * (n - k + i)) / i;
  return r;
};
const prob = (p: number): Cell => (p !== 0 && p < 1e-6 ? { show: p.toExponential(4), copy: String(p) } : fix(p, 6));
const LIST = { hint: 'Separate with commas, spaces or new lines.' };
const pairs = (a: string, b: string) => {
  const x = numberList(a, { min: 2, what: 'x values' });
  const y = numberList(b, { min: 2, what: 'y values' });
  if (x.length !== y.length) throw new Error(`There are ${x.length} x values and ${y.length} y values. Enter the same number of each.`);
  return { x, y };
};
const guard = (n: number) => {
  if (!Number.isFinite(n)) throw new Error('The result is too large to show. Use smaller numbers.');
  return n;
};

/* ---- Matrices --------------------------------------------------------------- */

export function parseMatrix(s: string, name = 'matrix'): number[][] {
  const rows = s.trim().split(/\n|;/).map((l) => l.trim()).filter(Boolean).map((l) => numberList(l, { max: 50, what: 'values' }));
  if (!rows.length) throw new Error(`Enter the ${name}, one row per line.`);
  if (rows.length > 50) throw new Error('Enter at most 50 rows.');
  const bad = rows.findIndex((r) => r.length !== rows[0].length);
  if (bad > 0) throw new Error(`Row ${bad + 1} of the ${name} has ${rows[bad].length} values but row 1 has ${rows[0].length}.`);
  return rows;
}
const matrixText = (m: number[][]) => m.map((r) => r.map((x) => plainNumber(tidy(Math.abs(x) < 1e-12 ? 0 : guard(x)))).join('\t')).join('\n');
/** Gauss–Jordan with partial pivoting. Returns the determinant, rank and reduced rows. */
export function eliminate(m: number[][], cols = m[0].length): { det: number; rank: number; m: number[][] } {
  const a = m.map((r) => [...r]);
  const scale = Math.max(...a.flat().map(Math.abs), 1e-300);
  let det = 1;
  let row = 0;
  for (let c = 0; c < cols && row < a.length; c++) {
    let p = row;
    for (let r = row + 1; r < a.length; r++) if (Math.abs(a[r][c]) > Math.abs(a[p][c])) p = r;
    if (Math.abs(a[p][c]) <= scale * 1e-12) {
      det = 0;
      continue;
    }
    if (p !== row) {
      [a[p], a[row]] = [a[row], a[p]];
      det = -det;
    }
    const pivot = a[row][c];
    det *= pivot;
    a[row] = a[row].map((x) => x / pivot);
    for (let r = 0; r < a.length; r++) {
      if (r === row || !a[r][c]) continue;
      const f = a[r][c];
      a[r] = a[r].map((x, j) => x - f * a[row][j]);
    }
    row++;
  }
  if (row < a.length) det = 0;
  return { det, rank: row, m: a };
}

/* ---- Complex and polynomials -------------------------------------------------- */

const complexText = (re: number, im: number) => {
  const r = fix(re, 8);
  const i = fix(im, 8);
  if (!i) return showNumber(r);
  const part = `${Math.abs(i) === 1 ? '' : showNumber(Math.abs(i))}i`;
  return r ? `${showNumber(r)} ${i < 0 ? '−' : '+'} ${part}` : `${i < 0 ? '-' : ''}${part}`;
};

const ONES = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve', 'thirteen', 'fourteen', 'fifteen', 'sixteen', 'seventeen', 'eighteen', 'nineteen'];
const TENS = ['', '', 'twenty', 'thirty', 'forty', 'fifty', 'sixty', 'seventy', 'eighty', 'ninety'];
const SHORT = ['', 'thousand', 'million', 'billion', 'trillion', 'quadrillion', 'quintillion', 'sextillion', 'septillion', 'octillion', 'nonillion', 'decillion'];
const below100 = (n: number) => (n < 20 ? ONES[n] : TENS[Math.floor(n / 10)] + (n % 10 ? `-${ONES[n % 10]}` : ''));
const below1000 = (n: number, and: boolean) => [n >= 100 ? `${ONES[Math.floor(n / 100)]} hundred` : '', n % 100 ? `${n >= 100 && and ? 'and ' : ''}${below100(n % 100)}` : ''].filter(Boolean).join(' ');
export function toWords(digits: string, system: string, and: boolean): string {
  const s = digits.replace(/^0+(?=\d)/, '');
  if (s === '0') return 'zero';
  if (system === 'indian') {
    if (s.length > 7) {
      const rest = s.slice(-7).replace(/^0+/, '');
      return `${toWords(s.slice(0, -7), system, and)} crore${rest ? ` ${toWords(rest, system, and)}` : ''}`;
    }
    const p = s.padStart(7, '0');
    return [[Number(p.slice(0, 2)), 'lakh'], [Number(p.slice(2, 4)), 'thousand']]
      .filter(([v]) => v).map(([v, w]) => `${below100(v as number)} ${w}`)
      .concat(Number(p.slice(4)) ? [`${and && s.length > 3 && Number(p.slice(4)) < 100 ? 'and ' : ''}${below1000(Number(p.slice(4)), and)}`] : []).join(' ');
  }
  const p = s.padStart(Math.ceil(s.length / 3) * 3, '0').match(/\d{3}/g)!.map(Number);
  return p.map((g, i) => (g ? `${and && i === p.length - 1 && p.length > 1 && g < 100 ? 'and ' : ''}${below1000(g, and)}${i < p.length - 1 ? ` ${SHORT[p.length - 1 - i]}` : ''}` : '')).filter(Boolean).join(' ');
}

const deg = (r: number) => (r * 180) / Math.PI;
const rad = (d: number) => (d * Math.PI) / 180;

const specs: Specs = {
  'scientific-calculator': {
    lead: false,
    fields: [area('expr', 'Expression', '2 * sin(30) + sqrt(16)\n(1 + 0.05)^10\n5! / (3! * 2!)', { hint: 'One expression per line. ans is the previous line’s answer.', rows: 6 }), select('angle', 'Angles in', [['deg', 'Degrees'], ['rad', 'Radians']])],
    run: ({ s }) => {
      let ans = 0;
      const lines = s.expr.split('\n').map((l) => l.trim()).filter(Boolean);
      if (lines.length > 200) throw new Error('Enter at most 200 lines.');
      const rows = lines.map((l, i): [string, Cell] => {
        try {
          const v = tidy(compile(l, { variables: ['ans'], degrees: s.angle === 'deg' })({ ans }));
          if (Number.isNaN(v)) throw new Error('That has no real answer.');
          if (!Number.isFinite(v)) throw new Error('That divides by zero or is too large.');
          ans = v;
          return [l, v];
        } catch (e) {
          throw new Error(`Line ${i + 1}: ${(e as Error).message}`);
        }
      });
      return { rows };
    },
    about: {
      seo: 'Scientific Calculator Online',
      intro: 'A scientific calculator you type into: brackets, powers, roots, logs, trigonometry and factorials, one expression per line with every answer kept.',
      how: ['Type an expression such as `sqrt(2) * 3^2`, one per line.', 'Choose degrees or radians for the trigonometric functions.', 'Use `ans` for the answer of the line above, and copy any answer with its button.'],
      notes: ['Functions: sin, cos, tan, asin, acos, atan, sinh, cosh, tanh, sqrt, cbrt, root(x, n), ln, log (base 10), log2, exp, abs, floor, ceil, round, min, max and mod.', 'Constants: pi, e, tau and phi. Multiplication may be left out, as in 2pi or 3(4 + 1).', 'Powers bind tighter than a minus sign, so −2^2 is −4, and they group from the right: 2^3^2 is 512.', 'Answers are double precision, shown to 10 significant digits.'],
      example: '2 * sin(30) + sqrt(16)   5\n(1 + 0.05)^10            1.628894627\n5! / (3! * 2!)           10',
      faq: [
        ['Why is −2^2 equal to −4?', 'By convention the power is worked out before the minus sign. Write (−2)^2 to get 4.'],
        ['What is the difference between log and ln?', 'log is base 10 and ln is the natural logarithm, base e. log2 is also available.'],
        ['Why do I get the wrong answer for sin(30)?', 'The angle is probably being read as radians. Switch to degrees and sin(30) is 0.5.'],
      ],
    },
  },
  'fraction-calculator': {
    fields: [text('a', 'First number', '1/2', { hint: 'Such as 3/4, 1 3/4, 2 or 0.75.' }), select('op', 'Operation', [['+', '+ add'], ['-', '− subtract'], ['*', '× multiply'], ['/', '÷ divide']]), text('b', 'Second number', '2/3')],
    run: ({ s }) => {
      const a = parseFraction(s.a);
      const b = parseFraction(s.b);
      if (s.op === '/' && b.n === 0n) throw new Error('Dividing by zero has no answer.');
      const r = s.op === '+' ? frac(a.n * b.d + b.n * a.d, a.d * b.d) : s.op === '-' ? frac(a.n * b.d - b.n * a.d, a.d * b.d) : s.op === '*' ? frac(a.n * b.n, a.d * b.d) : frac(a.n * b.d, a.d * b.n);
      return { rows: [['Fraction', fracText(r)], ['Mixed number', mixedText(r)], ['Decimal', decimalText(r)]] };
    },
    about: {
      seo: 'Fraction Calculator: Add, Subtract, Multiply, Divide',
      intro: 'A fraction calculator that adds, subtracts, multiplies and divides fractions, mixed numbers and decimals and always simplifies the answer exactly.',
      notes: ['Works with whole numbers of any size, so nothing is lost to rounding.', 'The answer is given in lowest terms, as a mixed number and as a decimal with the repeating part in brackets.', 'Decimals are turned into exact fractions first: 0.75 is 3/4.'],
      example: '1/2 + 2/3 = 7/6 = 1 1/6 = 1.1(6)',
      faq: [
        ['How do I add fractions with different denominators?', 'Bring both to a common denominator, then add the numerators: 1/2 + 2/3 = 3/6 + 4/6 = 7/6.'],
        ['How do I divide by a fraction?', 'Multiply by it turned upside down: 1/2 ÷ 2/3 = 1/2 × 3/2 = 3/4.'],
        ['How do I enter a mixed number?', 'Type the whole part, a space and the fraction, for example 1 3/4 or -2 1/3.'],
      ],
    },
  },
  'decimal-to-fraction': {
    fields: [text('x', 'Decimal', '0.625', { hint: 'Mark a repeating part with brackets: 0.1(6).' }), num('max', 'Largest denominator for the approximation', 100, { min: 1, max: 1000000, int: true })],
    run: ({ s, n }) => {
      const m = /^\s*([-+]?)(\d{0,60})(?:\.(\d{0,60})(?:\((\d{1,60})\))?)?\s*$/.exec(s.x.replace('−', '-'));
      if (!m || !(m[2] || m[3] || m[4])) throw new Error('Enter a decimal such as 0.625 or 0.1(6).');
      const fixed = m[3] ?? '';
      const p = 10n ** BigInt(fixed.length);
      let f = frac(BigInt(m[2] + fixed || '0'), p);
      if (m[4]) {
        const nines = 10n ** BigInt(m[4].length) - 1n;
        f = frac(BigInt(m[2] + fixed || '0') * nines + BigInt(m[4]), p * nines);
      }
      if (m[1] === '-') f = { n: -f.n, d: f.d };
      // Best approximation under the limit, by continued fractions with the last semiconvergent.
      const max = BigInt(n.max);
      let best = f;
      if (f.d > max) {
        let [a, b] = [absB(f.n), f.d];
        let [p0, q0, p1, q1] = [0n, 1n, 1n, 0n];
        while (b) {
          const k = a / b;
          if (q0 + k * q1 > max) {
            const j = (max - q0) / q1;
            const semi = frac(p0 + j * p1, q0 + j * q1);
            const near = frac(p1, q1);
            const err = (g: Frac) => absB(g.n * f.d - absB(f.n) * g.d) * (g === semi ? near.d : semi.d);
            best = err(semi) < err(near) ? semi : near;
            break;
          }
          [p0, q0, p1, q1] = [p1, q1, p0 + k * p1, q0 + k * q1];
          [a, b] = [b, a % b];
        }
        if (f.n < 0n) best = { n: -best.n, d: best.d };
      }
      const rows: [string, Cell][] = [['Fraction', fracText(f)], ['Mixed number', mixedText(f)]];
      if (best.d !== f.d) rows.push([`Closest with denominator up to ${n.max}`, fracText(best)], ['Which is', decimalText(best)]);
      return { rows };
    },
    about: {
      seo: 'Decimal to Fraction Converter',
      intro: 'A decimal to fraction converter that gives the exact fraction in lowest terms, handles repeating decimals, and finds a close simple fraction too.',
      notes: ['0.625 is read as 625/1000 and reduced to 5/8.', 'A repeating part in brackets is converted exactly: 0.(3) is 1/3, not 3333/10000.', 'For long decimals it also gives the closest fraction under a denominator you set, which is how 3.14159 becomes 22/7 or 311/99.'],
      example: '0.625   5/8\n0.1(6)  1/6',
      faq: [
        ['How do I turn a decimal into a fraction by hand?', 'Write the digits over 1 followed by as many zeros as there are decimal places, then divide top and bottom by their greatest common divisor.'],
        ['How do I convert a repeating decimal?', 'Put the repeating digits over the same number of nines: 0.(27) is 27/99, which is 3/11.'],
        ['Can every decimal be a fraction?', 'Every decimal that ends or repeats can. Numbers such as π and √2 never repeat, so any fraction is only an approximation.'],
      ],
    },
  },
  'fraction-to-decimal': {
    fields: [text('x', 'Fraction', '5/12'), num('dp', 'Round to decimal places', 4, { min: 0, max: 50, int: true })],
    run: ({ s, n }) => {
      const f = parseFraction(s.x);
      const { whole, fixed, repeat, cut } = decimalOf(f);
      const scale = 10n ** BigInt(n.dp);
      const twice = absB(f.n) * scale * 2n;
      const q = String((twice + f.d) / (2n * f.d)).padStart(n.dp + 1, '0');
      const neg = f.n < 0n && /[1-9]/.test(q) ? '-' : '';
      const rounded = neg + (n.dp ? `${q.slice(0, -n.dp)}.${q.slice(-n.dp)}` : q);
      const pc = decimalText({ n: f.n * 100n, d: f.d });
      return {
        rows: [['Decimal', `${whole}${fixed || repeat ? '.' : ''}${fixed}${repeat ? `(${repeat})` : ''}${cut ? '…' : ''}`], ['Rounded', rounded], ['Percentage', `${/\(/.test(pc) ? pc : decimalText(frac(f.n * 100n, f.d))}%`], ['Type', repeat ? `Repeats every ${repeat.length} digit${repeat.length > 1 ? 's' : ''}` : cut ? 'Repeats after more than 1,000 digits' : 'Terminates']],
      };
    },
    about: {
      seo: 'Fraction to Decimal Converter with Repeating Digits',
      intro: 'A fraction to decimal converter that finds the exact repeating digits, rounds to any number of places and shows the fraction as a percentage.',
      notes: ['The repeating part is found by tracking remainders in long division, so it is exact rather than guessed from a rounded number.', 'Brackets mark the digits that repeat: 5/12 is 0.41(6).', 'Up to 1,000 digits are worked out before the page gives up looking for the repeat.'],
      example: '5/12  0.41(6)  0.4167  41.(6)%',
      faq: [
        ['When does a fraction give a repeating decimal?', 'When the denominator, in lowest terms, has a prime factor other than 2 or 5. 3/8 ends; 1/3 and 5/12 repeat.'],
        ['What do the brackets mean?', 'The digits inside repeat for ever. 0.41(6) is 0.41666…, often written with a bar over the 6.'],
        ['Why does 1/7 repeat every six digits?', 'Long division by 7 can leave only six different remainders, and once one comes back the digits start again: 0.(142857).'],
      ],
    },
  },
  'gcd-lcm-calculator': {
    fields: [area('list', 'Whole numbers', '24, 36, 60', { rows: 3, ...LIST })],
    run: ({ s }) => {
      const list = s.list.split(/[\s,;]+/).filter(Boolean).slice(0, 501).map((x) => absB(bigInt(x)));
      if (list.length < 2) throw new Error('Enter at least two whole numbers.');
      if (list.length > 500 || list.some((x) => x > 10n ** 60n)) throw new Error('Enter up to 500 numbers of at most 60 digits.');
      const g = list.reduce(gcdB);
      const l = list.includes(0n) ? 0n : list.reduce((a, b) => (a / gcdB(a, b)) * b);
      return { rows: [['Greatest common divisor', String(g)], ['Least common multiple', String(l)], ['Coprime', g === 1n ? 'Yes' : 'No'], ...(g > 1n ? ([['Divided by the GCD', list.map((x) => x / g).join(', ')]] as [string, Cell][]) : [])] };
    },
    about: {
      seo: 'GCD and LCM Calculator',
      intro: 'A GCD and LCM calculator for two or more whole numbers: the greatest common divisor, the least common multiple and whether they are coprime.',
      notes: ['The GCD comes from Euclid’s algorithm, and the LCM from a × b ÷ GCD, repeated over the list.', 'Numbers of up to 60 digits stay exact.', 'Minus signs are ignored, and a zero in the list makes the LCM zero.'],
      example: '24, 36, 60\nGCD 12, LCM 360',
      faq: [
        ['What is the difference between GCD, HCF and GCF?', 'None. Greatest common divisor, highest common factor and greatest common factor are three names for the same number.'],
        ['When do I need the LCM?', 'To add fractions, or to find when repeating events line up. Buses every 12 and 18 minutes leave together every 36 minutes.'],
        ['What does coprime mean?', 'Two numbers whose only common divisor is 1, such as 8 and 15.'],
      ],
    },
  },
  'prime-factorization-calculator': {
    fields: [text('n', 'Whole number', '360')],
    run: ({ s }) => {
      const n = smallEnough(bigInt(s.n));
      if (n < 2n) throw new Error('Enter a whole number of 2 or more.');
      const f = factorise(n);
      return { rows: [['Prime factorisation', factorText(f)], ['Written out', [...f].flatMap(([p, e]) => Array(e).fill(p)).join(' × ')], ['Distinct primes', [...f.keys()].join(', ')], ['Number of divisors', [...f.values()].reduce((a, e) => a * (e + 1), 1)], ['Prime', f.get(n) ? 'Yes' : 'No']] };
    },
    about: {
      seo: 'Prime Factorization Calculator',
      intro: 'A prime factorization calculator that breaks a whole number of up to 19 digits into its prime factors, with exponents and the number of divisors.',
      notes: ['Small factors are found by trial division and large ones by Pollard’s rho, so even 18-digit numbers take a moment at most.', 'Each prime found is confirmed with a Miller–Rabin test that is exact at this size.', 'The number of divisors is the product of each exponent plus one.'],
      example: '360 = 2³ × 3² × 5, with 24 divisors',
      faq: [
        ['What is prime factorization?', 'Writing a number as a product of primes. Every whole number above 1 has exactly one such product, apart from the order.'],
        ['How do I do it by hand?', 'Divide by 2 as often as you can, then by 3, 5, 7 and so on, until the number left is 1 or its square root is below the next prime.'],
        ['What is it used for?', 'Simplifying fractions and roots, finding GCDs and LCMs, and, with numbers of hundreds of digits, RSA encryption, which relies on factoring being hard.'],
      ],
    },
  },
  'prime-number-checker': {
    fields: [text('n', 'Whole number', '7919')],
    run: ({ s }) => {
      const n = bigInt(s.n);
      if (absB(n) >= 10n ** 24n) throw new Error('Enter a number of up to 24 digits.');
      const yes = isPrime(n);
      let up = n < 1n ? 1n : n;
      do up++;
      while (!isPrime(up));
      let down = n - 1n;
      while (down > 1n && !isPrime(down)) down--;
      const small = n <= MAX_FACTOR && n > 1n && !yes ? factorText(factorise(n)) : '';
      return { rows: [['Prime', yes ? 'Yes' : 'No'], ...(small ? ([['Factors', small]] as [string, Cell][]) : []), ['Previous prime', down > 1n ? String(down) : 'None'], ['Next prime', String(up)]], note: yes ? `${n} is a prime number.` : n < 2n ? 'Primes start at 2, so numbers below 2 are not prime.' : `${n} is not a prime number.`, tone: yes ? 'success' : 'info' };
    },
    about: {
      seo: 'Prime Number Checker: Is It Prime?',
      intro: 'A prime number checker for whole numbers of up to 24 digits, which also gives the factors when the number is not prime and the primes either side of it.',
      notes: ['Uses the Miller–Rabin test with the first 13 primes as bases, which is proven to give no wrong answers below about 3.3 × 10²⁴.', 'Factors are shown for composite numbers of up to 19 digits.', '0, 1 and negative numbers are not prime by definition.'],
      example: '7919  prime, previous 7907, next 7927',
      faq: [
        ['Is 1 a prime number?', 'No. A prime has exactly two divisors, 1 and itself. 1 has only one.'],
        ['Is 2 a prime number?', 'Yes, and it is the only even one, because every other even number is divisible by 2.'],
        ['How can I check a small number by hand?', 'Try dividing by every prime up to its square root. For 97 that means 2, 3, 5 and 7; none divides it, so it is prime.'],
      ],
    },
  },
  'prime-number-generator': {
    fields: [num('from', 'From', 1, { min: 0, max: 1e9, int: true }), num('to', 'To', 100, { min: 0, max: 1e9, int: true }), select('sep', 'Separate with', [[', ', 'Commas'], ['\n', 'New lines'], [' ', 'Spaces']])],
    run: ({ n, s }) => {
      if (n.to < n.from) throw new Error('The end of the range must not be below its start.');
      if (n.to - n.from > 1e6) throw new Error('Choose a range of up to 1,000,000 numbers.');
      const lo = Math.max(2, n.from);
      const root = Math.floor(Math.sqrt(n.to));
      const base = new Uint8Array(root + 1);
      const seg = new Uint8Array(Math.max(0, n.to - lo + 1));
      for (let p = 2; p <= root; p++) {
        if (base[p]) continue;
        for (let m = p * p; m <= root; m += p) base[m] = 1;
        for (let m = Math.max(p * p, Math.ceil(lo / p) * p); m <= n.to; m += p) seg[m - lo] = 1;
      }
      const out: number[] = [];
      seg.forEach((v, i) => v || out.push(i + lo));
      return { rows: [['Primes found', out.length], ...(out.length ? ([['Largest', String(out[out.length - 1])], ['Sum', String(total(out))]] as [string, Cell][]) : [])], text: out.join(s.sep), textLabel: 'Primes', file: 'primes.txt', note: out.length ? undefined : 'There are no primes in that range.' };
    },
    about: {
      seo: 'Prime Number Generator: List of Primes in a Range',
      intro: 'A prime number generator that lists every prime between two numbers up to one billion, counts them, and lets you copy or download the list.',
      notes: ['A segmented sieve of Eratosthenes works only on the range you ask for, so primes near a billion are as quick as small ones.', 'The range may span up to 1,000,000 numbers at a time.', 'Both ends are included.'],
      example: '1 to 30\n2, 3, 5, 7, 11, 13, 17, 19, 23, 29',
      faq: [
        ['How many primes are there below 100?', '25, from 2 to 97. Below 1,000 there are 168, and below a million 78,498.'],
        ['Is there a largest prime?', 'No. Euclid proved that there are infinitely many. The largest known ones have tens of millions of digits.'],
        ['What is the sieve of Eratosthenes?', 'A way to list primes by crossing out the multiples of each prime in turn. Whatever is never crossed out is prime.'],
      ],
    },
  },
  'factor-calculator': {
    fields: [text('n', 'Whole number', '120')],
    run: ({ s }) => {
      const n = absB(smallEnough(bigInt(s.n)));
      if (n === 0n) throw new Error('Every whole number divides zero, so it has no finite list of factors.');
      const f = factorise(n);
      const d = divisors(f);
      const half = d.filter((x) => x * x <= n).slice(0, 500);
      const sumD = d.reduce((a, b) => a + b, 0n);
      return { rows: [['Number of factors', d.length], ['Sum of factors', String(sumD)], ['Kind', n === 1n ? 'Neither prime nor composite' : d.length === 2 ? 'Prime' : sumD - n === n ? 'Perfect' : sumD - n > n ? 'Abundant' : 'Deficient']], text: d.join(', '), textLabel: 'Factors', table: { caption: 'Factor pairs', head: ['Factor', 'Times'], rows: half.map((x) => [String(x), String(n / x)]) } };
    },
    about: {
      seo: 'Factor Calculator: All Factors and Factor Pairs',
      intro: 'A factor calculator that lists every factor of a whole number and its factor pairs, counts and adds them, and says if the number is perfect.',
      notes: ['Factors are built from the prime factorisation, so large numbers are quick.', 'A number is perfect when its smaller factors add up to it, abundant when they add up to more and deficient when to less.', 'Negative numbers are treated as positive.'],
      example: '28\n1, 2, 4, 7, 14, 28 (perfect)',
      faq: [
        ['What is a factor?', 'A whole number that divides another without a remainder. 6 is a factor of 24 because 24 ÷ 6 is 4.'],
        ['What are factor pairs?', 'Two factors whose product is the number, such as 4 × 6 for 24. A square number has one pair made of the same factor twice.'],
        ['What is the difference between a factor and a multiple?', 'Factors divide a number; multiples are what you get by multiplying it. 3 is a factor of 12, and 24 is a multiple of 12.'],
      ],
    },
  },
  'quadratic-equation-solver': {
    lead: false,
    fields: [num('a', 'a', 1), num('b', 'b', -5), num('c', 'c', 6)],
    run: ({ n }) => {
      if (n.a === 0) throw new Error('With a = 0 this is not a quadratic equation. Enter another value for a.');
      const D = guard(n.b * n.b - 4 * n.a * n.c);
      const vx = -n.b / (2 * n.a);
      const rows: [string, Cell][] = [];
      if (D >= 0) {
        // Avoids subtracting nearly equal numbers.
        const q = -0.5 * (n.b + (n.b < 0 ? -1 : 1) * Math.sqrt(D));
        const x1 = q / n.a;
        const x2 = q === 0 ? 0 : n.c / q;
        if (D === 0) rows.push(['x (double root)', tidy(vx)]);
        else rows.push(['x₁', tidy(Math.min(x1, x2))], ['x₂', tidy(Math.max(x1, x2))]);
      } else {
        const im = Math.sqrt(-D) / (2 * Math.abs(n.a));
        rows.push(['x₁', complexText(vx, -im)], ['x₂', complexText(vx, im)]);
      }
      rows.push(['Discriminant', tidy(D)], ['Vertex', `(${showNumber(tidy(vx))}, ${showNumber(tidy(n.c - (n.b * n.b) / (4 * n.a)))})`], ['Opens', n.a > 0 ? 'Upwards' : 'Downwards']);
      rows.forEach(([, v]) => typeof v === 'number' && guard(v));
      return { rows, note: D > 0 ? 'Two real solutions.' : D === 0 ? 'One real solution: the curve just touches the x-axis.' : 'No real solutions. The two complex ones are shown.' };
    },
    about: {
      seo: 'Quadratic Equation Solver: ax² + bx + c = 0',
      intro: 'A quadratic equation solver for ax² + bx + c = 0 that gives real or complex roots, the discriminant, and the vertex of the parabola.',
      notes: ['Uses x = (−b ± √(b² − 4ac)) ÷ 2a, arranged so that very different sizes of b and c do not lose digits.', 'A negative discriminant gives a pair of complex roots written with i.', 'Move everything to one side first: x² = 5x − 6 becomes 1, −5, 6.'],
      example: 'a = 1, b = −5, c = 6\nx₁ = 2, x₂ = 3',
      faq: [
        ['What does the discriminant tell me?', 'b² − 4ac is positive for two real solutions, zero for one, and negative for none on the real line.'],
        ['What if a is zero?', 'Then the x² term is gone and the equation is linear: x = −c ÷ b.'],
        ['How do I find the vertex?', 'Its x-coordinate is −b ÷ 2a. Put that back into the expression to get y.'],
      ],
    },
  },
  'cubic-equation-solver': {
    lead: false,
    fields: [num('a', 'a', 1), num('b', 'b', -6), num('c', 'c', 11), num('d', 'd', -6)],
    run: ({ n }) => {
      if (n.a === 0) throw new Error('With a = 0 this is not a cubic equation. Use the quadratic equation solver.');
      const [b, c, d] = [n.b / n.a, n.c / n.a, n.d / n.a];
      const p = c - (b * b) / 3;
      const q = (2 * b ** 3) / 27 - (b * c) / 3 + d;
      const D = (q / 2) ** 2 + (p / 3) ** 3;
      guard(D);
      const shift = -b / 3;
      const f = (x: number) => ((x + b) * x + c) * x + d;
      const polish = (x: number) => {
        for (let i = 0; i < 50; i++) {
          const slope = (3 * x + 2 * b) * x + c;
          const next = slope ? x - f(x) / slope : x;
          if (!Number.isFinite(next) || Math.abs(f(next)) >= Math.abs(f(x))) break;
          x = next;
        }
        return x;
      };
      const eps = 1e-12 * Math.max((q / 2) ** 2, Math.abs(p / 3) ** 3);
      const rows: [string, Cell][] = [];
      let note = '';
      if (Math.abs(D) <= eps) {
        const u = Math.cbrt(-q / 2);
        if (Math.abs(u) < 1e-12) rows.push(['x (triple root)', tidy(shift)]);
        else rows.push(['x₁', fix(2 * u + shift, 9)], ['x₂ (double root)', fix(-u + shift, 9)]);
        note = 'Some roots coincide.';
      } else if (D < 0) {
        const r = 2 * Math.sqrt(-p / 3);
        const t = Math.acos(Math.max(-1, Math.min(1, (3 * q) / (p * r)))) / 3;
        const xs = [0, 1, 2].map((k) => polish(r * Math.cos(t - (2 * Math.PI * k) / 3) + shift)).sort((x, y) => x - y);
        xs.forEach((x, i) => rows.push([`x${'₁₂₃'[i]}`, fix(x, 9)]));
        note = 'Three real solutions.';
      } else {
        const s = Math.sqrt(D);
        const u = Math.cbrt(q > 0 ? -q / 2 - s : -q / 2 + s);
        const real = polish((u === 0 ? 0 : u - p / (3 * u)) + shift);
        // Divide the real root out; the quadratic left has the complex pair.
        const B = b + real;
        const C = B * real + c;
        const im = Math.sqrt(Math.max(0, 4 * C - B * B)) / 2;
        rows.push(['x₁', fix(real, 9)], ['x₂', complexText(-B / 2, -im)], ['x₃', complexText(-B / 2, im)]);
        note = 'One real solution and a complex pair.';
      }
      rows.forEach(([, v]) => typeof v === 'number' && guard(v));
      return { rows, note };
    },
    about: {
      seo: 'Cubic Equation Solver: ax³ + bx² + cx + d = 0',
      intro: 'A cubic equation solver for ax³ + bx² + cx + d = 0 that finds all three roots, real or complex, and tells you when some of them coincide.',
      notes: ['Three real roots are found with Viète’s trigonometric method, otherwise Cardano’s formula is used.', 'Real roots are then polished with Newton’s method.', 'Results are rounded to nine decimal places.'],
      example: 'x³ − 6x² + 11x − 6 = 0\nx = 1, 2, 3',
      faq: [
        ['How many solutions does a cubic have?', 'Always three when complex and repeated roots are counted, and at least one of them is real.'],
        ['Can I solve a cubic by hand?', 'Often. Try the factors of d divided by the factors of a; once one root fits, divide it out and solve the quadratic that is left.'],
        ['What if there is no x² term?', 'Enter 0 for b. Any coefficient except a may be zero.'],
      ],
    },
  },
  'system-of-equations-solver': {
    lead: false,
    fields: [area('m', 'Coefficients and right-hand side', '2 1 -1 8\n-3 -1 2 -11\n-2 1 2 -3', { rows: 5, hint: 'One equation per line. 2x + y − z = 8 is written 2 1 -1 8.' })],
    run: ({ s }) => {
      const m = parseMatrix(s.m, 'system');
      const vars = m[0].length - 1;
      if (vars < 1) throw new Error('Each line needs at least one coefficient and the right-hand side.');
      const { rank, m: r } = eliminate(m, vars);
      const scale = Math.max(...m.flat().map(Math.abs), 1);
      if (r.slice(rank).some((row) => Math.abs(row[vars]) > scale * 1e-9)) return { rows: [['Solutions', 'None']], note: 'The equations contradict each other, so there is no solution.' };
      if (rank < vars) return { rows: [['Solutions', 'Infinitely many'], ['Free variables', vars - rank]], note: 'There are fewer independent equations than unknowns.' };
      const names = vars <= 3 ? ['x', 'y', 'z'] : Array.from({ length: vars }, (_, i) => `x${sup(0).length ? '₁₂₃₄₅₆₇₈₉'[i] ?? i + 1 : i + 1}`);
      return { rows: Array.from({ length: vars }, (_, i): [string, Cell] => [names[i], fix(guard(r[i][vars]), 9)]), note: 'One solution.', tone: 'success' };
    },
    about: {
      seo: 'System of Equations Solver (Linear)',
      intro: 'A system of equations solver for two, three or more linear equations: type the coefficients and get the solution, or learn that none or many exist.',
      notes: ['Solved by Gauss–Jordan elimination with partial pivoting.', 'Contradictory systems and systems with free variables are reported in words.', 'Write 0 for an unknown that does not appear in an equation. Fractions must be entered as decimals.'],
      example: '2 1 -1 8\n-3 -1 2 -11\n-2 1 2 -3\nx = 2, y = 3, z = -1',
      faq: [
        ['How do I enter the equations?', 'Put every unknown on the left in the same order and the constant on the right, then type only the numbers: 3x − 2y = 4 becomes 3 -2 4.'],
        ['Why are there infinitely many solutions?', 'At least one equation is a combination of the others, so it adds no new information and one unknown can take any value.'],
        ['How many equations do I need?', 'At least as many independent equations as unknowns.'],
      ],
    },
  },
  'average-calculator': {
    fields: [area('list', 'Numbers', '4, 8, 15, 16, 23, 42, 8', LIST)],
    run: ({ s }) => {
      const a = numberList(s.list);
      const o = sorted(a);
      const count = new Map<number, number>();
      a.forEach((x) => count.set(x, (count.get(x) ?? 0) + 1));
      const top = Math.max(...count.values());
      const modes = [...count].filter(([, c]) => c === top).map(([x]) => x).sort((x, y) => x - y);
      const rows: [string, Cell][] = [['Mean', guard(mean(a))], ['Median', quantile(o, 0.5)], ['Mode', top === 1 && a.length > 1 ? 'None' : modes.length > 20 ? `${modes.length} values` : modes.map(showNumber).join(', ')], ['Range', o[o.length - 1] - o[0]], ['Count', a.length], ['Sum', guard(total(a))], ['Smallest', o[0]], ['Largest', o[o.length - 1]]];
      if (o[0] > 0) rows.push(['Geometric mean', Math.exp(mean(a.map(Math.log)))], ['Harmonic mean', a.length / total(a.map((x) => 1 / x))]);
      return { rows };
    },
    about: {
      seo: 'Average Calculator: Mean, Median, Mode and Range',
      intro: 'An average calculator for a pasted list of numbers: mean, median, mode and range, plus the sum, count, and geometric and harmonic means.',
      notes: ['With an even count the median is halfway between the two middle values.', 'If several values tie for most frequent, all of them are listed. If nothing repeats there is no mode.', 'Geometric and harmonic means appear only when every number is above zero, because they are not defined otherwise.'],
      example: '4, 8, 15, 16, 23, 42, 8\nMean 16.571, median 15, mode 8, range 38',
      faq: [
        ['What is the difference between mean and median?', 'The mean is the sum divided by the count. The median is the middle value in order, so one extreme number hardly moves it.'],
        ['Which average should I use?', 'The median for skewed data such as incomes and house prices, the mean when values are fairly even, and the mode for categories or sizes.'],
        ['When is the geometric mean right?', 'For growth rates and ratios. The average of ×2 and ×8 is ×4, because two steps of ×4 give the same ×16.'],
      ],
    },
  },
  'standard-deviation-calculator': {
    fields: [area('list', 'Numbers', '2, 4, 4, 4, 5, 5, 7, 9', LIST), select('kind', 'Data is', [['s', 'A sample'], ['p', 'The whole population']])],
    run: ({ s }) => {
      const a = numberList(s.list, { min: s.kind === 's' ? 2 : 1 });
      const ss = guard(squares(a));
      const v = ss / (a.length - (s.kind === 's' ? 1 : 0));
      const m = mean(a);
      const sd = Math.sqrt(v);
      return { rows: [['Standard deviation', sd], ['Variance', v], ['Mean', m], ['Count', a.length], ['Sum of squares', ss], ['Standard error of the mean', sd / Math.sqrt(a.length)], ...(m !== 0 ? ([['Coefficient of variation', percent((sd / Math.abs(m)) * 100)]] as [string, Cell][]) : [])] };
    },
    about: {
      intro: 'A standard deviation calculator for a sample or a whole population, with the variance, mean, standard error and coefficient of variation.',
      notes: ['The sample version divides the sum of squares by n − 1, the population version by n.', 'The standard error is the standard deviation divided by the square root of the count.', 'The coefficient of variation is the deviation as a percentage of the mean; it is left out when the mean is zero.'],
      example: '2, 4, 4, 4, 5, 5, 7, 9\nPopulation 2, sample 2.138',
      faq: [
        ['Should I use sample or population?', 'Use population when you have every value there is, and sample when the numbers stand for a larger group. Most real data is a sample.'],
        ['Why divide by n − 1?', 'Values sit closer to their own mean than to the true one, so dividing by n would underestimate the spread. n − 1 corrects for that.'],
        ['What does the standard deviation tell me?', 'How far values typically are from the mean. In a normal distribution about 68% lie within one deviation and 95% within two.'],
      ],
    },
  },
  'percentile-calculator': {
    fields: [area('list', 'Numbers', '15, 20, 35, 40, 50, 55, 70, 120', LIST), num('p', 'Percentile', 90, { min: 0, max: 100 })],
    run: ({ n, s }) => {
      const o = sorted(numberList(s.list));
      const [q1, q2, q3] = [0.25, 0.5, 0.75].map((p) => quantile(o, p));
      const iqr = q3 - q1;
      const out = o.filter((x) => x < q1 - 1.5 * iqr || x > q3 + 1.5 * iqr);
      return { rows: [[`Percentile ${plainNumber(n.p)}`, guard(quantile(o, n.p / 100))], ['First quartile (Q1)', q1], ['Median (Q2)', q2], ['Third quartile (Q3)', q3], ['Interquartile range', iqr], ['Five-number summary', [o[0], q1, q2, q3, o[o.length - 1]].map((x) => showNumber(tidy(x))).join(', ')], ['Outliers (1.5 × IQR)', out.length ? out.slice(0, 50).map(showNumber).join(', ') : 'None']] };
    },
    about: {
      seo: 'Percentile and Quartile Calculator with IQR',
      intro: 'A percentile calculator that also gives the quartiles, the interquartile range, a five-number summary and any outliers in a list of numbers.',
      notes: ['Percentiles are interpolated between the closest ranks, the same method as PERCENTILE.INC and QUARTILE.INC in Excel and the default in NumPy.', 'Other textbooks split the list in half to get quartiles, which can give slightly different values for small lists.', 'Outliers are values more than 1.5 × IQR below Q1 or above Q3.'],
      example: '15, 20, 35, 40, 50\nQ1 20, median 35, Q3 40',
      faq: [
        ['What does the 90th percentile mean?', 'The value that 90% of the data is at or below. Response times are often reported this way, because it shows what slow requests look like.'],
        ['Why do two calculators give different quartiles?', 'There are at least nine accepted ways to interpolate. They agree on large data sets and differ slightly on small ones.'],
        ['What is the interquartile range?', 'Q3 minus Q1: the width of the middle half of the data. Unlike the range it ignores extreme values.'],
      ],
    },
  },
  'weighted-average-calculator': {
    fields: [area('list', 'Value and weight', '90 30\n80 50\n70 20', { hint: 'One pair per line: the value, then its weight.' })],
    run: ({ s }) => {
      const rows = s.list.split('\n').map((l) => l.trim()).filter(Boolean).map((l, i) => {
        const p = numberList(l.replace(/%/g, ''));
        if (p.length !== 2) throw new Error(`Line ${i + 1}: enter a value and its weight, for example “90 30”.`);
        if (p[1] < 0) throw new Error(`Line ${i + 1}: a weight cannot be negative.`);
        return p;
      });
      const w = total(rows.map((r) => r[1]));
      if (!(w > 0)) throw new Error('The weights must add up to more than zero.');
      return { rows: [['Weighted average', guard(total(rows.map(([v, k]) => v * k)) / w)], ['Plain average', mean(rows.map((r) => r[0]))], ['Total weight', w]] };
    },
    about: {
      intro: 'A weighted average calculator: enter each value with its weight, as a percentage, count or credit, and compare the result with the plain average.',
      notes: ['Weighted average = Σ(value × weight) ÷ Σ weights.', 'Weights do not have to add up to 100; only their proportions matter.', 'Paste two columns straight from a spreadsheet.'],
      example: '90 with weight 30, 80 with 50, 70 with 20\nWeighted average 81',
      faq: [
        ['When should I use a weighted average?', 'When some values count for more: exam parts, credits, portfolio shares, or averages of groups with different sizes.'],
        ['Do the weights have to add up to 100%?', 'No. The sum is divided by the total weight, so 3, 5 and 2 give the same result as 30%, 50% and 20%.'],
        ['How do I average two averages?', 'Weight each by the size of its group. Averaging 80 from 10 people and 90 from 30 people gives 87.5, not 85.'],
      ],
    },
  },
  'z-score-calculator': {
    fields: [num('x', 'Value', 85), num('m', 'Mean', 70), pos('sd', 'Standard deviation', 10)],
    run: ({ n }) => {
      const z = guard((n.x - n.m) / n.sd);
      const p = normalCdf(z);
      return { rows: [['z-score', z], ['Percentile', percent(p * 100, 4)], ['Chance of a lower value', prob(p)], ['Chance of a higher value', prob(normalCdf(-z))], ['Two-sided p-value', prob(2 * normalCdf(-Math.abs(z)))]] };
    },
    about: {
      seo: 'Z-Score Calculator with Percentile and P-Value',
      intro: 'A z-score calculator that shows how many standard deviations a value is from the mean, its percentile, and the matching tail probabilities.',
      notes: ['z = (value − mean) ÷ standard deviation.', 'Percentile and probabilities assume a normal distribution; the z-score itself does not.', 'It replaces a printed z-table and is accurate far into the tails.'],
      example: 'Value 85, mean 70, deviation 10\nz = 1.5, percentile 93.32',
      faq: [
        ['What does a z-score of 2 mean?', 'The value is two standard deviations above the mean. In a normal distribution about 97.7% of values are lower.'],
        ['Can a z-score be negative?', 'Yes. It means the value is below the mean.'],
        ['What is a two-sided p-value?', 'The chance of being at least that far from the mean in either direction. For z = 1.96 it is 0.05.'],
      ],
    },
  },
  'confidence-interval-calculator': {
    lead: false,
    fields: [select('kind', 'Interval for', [['mean', 'A mean'], ['prop', 'A proportion']]), num('m', 'Sample mean', 100, { when: (r) => r.kind === 'mean' }), pos('sd', 'Standard deviation', 15, { when: (r) => r.kind === 'mean' }), num('x', 'Successes', 40, { min: 0, int: true, when: (r) => r.kind === 'prop' }), num('n', 'Sample size', 30, { min: 1, int: true }), select('c', 'Confidence', [['0.95', '95%'], ['0.9', '90%'], ['0.98', '98%'], ['0.99', '99%'], ['0.999', '99.9%']]), select('dist', 'Use', [['t', 't-distribution (deviation from the sample)'], ['z', 'z (deviation known)']], 't', { when: (r) => r.kind === 'mean' })],
    run: ({ n, s }) => {
      const c = Number(s.c);
      const z = normalInv((1 + c) / 2);
      if (s.kind === 'prop') {
        if (n.x > n.n) throw new Error('Successes cannot be more than the sample size.');
        const p = n.x / n.n;
        const k = 1 + (z * z) / n.n;
        const mid = (p + (z * z) / (2 * n.n)) / k;
        const half = (z / k) * Math.sqrt((p * (1 - p)) / n.n + (z * z) / (4 * n.n * n.n));
        return { rows: [['Lower limit', fix(Math.max(0, mid - half), 5)], ['Upper limit', fix(Math.min(1, mid + half), 5)], ['Sample proportion', fix(p, 5)], ['As percentages', `${fix(Math.max(0, mid - half) * 100, 2)}% to ${fix(Math.min(1, mid + half) * 100, 2)}%`], ['z value', fix(z, 4)]] };
      }
      if (s.dist === 't' && n.n < 2) throw new Error('The t-distribution needs a sample size of at least 2.');
      const k = s.dist === 't' ? tInv(c, n.n - 1) : z;
      const half = (k * n.sd) / Math.sqrt(n.n);
      return { rows: [['Lower limit', fix(n.m - half, 5)], ['Upper limit', fix(n.m + half, 5)], ['Margin of error', fix(half, 5)], ['Standard error', fix(n.sd / Math.sqrt(n.n), 5)], [`${s.dist} value`, fix(k, 4)]] };
    },
    about: {
      intro: 'A confidence interval calculator for a mean, using t or z, and for a proportion, using the Wilson interval, at confidence levels from 90% to 99.9%.',
      notes: ['For a mean the interval is mean ± t × s ÷ √n, with n − 1 degrees of freedom.', 'For a proportion the Wilson score interval is used. It stays between 0 and 1 and behaves well for small samples, unlike the simple textbook formula.', 'It assumes a random sample and, for small samples, roughly normal data.'],
      example: 'Mean 100, s 15, n 30, 95%\n94.40 to 105.60',
      faq: [
        ['What does a 95% confidence interval mean?', 'If you repeated the sampling many times and built an interval each time, about 95% of them would contain the true value.'],
        ['When do I use t instead of z?', 'When the standard deviation comes from the sample, which is nearly always. The two are almost the same above about 100 values.'],
        ['How do I make the interval narrower?', 'Take a larger sample or accept lower confidence. Halving the width needs four times the sample.'],
      ],
    },
  },
  'sample-size-calculator': {
    fields: [select('c', 'Confidence', [['0.95', '95%'], ['0.9', '90%'], ['0.99', '99%']]), num('e', 'Margin of error (%)', 5, { gt: 0, max: 50 }), num('p', 'Expected proportion (%)', 50, { gt: 0, max: 99.99 }), num('pop', 'Population size', '', { optional: true, min: 1, int: true, hint: 'Leave blank if it is large or unknown.' })],
    run: ({ n, s }) => {
      const z = normalInv((1 + Number(s.c)) / 2);
      const p = n.p / 100;
      const base = (z * z * p * (1 - p)) / (n.e / 100) ** 2;
      const size = Number.isNaN(n.pop) ? base : base / (1 + (base - 1) / n.pop);
      return { rows: [['Sample size', Math.ceil(size - 1e-9)], ['z value', fix(z, 4)], ...([20, 30, 50].map((r) => [`Invitations at ${r}% response`, Math.ceil(Math.ceil(size - 1e-9) / (r / 100))]) as [string, Cell][])] };
    },
    about: {
      seo: 'Sample Size Calculator for Surveys',
      intro: 'A sample size calculator for surveys: choose a confidence level and margin of error to see how many answers you need, for any population size.',
      notes: ['n = z² × p × (1 − p) ÷ e², reduced by the finite population correction when a population is given.', '50% is the cautious choice for the expected proportion, because it needs the largest sample.', 'This is for estimating a percentage from a simple random sample, not for A/B tests or comparing groups.'],
      example: '95% confidence, ±5%, large population\n385 answers',
      faq: [
        ['Why is 385 quoted so often?', 'It is the sample needed for a ±5% margin at 95% confidence from a large population, when nothing is known about the result.'],
        ['Does a bigger population need a bigger sample?', 'Barely. 10,000 people need 370 answers and 10 million need 385 for the same margin.'],
        ['Does a large sample fix a biased one?', 'No. If only some kinds of people answer, more of the same answers do not help.'],
      ],
    },
  },
  'correlation-calculator': {
    fields: [area('x', 'X values', '1, 2, 3, 4, 5', { rows: 4, ...LIST }), area('y', 'Y values', '2, 4, 5, 4, 5', { rows: 4, ...LIST })],
    run: ({ s }) => {
      const { x, y } = pairs(s.x, s.y);
      const [mx, my] = [mean(x), mean(y)];
      const cov = total(x.map((v, i) => (v - mx) * (y[i] - my)));
      const den = Math.sqrt(squares(x) * squares(y));
      if (!(den > 0)) throw new Error('All the values in one list are the same, so there is no correlation to measure.');
      const pearson = (a: number) => Math.max(-1, Math.min(1, a));
      const r = pearson(guard(cov / den));
      const rank = (a: number[]) => {
        const o = a.map((v, i) => [v, i]).sort((p, q) => p[0] - q[0]);
        const out: number[] = [];
        for (let i = 0; i < o.length; ) {
          let j = i;
          while (j + 1 < o.length && o[j + 1][0] === o[i][0]) j++;
          for (let k = i; k <= j; k++) out[o[k][1]] = (i + j) / 2 + 1;
          i = j + 1;
        }
        return out;
      };
      const [rx, ry] = [rank(x), rank(y)];
      const [ax, ay] = [mean(rx), mean(ry)];
      const rho = pearson(total(rx.map((v, i) => (v - ax) * (ry[i] - ay))) / Math.sqrt(squares(rx) * squares(ry)));
      const n = x.length;
      const t = Math.abs(r) === 1 ? null : r * Math.sqrt((n - 2) / (1 - r * r));
      const size = Math.abs(r);
      return { rows: [['Pearson r', fix(r, 6)], ['r²', fix(r * r, 6)], ['Spearman ρ', fix(rho, 6)], ['Covariance (sample)', cov / (n - 1)], ...(n > 2 ? ([['p-value', prob(t === null ? 0 : tTwoTail(t, n - 2))]] as [string, Cell][]) : []), ['Pairs', n]], note: `A ${size >= 0.7 ? 'strong' : size >= 0.4 ? 'moderate' : size >= 0.1 ? 'weak' : 'negligible'}${size >= 0.1 ? (r > 0 ? ' positive' : ' negative') : ''} linear relationship.` };
    },
    about: {
      seo: 'Correlation Calculator: Pearson r and Spearman',
      intro: 'A correlation calculator for two lists of numbers: Pearson’s r, r squared, Spearman’s rank correlation, covariance and a p-value.',
      notes: ['Pearson’s r measures how close the points lie to a straight line; Spearman’s ρ does the same for their ranks, so it copes with curves and outliers.', 'The p-value is two-sided, from a t-test with n − 2 degrees of freedom.', 'The words weak, moderate and strong are a rough guide with cut-offs at 0.1, 0.4 and 0.7.'],
      example: 'x: 1 2 3 4 5, y: 2 4 5 4 5\nr = 0.7746, r² = 0.6',
      faq: [
        ['What does a correlation of 0 mean?', 'No straight-line relationship. There may still be a curved one, so plot the data before giving up.'],
        ['Does correlation prove causation?', 'No. Both may depend on something else, or the match may be chance.'],
        ['Pearson or Spearman?', 'Pearson for roughly linear data without extreme values, Spearman for ranks, skewed data or a curve that only goes one way.'],
      ],
    },
  },
  'linear-regression-calculator': {
    fields: [area('x', 'X values', '1, 2, 3, 4, 5', { rows: 4, ...LIST }), area('y', 'Y values', '2, 4, 5, 4, 5', { rows: 4, ...LIST }), num('at', 'Predict y at x', 6, { optional: true })],
    run: ({ n, s }) => {
      const { x, y } = pairs(s.x, s.y);
      const [mx, my] = [mean(x), mean(y)];
      const sxx = squares(x);
      if (!(sxx > 0)) throw new Error('All the x values are the same, so no line can be fitted.');
      const b = total(x.map((v, i) => (v - mx) * (y[i] - my))) / sxx;
      const a = my - b * mx;
      const sse = total(x.map((v, i) => (y[i] - a - b * v) ** 2));
      const syy = squares(y);
      guard(a + b + sse + syy);
      const rows: [string, Cell][] = [['Equation', `y = ${showNumber(fix(b, 6))}x ${a < 0 ? '−' : '+'} ${showNumber(Math.abs(fix(a, 6)))}`], ['Slope', tidy(b)], ['Intercept', tidy(a)], ['R²', syy > 0 ? fix(1 - sse / syy, 6) : 1]];
      if (x.length > 2) rows.push(['Standard error', Math.sqrt(sse / (x.length - 2))]);
      if (!Number.isNaN(n.at)) rows.push([`y at x = ${plainNumber(n.at)}`, guard(a + b * n.at)]);
      return { rows, svg: x.length <= 2000 ? scatter(x, y, a, b) : undefined };
    },
    about: {
      seo: 'Linear Regression Calculator with Graph',
      intro: 'A linear regression calculator that fits the least-squares line to your points, gives the equation and R², predicts new values and draws the graph.',
      notes: ['The line minimises the sum of squared vertical distances to the points.', 'R² is the share of the variation in y that the line explains, from 0 to 1.', 'Predictions far outside the range of your x values assume the trend simply carries on, which it may not.', 'The graph can be downloaded as an SVG.'],
      example: 'x: 1 2 3 4 5, y: 2 4 5 4 5\ny = 0.6x + 2.2, R² = 0.6',
      faq: [
        ['What is the line of best fit?', 'The straight line that comes closest to all the points at once, judged by the sum of the squared vertical gaps.'],
        ['What is a good R²?', 'It depends on the field. Above 0.9 is normal in physics experiments, while 0.3 can be useful in social science.'],
        ['Can I paste from Excel?', 'Yes. Copy one column into each box; new lines count as separators.'],
      ],
    },
  },
  'permutation-combination-calculator': {
    fields: [num('n', 'Items to choose from (n)', 10, { min: 0, max: 5000, int: true }), num('r', 'Items chosen (r)', 3, { min: 0, max: 5000, int: true })],
    run: ({ n }) => {
      const N = BigInt(n.n);
      const R = BigInt(n.r);
      if (R > N) throw new Error('You cannot choose more items than there are, unless repeats are allowed. Lower r.');
      let p = 1n;
      for (let i = 0n; i < R; i++) p *= N - i;
      const c = choose(N, R);
      return { rows: [['Combinations (order ignored)', String(c)], ['Permutations (order counts)', String(p)], ['Permutations with repeats', String(N ** R)], ['Combinations with repeats', String(N === 0n ? (R === 0n ? 1n : 0n) : choose(N + R - 1n, R))], ...(c > 0n && c < 10n ** 15n ? ([['Chance of one given set', `1 in ${c.toLocaleString()}`]] as [string, Cell][]) : [])] };
    },
    about: {
      seo: 'Permutation and Combination Calculator (nPr, nCr)',
      intro: 'A permutation and combination calculator for nPr and nCr, with and without repeats, that keeps every digit of even very large answers.',
      notes: ['nCr = n! ÷ (r! × (n − r)!) and nPr = n! ÷ (n − r)!.', 'With repeats the counts are nʳ for ordered and (n + r − 1)Cr for unordered choices.', 'Results are exact whole numbers for n up to 5,000.'],
      example: 'n = 10, r = 3\nnCr 120, nPr 720',
      faq: [
        ['What is the difference between a permutation and a combination?', 'Order. ABC and CBA are two permutations but one combination. Prizes for first to third are permutations; a committee is a combination.'],
        ['Why is a combination lock misnamed?', 'The order of the digits matters and they may repeat, so it is really a permutation with repeats.'],
        ['How many lottery combinations are there?', 'For 6 numbers from 49 there are 13,983,816, so one ticket has a 1 in 13,983,816 chance.'],
      ],
    },
  },
  'factorial-calculator': {
    fields: [num('n', 'n', 20, { min: 0, max: 5000, int: true })],
    run: ({ n }) => {
      let r = 1n;
      for (let i = 2n; i <= BigInt(n.n); i++) r *= i;
      const s = String(r);
      let zeros = 0;
      for (let p = 5; p <= n.n; p *= 5) zeros += Math.floor(n.n / p);
      return { rows: [['Digits', s.length], ['Trailing zeros', zeros], ['Scientific notation', s.length > 1 ? `${s[0]}.${s.slice(1, 7).padEnd(1, '0')} × 10${sup(s.length - 1)}` : s]], text: s, textLabel: `${n.n}!`, file: `factorial-${n.n}.txt` };
    },
    about: {
      seo: 'Factorial Calculator: Exact n! up to 5000',
      intro: 'A factorial calculator that writes out n! exactly for any whole number up to 5,000, with its number of digits and trailing zeros.',
      notes: ['n! is the product of every whole number from 1 to n, and 0! is 1.', 'Digits are exact, not rounded as on a pocket calculator that stops at 69! or 170!.', 'Trailing zeros are counted from the factors of 5 in n!.'],
      example: '20! = 2432902008176640000 (19 digits, 4 trailing zeros)',
      faq: [
        ['What is a factorial used for?', 'Counting arrangements. n different items can be put in n! orders, so 5 books fit on a shelf in 120 ways.'],
        ['Why is 0! equal to 1?', 'There is exactly one way to arrange nothing, and the rule n! = n × (n − 1)! only works down to 1 if 0! is 1.'],
        ['How many zeros does 100! end in?', '24: twenty multiples of 5 and four of 25, each contributing one factor of 5.'],
      ],
    },
  },
  'fibonacci-calculator': {
    fields: [num('n', 'How many terms', 20, { min: 1, max: 1000, int: true }), num('a', 'First term', 0, { int: true, min: -1e15, max: 1e15 }), num('b', 'Second term', 1, { int: true, min: -1e15, max: 1e15 })],
    run: ({ n }) => {
      const list = [BigInt(n.a), BigInt(n.b)];
      while (list.length < n.n) list.push(list[list.length - 1] + list[list.length - 2]);
      list.length = n.n;
      const last = list[list.length - 1];
      const prev = list[list.length - 2];
      return { rows: [[`Term ${n.n}`, String(last)], ['Sum', String(list.reduce((x, y) => x + y, 0n))], ...(prev ? ([['Ratio of the last two', fix(Number((last * 10n ** 15n) / prev) / 1e15, 12)]] as [string, Cell][]) : [])], text: list.join('\n'), textLabel: 'Sequence', file: 'fibonacci.txt' };
    },
    about: {
      seo: 'Fibonacci Calculator and Sequence Generator',
      intro: 'A Fibonacci calculator that lists up to 1,000 terms exactly, adds them up, and lets you change the first two terms for Lucas and similar sequences.',
      notes: ['Each term is the sum of the two before it. The usual start is 0, 1.', 'Start with 2 and 1 for the Lucas numbers.', 'The ratio of neighbouring terms approaches the golden ratio, 1.6180339887.'],
      example: '0, 1, 1, 2, 3, 5, 8, 13, 21, 34',
      faq: [
        ['Does the Fibonacci sequence start with 0 or 1?', 'Both are used. Modern texts take F(0) = 0 and F(1) = 1, so here term 1 is 0 and term 2 is 1.'],
        ['How is it linked to the golden ratio?', 'Divide any large term by the one before it and you get about 1.618, closer the further you go.'],
        ['Where do Fibonacci numbers appear?', 'In the spirals of sunflowers and pine cones, in algorithms, and in agile planning, where 1, 2, 3, 5, 8 and 13 are used as story points.'],
      ],
    },
  },
  'matrix-calculator': {
    fields: [area('a', 'Matrix A', '1 2\n3 4', { rows: 4, hint: 'One row per line.' }), select('op', 'Operation', [['*', 'A × B'], ['+', 'A + B'], ['-', 'A − B'], ['t', 'Transpose of A'], ['p', 'Power of A']]), num('k', 'Power', 2, { min: 0, max: 100, int: true, when: (r) => r.op === 'p' }), area('b', 'Matrix B', '5 6\n7 8', { rows: 4, when: (r) => '*+-'.includes(r.op) })],
    run: ({ n, s }) => {
      const a = parseMatrix(s.a, 'matrix A');
      const mul = (x: number[][], y: number[][]) => x.map((r) => y[0].map((_, j) => total(r.map((v, k) => v * y[k][j]))));
      const size = (m: number[][]) => `${m.length} × ${m[0].length}`;
      let out: number[][];
      if (s.op === 't') out = a[0].map((_, j) => a.map((r) => r[j]));
      else if (s.op === 'p') {
        if (a.length !== a[0].length) throw new Error('Only a square matrix can be raised to a power.');
        out = a.map((r, i) => r.map((_, j) => (i === j ? 1 : 0)));
        for (let i = 0; i < n.k; i++) out = mul(out, a);
      } else {
        const b = parseMatrix(s.b, 'matrix B');
        if (s.op === '*') {
          if (a[0].length !== b.length) throw new Error(`A is ${size(a)} and B is ${size(b)}. To multiply, A needs as many columns as B has rows.`);
          out = mul(a, b);
        } else {
          if (size(a) !== size(b)) throw new Error(`A is ${size(a)} and B is ${size(b)}. They must be the same size.`);
          out = a.map((r, i) => r.map((v, j) => (s.op === '+' ? v + b[i][j] : v - b[i][j])));
        }
      }
      return { text: matrixText(out), rows: [['Size', size(out)]] };
    },
    about: {
      seo: 'Matrix Calculator: Multiply, Add, Transpose, Power',
      intro: 'A matrix calculator that multiplies, adds, subtracts, transposes and raises matrices to a power, up to 50 by 50, from numbers pasted as rows.',
      notes: ['Separate values with spaces, commas or tabs and rows with new lines or semicolons, so a block from a spreadsheet pastes straight in.', 'Multiplication needs as many columns in A as rows in B, and the order matters.', 'For the determinant and inverse, use the matrix inverse calculator.'],
      example: '1 2      5 6      19 22\n3 4  ×  7 8  =  43 50',
      faq: [
        ['How do you multiply two matrices?', 'Each entry of the result is a row of A times a column of B: multiply matching entries and add them up.'],
        ['Is A × B the same as B × A?', 'Usually not. Even when both products exist they normally differ, or have different sizes.'],
        ['What is the transpose?', 'The matrix flipped over its diagonal, so rows become columns.'],
      ],
    },
  },
  'matrix-inverse-calculator': {
    lead: false,
    fields: [area('a', 'Square matrix', '4 7\n2 6', { rows: 5, hint: 'One row per line.' })],
    run: ({ s }) => {
      const a = parseMatrix(s.a);
      const { det, rank } = eliminate(a);
      const square = a.length === a[0].length;
      const rows: [string, Cell][] = [['Rank', rank], ...(square ? ([['Determinant', tidy(guard(det))], ['Trace', total(a.map((r, i) => r[i]))]] as [string, Cell][]) : [])];
      if (!square) return { rows, note: 'Only a square matrix has a determinant and an inverse. The rank is still shown.' };
      if (rank < a.length) return { rows, note: 'The determinant is zero, so this matrix has no inverse.' };
      const id = a.map((r, i) => [...r, ...r.map((_, j) => (i === j ? 1 : 0))]);
      return { rows, text: matrixText(eliminate(id, a.length).m.map((r) => r.slice(a.length))), textLabel: 'Inverse' };
    },
    about: {
      seo: 'Matrix Inverse and Determinant Calculator',
      intro: 'A matrix inverse calculator for square matrices up to 50 by 50 that also gives the determinant, the rank and the trace, or says why no inverse exists.',
      notes: ['Uses Gauss–Jordan elimination with partial pivoting on the matrix and the identity side by side.', 'A pivot smaller than one part in 10¹² of the largest entry counts as zero, so a nearly singular matrix is reported as singular.', 'Results are decimals, not fractions.'],
      example: '4 7\n2 6\nDeterminant 10, inverse 0.6 -0.7 / -0.2 0.4',
      faq: [
        ['When does a matrix have an inverse?', 'When it is square and its determinant is not zero, which means that no row is a combination of the others.'],
        ['How do I invert a 2 by 2 matrix by hand?', 'Swap the two diagonal entries, change the sign of the other two, and divide everything by the determinant ad − bc.'],
        ['What is the inverse used for?', 'To undo a transformation or to solve A × x = b as x = A⁻¹ × b, though solving the system directly is more accurate.'],
      ],
    },
  },
  'vector-calculator': {
    fields: [text('a', 'Vector A', '3, 4, 0'), text('b', 'Vector B', '1, 2, 2')],
    run: ({ s }) => {
      const a = numberList(s.a, { what: 'components', max: 100 });
      const b = numberList(s.b, { what: 'components', max: 100 });
      if (a.length !== b.length) throw new Error(`A has ${a.length} components and B has ${b.length}. They must match.`);
      const dot = guard(total(a.map((v, i) => v * b[i])));
      const [la, lb] = [Math.hypot(...a), Math.hypot(...b)];
      const show = (v: number[]) => `(${v.map((x) => showNumber(tidy(guard(x)))).join(', ')})`;
      const rows: [string, Cell][] = [['Dot product', dot], ['Length of A', guard(la)], ['Length of B', guard(lb)], ['A + B', show(a.map((v, i) => v + b[i]))], ['A − B', show(a.map((v, i) => v - b[i]))]];
      if (a.length === 3) rows.push(['Cross product A × B', show([a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]])]);
      if (la && lb) rows.push(['Angle between', unit(deg(Math.acos(Math.max(-1, Math.min(1, dot / la / lb)))), '°', 4)], ['Unit vector of A', show(a.map((v) => fix(v / la, 6)))], ['A projected on B', show(b.map((v) => fix((dot / lb / lb) * v, 6)))]);
      rows.push(['Distance', guard(Math.hypot(...a.map((v, i) => v - b[i])))]);
      return { rows };
    },
    about: {
      seo: 'Vector Calculator: Dot, Cross Product and Angle',
      intro: 'A vector calculator that gives the dot and cross products, lengths, sum, difference, angle, projection and distance of two vectors at once.',
      notes: ['Works in any number of dimensions up to 100; the cross product is shown only in three.', 'The angle comes from cos θ = A · B ÷ (|A| × |B|) and is given in degrees.', 'Angle and projection are left out if either vector is all zeros.'],
      example: 'A (3, 4, 0), B (1, 2, 2)\nDot 11, cross (8, −6, 2), angle 42.83°',
      faq: [
        ['What does a dot product of zero mean?', 'The vectors are at right angles to each other.'],
        ['What does the cross product give?', 'A vector at right angles to both, whose length is the area of the parallelogram they span.'],
        ['Is the order important?', 'Not for the dot product. Swapping the vectors in a cross product flips its sign.'],
      ],
    },
  },
  'pythagorean-theorem-calculator': {
    fields: [select('find', 'Find', [['c', 'Hypotenuse c'], ['a', 'A shorter side']]), pos('a', 'Side a', 3), pos('b', 'Hypotenuse c, or side b', 4, { hint: 'Side b when finding the hypotenuse; the hypotenuse otherwise.' })],
    run: ({ n, s }) => {
      if (s.find === 'a' && n.b <= n.a) throw new Error('The hypotenuse must be longer than the other side.');
      const other = s.find === 'c' ? n.b : Math.sqrt((n.b - n.a) * (n.b + n.a));
      const c = s.find === 'c' ? Math.hypot(n.a, n.b) : n.b;
      return { rows: [[s.find === 'c' ? 'Hypotenuse c' : 'Side b', guard(s.find === 'c' ? c : other)], ['Area', guard((n.a * other) / 2)], ['Perimeter', n.a + other + c], ['Angle opposite a', unit(deg(Math.atan2(n.a, other)), '°', 4)], ['Angle opposite b', unit(deg(Math.atan2(other, n.a)), '°', 4)]] };
    },
    about: {
      intro: 'A Pythagorean theorem calculator that finds the hypotenuse or a missing side of a right triangle, with its area, perimeter and angles.',
      notes: ['a² + b² = c², where c is the side opposite the right angle.', 'A missing shorter side is √(c² − a²).', 'It only applies to right triangles; the triangle calculator handles any other.'],
      example: 'a = 3, b = 4\nc = 5, area 6',
      faq: [
        ['How do I check that a corner is square?', 'Measure 3 units along one side and 4 along the other. If the diagonal is exactly 5, the corner is a right angle.'],
        ['What is a Pythagorean triple?', 'Three whole numbers that fit the theorem, such as 3-4-5, 5-12-13 and 8-15-17, and any multiple of them.'],
        ['Which side is the hypotenuse?', 'The longest one, always opposite the right angle.'],
      ],
    },
  },
  'triangle-calculator': {
    lead: false,
    fields: [select('kind', 'You know', [['sss', 'Three sides'], ['sas', 'Two sides and the angle between'], ['asa', 'Two angles and the side between'], ['ssa', 'Two sides and an angle not between']]), pos('a', 'Side a', 7, { when: (r) => r.kind !== 'asa' }), pos('b', 'Side b', 8, { when: (r) => r.kind !== 'asa' }), pos('c', 'Side c', 9, { when: (r) => r.kind === 'sss' || r.kind === 'asa' }), num('A', 'Angle A (°)', 50, { gt: 0, max: 179.9999, when: (r) => r.kind === 'asa' || r.kind === 'ssa' }), num('B', 'Angle B (°)', 60, { gt: 0, max: 179.9999, when: (r) => r.kind === 'asa' }), num('C', 'Angle C (°)', 60, { gt: 0, max: 179.9999, when: (r) => r.kind === 'sas' })],
    run: ({ n, s }) => {
      let { a, b, c } = n;
      let second: number | undefined;
      if (s.kind === 'sas') c = Math.sqrt(Math.max(0, a * a + b * b - 2 * a * b * Math.cos(rad(n.C))));
      if (s.kind === 'asa') {
        const C = 180 - n.A - n.B;
        if (C <= 0) throw new Error('The two angles must add up to less than 180°.');
        a = (c * Math.sin(rad(n.A))) / Math.sin(rad(C));
        b = (c * Math.sin(rad(n.B))) / Math.sin(rad(C));
      }
      if (s.kind === 'ssa') {
        const base = b * Math.cos(rad(n.A));
        const D = a * a - (b * Math.sin(rad(n.A))) ** 2;
        if (D < 0 || base + Math.sqrt(D) <= 0) throw new Error('No triangle fits those measurements: side a is too short to reach.');
        c = base + Math.sqrt(D);
        if (base - Math.sqrt(D) > 1e-12 * b) second = base - Math.sqrt(D);
      }
      if (!(a + b > c && b + c > a && a + c > b)) throw new Error('Those sides cannot form a triangle: any two sides must be longer than the third together.');
      const cosOf = (x: number, y: number, z: number) => deg(Math.acos(Math.max(-1, Math.min(1, (y * y + z * z - x * x) / (2 * y * z)))));
      const [A, B] = [cosOf(a, b, c), cosOf(b, a, c)];
      const C = 180 - A - B;
      const p = (a + b + c) / 2;
      const S = Math.sqrt(Math.max(0, p * (p - a) * (p - b) * (p - c)));
      guard(S);
      const big = Math.max(A, B, C);
      const same = (x: number, y: number) => Math.abs(x - y) <= 1e-9 * x;
      const kinds = [same(a, b) && same(b, c) ? 'equilateral' : same(a, b) || same(b, c) || same(a, c) ? 'isosceles' : 'scalene', Math.abs(big - 90) < 1e-6 ? 'right' : big > 90 ? 'obtuse' : 'acute'];
      return {
        rows: [['Side a', fix(a, 6)], ['Side b', fix(b, 6)], ['Side c', fix(c, 6)], ['Angle A', unit(A, '°', 4)], ['Angle B', unit(B, '°', 4)], ['Angle C', unit(C, '°', 4)], ['Area', fix(S, 6)], ['Perimeter', fix(2 * p, 6)], ['Height on side a', fix((2 * S) / a, 6)], ['Type', kinds.join(', ')]],
        note: second === undefined ? undefined : `A second triangle also fits, with side c = ${showNumber(fix(second, 6))}.`,
      };
    },
    about: {
      seo: 'Triangle Calculator: Sides, Angles and Area',
      intro: 'A triangle calculator that finds every side and angle, the area and the type of triangle from three known measurements, for SSS, SAS, ASA and SSA.',
      notes: ['Side a is opposite angle A, b opposite B and c opposite C.', 'Uses the law of cosines, the law of sines and Heron’s formula.', 'Two sides and an angle that is not between them can fit two triangles; when they do, the second is mentioned.'],
      example: 'Sides 7, 8, 9\nAngles 48.19°, 58.41°, 73.40°, area 26.83',
      faq: [
        ['How do I find an angle from three sides?', 'With the law of cosines: cos A = (b² + c² − a²) ÷ 2bc.'],
        ['Why are three angles not enough?', 'They fix the shape but not the size. You need at least one side.'],
        ['When can three lengths not form a triangle?', 'When the longest is at least as long as the other two together, because the ends never meet.'],
      ],
    },
  },
  'circle-calculator': {
    lead: false,
    fields: [select('k', 'You know the', [['r', 'Radius'], ['d', 'Diameter'], ['c', 'Circumference'], ['a', 'Area']]), pos('v', 'Value', 5), num('ang', 'Sector angle (°)', 90, { min: 0, max: 360 })],
    run: ({ n, s }) => {
      const r = s.k === 'r' ? n.v : s.k === 'd' ? n.v / 2 : s.k === 'c' ? n.v / (2 * Math.PI) : Math.sqrt(n.v / Math.PI);
      const A = guard(Math.PI * r * r);
      return { rows: [['Radius', r], ['Diameter', 2 * r], ['Circumference', 2 * Math.PI * r], ['Area', A], ['Arc length', (2 * Math.PI * r * n.ang) / 360], ['Sector area', (A * n.ang) / 360], ['Chord length', 2 * r * Math.sin(rad(n.ang) / 2)]] };
    },
    about: {
      seo: 'Circle Calculator: Radius, Area, Circumference',
      intro: 'A circle calculator that turns any one of radius, diameter, circumference or area into the others, with arc, sector and chord for an angle.',
      notes: ['Circumference = 2πr and area = πr².', 'Arc and sector are the share of the circle that the angle covers.', 'The chord is the straight line between the ends of the arc.'],
      example: 'Radius 5\nCircumference 31.416, area 78.54',
      faq: [
        ['How do I get the radius from the circumference?', 'Divide the circumference by 2π, about 6.2832.'],
        ['What happens to the area if I double the radius?', 'It becomes four times as large, because the radius is squared.'],
        ['What is the difference between an arc and a chord?', 'The arc follows the edge of the circle between two points; the chord is the straight line between them.'],
      ],
    },
  },
  'area-calculator': {
    fields: [select('shape', 'Shape', [['rect', 'Rectangle'], ['tri', 'Triangle (base and height)'], ['trap', 'Trapezium'], ['para', 'Parallelogram'], ['ell', 'Ellipse'], ['poly', 'Regular polygon'], ['rhom', 'Rhombus or kite (diagonals)'], ['ring', 'Ring']]), pos('a', 'First length', 6, { hint: 'Width, base, first parallel side, half-axis, side, diagonal or outer radius.' }), pos('b', 'Second length', 4, { when: (r) => r.shape !== 'poly', hint: 'Height, second parallel side, other half-axis, other diagonal or inner radius.' }), pos('h', 'Height', 3, { when: (r) => r.shape === 'trap' }), num('n', 'Number of sides', 6, { min: 3, max: 1000, int: true, when: (r) => r.shape === 'poly' })],
    run: ({ n, s }) => {
      const { a, b } = n;
      const out: Record<string, () => [string, number][]> = {
        rect: () => [['Area', a * b], ['Perimeter', 2 * (a + b)], ['Diagonal', Math.hypot(a, b)]],
        tri: () => [['Area', (a * b) / 2]],
        trap: () => [['Area', ((a + b) / 2) * n.h], ['Mid-line', (a + b) / 2]],
        para: () => [['Area', a * b]],
        ell: () => {
          const h = ((a - b) / (a + b)) ** 2;
          return [['Area', Math.PI * a * b], ['Perimeter (Ramanujan)', Math.PI * (a + b) * (1 + (3 * h) / (10 + Math.sqrt(4 - 3 * h)))]];
        },
        poly: () => [['Area', (n.n * a * a) / (4 * Math.tan(Math.PI / n.n))], ['Perimeter', n.n * a], ['Interior angle (°)', 180 - 360 / n.n], ['Inner radius', a / (2 * Math.tan(Math.PI / n.n))], ['Outer radius', a / (2 * Math.sin(Math.PI / n.n))]],
        rhom: () => [['Area', (a * b) / 2]],
        ring: () => {
          if (b >= a) throw new Error('The inner radius must be smaller than the outer one.');
          return [['Area', Math.PI * (a - b) * (a + b)], ['Width', a - b]];
        },
      };
      return { rows: out[s.shape]().map(([l, v]): [string, Cell] => [l, tidy(guard(v))]) };
    },
    about: {
      seo: 'Area Calculator for 8 Shapes',
      intro: 'An area calculator for rectangles, triangles, trapeziums, parallelograms, ellipses, rings, rhombuses and regular polygons, with perimeters where known.',
      notes: ['Use the same unit for every length; the area comes out in that unit squared.', 'The perimeter of an ellipse has no simple exact formula, so Ramanujan’s approximation is used, which is accurate to many decimals.', 'For a circle use an ellipse with equal half-axes, or the circle calculator.'],
      example: 'Regular hexagon with side 6\nArea 93.53',
      faq: [
        ['How do I find the area of an irregular shape?', 'Split it into rectangles and triangles, work out each part, and add them up.'],
        ['What is the height of a triangle or parallelogram?', 'The distance at right angles from the base to the opposite corner or side, not the length of the slanted side.'],
        ['How do I convert square units?', 'Square the length factor. A metre is 100 cm, so a square metre is 10,000 cm².'],
      ],
    },
  },
  'volume-calculator': {
    fields: [select('shape', 'Solid', [['box', 'Box'], ['cyl', 'Cylinder'], ['sphere', 'Sphere'], ['cone', 'Cone'], ['pyr', 'Square pyramid'], ['frus', 'Cone frustum'], ['caps', 'Capsule'], ['torus', 'Torus']]), pos('a', 'First length', 5, { hint: 'Length, radius, base side or, for a torus, the ring radius.' }), pos('b', 'Second length', 3, { when: (r) => r.shape !== 'sphere', hint: 'Width, height, top radius for a frustum, straight part of a capsule or tube radius.' }), pos('h', 'Height', 4, { when: (r) => r.shape === 'box' || r.shape === 'frus' })],
    run: ({ n, s }) => {
      const { a, b, h } = n;
      const P = Math.PI;
      const out: Record<string, () => [number, number]> = {
        box: () => [a * b * h, 2 * (a * b + b * h + a * h)],
        cyl: () => [P * a * a * b, 2 * P * a * (a + b)],
        sphere: () => [(4 / 3) * P * a ** 3, 4 * P * a * a],
        cone: () => [(P * a * a * b) / 3, P * a * (a + Math.hypot(a, b))],
        pyr: () => [(a * a * b) / 3, a * a + 2 * a * Math.hypot(a / 2, b)],
        frus: () => [(P * h * (a * a + a * b + b * b)) / 3, P * (a * a + b * b + (a + b) * Math.hypot(a - b, h))],
        caps: () => [P * a * a * ((4 / 3) * a + b), 2 * P * a * (2 * a + b)],
        torus: () => {
          if (b > a) throw new Error('The tube radius must not be larger than the ring radius.');
          return [2 * P * P * a * b * b, 4 * P * P * a * b];
        },
      };
      const [v, area] = out[s.shape]();
      return { rows: [['Volume', tidy(guard(v))], ['Surface area', tidy(guard(area))], ['Litres, if in centimetres', tidy(v / 1000)], ['Litres, if in metres', tidy(guard(v * 1000))]] };
    },
    about: {
      seo: 'Volume Calculator with Surface Area',
      intro: 'A volume calculator for boxes, cylinders, spheres, cones, pyramids, frustums, capsules and tori, with the surface area and the capacity in litres.',
      notes: ['Use the same unit throughout; the volume is in that unit cubed.', 'Surface area includes the base and any flat ends.', 'A litre is 1,000 cubic centimetres, and a cubic metre is 1,000 litres.'],
      example: 'Cylinder, radius 5, height 3\nVolume 235.62, surface 251.33',
      faq: [
        ['How do I find how many litres a tank holds?', 'Work out the volume with inside measurements in centimetres and divide by 1,000.'],
        ['Why is a cone a third of a cylinder?', 'A cone with the same base and height fills exactly one third of the cylinder around it. The same holds for a pyramid and its box.'],
        ['Should I use the radius or the diameter?', 'The radius. If you measured across the widest part, halve it first.'],
      ],
    },
  },
  'slope-calculator': {
    fields: [num('x1', 'x₁', 1), num('y1', 'y₁', 2), num('x2', 'x₂', 4), num('y2', 'y₂', 8)],
    run: ({ n }) => {
      const dx = n.x2 - n.x1;
      const dy = n.y2 - n.y1;
      if (!dx && !dy) throw new Error('The two points are the same. Enter two different points.');
      const pt = (x: number, y: number) => `(${showNumber(tidy(x))}, ${showNumber(tidy(y))})`;
      const m = dy / dx;
      const c = n.y1 - m * n.x1;
      const rows: [string, Cell][] = dx
        ? [['Slope', tidy(guard(m))], ['Line', `y = ${showNumber(tidy(m))}x${tidy(c) ? ` ${c < 0 ? '−' : '+'} ${showNumber(tidy(Math.abs(c)))}` : ''}`], ['y-intercept', tidy(c)], ...(m ? ([['x-intercept', tidy(-c / m)], ['Slope at right angles', tidy(-1 / m)]] as [string, Cell][]) : []), ['Angle', unit(deg(Math.atan(m)), '°', 4)], ['Gradient', percent(m * 100, 4)]]
        : [['Slope', 'Undefined'], ['Line', `x = ${showNumber(tidy(n.x1))}`]];
      rows.push(['Distance', guard(Math.hypot(dx, dy))], ['Midpoint', pt((n.x1 + n.x2) / 2, (n.y1 + n.y2) / 2)]);
      return { rows, note: dx ? undefined : 'The line is vertical, so it has no slope.' };
    },
    about: {
      seo: 'Slope Calculator: Line, Distance and Midpoint',
      intro: 'A slope calculator that takes two points and gives the slope, the equation of the line, its intercepts and angle, the distance and the midpoint.',
      notes: ['Slope = (y₂ − y₁) ÷ (x₂ − x₁).', 'The gradient as a percentage is the slope × 100, the way roads are signed.', 'For a vertical line the slope is undefined, and the page gives x = constant instead.'],
      example: '(1, 2) and (4, 8)\nSlope 2, line y = 2x, distance 6.708',
      faq: [
        ['What does the slope mean?', 'How much y changes when x goes up by one. A negative slope falls from left to right.'],
        ['How do I find the slope of a perpendicular line?', 'Turn the slope upside down and change its sign: 2 becomes −1/2.'],
        ['What is a 10% gradient in degrees?', 'About 5.7°. A 100% gradient is 45°, not vertical.'],
      ],
    },
  },
  'logarithm-calculator': {
    fields: [pos('x', 'Number', 1000), num('b', 'Base', 10, { gt: 0 })],
    run: ({ n }) => {
      if (n.b === 1) throw new Error('The base cannot be 1, because every power of 1 is 1.');
      const v = Math.log(n.x) / Math.log(n.b);
      return { rows: [[`Log base ${plainNumber(n.b)}`, tidy(v)], ['Natural log (ln)', tidy(Math.log(n.x))], ['Log base 10', tidy(Math.log10(n.x))], ['Log base 2', tidy(Math.log2(n.x))], ['Check', `${plainNumber(n.b)}^${plainNumber(fix(v, 6))} = ${plainNumber(tidy(n.x))}`]] };
    },
    about: {
      seo: 'Logarithm Calculator: Any Base, ln, log10, log2',
      intro: 'A logarithm calculator for any base, with the natural, common and binary logs of the same number shown side by side and a line to check the result.',
      notes: ['logᵦ(x) = ln(x) ÷ ln(b), the change-of-base rule.', 'The number must be above zero; the base must be above zero and not 1.', 'A base between 0 and 1 is allowed and gives a falling logarithm.'],
      example: 'log₁₀(1000) = 3\nlog₂(1000) = 9.965784285',
      faq: [
        ['What is a logarithm?', 'The power a base must be raised to in order to give a number. 10³ is 1,000, so log₁₀(1000) is 3.'],
        ['What is the difference between log and ln?', 'ln uses base e, about 2.718. log usually means base 10 in engineering and school maths, and base e in many programming languages.'],
        ['Why can’t I take the log of a negative number?', 'No real power of a positive base gives a negative number or zero.'],
      ],
    },
  },
  'exponent-calculator': {
    fields: [num('b', 'Base', 2), num('e', 'Exponent', 64)],
    run: ({ n }) => {
      if (n.b === 0 && n.e < 0) throw new Error('Zero cannot be raised to a negative power.');
      const v = n.b ** n.e;
      if (Number.isNaN(v)) throw new Error('A negative base with a fractional exponent has no real answer.');
      const exact = Number.isSafeInteger(n.b) && Number.isInteger(n.e) && n.e >= 0 && n.e <= 10000 && (Math.abs(n.b) < 2 || n.e * Math.log10(Math.abs(n.b)) < 10000);
      if (exact) {
        const s = String(BigInt(n.b) ** BigInt(n.e));
        const digits = s.replace('-', '');
        return { rows: [['Digits', digits.length], ['Scientific notation', digits.length > 1 ? `${s.startsWith('-') ? '-' : ''}${digits[0]}${/[1-9]/.test(digits.slice(1, 9)) ? `.${digits.slice(1, 9).replace(/0+$/, '')}` : ''} × 10${sup(digits.length - 1)}` : s]], text: s, textLabel: 'Exact value' };
      }
      return { rows: [['Result', guard(v)], ...(v !== 0 && Number.isFinite(1 / v) ? ([['Reciprocal', 1 / v]] as [string, Cell][]) : [])] };
    },
    about: {
      seo: 'Exponent Calculator: Powers with Every Digit',
      intro: 'An exponent calculator that raises a number to any power, including negative and fractional ones, and writes out whole-number results in full.',
      notes: ['Whole-number bases and exponents give an exact answer of up to 10,000 digits.', 'Negative exponents give the reciprocal: 2⁻³ is 1/8.', 'Fractional exponents are roots: 27^(1/3) is entered as 27 and 0.3333…, or use the root calculator.'],
      example: '2^64 = 18446744073709551616',
      faq: [
        ['What is a negative exponent?', 'One divided by the same positive power. 10⁻² is 1 ÷ 100, or 0.01.'],
        ['What is anything to the power of zero?', '1, for every base except that 0⁰ is a matter of convention. This page, like most programming languages, returns 1.'],
        ['How do I multiply powers of the same base?', 'Add the exponents: 2³ × 2⁴ is 2⁷.'],
      ],
    },
  },
  'root-calculator': {
    fields: [num('x', 'Number', 72), num('n', 'Root', 2, { min: 2, max: 1000, int: true, hint: '2 for a square root, 3 for a cube root.' })],
    run: ({ n }) => {
      if (n.x < 0 && n.n % 2 === 0) {
        const r = (-n.x) ** (1 / n.n);
        return { rows: [['Real root', 'None'], ...(n.n === 2 ? ([['Complex root', complexText(0, r)]] as [string, Cell][]) : [])], note: 'An even root of a negative number is not a real number.' };
      }
      const a = Math.abs(n.x);
      let r = n.n === 2 ? Math.sqrt(a) : n.n === 3 ? Math.cbrt(a) : a ** (1 / n.n);
      if (Math.round(r) ** n.n === a) r = Math.round(r);
      const s = n.x < 0 ? -r : r;
      const rows: [string, Cell][] = [['Root', tidy(s)]];
      if (Number.isInteger(n.x) && a > 1 && a <= 1e15) {
        let out = 1n;
        let inn = 1n;
        for (const [p, e] of factorise(BigInt(a))) {
          out *= p ** BigInt(Math.floor(e / n.n));
          inn *= p ** BigInt(e % n.n);
        }
        const mark = n.n === 2 ? '√' : `${sup(n.n)}√`;
        rows.push(['Simplified', inn === 1n ? `${n.x < 0 ? '-' : ''}${out}` : `${n.x < 0 ? '-' : ''}${out === 1n ? '' : out}${mark}${inn}`]);
      }
      if (n.n % 2 === 0 && s) rows.push(['Also', tidy(-s)]);
      return { rows };
    },
    about: {
      seo: 'Root Calculator: Square, Cube and nth Roots',
      intro: 'A root calculator for square, cube and any nth root that also simplifies the root of a whole number, so √72 becomes 6√2.',
      notes: ['Simplifying takes every prime that appears often enough out of the root.', 'Odd roots of negative numbers are real: the cube root of −8 is −2.', 'An even root has two real answers, one positive and one negative; both are shown.'],
      example: '√72 = 8.485281374 = 6√2',
      faq: [
        ['How do I simplify a square root?', 'Take out the largest square factor. 72 is 36 × 2, so √72 is 6√2.'],
        ['What is the square root of a negative number?', 'Not a real number. In complex numbers √−9 is 3i.'],
        ['How is a root written as a power?', 'The nth root of x is x^(1/n), so a cube root is the power 1/3.'],
      ],
    },
  },
  'modulo-calculator': {
    fields: [text('a', 'a', '-7'), text('m', 'n (modulus)', '3'), text('e', 'Exponent for aᵉ mod n', '', { optional: true })],
    run: ({ s }) => {
      const a = bigInt(s.a);
      const m = bigInt(s.m);
      if (m === 0n) throw new Error('The modulus cannot be zero.');
      if (String(a).length > 2000 || String(m).length > 1000) throw new Error('Enter numbers of up to 1,000 digits.');
      const am = absB(m);
      const eu = ((a % am) + am) % am;
      const floored = ((a % m) + m) % m;
      let [g, x, r, y] = [am, 0n, eu, 1n];
      while (r) {
        const q = g / r;
        [g, r] = [r, g - q * r];
        [x, y] = [y, x - q * y];
      }
      const rows: [string, Cell][] = [['a mod n', String(eu)], ['Quotient', String((a - eu) / am * (m < 0n ? -1n : 1n))], ['C, Java, JavaScript %', String(a % m)], ['Python, Ruby %', String(floored)], ['Inverse of a mod n', g === 1n && am > 1n ? String(((x % am) + am) % am) : 'None']];
      if (s.e.trim()) {
        const e = bigInt(s.e, 'exponent');
        if (e < 0n) throw new Error('The exponent must be zero or more.');
        if (String(e).length > 1000) throw new Error('Enter an exponent of up to 1,000 digits.');
        rows.push(['aᵉ mod n', String(powMod(a, e, am))]);
      }
      return { rows };
    },
    about: {
      seo: 'Modulo Calculator with Modular Inverse and Power',
      intro: 'A modulo calculator that shows the remainder as mathematics, C, JavaScript and Python define it, plus the modular inverse and modular powers.',
      notes: ['The mathematical result is always from 0 to n − 1.', 'Languages disagree on negative numbers: −7 % 3 is −1 in C, Java and JavaScript but 2 in Python and Ruby.', 'The inverse is the number x for which a × x leaves a remainder of 1. It exists only when a and n are coprime.', 'Whole numbers of up to 1,000 digits are handled exactly.'],
      example: '−7 mod 3 = 2 (JavaScript −1, Python 2)',
      faq: [
        ['What does modulo mean?', 'The remainder after division. 17 mod 5 is 2, because 17 is 3 × 5 + 2.'],
        ['Why is the result negative in my program?', 'In C-like languages % takes the sign of the left operand. Use ((a % n) + n) % n for a result that is never negative.'],
        ['What are modular powers used for?', 'RSA and Diffie–Hellman are built on them, because they are quick to compute and hard to reverse.'],
      ],
    },
  },
  'scientific-notation-converter': {
    fields: [text('x', 'Number', '0.00042', { hint: 'Plain, 4.2e-4 or 4.2 × 10^-4.' })],
    run: ({ s }) => {
      const t = s.x.trim().replace(/−/g, '-').replace(/,/g, '').replace(/\s*[x×*]\s*10\s*\^?\s*/i, 'e').replace(/[⁰¹²³⁴⁵⁶⁷⁸⁹⁻]+$/, (z) => [...z].map((c) => (c === '⁻' ? '-' : SUP.indexOf(c))).join(''));
      const m = /^([-+]?)(\d*)(?:\.(\d*))?(?:e([-+]?\d{1,6}))?$/i.exec(t);
      if (!m || !(m[2] || m[3])) throw new Error('Enter a number such as 0.00042, 4.2e-4 or 4.2 × 10^-4.');
      const sign = m[1] === '-' ? '-' : '';
      const all = m[2] + (m[3] ?? '');
      const lead = all.search(/[1-9]/);
      if (lead < 0) return { rows: [['Scientific', '0'], ['Decimal', '0']] };
      const digits = all.slice(lead);
      const exp = m[2].length - lead - 1 + Number(m[4] ?? 0);
      if (Math.abs(exp) > 1000) throw new Error('Enter a number between 10⁻¹⁰⁰⁰ and 10¹⁰⁰⁰.');
      const sig = digits.replace(/0+$/, '') || '0';
      const put = (e: number) => {
        const w = exp - e + 1;
        const d = sig.padEnd(w, '0');
        return d.slice(0, w) + (d.length > w ? `.${d.slice(w)}` : '');
      };
      const eng = Math.floor(exp / 3) * 3;
      const plain = exp >= 0 ? put(0) : `0.${'0'.repeat(-exp - 1)}${sig}`;
      const si: Record<number, string> = { 30: 'quetta', 27: 'ronna', 24: 'yotta', 21: 'zetta', 18: 'exa', 15: 'peta', 12: 'tera', 9: 'giga', 6: 'mega', 3: 'kilo', '-3': 'milli', '-6': 'micro', '-9': 'nano', '-12': 'pico', '-15': 'femto', '-18': 'atto', '-21': 'zepto', '-24': 'yocto', '-27': 'ronto', '-30': 'quecto' };
      return { rows: [['Scientific', `${sign}${put(exp)} × 10${sup(exp)}`], ['E notation', `${sign}${put(exp)}e${exp}`], ['Engineering', `${sign}${put(eng)} × 10${sup(eng)}`], ...(si[eng] ? ([['SI prefix', `${sign}${put(eng)} ${si[eng]}`]] as [string, Cell][]) : []), ['Decimal', sign + plain], ['Significant digits typed', digits.length]] };
    },
    about: {
      intro: 'A scientific notation converter that turns a decimal into a × 10ⁿ, E notation and engineering notation, and back again, without losing a digit.',
      notes: ['Works on the digits themselves, not on a rounded floating-point value, so long numbers keep every digit.', 'Engineering notation keeps the exponent a multiple of three, which matches SI prefixes such as micro and mega.', 'Trailing zeros are dropped from the results.'],
      example: '0.00042\n4.2 × 10⁻⁴ = 4.2e-4 = 420 × 10⁻⁶',
      faq: [
        ['How do I write a number in scientific notation?', 'Move the decimal point until one non-zero digit is left of it. The number of places moved is the exponent, negative for small numbers.'],
        ['What does 1e6 mean?', '1 × 10⁶, a million. The e stands for “times ten to the power of” and has nothing to do with the constant e.'],
        ['What is engineering notation?', 'Scientific notation with exponents limited to multiples of three, so the number in front runs from 1 to 999.'],
      ],
    },
  },
  'significant-figures-calculator': {
    fields: [text('x', 'Number', '0.0045600'), num('n', 'Round to significant figures', 2, { min: 1, max: 100, int: true })],
    run: ({ n, s }) => {
      const t = s.x.trim().replace(/[,\s]/g, '').replace(/−/g, '-');
      const m = /^([-+]?)(\d*)(\.?)(\d*)(?:e([-+]?\d{1,3}))?$/i.exec(t);
      if (!m || !(m[2] || m[4])) throw new Error('Enter a number such as 0.0045600 or 1500.');
      const all = m[2] + m[4];
      const lead = all.search(/[1-9]/);
      if (lead < 0) return { rows: [['Significant figures', 0]], note: 'Zero has no significant figures in the usual counting.' };
      const digits = all.slice(lead);
      const count = m[3] ? digits.length : digits.replace(/0+$/, '').length;
      const exp = m[2].length - lead - 1 + Number(m[5] ?? 0);
      let d = digits.slice(0, n.n).padEnd(n.n, '0');
      let e = exp;
      if (digits.length > n.n && digits[n.n] >= '5') {
        const up = String(BigInt(d) + 1n);
        if (up.length > d.length) e++;
        d = up.slice(0, n.n);
      }
      const w = e + 1;
      const plain = w <= 0 ? `0.${'0'.repeat(-w)}${d}` : w >= d.length ? d.padEnd(w, '0') : `${d.slice(0, w)}.${d.slice(w)}`;
      return { rows: [['Significant figures', count], ['Decimal places', m[4].length], ['Rounded', (m[1] === '-' ? '-' : '') + plain], ['Rounded, scientific', `${m[1] === '-' ? '-' : ''}${d[0]}${d.length > 1 ? `.${d.slice(1)}` : ''} × 10${sup(e)}`]], note: !m[3] && /0$/.test(m[2]) ? 'Trailing zeros without a decimal point are ambiguous. They are not counted here; write 1500. or 1.500e3 if they are measured.' : undefined };
    },
    about: {
      seo: 'Significant Figures Calculator and Rounder',
      intro: 'A significant figures calculator that counts the significant digits in a number and rounds it to as many as you need, keeping the zeros that matter.',
      notes: ['Leading zeros never count. Zeros between digits always do. Trailing zeros count only when there is a decimal point.', 'Rounding is half up and works on the digits, so 1.005 to three figures is 1.01, not 1.00.', 'The scientific form shows exactly which zeros are significant.'],
      example: '0.0045600 has 5 significant figures\nTo 2 figures: 0.0046',
      faq: [
        ['How many significant figures does 100 have?', 'One by the usual rule. With a decimal point, 100. has three, and 1.00 × 10² says so without doubt.'],
        ['How many should my answer have?', 'When multiplying or dividing, as many as the input with the fewest. When adding or subtracting, go by decimal places instead.'],
        ['Do leading zeros count?', 'No. They only place the decimal point: 0.0045 has two significant figures, the same as 4.5 × 10⁻³.'],
      ],
    },
  },
  'rounding-calculator': {
    lead: false,
    fields: [text('x', 'Number', '2.345'), num('dp', 'Decimal places', 2, { min: -20, max: 50, int: true, hint: 'Negative rounds to tens, hundreds and so on.' })],
    run: ({ n, s }) => {
      const t = s.x.trim().replace(/[,\s]/g, '').replace(/−/g, '-');
      const m = /^([-+]?)(\d{0,200})(?:\.(\d{0,200}))?$/.exec(t);
      if (!m || !(m[2] || m[3])) throw new Error('Enter a number such as 2.345.');
      const neg = m[1] === '-';
      const f = m[3] ?? '';
      // Work in units of the last place kept.
      const places = Math.max(f.length, n.dp, 0);
      const v = BigInt(m[2] + f.padEnd(places, '0') || '0');
      const step = 10n ** BigInt(places - n.dp);
      const q = v / step;
      const r = v % step;
      const twice = 2n * r;
      const show = (k: bigint) => {
        const d = String(k * step).padStart(places + 1, '0');
        const whole = places ? d.slice(0, -places) : d;
        const dec = places && n.dp > 0 ? `.${d.slice(d.length - places, d.length - places + n.dp)}` : '';
        return `${neg && k ? '-' : ''}${whole}${dec}`;
      };
      const up = r ? q + 1n : q;
      return {
        rows: [['Half up (school)', show(twice >= step ? q + 1n : q)], ['Half to even (banker’s)', show(twice > step || (twice === step && q % 2n === 1n) ? q + 1n : q)], ['Half down', show(twice > step ? q + 1n : q)], ['Up (ceiling)', show(neg ? q : up)], ['Down (floor)', show(neg ? up : q)], ['Towards zero (truncate)', show(q)], ['Away from zero', show(up)]],
      };
    },
    about: {
      seo: 'Rounding Calculator: Half Up, Banker’s, Floor',
      intro: 'A rounding calculator that rounds a number to any decimal place, or to tens and hundreds, and shows seven rounding rules side by side.',
      notes: ['Digits are handled as text, so 2.345 really is halfway and is not nudged by floating-point storage.', 'Half up here means away from zero for ties, so −2.5 becomes −3, as taught in school and used by Excel’s ROUND.', 'Banker’s rounding sends ties to the even digit, which avoids a bias over many sums. Python’s round and IEEE 754 use it.'],
      example: '2.345 to 2 places\nHalf up 2.35, banker’s 2.34, truncate 2.34',
      faq: [
        ['Why does my program round 2.345 to 2.34?', 'Either it uses banker’s rounding, or 2.345 is stored as a binary fraction slightly below 2.345. Decimal types avoid the second problem.'],
        ['What is banker’s rounding?', 'Ties go to the nearest even digit: 2.5 becomes 2 and 3.5 becomes 4. Over many values the ups and downs cancel out.'],
        ['How do I round to the nearest hundred?', 'Use −2 decimal places. 1,250 becomes 1,300 half up and 1,200 with banker’s rounding.'],
      ],
    },
  },
  'ratio-calculator': {
    fields: [num('a', 'A', 4, { min: 0 }), pos('b', 'B', 6), num('c', 'C', 10, { optional: true, min: 0, hint: 'Leave C or D blank to solve A : B = C : D.' }), num('d', 'D', '', { optional: true, min: 0 }), pos('t', 'Share this total', 50, { optional: true })],
    run: ({ n }) => {
      const s = parseRatio(n.a, n.b);
      const rows: [string, Cell][] = [['Simplified', s], ['A as a share', percent((n.a / (n.a + n.b)) * 100)], ['A ÷ B', n.a / n.b]];
      const hasC = !Number.isNaN(n.c);
      const hasD = !Number.isNaN(n.d);
      if (hasC && hasD) rows.push(['Equal ratios', Math.abs(n.a * n.d - n.b * n.c) <= 1e-9 * Math.max(n.a * n.d, n.b * n.c) ? 'Yes' : 'No']);
      else if (hasC) {
        if (n.a === 0) throw new Error('With A = 0, D cannot be worked out. Enter A above zero.');
        rows.push(['D', tidy(guard((n.b * n.c) / n.a))]);
      } else if (hasD) rows.push(['C', tidy(guard((n.a * n.d) / n.b))]);
      if (!Number.isNaN(n.t)) rows.push(['Share of A', tidy((n.t * n.a) / (n.a + n.b))], ['Share of B', tidy((n.t * n.b) / (n.a + n.b))]);
      return { rows };
    },
    about: {
      seo: 'Ratio Calculator: Simplify, Solve and Share',
      intro: 'A ratio calculator that simplifies A : B, finds the missing number in A : B = C : D, and splits a total between two parts in that ratio.',
      notes: ['Simplifying divides both sides by their greatest common divisor; decimals are scaled to whole numbers first.', 'A missing value is found by cross-multiplying: D = B × C ÷ A.', 'Fill in both C and D to test whether two ratios are equal.'],
      example: '4 : 6 = 2 : 3\n4 : 6 = 10 : 15\n50 shared 4 : 6 is 20 and 30',
      faq: [
        ['How do I simplify a ratio?', 'Divide both numbers by the largest number that goes into each. 4 and 6 share a factor of 2, giving 2 : 3.'],
        ['How do I share an amount in a ratio?', 'Add the parts, divide the amount by the sum, and multiply by each part. 50 in 4 : 6 is 5 per part, so 20 and 30.'],
        ['Is a ratio the same as a fraction?', 'Not quite. 2 : 3 compares two parts with each other; the first part is 2/5 of the whole.'],
      ],
    },
  },
  'probability-calculator': {
    fields: [num('a', 'P(A) in %', 50, { min: 0, max: 100 }), num('b', 'P(B) in %', 20, { min: 0, max: 100 }), num('n', 'Number of tries', 10, { min: 1, max: 1e6, int: true })],
    run: ({ n }) => {
      const a = n.a / 100;
      const b = n.b / 100;
      const pc = (p: number) => percent(p * 100, 6);
      return { rows: [['A and B', pc(a * b)], ['A or B, or both', pc(a + b - a * b)], ['Exactly one', pc(a + b - 2 * a * b)], ['Neither', pc((1 - a) * (1 - b))], ['Not A', pc(1 - a)], ['A but not B', pc(a * (1 - b))], [`A at least once in ${n.n}`, pc(-Math.expm1(n.n * Math.log1p(-a)))], [`A every time in ${n.n}`, pc(a ** n.n)], ['Odds against A', a > 0 ? `${showNumber(fix((1 - a) / a, 4))} to 1` : 'Never happens']] };
    },
    about: {
      seo: 'Probability Calculator for Two Independent Events',
      intro: 'A probability calculator for two independent events: both, either, exactly one or neither, and the chance of an event over repeated tries.',
      notes: ['The events must be independent, meaning that one does not change the chance of the other.', 'At least once in n tries = 1 − (1 − p)ⁿ.', 'For exactly k successes in n tries, use the binomial distribution calculator.'],
      example: 'P(A) 50%, P(B) 20%\nBoth 10%, either 60%, neither 40%',
      faq: [
        ['How do I combine two probabilities?', 'Multiply for “and”. For “or”, add them and subtract the overlap: 50% + 20% − 10% is 60%.'],
        ['What is the chance of a 1% event in 100 tries?', 'About 63%, not 100%: 1 − 0.99¹⁰⁰.'],
        ['What are odds?', 'The chance against compared with the chance for. A probability of 20% is odds of 4 to 1 against.'],
      ],
    },
  },
  'binomial-distribution-calculator': {
    fields: [num('n', 'Trials (n)', 10, { min: 1, max: 100000, int: true }), num('p', 'Chance of success (%)', 50, { min: 0, max: 100 }), num('k', 'Successes (k)', 5, { min: 0, max: 100000, int: true })],
    run: ({ n }) => {
      if (n.k > n.n) throw new Error('Successes cannot be more than trials.');
      const p = n.p / 100;
      const pmf = (k: number) => (p === 0 ? Number(k === 0) : p === 1 ? Number(k === n.n) : Math.exp(lnFact(n.n) - lnFact(k) - lnFact(n.n - k) + k * Math.log(p) + (n.n - k) * Math.log1p(-p)));
      const below = Math.min(1, total(Array.from({ length: n.k }, (_, i) => pmf(i))));
      const at = pmf(n.k);
      const above = Math.max(0, Math.min(1, total(Array.from({ length: n.n - n.k }, (_, i) => pmf(n.k + 1 + i)))));
      const from = Math.max(0, n.k - 10);
      return { rows: [[`Exactly ${n.k}`, prob(at)], [`${n.k} or fewer`, prob(Math.min(1, below + at))], [`Fewer than ${n.k}`, prob(below)], [`${n.k} or more`, prob(Math.min(1, at + above))], [`More than ${n.k}`, prob(above)], ['Mean', n.n * p], ['Standard deviation', Math.sqrt(n.n * p * (1 - p))]], table: { caption: 'Around k', head: ['Successes', 'Probability'], rows: Array.from({ length: Math.min(n.n, n.k + 10) - from + 1 }, (_, i) => [from + i, prob(pmf(from + i))]) } };
    },
    about: {
      intro: 'A binomial distribution calculator for the chance of exactly, at most or at least k successes in n tries, with the mean and standard deviation.',
      notes: ['P(k) = nCk × pᵏ × (1 − p)ⁿ⁻ᵏ, worked out with logarithms so that large n does not overflow.', 'Every try must be independent and have the same chance of success.', 'Handles up to 100,000 trials.'],
      example: '10 coin tosses, exactly 5 heads\nProbability 0.246094',
      faq: [
        ['When does a binomial distribution apply?', 'A fixed number of independent tries, each with two outcomes and the same probability: coin tosses, defects in a batch, conversions among visitors.'],
        ['What is the chance of at least one success?', 'Set k to 1 and read “1 or more”. It equals 1 − (1 − p)ⁿ.'],
        ['When can I use the normal distribution instead?', 'When both n × p and n × (1 − p) are above about 10. With modern calculators there is little need to.'],
      ],
    },
  },
  'poisson-distribution-calculator': {
    fields: [pos('l', 'Average number of events (λ)', 4, { max: 100000 }), num('k', 'Events (k)', 2, { min: 0, max: 200000, int: true })],
    run: ({ n }) => {
      const pmf = (k: number) => Math.exp(k * Math.log(n.l) - n.l - lnFact(k));
      const below = Math.min(1, total(Array.from({ length: n.k }, (_, i) => pmf(i))));
      const at = pmf(n.k);
      const from = Math.max(0, n.k - 10);
      return { rows: [[`Exactly ${n.k}`, prob(at)], [`${n.k} or fewer`, prob(Math.min(1, below + at))], [`Fewer than ${n.k}`, prob(below)], [`${n.k} or more`, prob(Math.max(0, 1 - below))], [`More than ${n.k}`, prob(Math.max(0, fix(1 - below - at, 12)))], ['Standard deviation', Math.sqrt(n.l)]], table: { caption: 'Around k', head: ['Events', 'Probability'], rows: Array.from({ length: n.k + 10 - from + 1 }, (_, i) => [from + i, prob(pmf(from + i))]) } };
    },
    about: {
      intro: 'A Poisson distribution calculator for the chance of k events when they happen at a known average rate: exactly, at most or at least that many.',
      notes: ['P(k) = λᵏ × e^(−λ) ÷ k!.', 'The mean and the variance both equal λ.', 'Events must be independent and happen at a steady average rate. Match λ to the interval: 4 an hour is 2 per half hour.'],
      example: 'λ = 4, k = 2\nExactly 0.146525, 2 or fewer 0.238103',
      faq: [
        ['What is the Poisson distribution used for?', 'Counts in a fixed time or space: calls per hour, typos per page, server errors per day, goals per match.'],
        ['How is it different from the binomial?', 'The binomial counts successes in a fixed number of tries. The Poisson has no upper limit and needs only an average.'],
        ['How do I size a support team with it?', 'Take the average number of requests per period as λ and find the k whose “or fewer” probability is high enough, such as 95%.'],
      ],
    },
  },
  'normal-distribution-calculator': {
    fields: [num('m', 'Mean', 100), pos('sd', 'Standard deviation', 15), select('mode', 'Work out', [['between', 'Chance between two values'], ['inv', 'Value at a percentile']]), num('a', 'From', 85, { when: (r) => r.mode === 'between' }), num('b', 'To', 115, { when: (r) => r.mode === 'between' }), num('p', 'Percentile', 95, { gt: 0, max: 99.999999, when: (r) => r.mode === 'inv' })],
    run: ({ n, s }) => {
      if (s.mode === 'inv') {
        const z = normalInv(n.p / 100);
        return { rows: [['Value', fix(guard(n.m + z * n.sd), 6)], ['z-score', fix(z, 6)]] };
      }
      if (n.b < n.a) throw new Error('“To” must not be below “From”.');
      const [za, zb] = [(n.a - n.m) / n.sd, (n.b - n.m) / n.sd];
      const [low, high] = [normalCdf(za), normalCdf(-zb)];
      const mid = za > 0 ? normalCdf(-za) - high : normalCdf(zb) - low;
      return { rows: [['Between', prob(Math.max(0, mid))], ['Below “From”', prob(low)], ['Above “To”', prob(high)], ['z of “From”', guard(za)], ['z of “To”', guard(zb)]] };
    },
    about: {
      seo: 'Normal Distribution Calculator (Bell Curve)',
      intro: 'A normal distribution calculator that gives the probability between two values, below or above them, and the value at any percentile.',
      notes: ['Values are turned into z-scores and looked up in the standard normal distribution, computed to about 15 digits.', 'For “less than x”, read **Below** with x as the lower value.', 'The inverse mode does what NORM.INV does in Excel.'],
      example: 'Mean 100, deviation 15, from 85 to 115\n0.682689',
      faq: [
        ['What is the 68–95–99.7 rule?', 'The share of a normal distribution within one, two and three standard deviations of the mean.'],
        ['Is my data normal?', 'Plot a histogram first. Heights and measurement errors are close to normal; incomes, waiting times and web traffic are not.'],
        ['What score is the top 5%?', 'Use the percentile mode with 95. For a mean of 100 and a deviation of 15 it is 124.67.'],
      ],
    },
  },
  'arithmetic-sequence-calculator': {
    fields: [num('a', 'First term', 3), num('d', 'Common difference', 4), num('n', 'Number of terms', 10, { min: 1, max: 10000, int: true })],
    run: ({ n }) => {
      const at = (i: number) => tidy(n.a + (i - 1) * n.d);
      const last = at(n.n);
      return { rows: [[`Term ${n.n}`, last], ['Sum', tidy(guard((n.n * (n.a + last)) / 2))], ['Mean', tidy((n.a + last) / 2)], ['Rule', `aₙ = ${showNumber(n.a)} + (n − 1) × ${n.d < 0 ? `(${showNumber(n.d)})` : showNumber(n.d)}`]], text: Array.from({ length: n.n }, (_, i) => plainNumber(at(i + 1))).join(', '), textLabel: 'Terms' };
    },
    about: {
      intro: 'An arithmetic sequence calculator that lists the terms, finds the nth term and adds them up from the first term and the common difference.',
      notes: ['The nth term is a₁ + (n − 1) × d.', 'The sum of n terms is n × (first + last) ÷ 2.', 'A negative difference counts down.'],
      example: '3, 7, 11, 15 …\nTerm 10 is 39, sum 210',
      faq: [
        ['What is an arithmetic sequence?', 'A list of numbers in which each differs from the one before by the same amount.'],
        ['How do I add the numbers from 1 to 100?', 'Pair the ends: 100 × (1 + 100) ÷ 2 is 5,050.'],
        ['How do I find the common difference?', 'Subtract any term from the one after it. From two terms further apart, divide their difference by the number of steps.'],
      ],
    },
  },
  'geometric-sequence-calculator': {
    fields: [num('a', 'First term', 2), num('r', 'Common ratio', 3), num('n', 'Number of terms', 8, { min: 1, max: 1000, int: true })],
    run: ({ n }) => {
      const at = (i: number) => tidy(n.a * n.r ** (i - 1));
      const last = guard(at(n.n));
      const sum = n.r === 1 ? n.a * n.n : (n.a * (1 - n.r ** n.n)) / (1 - n.r);
      return { rows: [[`Term ${n.n}`, last], ['Sum', tidy(guard(sum))], ['Sum to infinity', Math.abs(n.r) < 1 ? tidy(n.a / (1 - n.r)) : 'Does not settle'], ['Rule', `aₙ = ${showNumber(n.a)} × ${n.r < 0 ? `(${showNumber(n.r)})` : showNumber(n.r)}ⁿ⁻¹`]], text: Array.from({ length: n.n }, (_, i) => plainNumber(at(i + 1))).join(', '), textLabel: 'Terms' };
    },
    about: {
      intro: 'A geometric sequence calculator that lists the terms, finds the nth term, adds them up, and gives the sum to infinity when the series settles.',
      notes: ['The nth term is a₁ × rⁿ⁻¹, and the sum is a₁ × (1 − rⁿ) ÷ (1 − r).', 'The sum to infinity exists only when the ratio is between −1 and 1.', 'Values are rounded to 12 significant digits.'],
      example: '2, 6, 18, 54 …\nTerm 8 is 4,374, sum 6,560',
      faq: [
        ['What is a geometric sequence?', 'A list in which each number is the one before multiplied by a fixed ratio, like savings that grow by the same percentage each year.'],
        ['How can infinitely many numbers have a finite sum?', 'If each is a fixed fraction of the last, they shrink fast enough. 1/2 + 1/4 + 1/8 + … gets ever closer to 1.'],
        ['How do I find the common ratio?', 'Divide any term by the one before it.'],
      ],
    },
  },
  'complex-number-calculator': {
    lead: false,
    fields: [num('a', 'Real part of z', 3), num('b', 'Imaginary part of z', 4), num('c', 'Real part of w', 1), num('d', 'Imaginary part of w', -2)],
    run: ({ n: { a, b, c, d } }) => {
      const den = c * c + d * d;
      const r = Math.hypot(a, b);
      guard(den + a * c + b * d + r * r);
      const t = Math.atan2(b, a);
      const sr = Math.sqrt(r);
      return { rows: [['z + w', complexText(a + c, b + d)], ['z − w', complexText(a - c, b - d)], ['z × w', complexText(a * c - b * d, a * d + b * c)], ['z ÷ w', den ? complexText((a * c + b * d) / den, (b * c - a * d) / den) : 'Undefined'], ['|z|', r], ['Argument of z', unit(deg(t), '°', 6)], ['Conjugate of z', complexText(a, -b)], ['√z', complexText(sr * Math.cos(t / 2), sr * Math.sin(t / 2))], ['Polar form', `${showNumber(fix(r, 6))} · e^(${showNumber(fix(t, 6))}i)`]] };
    },
    about: {
      intro: 'A complex number calculator that adds, subtracts, multiplies and divides two complex numbers and gives the modulus, argument and polar form.',
      notes: ['z = a + bi and w = c + di, where i² = −1.', 'Division multiplies top and bottom by the conjugate of w.', 'The argument is the angle from the positive real axis, from −180° to 180°. The root shown is the principal one.'],
      example: 'z = 3 + 4i, w = 1 − 2i\nz × w = 11 − 2i, |z| = 5',
      faq: [
        ['What is i?', 'The imaginary unit, defined by i² = −1. It gives solutions to equations such as x² + 1 = 0.'],
        ['What are complex numbers used for?', 'Alternating current, signal processing, control systems and quantum mechanics, because they describe size and phase in one number.'],
        ['What is the conjugate?', 'The same number with the sign of the imaginary part flipped. A number times its conjugate is its modulus squared.'],
      ],
    },
  },
  'long-division-calculator': {
    fields: [text('a', 'Dividend', '1234'), text('b', 'Divisor', '7'), num('dp', 'Decimal places', 3, { min: 0, max: 50, int: true })],
    run: ({ n, s }) => {
      const a = bigInt(s.a);
      const b = bigInt(s.b);
      if (a < 0n || b < 0n) throw new Error('Enter positive whole numbers. Work out the sign separately.');
      if (b === 0n) throw new Error('Dividing by zero has no answer.');
      if (String(a).length > 60 || String(b).length > 60) throw new Error('Enter numbers of up to 60 digits.');
      const rows: Cell[][] = [];
      let r = 0n;
      const step = (digit: string) => {
        const part = r * 10n + BigInt(digit);
        const q = part / b;
        r = part - q * b;
        rows.push([String(part), String(q), `${q} × ${b} = ${q * b}`, String(r)]);
        return q;
      };
      let quotient = '';
      for (const c of String(a)) quotient += step(c);
      let dec = '';
      const whole = r;
      for (let i = 0; i < n.dp && r; i++) dec += step('0');
      return { rows: [['Quotient', String(a / b)], ['Remainder', String(whole)], ['Decimal', `${quotient.replace(/^0+(?=\d)/, '')}${dec ? `.${dec}` : ''}${r ? '…' : ''}`]], table: { caption: 'Step by step', head: ['Bring down to make', 'Digit', 'Multiply', 'Remainder'], rows } };
    },
    about: {
      seo: 'Long Division Calculator with Steps',
      intro: 'A long division calculator that shows every step: the number brought down, the digit of the answer, the multiplication and the remainder.',
      notes: ['Each row handles one digit of the dividend, exactly as on paper.', 'After the last digit it carries on with zeros for as many decimal places as you ask for.', 'Decimals are cut off, not rounded; dots show that more digits follow.'],
      example: '1234 ÷ 7\nQuotient 176, remainder 2, decimal 176.285…',
      faq: [
        ['How does long division work?', 'Take digits from the left until the divisor fits, write how often it fits, subtract, bring down the next digit, and repeat.'],
        ['How do I check the answer?', 'Multiply the quotient by the divisor and add the remainder: 176 × 7 + 2 is 1234.'],
        ['How do I divide decimals?', 'Multiply both numbers by 10 until neither has a decimal point, then divide as usual. The answer does not change.'],
      ],
    },
  },
  'multiplication-table-generator': {
    fields: [num('from', 'From', 1, { min: 0, max: 1000, int: true }), num('to', 'To', 12, { min: 0, max: 1000, int: true }), num('by', 'Times 1 up to', 12, { min: 1, max: 50, int: true })],
    run: ({ n }) => {
      if (n.to < n.from) throw new Error('“To” must not be below “From”.');
      if (n.to - n.from >= 100) throw new Error('Choose a range of up to 100 numbers.');
      const cols = Array.from({ length: n.by }, (_, i) => i + 1);
      return { rows: [['Products', (n.to - n.from + 1) * n.by]], table: { caption: 'Multiplication table', head: ['×', ...cols.map(String)], rows: Array.from({ length: n.to - n.from + 1 }, (_, i) => [n.from + i, ...cols.map((c) => String((n.from + i) * c))]) } };
    },
    about: {
      seo: 'Multiplication Table Generator (Times Tables)',
      intro: 'A multiplication table generator for any range of numbers, from the classic 12 by 12 grid to a single times table, ready to copy, export or print.',
      notes: ['Set **From** and **To** to the same number for one times table.', 'CSV opens in Excel or Google Sheets, where you can resize and print it.', 'Tables go up to 100 rows by 50 columns.'],
      example: '7 × 1 to 5\n7, 14, 21, 28, 35',
      faq: [
        ['How do I print the table?', 'Export it as CSV, open it in a spreadsheet and print from there, or copy it into a document.'],
        ['Which times tables should children learn first?', 'Usually 2, 5 and 10, then 3 and 4, then 6 to 9. Many schools go up to 12.'],
        ['Is there a trick for the 9 times table?', 'The digits of each product up to 90 add up to 9, and the tens digit is one less than the number you multiply by: 9 × 7 = 63.'],
      ],
    },
  },
  'collatz-calculator': {
    fields: [text('n', 'Start', '27')],
    run: ({ s }) => {
      let n = bigInt(s.n);
      if (n < 1n || String(n).length > 60) throw new Error('Enter a whole number above zero, of up to 60 digits.');
      const list = [n];
      let top = n;
      while (n !== 1n && list.length < 20000) {
        n = n % 2n ? 3n * n + 1n : n / 2n;
        if (n > top) top = n;
        list.push(n);
      }
      return { rows: [['Steps to reach 1', list.length - 1], ['Highest value', String(top)], ['Odd steps', list.slice(0, -1).filter((x) => x % 2n).length]], text: list.join(', '), textLabel: 'Sequence' };
    },
    about: {
      seo: 'Collatz Conjecture Calculator (3n + 1)',
      intro: 'A Collatz conjecture calculator: enter a number, follow the 3n + 1 rule down to 1, and see the number of steps, the peak and the whole sequence.',
      notes: ['An even number is halved; an odd one is multiplied by 3 and increased by 1.', 'Large whole numbers stay exact, so starts of up to 60 digits work.', 'Nobody has proved that every start reaches 1, but no exception has been found.'],
      example: '6, 3, 10, 5, 16, 8, 4, 2, 1 (8 steps)',
      faq: [
        ['What is the Collatz conjecture?', 'The claim that the 3n + 1 rule reaches 1 from every positive whole number. It was posed in 1937 and is still unproven.'],
        ['Why is 27 a famous start?', 'It is small, yet takes 111 steps and climbs to 9,232 before coming down.'],
        ['How far has it been checked?', 'By computer to beyond 2⁶⁸, about 3 × 10²⁰, without a counterexample.'],
      ],
    },
  },
  'pascals-triangle-generator': {
    lead: false,
    fields: [num('n', 'Rows', 10, { min: 1, max: 100, int: true }), check('centre', 'Centre the rows', true)],
    run: ({ n, b }) => {
      const rows: bigint[][] = [[1n]];
      while (rows.length < n.n) {
        const p = rows[rows.length - 1];
        rows.push([1n, ...p.slice(1).map((v, i) => v + p[i]), 1n]);
      }
      const lines = rows.map((r) => r.join(' '));
      const w = lines[lines.length - 1].length;
      return { rows: [['Rows', n.n], ['Largest entry', String(rows[n.n - 1][Math.floor((n.n - 1) / 2)])], ['Sum of the last row', String(2n ** BigInt(n.n - 1))]], text: lines.map((l) => (b.centre ? ' '.repeat(Math.floor((w - l.length) / 2)) + l : l)).join('\n'), textLabel: 'Triangle', file: 'pascals-triangle.txt' };
    },
    about: {
      intro: 'A Pascal’s triangle generator that prints up to 100 rows with exact numbers, for binomial coefficients, probability homework and expanding powers.',
      notes: ['Each entry is the sum of the two above it, and the edges are 1.', 'Counting from zero, entry k of row n is nCk, the number of ways to choose k from n.', 'Each row adds up to a power of two.'],
      example: '1\n1 1\n1 2 1\n1 3 3 1\n1 4 6 4 1',
      faq: [
        ['How do I expand (a + b)⁴ with it?', 'Take the row that starts 1 4: the coefficients are 1, 4, 6, 4, 1, giving a⁴ + 4a³b + 6a²b² + 4ab³ + b⁴.'],
        ['What patterns are in the triangle?', 'The counting numbers and triangular numbers run down its diagonals, shallow diagonals add up to Fibonacci numbers, and shading the odd entries draws a Sierpinski triangle.'],
        ['Who invented it?', 'It is named after Blaise Pascal, but it was known centuries earlier in India, Persia and China.'],
      ],
    },
  },
  'number-to-words': {
    fields: [text('n', 'Number', '1234567.89'), select('system', 'Number system', [['short', 'Million, billion'], ['indian', 'Lakh, crore']]), select('style', 'Style', [['words', 'Plain words'], ['cheque', 'Cheque with cents'], ['ordinal', 'Ordinal (first, second)']]), text('cur', 'Currency', 'dollars', { when: (r) => r.style === 'cheque' }), check('and', 'British “and”', true)],
    run: ({ s, b }) => {
      const m = /^\s*([-−]?)(\d{1,3}(?:,?\d{2,3})*|\d+)(?:\.(\d+))?\s*$/.exec(s.n);
      if (!m) throw new Error('Enter a number such as 1234567.89.');
      const whole = m[2].replace(/,/g, '');
      if (whole.replace(/^0+/, '').length > 36) throw new Error('Enter a number of up to 36 digits.');
      const dec = m[3] ?? '';
      const words = (m[1] ? 'minus ' : '') + toWords(whole, s.system, b.and);
      let out: string;
      if (s.style === 'cheque') {
        if (dec.length > 2 && /[1-9]/.test(dec.slice(2))) throw new Error('A cheque amount has at most two decimal places.');
        out = `${words} ${s.cur.trim()} and ${dec.padEnd(2, '0').slice(0, 2)}/100`;
      } else if (s.style === 'ordinal') {
        if (dec) throw new Error('An ordinal needs a whole number.');
        const irregular: Record<string, string> = { one: 'first', two: 'second', three: 'third', five: 'fifth', eight: 'eighth', nine: 'ninth', twelve: 'twelfth' };
        out = words.replace(/[a-z]+$/, (w) => irregular[w] ?? (w.endsWith('y') ? `${w.slice(0, -1)}ieth` : `${w}th`));
      } else out = words + (dec ? ` point ${[...dec].map((d) => ONES[Number(d)]).join(' ')}` : '');
      const cap = out[0].toUpperCase() + out.slice(1);
      return { rows: [['Sentence case', cap], ['Capitals', out.toUpperCase()]], text: out, textLabel: 'In words' };
    },
    about: {
      seo: 'Number to Words Converter for Cheques',
      intro: 'A number to words converter that spells out amounts for cheques and invoices, in millions or in lakhs and crores, and writes ordinals too.',
      notes: ['Handles up to 36 digits and any number of decimal places.', 'The cheque style writes the cents as a fraction of 100, as banks expect.', 'The Indian system groups digits as crore, lakh and thousand: 12,34,567 is twelve lakh thirty-four thousand five hundred and sixty-seven.', 'Untick British “and” for the American style: one hundred five.'],
      example: '1234567.89\none million two hundred and thirty-four thousand five hundred and sixty-seven point eight nine',
      faq: [
        ['How do I write an amount on a cheque?', 'Spell out the whole part, then write the cents over 100: “one hundred and five dollars and 50/100”.'],
        ['How many lakhs are in a million?', 'Ten. One crore is ten million, or one hundred lakh.'],
        ['When are numbers hyphenated?', 'Compound numbers from twenty-one to ninety-nine, wherever they appear.'],
      ],
    },
  },
  'big-number-calculator': {
    fields: [text('a', 'First whole number', '123456789012345678901234567890'), select('op', 'Operation', [['+', '+ add'], ['-', '− subtract'], ['*', '× multiply'], ['/', '÷ divide'], ['%', 'Remainder'], ['^', 'Power']]), text('b', 'Second whole number', '987654321098765432109876543210')],
    run: ({ s }) => {
      const a = bigInt(s.a);
      const b = bigInt(s.b);
      if (String(a).length > 20000 || String(b).length > 20000) throw new Error('Enter numbers of up to 20,000 digits.');
      if (!b && '/%'.includes(s.op)) throw new Error('Dividing by zero has no answer.');
      if (s.op === '^' && (b < 0n || (absB(a) > 1n && Number(b) * String(absB(a)).length > 50000))) throw new Error('Use an exponent of zero or more that keeps the result under 50,000 digits.');
      const r = s.op === '+' ? a + b : s.op === '-' ? a - b : s.op === '*' ? a * b : s.op === '/' ? a / b : s.op === '%' ? a % b : absB(a) <= 1n ? (a === -1n ? (b % 2n ? -1n : 1n) : b === 0n ? 1n : a) : a ** b;
      const t = String(r);
      return { rows: [['Digits', t.replace('-', '').length], ...(s.op === '/' ? ([['Remainder', String(a % b)]] as [string, Cell][]) : [])], text: t };
    },
    about: {
      seo: 'Big Number Calculator: Every Digit, Any Size',
      intro: 'A big number calculator for whole numbers of thousands of digits: add, subtract, multiply, divide and raise to powers without any rounding.',
      notes: ['Ordinary calculators and spreadsheets keep about 15 digits; this one keeps them all.', 'Division gives the whole quotient and the remainder, both rounded towards zero as in most programming languages.', 'Commas, spaces and underscores in the numbers are ignored.'],
      example: '99999999999999999999 + 1 = 100000000000000000000',
      faq: [
        ['Why does Excel change the last digits of long numbers?', 'It stores numbers as 64-bit floating point, which holds about 15 significant digits. The rest turn into zeros.'],
        ['How large can the numbers be?', 'Up to 20,000 digits each, and up to 50,000 digits for the result of a power.'],
        ['Does it handle decimals?', 'No, only whole numbers. Scale decimals up by a power of ten first and move the point back afterwards.'],
      ],
    },
  },
  'function-grapher': {
    fields: [area('f', 'Functions of x', 'sin(x)\nx^2 / 10 - 1', { rows: 4, hint: 'One per line, up to six. x is in radians.' }), num('x1', 'x from', -10, { min: -1e9, max: 1e9 }), num('x2', 'x to', 10, { min: -1e9, max: 1e9 }), num('y1', 'y from', '', { optional: true, min: -1e9, max: 1e9 }), num('y2', 'y to', '', { optional: true, min: -1e9, max: 1e9 })],
    run: ({ n, s }) => {
      if (n.x2 <= n.x1) throw new Error('“x to” must be above “x from”.');
      const lines = s.f.split('\n').map((l) => l.trim().replace(/^(?:y|f\s*\(\s*x\s*\))\s*=\s*/i, '')).filter(Boolean);
      if (lines.length > 6) throw new Error('Enter up to six functions.');
      const N = 800;
      const xs = Array.from({ length: N + 1 }, (_, i) => n.x1 + ((n.x2 - n.x1) * i) / N);
      const curves = lines.map((l, i) => {
        try {
          const f = compile(l, { variables: ['x'] });
          return xs.map((x) => {
            try {
              return f({ x });
            } catch (e) {
              if (/actorial/.test((e as Error).message)) return NaN;
              throw e;
            }
          });
        } catch (e) {
          throw new Error(`Line ${i + 1}: ${(e as Error).message}`);
        }
      });
      const ys = sorted(curves.flat().filter((y) => Number.isFinite(y) && Math.abs(y) < 1e12));
      if (!ys.length) throw new Error('None of these functions has a value in that range of x.');
      // Ignore the extreme 2% so one asymptote does not flatten the rest.
      let lo = Number.isNaN(n.y1) ? ys[Math.floor(ys.length * 0.02)] : n.y1;
      let hi = Number.isNaN(n.y2) ? ys[Math.ceil(ys.length * 0.98) - 1] : n.y2;
      if (hi <= lo) {
        if (!Number.isNaN(n.y1) && !Number.isNaN(n.y2)) throw new Error('“y to” must be above “y from”.');
        lo -= 1;
        hi = lo + 2;
      } else if (Number.isNaN(n.y1) && Number.isNaN(n.y2)) {
        const pad = (hi - lo) * 0.08;
        lo -= pad;
        hi += pad;
      }
      return { svg: plot(xs, curves, lo, hi, lines) } as Out;
    },
    about: {
      seo: 'Function Grapher: Plot y = f(x) Online',
      intro: 'A function grapher that plots up to six functions of x on one set of axes and saves the graph as an SVG for homework, slides or documents.',
      how: ['Type a function of x on each line, such as `sin(x)` or `x^2 - 3`.', 'Set the range of x, and the range of y if the automatic one does not suit.', 'Copy or download the graph as SVG.'],
      notes: ['Accepts the same functions as the scientific calculator: trigonometry, logs, roots, abs, exp and more. Angles are in radians.', 'Each curve is sampled at 801 points, so very fast oscillations can be drawn wrongly; narrow the range to see them.', 'Without a y range, the most extreme 2% of values are left out so that an asymptote does not flatten the curve.'],
      example: 'sin(x)\nx^2 / 10 - 1\nx from -10 to 10',
      faq: [
        ['How do I plot a vertical line or a circle?', 'Neither is a function of x. A circle can be drawn as two halves: sqrt(25 - x^2) and -sqrt(25 - x^2).'],
        ['How do I use degrees?', 'Multiply by pi/180: sin(x * pi / 180).'],
        ['Why does tan(x) have gaps?', 'It is undefined at odd multiples of π/2. The curve is broken there instead of joined by a false vertical line.'],
      ],
    },
  },
  'truth-table-generator': {
    lead: false,
    fields: [area('e', 'Boolean expression', '(A and B) or not C', { rows: 3, hint: 'and, or, not, xor, nand, nor, ->, <-> or & | ! ^' }), select('style', 'Show as', [['01', '1 and 0'], ['TF', 'T and F']])],
    run: ({ s }) => {
      const { vars, fn } = boolean(s.e);
      const show = (v: boolean) => (s.style === '01' ? String(Number(v)) : v ? 'T' : 'F');
      const all = Array.from({ length: 2 ** vars.length }, (_, i) => vars.map((_, j) => Boolean((i >> (vars.length - 1 - j)) & 1)));
      const out = all.map((r) => fn(Object.fromEntries(vars.map((v, j) => [v, r[j]]))));
      const yes = out.filter(Boolean).length;
      const terms = all.filter((_, i) => out[i]).map((r) => vars.map((v, j) => (r[j] ? v : `¬${v}`)).join(' ∧ '));
      return { rows: [['Kind', yes === out.length ? 'Tautology (always true)' : yes === 0 ? 'Contradiction (never true)' : 'Contingent'], ['True rows', `${yes} of ${out.length}`], ...(vars.length && yes && yes <= 16 ? ([['Sum of products', terms.map((t) => (terms.length > 1 && vars.length > 1 ? `(${t})` : t)).join(' ∨ ')]] as [string, Cell][]) : [])], table: { caption: 'Truth table', head: [...vars, 'Result'], rows: all.map((r, i) => [...r.map(show), show(out[i])]) } };
    },
    about: {
      intro: 'A truth table generator for Boolean expressions with up to ten variables, which also spots tautologies and writes the sum-of-products form.',
      notes: ['Precedence from tightest to loosest: not, and/nand, xor, or/nor, implies, equivalent. Use brackets when in doubt.', 'Words and symbols both work: `and` `&` `&&` `∧`, `or` `|` `||` `∨`, `not` `!` `~` `¬`, `xor` `^` `⊕`, `->` `→`, `<->` `↔`.', 'Any names made of letters, digits and underscores are variables, listed in alphabetical order.'],
      example: 'A and not B\n0 0 0\n0 1 0\n1 0 1\n1 1 0',
      faq: [
        ['What is a tautology?', 'An expression that is true in every row, such as A or not A.'],
        ['How many rows does a truth table have?', 'Two to the power of the number of variables: 4 for two, 8 for three, 16 for four.'],
        ['What does A → B mean?', 'If A then B. It is false only when A is true and B is false.'],
      ],
    },
  },
};

/* ---- Pieces used above ------------------------------------------------------- */

function parseRatio(a: number, b: number): string {
  let f = 1;
  while (f < 1e9 && (Math.abs(a * f - Math.round(a * f)) > 1e-9 * a * f || Math.abs(b * f - Math.round(b * f)) > 1e-9 * b * f)) f *= 10;
  const [x, y] = [Math.round(a * f), Math.round(b * f)];
  if (!Number.isSafeInteger(x) || !Number.isSafeInteger(y) || !y) return `${plainNumber(tidy(a / b))} : 1`;
  const g = Number(gcdB(BigInt(x), BigInt(y))) || 1;
  return `${x / g} : ${y / g}`;
}

export const HUES = ['#057da0', '#bd4c59', '#1b7a4e', '#965000', '#7d3caa', '#4e5f67'];
/** Round steps of 1, 2 or 5 × 10ⁿ. */
function ticks(lo: number, hi: number, count = 8): number[] {
  const raw = (hi - lo) / count;
  const p = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 5, 10].map((k) => k * p).find((k) => k >= raw * 0.999)!;
  const out: number[] = [];
  for (let i = Math.ceil(lo / step - 1e-9); i * step <= hi + step * 1e-9 && out.length < 30; i++) out.push(tidy(i * step));
  return out;
}
const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
export function frame(x1: number, x2: number, lo: number, hi: number, inner: (X: (x: number) => number, Y: (y: number) => number) => string, legend: string[] = []) {
  const [W, H, L, R, T, B] = [640, 420, 52, 12, 12, 28 + (legend.length > 1 ? 20 : 0)];
  const X = (x: number) => fix(L + ((x - x1) / (x2 - x1)) * (W - L - R), 2);
  const Y = (y: number) => fix(H - B - ((y - lo) / (hi - lo)) * (H - T - B), 2);
  const label = (v: number) => (v !== 0 && (Math.abs(v) >= 1e5 || Math.abs(v) < 1e-3) ? v.toExponential(1).replace(/\.0e/, 'e') : String(v));
  const grid = [
    ...ticks(x1, x2).map((x) => `<path d="M${X(x)} ${T}V${H - B}" stroke="${x === 0 ? '#4e5f67' : '#d9e3e7'}"/><text x="${X(x)}" y="${H - B + 16}" text-anchor="middle">${label(x)}</text>`),
    ...ticks(lo, hi).map((y) => `<path d="M${L} ${Y(y)}H${W - R}" stroke="${y === 0 ? '#4e5f67' : '#d9e3e7'}"/><text x="${L - 6}" y="${Y(y) + 4}" text-anchor="end">${label(y)}</text>`),
  ].join('');
  const key = legend.length > 1 ? legend.map((l, i) => `<text x="${L + i * 98}" y="${H - 6}" fill="${HUES[i]}">${esc(l.length > 15 ? `${l.slice(0, 14)}…` : l)}</text>`).join('') : '';
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" font-family="sans-serif" font-size="11" fill="#4e5f67"><rect width="${W}" height="${H}" fill="#fff"/><clipPath id="c"><rect x="${L}" y="${T}" width="${W - L - R}" height="${H - T - B}"/></clipPath>${grid}<g clip-path="url(#c)">${inner(X, Y)}</g>${key}</svg>`;
}
export function plot(xs: number[], curves: number[][], lo: number, hi: number, names: string[]) {
  const span = hi - lo;
  return frame(xs[0], xs[xs.length - 1], lo, hi, (X, Y) =>
    curves.map((ys, k) => {
      let d = '';
      let pen = false;
      ys.forEach((y, i) => {
        const ok = Number.isFinite(y);
        // A leap across the whole view between samples is an asymptote, not a line.
        const leap = pen && i > 0 && Math.abs(y - ys[i - 1]) > span * 1.5 && Math.sign(y - (lo + hi) / 2) !== Math.sign(ys[i - 1] - (lo + hi) / 2);
        if (!ok) return void (pen = false);
        const at = Math.max(lo - span * 5, Math.min(hi + span * 5, y));
        d += `${pen && !leap ? 'L' : 'M'}${X(xs[i])} ${Y(at)}`;
        pen = true;
      });
      return `<path d="${d}" fill="none" stroke="${HUES[k]}" stroke-width="2"/>`;
    }).join(''), names);
}
function scatter(x: number[], y: number[], a: number, b: number) {
  const pad = (lo: number, hi: number): [number, number] => (hi > lo ? [lo - (hi - lo) * 0.08, hi + (hi - lo) * 0.08] : [lo - 1, hi + 1]);
  const [x1, x2] = pad(Math.min(...x), Math.max(...x));
  const [y1, y2] = pad(Math.min(...y), Math.max(...y));
  return frame(x1, x2, y1, y2, (X, Y) => `<path d="M${X(x1)} ${Y(a + b * x1)}L${X(x2)} ${Y(a + b * x2)}" stroke="${HUES[1]}" stroke-width="2"/>${x.map((v, i) => `<circle cx="${X(v)}" cy="${Y(y[i])}" r="4" fill="${HUES[0]}"/>`).join('')}`);
}

type Bool = (env: Record<string, boolean>) => boolean;
export function boolean(source: string): { vars: string[]; fn: Bool } {
  if (source.length > 1000) throw new Error('Keep the expression under 1,000 characters.');
  const words: Record<string, string> = { and: '&', or: '|', not: '!', xor: '^', nand: '↑', nor: '↓', implies: '→', iff: '↔', '&&': '&', '||': '|', '∧': '&', '·': '&', '*': '&', '∨': '|', '+': '|', '~': '!', '¬': '!', '⊕': '^', '->': '→', '=>': '→', '<->': '↔', '<=>': '↔', '==': '↔', '=': '↔' };
  const tokens = (source.match(/[a-z_]\w*|<->|<=>|->|=>|&&|\|\||==|\S/gi) ?? []).map((t) => (Object.hasOwn(words, t.toLowerCase()) ? words[t.toLowerCase()] : t));
  const vars = new Set<string>();
  let i = 0;
  const level = (ops: Record<string, (a: boolean, b: boolean) => boolean>, next: () => Bool): (() => Bool) => () => {
    let a = next();
    while (tokens[i] !== undefined && Object.hasOwn(ops, tokens[i])) {
      const f = ops[tokens[i++]];
      const l = a;
      const r = next();
      a = (v) => f(l(v), r(v));
    }
    return a;
  };
  const atom = (): Bool => {
    const t = tokens[i++];
    if (t === undefined) throw new Error('The expression ends too early.');
    if (t === '!') {
      const x = atom();
      return (v) => !x(v);
    }
    if (t === '(') {
      const x = iff();
      if (tokens[i++] !== ')') throw new Error('Add a closing bracket.');
      return x;
    }
    if (/^(1|true)$/i.test(t)) return () => true;
    if (/^(0|false)$/i.test(t)) return () => false;
    if (!/^[a-z_]\w*$/i.test(t)) throw new Error(`“${t}” cannot be used there.`);
    vars.add(t);
    return (v) => v[t];
  };
  const and = level({ '&': (a, b) => a && b, '↑': (a, b) => !(a && b) }, atom);
  const xor = level({ '^': (a, b) => a !== b }, and);
  const or = level({ '|': (a, b) => a || b, '↓': (a, b) => !(a || b) }, xor);
  // Implication groups from the right.
  const imp = (): Bool => {
    const a = or();
    if (tokens[i] !== '→') return a;
    i++;
    const b = imp();
    return (v) => !a(v) || b(v);
  };
  const iff = level({ '↔': (a, b) => a === b }, imp);
  const fn = iff();
  if (i < tokens.length) throw new Error(tokens[i] === ')' ? 'There is a closing bracket without an opening one.' : `“${tokens[i]}” cannot be used there.`);
  if (vars.size > 10) throw new Error('Use at most ten variables.');
  return { vars: [...vars].sort(), fn };
}

export default specs;
