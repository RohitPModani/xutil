import { area, check, fix, linesOf, num, numberList, percent, pos, randomInt, select, showNumber, text, unit, type Cell, type Out, type Specs } from './engine';
import { eliminate, factorise, isPrime, parseFraction, parseMatrix, plot, tInv, tTwoTail } from './math';
import { compile } from '../utils/expression';

const nan = Number.isNaN;
const sig = (v: number, d = 8): string => {
  if (!Number.isFinite(v)) throw new Error('The result is out of range. Check the size of the numbers.');
  const x = Number(v.toPrecision(d));
  return Math.abs(x) >= 1e15 || (x !== 0 && Math.abs(x) < 1e-6) ? String(x) : showNumber(x);
};
const big = (s: string, what = 'number', digits = 300): bigint => {
  const t = s.trim().replace(/[\s,_]/g, '').replace('−', '-');
  if (!/^-?\d+$/.test(t)) throw new Error(`Enter a whole ${what}, such as 42.`);
  if (t.length > digits) throw new Error(`Use at most ${digits} digits.`);
  return BigInt(t);
};
const mod = (a: bigint, m: bigint) => ((a % m) + m) % m;
const gcd = (a: bigint, b: bigint): bigint => (b ? gcd(b, a % b) : a < 0n ? -a : a);
const inverse = (a: bigint, m: bigint): bigint | null => {
  let [r0, r1, x0, x1] = [mod(a, m), m, 1n, 0n];
  while (r1) {
    const q = r0 / r1;
    [r0, r1, x0, x1] = [r1, r0 - q * r1, x1, x0 - q * x1];
  }
  return r0 === 1n ? mod(x0, m) : null;
};
const power = (a: bigint, e: bigint, m: bigint) => {
  let [r, b] = [1n % m, mod(a, m)];
  for (; e > 0n; e >>= 1n) {
    if (e & 1n) r = (r * b) % m;
    b = (b * b) % m;
  }
  return r;
};
const commas = (n: bigint | string) => String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
const whole = (n: bigint): Cell => (String(n).length > 60 ? { show: `${String(n).slice(0, 25)}…${String(n).slice(-25)} (${String(n).length} digits)`, copy: String(n) } : { show: commas(n), copy: String(n) });

/** Coefficients from the highest power down, from "1, -3, 2" or "x^2 - 3x + 2". */
export function polynomial(s: string): number[] {
  const t = s.replace(/−/g, '-').replace(/\*|\s*$/g, '').trim();
  if (!t) throw new Error('Enter a polynomial, such as x^2 - 3x + 2.');
  let c: number[];
  if (!/x/i.test(t)) {
    c = numberList(t);
  } else {
    const terms = t.replace(/\s+/g, '').replace(/(?<![\^e])-/gi, '+-').split('+').filter(Boolean);
    const by = new Map<number, number>();
    for (const term of terms) {
      const m = /^(-?)(\d*\.?\d*(?:e-?\d+)?)(x(?:\^(\d+))?)?$/i.exec(term);
      if (!m || (!m[2] && !m[3]) || m[2] === '.') throw new Error(`“${term.slice(0, 20)}” is not a term. Write terms like 3x^2, -x or 5.`);
      const p = m[3] ? Number(m[4] ?? 1) : 0;
      if (p > 60) throw new Error('Use powers up to 60.');
      by.set(p, (by.get(p) ?? 0) + (m[1] ? -1 : 1) * (m[2] ? Number(m[2]) : 1));
    }
    const d = Math.max(...by.keys());
    c = Array.from({ length: d + 1 }, (_, i) => by.get(d - i) ?? 0);
  }
  while (c.length > 1 && c[0] === 0) c = c.slice(1);
  if (c.length > 61) throw new Error('Use powers up to 60.');
  if (c.some((x) => Math.abs(x) > 1e100)) throw new Error('The coefficients are too large.');
  return c;
}
const writePoly = (c: number[]) => {
  const out = c.map((v, i) => {
    const p = c.length - 1 - i;
    if (!v) return '';
    const a = Math.abs(v);
    return `${v < 0 ? '- ' : '+ '}${a === 1 && p ? '' : Number(a.toPrecision(10))}${p ? 'x' : ''}${p > 1 ? `^${p}` : ''}`;
  }).filter(Boolean).join(' ');
  return out.replace(/^\+ /, '').replace(/^- /, '-') || '0';
};
type Z = [number, number];
/** All complex roots at once by Aberth's method. Expects no repeated roots. */
function simpleRoots(input: number[]): Z[] {
  let c = [...input];
  const zeros: Z[] = [];
  while (c.length > 1 && c[c.length - 1] === 0) {
    zeros.push([0, 0]);
    c = c.slice(0, -1);
  }
  const n = c.length - 1;
  if (n < 1) return zeros;
  const a = c.map((x) => x / c[0]);
  const radius = Math.max(...a.slice(1).map((x, i) => Math.abs(x) ** (1 / (i + 1))));
  const z: Z[] = Array.from({ length: n }, (_, i) => [radius * Math.cos((2 * Math.PI * i) / n + 0.4), radius * Math.sin((2 * Math.PI * i) / n + 0.4)]);
  const mul = ([a1, b1]: Z, [a2, b2]: Z): Z => [a1 * a2 - b1 * b2, a1 * b2 + b1 * a2];
  const div = ([a1, b1]: Z, [a2, b2]: Z): Z => { const d = a2 * a2 + b2 * b2; return [(a1 * a2 + b1 * b2) / d, (b1 * a2 - a1 * b2) / d]; };
  for (let it = 0; it < 500; it++) {
    let move = 0;
    for (let i = 0; i < n; i++) {
      let [p, q]: [Z, Z] = [[1, 0], [0, 0]];
      for (let k = 1; k <= n; k++) {
        const t = mul(q, z[i]);
        q = [t[0] + p[0], t[1] + p[1]];
        const u = mul(p, z[i]);
        p = [u[0] + a[k], u[1]];
      }
      if (p[0] === 0 && p[1] === 0) continue;
      const r = div(p, q);
      let s: Z = [0, 0];
      for (let j = 0; j < n; j++) if (j !== i) {
        const d = div([1, 0], [z[i][0] - z[j][0], z[i][1] - z[j][1]]);
        s = [s[0] + d[0], s[1] + d[1]];
      }
      const t = mul(r, s);
      const w = div(r, [1 - t[0], -t[1]]);
      if (!Number.isFinite(w[0]) || !Number.isFinite(w[1])) continue;
      z[i] = [z[i][0] - w[0], z[i][1] - w[1]];
      move = Math.max(move, Math.hypot(...w) / Math.max(1e-300, Math.hypot(...z[i])));
    }
    if (move < 1e-15) break;
  }
  return [...zeros, ...z.map(([x, y]): Z => [Math.abs(x) < 1e-9 * Math.abs(y) ? 0 : x, Math.abs(y) < 1e-7 * Math.max(Math.abs(x), 1e-12 * radius) ? 0 : y])].sort((p, q) => p[0] - q[0] || q[1] - p[1]);
}

/** Exact square-free split, so that repeated roots come out exactly repeated. */
export function polyRoots(input: number[]): Z[] {
  const sort = (z: Z[]) => z.sort((p, q) => p[0] - q[0] || q[1] - p[1]);
  if (input.length < 3 || input.length > 31) return sort(simpleRoots(input));
  const parts = input.map((v) => /^(-?)(\d+)(?:\.(\d+))?(?:e([+-]\d+))?$/.exec(String(v))!);
  const down = Math.max(...parts.map((m) => (m[3]?.length ?? 0) - Number(m[4] ?? 0)), 0);
  if (down > 60) return sort(simpleRoots(input));
  const prim = (c: bigint[]) => {
    const i = c.findIndex((v) => v !== 0n);
    if (i < 0) return [];
    const g = c.reduce((a, b) => gcd(a, b), 0n);
    return c.slice(i).map((v) => v / g);
  };
  const divide = (a: bigint[], b: bigint[]) => {
    const [r, q]: [bigint[], bigint[]] = [[...a], []];

    for (let i = 0; i <= a.length - b.length; i++) {
      // Pseudo-division: scale up whenever the leading term does not divide.
      if (r[i] % b[0]) {
        const k = b[0] / gcd(r[i], b[0]);

        for (let j = 0; j < r.length; j++) r[j] *= k;
        for (let j = 0; j < q.length; j++) q[j] *= k;
      }
      const t = r[i] / b[0];
      q.push(t);
      b.forEach((v, j) => (r[i + j] -= t * v));
    }
    return { q: prim(q), r: prim(r.slice(Math.max(0, a.length - b.length + 1))) };
  };
  const common = (a: bigint[], b: bigint[]) => {
    while (b.length) [a, b] = [b, a.length < b.length ? a : divide(a, b).r];
    return a;
  };
  const f = prim(parts.map((m) => BigInt(m[1] + m[2] + (m[3] ?? '')) * 10n ** BigInt(down - (m[3]?.length ?? 0) + Number(m[4] ?? 0))));
  let c = common(f, prim(f.slice(0, -1).map((v, i) => v * BigInt(f.length - 1 - i))));
  if (c.length < 2) return sort(simpleRoots(input));
  let w = divide(f, c).q;
  const out: Z[] = [];
  for (let times = 1; w.length > 1; times++) {
    const y = common(w, c);
    const factor = divide(w, y).q;
    if (factor.length > 1) {
      const bits = Math.max(0, Math.max(...factor.map((v) => v.toString(2).length)) - 900);
      const z = simpleRoots(factor.map((v) => Number(v / 2n ** BigInt(bits))));
      for (let i = 0; i < times; i++) out.push(...z);
    }
    w = y;
    c = divide(c, y).q;
  }
  return sort(out);
}
const zText = ([x, y]: Z, clean: (v: number) => number, d: number) => {
  const [a, b] = [clean(x), clean(y)];
  if (!b) return sig(a, d);
  const im = `${Math.abs(b) === 1 ? '' : sig(Math.abs(b), d)}i`;
  return a ? `${sig(a, d)} ${b < 0 ? '-' : '+'} ${im}` : `${b < 0 ? '-' : ''}${im}`;
};

/** Upper tail of chi-square: the regularised incomplete gamma function Q(k/2, x/2). */
export function chiTail(x: number, k: number): number {
  if (x <= 0) return 1;
  const [a, y] = [k / 2, x / 2];
  const lg = (v: number) => {
    const g = [76.18009172947146, -86.50532032941678, 24.01409824083091, -1.231739572450155, 0.1208650973866179e-2, -0.5395239384953e-5];
    let s = 1.000000000190015;
    g.forEach((c, i) => (s += c / (v + 1 + i)));
    return (v + 0.5) * Math.log(v + 5.5) - v - 5.5 + Math.log((2.5066282746310007 * s) / v);
  };
  const front = Math.exp(-y + a * Math.log(y) - lg(a));
  if (y < a + 1) {
    let [sum, t] = [1 / a, 1 / a];
    for (let n = 1; n < 10000 && Math.abs(t) > Math.abs(sum) * 1e-16; n++) sum += t *= y / (a + n);
    return Math.max(0, 1 - sum * front);
  }
  let b = y + 1 - a;
  let c = 1e300;
  let d = 1 / b;
  let h = d;
  for (let i = 1; i < 10000; i++) {
    const an = -i * (i - a);
    b += 2;
    d = 1 / (an * d + b || 1e-300);
    c = b + an / c || 1e-300;
    h *= d * c;
    if (Math.abs(d * c - 1) < 1e-15) break;
  }
  return Math.min(1, front * h);
}
const pText = (p: number) => (p < 0.0001 ? 'Below 0.0001' : fix(p, 4));

const fn = (source: string) => {
  const f = compile(source.replace(/^\s*(?:y|f\s*\(\s*x\s*\))\s*=/i, ''), { variables: ['x'] });
  return (x: number) => {
    try {
      return f({ x });
    } catch {
      return NaN;
    }
  };
};
/** Adaptive Gauss–Kronrod (7, 15). */
const KX = [0.9914553711208126, 0.9491079123427585, 0.8648644233597691, 0.7415311855993945, 0.5860872354676911, 0.4058451513773972, 0.20778495500789848, 0];
const KW = [0.022935322010529224, 0.06309209262997856, 0.10479001032225019, 0.14065325971552592, 0.1690047266392679, 0.19035057806478542, 0.20443294007529889, 0.20948214108472782];
const GW = [0.1294849661688697, 0.27970539148927664, 0.3818300505051189, 0.4179591836734694];
export function integrate(f: (x: number) => number, a: number, b: number): { value: number; error: number } {
  const rule = (l: number, r: number) => {
    const [c, h] = [(l + r) / 2, (r - l) / 2];
    let [k, g] = [0, 0];
    KX.forEach((x, i) => {
      const y = i === 7 ? f(c) : f(c - h * x) + f(c + h * x);
      k += KW[i] * y;
      if (i % 2) g += GW[(i - 1) / 2] * y;
    });
    return { l, r, v: k * h, e: Math.abs(k - g) * Math.abs(h) };
  };
  const parts = [rule(a, b)];
  for (let i = 0; i < 2000; i++) {
    const total = parts.reduce((s, p) => s + p.v, 0);
    const error = parts.reduce((s, p) => s + p.e, 0);
    if (!Number.isFinite(total)) throw new Error('The function has no value somewhere in this range, or grows without limit.');
    if (error <= Math.max(1e-13, Math.abs(total) * 1e-12)) break;
    const w = parts.reduce((m, p, j) => (p.e > parts[m].e ? j : m), 0);
    const { l, r } = parts[w];
    const m = (l + r) / 2;
    if (m === l || m === r) break;
    parts.splice(w, 1, rule(l, m), rule(m, r));
  }
  return { value: parts.reduce((s, p) => s + p.v, 0), error: parts.reduce((s, p) => s + p.e, 0) };
}

/** floor(value × 10^d) for the constants, with guard digits. */
const isqrt = (n: bigint) => {
  let x = 1n << BigInt((n.toString(2).length + 1) >> 1);
  for (;;) {
    const y = (x + n / x) >> 1n;
    if (y >= x) return x;
    x = y;
  }
};
const arctanInv = (k: bigint, one: bigint) => {
  let [t, s, n] = [one / k, one / k, 1n];
  for (const k2 = k * k; t; ) {
    t = -t / k2;
    n += 2n;
    s += t / n;
  }
  return s;
};
const CONSTANT: Record<string, (one: bigint) => bigint> = {
  pi: (o) => 4n * (4n * arctanInv(5n, o) - arctanInv(239n, o)),
  e: (o) => { let [s, t] = [o, o]; for (let n = 1n; t; n++) s += t /= n; return s; },
  phi: (o) => (o + isqrt(5n * o * o)) / 2n,
  sqrt2: (o) => isqrt(2n * o * o),
  sqrt3: (o) => isqrt(3n * o * o),
  ln2: (o) => { let [s, t] = [0n, (2n * o) / 3n]; for (let n = 1n; t; n += 2n) { s += t / n; t /= 9n; } return s; },
};

const LSYS: Record<string, [axiom: string, rules: Record<string, string>, angle: number, max: number, draw?: string]> = {
  koch: ['F--F--F', { F: 'F+F--F+F' }, 60, 6],
  sierpinski: ['F-G-G', { F: 'F-G+F+G-F', G: 'GG' }, 120, 8],
  dragon: ['F', { F: 'F+G', G: 'F-G' }, 90, 14],
  hilbert: ['A', { A: '+BF-AFA-FB+', B: '-AF+BFB+FA-' }, 90, 7],
  gosper: ['F', { F: 'F-G--G+F++FF+G-', G: '+F-GG--G-F++F+G' }, 60, 5],
  levy: ['F', { F: '+F--F+' }, 45, 14],
  plant: ['X', { X: 'F+[[X]-X]-F[-FX]+X', F: 'FF' }, 25, 6],
  tree: ['F', { F: 'G[+F]-F', G: 'GG' }, 45, 10],
};

const labelled = (s: string, name: string): number[] => {
  try {
    const v = numberList(s);
    if (v.length < 2) throw new Error();
    return v;
  } catch {
    throw new Error(`${name} needs at least two numbers.`);
  }
};
const stats = (v: number[]) => {
  const m = v.reduce((a, b) => a + b, 0) / v.length;
  return { n: v.length, m, s2: v.reduce((a, b) => a + (b - m) ** 2, 0) / (v.length - 1) };
};

const specs: Specs = {
  'modular-arithmetic-calculator': {
    lead: false,
    fields: [text('a', 'a', '7'), text('b', 'b', '560'), text('m', 'Modulus m', '561')],
    run: ({ s }) => {
      const [a, b, m] = [big(s.a), big(s.b), big(s.m, 'modulus')];
      if (m < 1n) throw new Error('The modulus must be 1 or more.');
      const inv = inverse(a, m);
      const bi = inverse(b, m);
      const rows: [string, Cell][] = [['a mod m', whole(mod(a, m))], ['a + b', whole(mod(a + b, m))], ['a − b', whole(mod(a - b, m))], ['a × b', whole(mod(a * b, m))], ['a to the power b', b >= 0n ? whole(power(a, b, m)) : inv === null ? 'None, a has no inverse' : whole(power(inv, -b, m))], ['a ÷ b', bi === null ? 'None, b has no inverse' : whole(mod(a * bi, m))], ['Inverse of a', inv === null ? `None, a and m share the factor ${gcd(a, m)}` : whole(inv)]];
      if (inv !== null && m > 1n && m < 10n ** 12n) {
        const phi = [...factorise(m)].reduce((x, [p]) => (x / p) * (p - 1n), m);
        let o = phi;
        if (phi > 1n) for (const [p] of factorise(phi)) while (o % p === 0n && power(a, o / p, m) === 1n) o /= p;
        rows.push(['Totient φ(m)', whole(phi)], ['Order of a', whole(o)]);
      }
      return { rows };
    },
    about: {
      seo: 'Modular Arithmetic Calculator: Power, Inverse',
      intro: 'A modular arithmetic calculator for sums, products, division, inverses and huge powers modulo m, with Euler’s totient and the order of a number.',
      notes: ['Numbers can have up to 300 digits. Powers are found by repeated squaring, so even enormous exponents take no time.', 'An inverse exists only if a and m have no factor in common.', 'Results always lie between 0 and m − 1, also for negative numbers.', 'Totient and order are given for moduli below 10¹².'],
      example: '7^560 mod 561\n1',
      faq: [['What is a modular inverse?', 'The number that gives 1 when multiplied by a and reduced modulo m. It stands in for division.'], ['Where is this used?', 'In cryptography such as RSA, in check digits, hash tables and calendar sums.'], ['Why is 561 special?', 'It passes Fermat’s prime test for every number it shares no factor with, although 561 = 3 × 11 × 17. Such numbers are named after Carmichael.']],
    },
  },
  'chinese-remainder-theorem-calculator': {
    fields: [area('a', 'Remainder and modulus, one pair per line', '2 mod 3\n3 mod 5\n2 mod 7', { rows: 5 })],
    run: ({ s }) => {
      const list = linesOf(s.a).filter((l) => l.trim()).map((l) => {
        const m = /^(?:x\s*[≡=]+\s*)?(-?\d{1,60})\s*(?:\(?\s*mod\s*|[,;\s]\s*)(\d{1,60})\s*\)?$/i.exec(l.trim());
        if (!m || BigInt(m[2]) < 1n) throw new Error(`Write “${l.trim().slice(0, 30)}” like this: 2 mod 3.`);
        return [BigInt(m[1]), BigInt(m[2])] as const;
      });
      if (list.length > 50) throw new Error('Use at most 50 lines.');
      let [x, M] = [0n, 1n];
      const rows: Cell[][] = [];
      for (const [r, m] of list) {
        const g = gcd(M, m);
        if (mod(r - x, g) !== 0n) throw new Error(`There is no solution: x ≡ ${mod(r, m)} (mod ${m}) contradicts the lines above it.`);
        const step = m / g;
        const k = step === 1n ? 0n : mod(((r - x) / g) * inverse(M / g, step)!, step);
        x += M * k;
        M *= step;
        x = mod(x, M);
        rows.push([`${mod(r, m)} mod ${m}`, commas(x), commas(M)]);
      }
      return { rows: [['Smallest x', whole(x)], ['Repeats every', whole(M)], ['All solutions', `${String(x).slice(0, 60)} + ${String(M).slice(0, 60)}k`]], table: { caption: 'Step by step', head: ['Condition', 'x so far', 'Repeats every'], rows } };
    },
    about: {
      seo: 'Chinese Remainder Theorem Calculator',
      intro: 'A Chinese remainder theorem calculator that finds the number with given remainders, for any number of conditions and also for moduli with common factors.',
      notes: ['Conditions are merged one after another, and the table shows each step.', 'If the moduli share factors there may be no solution. Then the line that contradicts is named.', 'Remainders may be negative or larger than the modulus.'],
      example: '2 mod 3, 3 mod 5, 2 mod 7\nx = 23, repeats every 105',
      faq: [['Where does the name come from?', 'From the Chinese text Sunzi Suanjing of the 3rd to 5th century, which asks for the number in the example.'], ['What is it good for?', 'Finding when several cycles meet, speeding up RSA, and computing with very large numbers.'], ['Are there other solutions?', 'Yes, add or subtract the repeat length as often as you like.']],
    },
  },
  'continued-fraction-calculator': {
    fields: [text('x', 'Number', 'pi', { hint: '3.245, 415/93, or an expression such as sqrt(2).' }), num('n', 'Terms at most', 12, { min: 1, max: 40, int: true })],
    run: ({ n, s }) => {
      const terms: bigint[] = [];
      let value: number;
      let exact = true;
      const src = s.x.trim();
      let f: { n: bigint; d: bigint } | null = null;
      try { f = parseFraction(src); } catch { /* an expression */ }
      const root = /^(?:sqrt\s*\(?\s*|√\s*\(?\s*)(\d{1,12})\s*\)?$/i.exec(src);
      if (f) {
        let [a, b] = f.d < 0n ? [-f.n, -f.d] : [f.n, f.d];
        value = Number(a) / Number(b);
        while (b && terms.length < n.n) {
          const q = (a - mod(a, b)) / b;
          terms.push(q);
          [a, b] = [b, a - q * b];
        }
        exact = !b;
      } else if (root) {
        const N = BigInt(root[1]);
        const a0 = isqrt(N);
        value = Math.sqrt(Number(N));
        let [m, d, a] = [0n, 1n, a0];
        terms.push(a0);
        exact = a0 * a0 === N;
        while (!exact && terms.length < n.n) {
          m = d * a - m;
          d = (N - m * m) / d;
          a = (a0 + m) / d;
          terms.push(a);
        }
      } else {
        value = compile(src, { variables: [] })({});
        if (!Number.isFinite(value) || Math.abs(value) > 1e15) throw new Error('Enter a number of up to 15 digits.');
        let x = value;
        let [h, k] = [1, 0];
        // Stop where rounding of the 16-digit value would show.
        while (terms.length < n.n) {
          const q = Math.floor(x);
          terms.push(BigInt(q));
          [h, k] = [q * h + k, h];
          if (x - q < 1e-9 || h * h > 1e14) { exact = x - q < 1e-9; break; }
          x = 1 / (x - q);
          exact = false;
        }
      }
      let [p0, p1, q0, q1] = [1n, terms[0], 0n, 1n];
      const rows = terms.map((t, i) => {
        if (i) [p0, p1, q0, q1] = [p1, t * p1 + p0, q1, t * q1 + q0];
        const v = Number(p1) / Number(q1);
        return [String(t), `${p1}/${q1}`, sig(v, 12), i === terms.length - 1 && exact ? '0' : (v - value).toExponential(2)];
      });
      const t = terms.map(String);
      return { rows: [['Continued fraction', `[${t[0]}${t.length > 1 ? `; ${t.slice(1).join(', ')}` : ''}${exact ? '' : ', …'}]`], ['Best fraction here', `${p1}/${q1}`], ['Ends', exact ? 'Yes, the number is a fraction' : 'Not within these terms']], table: { caption: 'Approximations', head: ['Term', 'Fraction', 'Value', 'Error'], rows } };
    },
    about: {
      seo: 'Continued Fraction Calculator with Convergents',
      intro: 'A continued fraction calculator that expands fractions, square roots and constants such as pi, and lists the best approximations with their errors.',
      notes: ['Each fraction in the table is the best one with a denominator that small.', 'Fractions and square roots are expanded exactly. Other numbers have 16 digits, so the list stops before rounding shows.', 'Square roots repeat: √2 is [1; 2, 2, 2, …].'],
      example: 'pi\n[3; 7, 15, 1, 292, …], 355/113',
      faq: [['Why is 355/113 so good for pi?', 'The next term, 292, is very large, so stopping just before it leaves a tiny error.'], ['What are they used for?', 'For gear ratios, calendars, musical tuning, and for solving Pell’s equation.'], ['Which number is hardest to approximate?', 'The golden ratio, because all its terms are 1.']],
    },
  },
  'egyptian-fraction-calculator': {
    fields: [text('x', 'Fraction', '7/15')],
    run: ({ s }) => {
      const f = parseFraction(s.x);
      const g = gcd(f.n, f.d);
      let [a, b] = [f.n / g, f.d / g];
      if (b < 0n) [a, b] = [-a, -b];
      if (a <= 0n) throw new Error('Enter a fraction above zero.');
      if (String(a).length > 12 || String(b).length > 12) throw new Error('Use at most 12 digits above and below the line.');
      const w = a / b;
      a %= b;
      const parts: bigint[] = [];
      const [a0, b0] = [a, b];
      while (a) {
        const d = (b + a - 1n) / a;
        parts.push(d);
        [a, b] = [a * d - b, b * d];
        const k = gcd(a, b);
        [a, b] = [a / k, b / k];
        if (String(d).length > 3000) throw new Error('The denominators grow beyond 3,000 digits. Try a simpler fraction.');
      }
      // Shortest form with small denominators, for ordinary fractions.
      let best: number[] | null = null;
      if (b0 <= 1000n && a0) {
        const small = (x: number, y: number): number => (y ? small(y, x % y) : x);
        // Every sum with that many parts; the one with the smallest last denominator wins.
        const seek = (n: number, d: number, min: number, left: number, had: number[]) => {
          const cap = best ? best[best.length - 1] - 1 : 5000;
          if (left === 1) {
            if (d % n === 0 && d / n >= min && d / n <= cap) best = [...had, d / n];
            return;
          }
          for (let x = Math.max(min, Math.ceil(d / n)); x <= Math.min(cap, (left * d) / n); x++) {
            const [p, q] = [n * x - d, d * x];
            if (p <= 0) continue;
            const k = small(p, q);
            seek(p / k, q / k, x + 1, left - 1, [...had, x]);
          }
        };
        for (let l = 1; l <= Math.min(3, parts.length) && !best; l++) seek(Number(a0), Number(b0), 2, l, []);
      }
      const write = (p: (bigint | number)[]) => [...(w ? [String(w)] : []), ...p.map((d) => `1/${d}`)].join(' + ') || '0';
      const long = write(parts);
      return { rows: [['Greedy method', { show: long.length > 300 ? `${long.slice(0, 300)}…` : long, copy: long }], ['Parts', parts.length], ...((best && String(best) !== String(parts) ? [['With smaller denominators', write(best)]] : []) as [string, Cell][])] };
    },
    about: {
      seo: 'Egyptian Fraction Calculator',
      intro: 'An Egyptian fraction calculator that writes any fraction as a sum of different unit fractions, with the greedy method and a neater form if there is one.',
      notes: ['The greedy method takes the largest unit fraction that fits, again and again. Fibonacci described it in 1202.', 'It always ends, but the denominators can get very long.', 'For denominators up to 1,000 the form with the fewest parts, up to three, and the smallest denominators is searched as well.'],
      example: '5/121\n1/33 + 1/121 + 1/363',
      faq: [['Why did the Egyptians write fractions like this?', 'They only had signs for unit fractions, and for two thirds. It is handy for sharing loaves fairly.'], ['Is the result unique?', 'No. Every fraction has endlessly many such forms.'], ['What is still unsolved?', 'Whether 4/n can always be written with three parts, known as the Erdős–Straus conjecture.']],
    },
  },
  'number-properties-checker': {
    fields: [text('x', 'Whole number', '496')],
    run: ({ s }) => {
      const n = big(s.x);
      if (n < 1n || n >= 10n ** 15n) throw new Error('Enter a whole number from 1 to 999,999,999,999,999.');
      const f = n > 1n ? [...factorise(n)] : [];
      const count = f.reduce((a, [, e]) => a * (e + 1), 1);
      const sum = f.reduce((a, [p, e]) => (a * (p ** BigInt(e + 1) - 1n)) / (p - 1n), 1n);
      const aliquot = sum - n;
      const phi = f.reduce((a, [p]) => (a / p) * (p - 1n), n);
      const d = String(n);
      const square = (x: bigint) => isqrt(x) ** 2n === x;
      const cube = BigInt(Math.round(Math.cbrt(Number(n)))) ** 3n === n;
      let h = n;
      const seen = new Set<bigint>();
      while (h !== 1n && !seen.has(h)) {
        seen.add(h);
        h = [...String(h)].reduce((a, c) => a + BigInt(c) ** 2n, 0n);
      }
      const digits = [...d].map(BigInt);
      const yes = (b: boolean) => (b ? 'Yes' : 'No');
      const kind = aliquot === n ? 'Perfect' : aliquot > n ? 'Abundant' : 'Deficient';
      let friend = '';
      if (aliquot > 1n && aliquot !== n) {
        const back = [...factorise(aliquot)].reduce((a, [p, e]) => (a * (p ** BigInt(e + 1) - 1n)) / (p - 1n), 1n) - aliquot;
        if (back === n) friend = ` with ${commas(aliquot)}`;
      }
      let steps = 0;
      for (let c = n; c !== 1n && steps < 5000; steps++) c = c % 2n ? 3n * c + 1n : c / 2n;
      const moebius = f.some(([, e]) => e > 1) ? 0 : f.length % 2 ? -1 : 1;
      return { rows: [['Factors', f.length ? f.map(([p, e]) => (e > 1 ? `${p}^${e}` : String(p))).join(' × ') : '1'], ['Prime', yes(n > 1n && isPrime(n))], ['Number of divisors', count], ['Sum of divisors', whole(sum)], ['Kind', kind], ['Amicable', friend ? `Yes${friend}` : 'No'], ['Totient φ', whole(phi)], ['Möbius µ', moebius], ['Square', yes(square(n))], ['Cube', yes(cube)], ['Triangular', square(8n * n + 1n) ? `Yes, number ${(isqrt(8n * n + 1n) - 1n) / 2n}` : 'No'], ['Fibonacci', yes(square(5n * n * n + 4n) || square(5n * n * n - 4n))], ['Power of two', yes((n & (n - 1n)) === 0n)], ['Happy', yes(h === 1n)], ['Armstrong (narcissistic)', yes(digits.reduce((a, c) => a + c ** BigInt(d.length), 0n) === n)], ['Harshad', yes(n % digits.reduce((a, c) => a + c, 0n) === 0n)], ['Palindrome', yes(d === [...d].reverse().join(''))], ['Collatz steps', steps]] };
    },
    about: {
      seo: 'Number Properties: Perfect, Happy, Armstrong',
      intro: 'A number properties checker that tells whether a number is prime, perfect, happy, triangular, Fibonacci, Armstrong and more, with divisors and totient.',
      notes: ['A number is perfect if its proper divisors add up to it, abundant if to more and deficient if to less.', 'A number is happy if adding the squares of its digits again and again ends at 1.', 'An Armstrong number equals the sum of its digits raised to the number of digits, such as 153 = 1³ + 5³ + 3³.'],
      example: '496\nPerfect, triangular (number 31)',
      faq: [['Which numbers are perfect?', '6, 28, 496, 8,128 and 33,550,336 are the first five. Nobody knows whether an odd one exists.'], ['What are amicable numbers?', 'Two numbers that are each the sum of the other’s proper divisors, such as 220 and 284.'], ['What is a Harshad number?', 'One that can be divided by the sum of its digits.']],
    },
  },
  'combinatorial-numbers-calculator': {
    lead: false,
    fields: [num('n', 'n', 10, { min: 0, max: 300, int: true }), num('k', 'k (for Stirling numbers)', 3, { min: 0, max: 300, int: true })],
    run: ({ n: { n, k } }) => {
      const row = (first: boolean) => {
        let r = [1n];
        for (let i = 1; i <= n; i++) r = Array.from({ length: i + 1 }, (_, j) => (r[j - 1] ?? 0n) + (r[j] ?? 0n) * BigInt(first ? i - 1 : j));
        return r;
      };
      const [s1, s2] = [row(true), row(false)];
      let cat = 1n;
      for (let i = 0; i < n; i++) cat = (cat * 2n * BigInt(2 * i + 1)) / BigInt(i + 2);
      let [d0, d1] = [1n, 0n];
      for (let i = 2; i <= n; i++) [d0, d1] = [d1, BigInt(i - 1) * (d0 + d1)];
      const parts = [1n, ...Array<bigint>(n).fill(0n)];
      for (let p = 1; p <= n; p++) for (let i = p; i <= n; i++) parts[i] += parts[i - p];
      return { rows: [['Catalan number', whole(cat)], ['Bell number', whole(s2.reduce((a, b) => a + b, 0n))], ['Partitions of n', whole(parts[n])], ['Derangements', whole(n === 0 ? 1n : d1)], [`Stirling, second kind S(${n}, ${k})`, whole(s2[k] ?? 0n)], [`Stirling, first kind c(${n}, ${k})`, whole(s1[k] ?? 0n)], ['Factorial', whole(s1.reduce((a, b) => a + b, 0n))]] };
    },
    about: {
      seo: 'Catalan, Bell and Stirling Number Calculator',
      intro: 'A combinatorial numbers calculator for Catalan, Bell and Stirling numbers, integer partitions and derangements up to n = 300, with every digit.',
      notes: ['Catalan: ways to place n pairs of brackets. Bell: ways to split n things into groups.', 'S(n, k) splits n things into exactly k groups, and c(n, k) arranges them in k circles.', 'Derangements are orders in which nothing stays in its place.'],
      example: 'n = 10, k = 3\nCatalan 16,796, Bell 115,975, S 9,330',
      faq: [['What is a real example of derangements?', 'Secret Santa: nobody may draw their own name. About 37% of all draws are fine.'], ['How do partitions differ from Bell numbers?', 'Partitions only count the sizes of the groups, Bell numbers also who is in which.'], ['Can I copy numbers with hundreds of digits?', 'Yes. Long ones are shortened on screen but copied in full.']],
    },
  },
  'pi-digits-generator': {
    fields: [select('c', 'Constant', [['pi', 'π (pi)'], ['e', 'e'], ['phi', 'φ (golden ratio)'], ['sqrt2', '√2'], ['sqrt3', '√3'], ['ln2', 'ln 2']]), num('n', 'Decimal places', 1000, { min: 1, max: 20000, int: true }), select('g', 'Groups', [['10', 'Of ten'], ['5', 'Of five'], ['0', 'None']]), text('f', 'Find digits', '999999', { optional: true, hint: 'Your birthday, for example.' })],
    run: ({ n, s }) => {
      const guard = 12;
      const v = String(CONSTANT[s.c](10n ** BigInt(n.n + guard))).padStart(n.n + guard + 1, '0');
      const all = v.slice(0, v.length - guard);
      const [w, d] = [all.slice(0, all.length - n.n), all.slice(-n.n)];
      const g = Number(s.g);
      const lines = g ? d.match(new RegExp(`.{1,${g * 5}}`, 'g'))!.map((l) => l.match(new RegExp(`.{1,${g}}`, 'g'))!.join(' ')) : [d];
      const find = s.f.replace(/\D/g, '');
      const at = find ? d.indexOf(find) : -1;
      return { rows: [['Decimal places', n.n], ...((find ? [[`“${find}” first at place`, at < 0 ? 'Not in these digits' : at + 1]] : []) as [string, Cell][]), ['Most common digit', [...'0123456789'].reduce((a, b) => (d.split(b).length > d.split(a).length ? b : a))]], text: g ? `${w}.\n${lines.join('\n')}` : `${w}.${d}`, textLabel: 'Digits', file: `${s.c}.txt` };
    },
    about: {
      seo: 'Pi Digits Generator: Up to 20,000 Places',
      intro: 'A pi digits generator that works out up to 20,000 decimal places of π, e, the golden ratio, √2, √3 or ln 2, and finds your birthday in them.',
      notes: ['The digits are calculated in your browser with whole-number arithmetic, not looked up. They are cut off, not rounded.', 'π uses Machin’s formula: 16 arctan(1/5) − 4 arctan(1/239).', 'Any six digits have a chance of about 2% to appear in the first 20,000 places.'],
      example: 'π to 10 places\n3.1415926535',
      faq: [['What is the Feynman point?', 'Six nines in a row that start at place 762 of π.'], ['How many digits does NASA use?', 'Fifteen are enough to steer a probe through the solar system.'], ['Does every number appear in π?', 'It is believed so, but nobody has proved it.']],
    },
  },
  'polynomial-roots-calculator': {
    lead: false,
    fields: [text('p', 'Polynomial', 'x^4 - 10x^3 + 35x^2 - 50x + 24', { hint: 'Or its coefficients: 1, -10, 35, -50, 24.' })],
    run: ({ s }) => {
      const c = polynomial(s.p);
      if (c.length < 2) throw new Error('There is no x in this, so there is nothing to solve.');
      const roots = polyRoots(c);
      const tidyRoot = (v: number) => { const r = Math.round(v * 1e6) / 1e6; return Math.abs(v - r) < 1e-9 * Math.max(1, Math.abs(v)) ? r : v; };
      const real = roots.filter((r) => r[1] === 0).length;
      return { rows: [['Polynomial', writePoly(c)], ['Degree', c.length - 1], ['Real roots', real], ['Sum of all roots', sig(-c[1] / c[0] || 0)], ['Product of all roots', sig((c[c.length - 1] / c[0]) * (c.length % 2 ? 1 : -1) || 0)]], text: roots.map((z) => zText(z, tidyRoot, 10)).join('\n'), textLabel: 'Roots' };
    },
    about: {
      seo: 'Polynomial Roots Calculator: Real and Complex',
      intro: 'A polynomial roots calculator that finds all real and complex zeros of any polynomial up to degree 60, from its formula or its coefficients.',
      notes: ['All roots are found together with Aberth’s method. A polynomial of degree n has exactly n roots, counting repeats.', 'Repeated roots are split off exactly first, up to degree 30, and listed as often as they occur.', 'For exact formulas use the quadratic or cubic equation solver.'],
      example: 'x^4 - 10x^3 + 35x^2 - 50x + 24\n1, 2, 3, 4',
      faq: [['Why do complex roots come in pairs?', 'With real coefficients, a + bi and a − bi always appear together.'], ['Is there a formula for degree 5?', 'No general one with roots. Abel proved that in 1824.'], ['How do I enter missing powers?', 'Leave them out in the formula, or write 0 in the list of coefficients.']],
    },
  },
  'polynomial-calculator': {
    lead: false,
    fields: [text('p', 'First polynomial', 'x^3 - 2x^2 - 4'), text('q', 'Second polynomial', 'x - 3'), num('x', 'Value at x =', 2, { min: -1e6, max: 1e6 })],
    run: ({ n, s }) => {
      const [p, q] = [polynomial(s.p), polynomial(s.q)];
      const L = Math.max(p.length, q.length);
      const pad = (c: number[]) => [...Array<number>(L - c.length).fill(0), ...c];
      const trim = (c: number[]) => { const i = c.findIndex((v) => v); return i < 0 ? [0] : c.slice(i); };
      const prod = Array<number>(p.length + q.length - 1).fill(0);
      p.forEach((a, i) => q.forEach((b, j) => (prod[i + j] += a * b)));
      let [quot, rest]: [number[] | null, number[]] = [null, p];
      if (q.some((v) => v)) {
        const r = [...p];
        quot = [];
        for (let i = 0; i <= p.length - q.length; i++) {
          const k = r[i] / q[0];
          quot.push(k);
          q.forEach((b, j) => (r[i + j] -= k * b));
        }
        const size = Math.max(...p.map(Math.abs));
        rest = trim(r.slice(Math.max(0, p.length - q.length + 1)).map((v) => (Math.abs(v) < 1e-12 * size ? 0 : v)));
        if (!quot.length) quot = [0];
        if (q.length === 1) rest = [0];
      }
      const at = (c: number[]) => c.reduce((a, v) => a * n.x + v, 0);
      const der = p.length > 1 ? p.slice(0, -1).map((v, i) => v * (p.length - 1 - i)) : [0];
      const int = [...p.map((v, i) => v / (p.length - i)), 0];
      return { rows: [['Sum', writePoly(trim(pad(p).map((v, i) => v + pad(q)[i])))], ['Difference', writePoly(trim(pad(p).map((v, i) => v - pad(q)[i])))], ['Product', writePoly(prod)], ['Quotient', quot ? writePoly(trim(quot)) : 'None, the second one is zero'], ['Remainder', quot ? writePoly(rest) : '–'], ['Derivative of the first', writePoly(trim(der))], ['Integral of the first', `${writePoly(trim(int))} + C`], [`First at x = ${n.x}`, sig(at(p))], [`Second at x = ${n.x}`, sig(at(q))]] };
    },
    about: {
      seo: 'Polynomial Calculator: Multiply, Divide, Derive',
      intro: 'A polynomial calculator that adds, subtracts, multiplies and divides two polynomials with remainder, and gives derivative, integral and values.',
      notes: ['Write powers with ^, as in 3x^2 - x + 5, or list the coefficients from the highest power down.', 'Division gives quotient and remainder: first = quotient × second + remainder.', 'Fractions are shown as decimals with up to ten digits.'],
      example: '(x^3 - 2x^2 - 4) ÷ (x - 3)\nx^2 + x + 3, remainder 5',
      faq: [['What is the remainder theorem?', 'Dividing by x − a leaves the value of the polynomial at a. Try it with the example at x = 3.'], ['Can I use other letters than x?', 'No, only x.'], ['How do I expand brackets?', 'Enter both brackets as the two polynomials and read the product.']],
    },
  },
  'definite-integral-calculator': {
    fields: [text('f', 'f(x)', 'sin(x)', { hint: 'x in radians. For example exp(-x^2) or 1/x.' }), text('a', 'From', '0', { hint: 'Numbers, pi, or -inf.' }), text('b', 'To', 'pi', { hint: 'Numbers, pi, or inf.' })],
    run: ({ s }) => {
      const f = fn(s.f);
      const bound = (t: string) => (/^\+?(inf|infinity|∞|oo)$/i.test(t.trim()) ? Infinity : /^[-−](inf|infinity|∞|oo)$/i.test(t.trim()) ? -Infinity : compile(t, { variables: [] })({}));
      let [a, b] = [bound(s.a), bound(s.b)];
      if (nan(a) || nan(b)) throw new Error('The limits must be numbers.');
      const sign = a <= b ? 1 : -1;
      if (sign < 0) [a, b] = [b, a];
      if (a === b) return { rows: [['Integral', 0]] };
      let r: ReturnType<typeof integrate>;
      if (Number.isFinite(a) && Number.isFinite(b)) r = integrate(f, a, b);
      else {
        // x = c + t/(1 − t), one side at a time.
        const side = (c: number, dir: 1 | -1) => integrate((t) => { const y = f(c + (dir * t) / (1 - t)) / (1 - t) ** 2; return y; }, 0, 1);
        const c = Number.isFinite(a) ? a : Number.isFinite(b) ? b : 0;
        const p = b === Infinity ? side(c, 1) : { value: 0, error: 0 };
        const q = a === -Infinity ? side(c, -1) : { value: 0, error: 0 };
        r = { value: p.value + q.value, error: p.error + q.error };
      }
      if (!Number.isFinite(r.value)) throw new Error('The function has no value somewhere in this range, or grows without limit.');
      const bad = r.error > 1e-6 * Math.max(1, Math.abs(r.value));
      const rows: [string, Cell][] = [['Integral', sig(sign * (Math.abs(r.value) < 1e-14 ? 0 : r.value), bad ? 4 : 12)], ['Possible error', r.error < 1e-13 ? 'Below 1e-13' : r.error.toExponential(1)]];
      const out: Out = { rows, note: bad ? 'The result has not settled. The area may grow without limit, or the function jumps or swings too fast.' : undefined };
      if (Number.isFinite(b - a)) {
        rows.push(['Average height', sig((r.value / (b - a)) || 0, 8)]);
        const xs = Array.from({ length: 401 }, (_, i) => a + ((b - a) * i) / 400);
        const ys = xs.map(f).filter((y) => Number.isFinite(y) && Math.abs(y) < 1e12);
        if (ys.length) {
          const [lo, top] = [Math.min(0, ...ys), Math.max(0, ...ys)];
          const hi = lo === top ? lo + 1 : top;
          out.svg = plot(xs, [xs.map(f)], lo - (hi - lo) * 0.05, hi + (hi - lo) * 0.05, [s.f.slice(0, 40)]);
        }
      }
      return out;
    },
    about: {
      seo: 'Definite Integral Calculator with Graph',
      intro: 'A definite integral calculator that finds the area under any function between two limits, including infinite ones, with an error estimate and a graph.',
      notes: ['The area is found numerically with the Gauss–Kronrod method, which splits the range wherever the function is difficult.', 'Areas below the x-axis count as negative.', 'It gives a number, not a formula. For polynomials the polynomial calculator gives the antiderivative.'],
      example: 'sin(x) from 0 to pi\n2',
      faq: [['Can I integrate to infinity?', 'Yes, enter inf. The integral of exp(-x^2) from -inf to inf is √π.'], ['What if the function shoots up at the edge?', '1/sqrt(x) from 0 to 1 works and gives 2. 1/x does not settle, because its area has no limit.'], ['How do I write powers and roots?', 'x^2, sqrt(x) and exp(x), as in the scientific calculator.']],
    },
  },
  'derivative-calculator': {
    lead: 'Slope f′(x)',
    fields: [text('f', 'f(x)', 'x^3 - 4x', { hint: 'x in radians.' }), num('x', 'At x =', 2, { min: -1e6, max: 1e6 })],
    run: ({ n, s }) => {
      const f = fn(s.f);
      const y = f(n.x);
      if (!Number.isFinite(y)) throw new Error('The function has no value at this point.');
      /** Richardson extrapolation of central differences. */
      const rich = (d: (h: number) => number, h0: number) => {
        let best = NaN;
        let err = Infinity;
        const T: number[][] = [];
        for (let i = 0; i < 12; i++) {
          T.push([d(h0 / 2 ** i)]);
          for (let j = 1; j <= i; j++) {
            T[i][j] = T[i][j - 1] + (T[i][j - 1] - T[i - 1][j - 1]) / (4 ** j - 1);
            const e = Math.max(Math.abs(T[i][j] - T[i][j - 1]), Math.abs(T[i][j] - T[i - 1][j - 1]));
            if (e < err) [err, best] = [e, T[i][j]];
          }
        }
        return { best, err };
      };
      const h = Math.max(0.1, Math.abs(n.x) * 0.05);
      const d1 = rich((k) => (f(n.x + k) - f(n.x - k)) / (2 * k), h);
      const [l, r] = [(y - f(n.x - 1e-7 * Math.max(1, Math.abs(n.x)))) / (1e-7 * Math.max(1, Math.abs(n.x))), (f(n.x + 1e-7 * Math.max(1, Math.abs(n.x))) - y) / (1e-7 * Math.max(1, Math.abs(n.x)))];
      if (!Number.isFinite(d1.best) || !Number.isFinite(l + r) || Math.abs(l - r) > 0.01 * Math.max(1, Math.abs(l), Math.abs(r))) throw new Error('The function has a corner, a jump or an edge here, so there is no slope.');
      const d2 = rich((k) => (f(n.x + k) - 2 * y + f(n.x - k)) / (k * k), h);
      const clean = (v: number) => { const q = Math.round(v * 1e6) / 1e6; return Math.abs(v - q) < 1e-9 * Math.max(1, Math.abs(v), Math.abs(y)) ? q || 0 : v; };
      const [a, b] = [clean(d1.best), clean(d2.best)];
      const c = clean(y - a * n.x);
      const span = Math.max(2, Math.abs(n.x) * 0.5);
      const xs = Array.from({ length: 401 }, (_, i) => n.x - span + (2 * span * i) / 400);
      const ys = xs.map(f).filter((v) => Number.isFinite(v) && Math.abs(v) < 1e12).sort((p, q) => p - q);
      let [lo, hi] = [ys[Math.floor(ys.length * 0.02)] ?? y - 1, ys[Math.ceil(ys.length * 0.98) - 1] ?? y + 1];
      if (!(hi - lo > 1e-9 * Math.abs(y))) [lo, hi] = [y - Math.max(1, Math.abs(y)), y + Math.max(1, Math.abs(y))];
      return { rows: [['f(x)', sig(clean(y), 10)], ['Slope f′(x)', sig(a, 9)], ['Second derivative f″(x)', Number.isFinite(b) ? sig(b, 6) : '–'], ['Angle of the tangent', unit((Math.atan(a) * 180) / Math.PI, '°', 3)], ['Tangent', `y = ${writePoly([a, c].slice(a === 0 ? 1 : 0))}`], ['Here the function', Math.abs(a) < 1e-9 ? (b > 1e-7 ? 'has a minimum' : b < -1e-7 ? 'has a maximum' : 'is level') : a > 0 ? 'rises' : 'falls']], svg: plot(xs, [xs.map(f), xs.map((x) => a * x + c)], lo - (hi - lo) * 0.1, hi + (hi - lo) * 0.1, ['f(x)', 'Tangent']) };
    },
    about: {
      seo: 'Derivative Calculator: Slope and Tangent at x',
      intro: 'A derivative calculator that finds slope, second derivative and tangent line of any function at a point, tells minima and maxima and draws the graph.',
      notes: ['The slope is found numerically by comparing values close to the point at ever smaller distances.', 'It gives numbers at one point, not a formula. For polynomials the polynomial calculator gives the derivative as a formula.', 'Corners such as abs(x) at 0 have no slope, and you are told so.'],
      example: 'x^3 - 4x at 2\nSlope 8, tangent y = 8x - 16',
      faq: [['What does the slope tell me?', 'How fast the function changes: 8 means that y grows by about 8 for each step of x.'], ['How do I find a maximum?', 'Look for a point with slope 0 and a negative second derivative. The equation solver helps to find it.'], ['Are angles in degrees?', 'No, sin and cos expect radians. Write sin(x*pi/180) for degrees.']],
    },
  },
  'equation-solver': {
    fields: [text('e', 'Equation', 'cos(x) = x', { hint: 'Any functions of x. Without = it is solved for zero.' }), num('a', 'Search from x =', -10, { min: -1e6, max: 1e6 }), num('b', 'to x =', 10, { min: -1e6, max: 1e6 })],
    run: ({ n, s }) => {
      const sides = s.e.split('=');
      if (sides.length > 2) throw new Error('Use one equals sign.');
      if (n.b <= n.a) throw new Error('The second bound must be above the first.');
      const [l, r] = [fn(sides[0]), sides[1] === undefined ? () => 0 : fn(sides[1])];
      const f = (x: number) => l(x) - r(x);
      const N = 20000;
      const xs = Array.from({ length: N + 1 }, (_, i) => n.a + ((n.b - n.a) * i) / N);
      const ys = xs.map(f);
      if (!ys.some(Number.isFinite)) throw new Error('The equation has no value in this range.');
      const found: number[] = [];
      const add = (x: number) => {
        const q = Math.round(x * 1e8) / 1e8;
        const v = Math.abs(f(q)) <= Math.abs(f(x)) + 1e-14 ? q : x;
        if (!found.some((y) => Math.abs(y - v) < ((n.b - n.a) / N) * 0.5)) found.push(v || 0);
      };
      const scale = (x: number) => Math.max(1, Math.abs(l(x)), Math.abs(r(x)));
      for (let i = 0; i <= N; i++) {
        if (ys[i] === 0) add(xs[i]);
        if (!i || !Number.isFinite(ys[i]) || !Number.isFinite(ys[i - 1])) continue;
        if (ys[i - 1] * ys[i] < 0) {
          let [a, b] = [xs[i - 1], xs[i]];
          const up = ys[i] > 0;
          for (let k = 0; k < 100; k++) {
            const m = (a + b) / 2;
            if (f(m) > 0 === up) b = m;
            else a = m;
          }
          // A pole changes sign too, but is not a solution.
          if (Math.abs(f(a)) < 1e-6 * scale(a)) add(Math.abs(f(a)) < Math.abs(f(b)) ? a : b);
        } else if (i < N && Math.abs(ys[i]) <= Math.abs(ys[i - 1]) && Math.abs(ys[i]) <= Math.abs(ys[i + 1]) && ys[i] !== 0 && ys[i - 1] !== ys[i]) {
          // The curve may only touch zero: look for the minimum of |f| by golden section.
          let [a, b] = [xs[i - 1], xs[i + 1]];
          for (let k = 0; k < 80; k++) {
            const [p, q] = [b - (b - a) * 0.6180339887498949, a + (b - a) * 0.6180339887498949];
            if (Math.abs(f(p)) < Math.abs(f(q))) b = q;
            else a = p;
          }
          if (Math.abs(f((a + b) / 2)) < 1e-12 * scale(a)) add((a + b) / 2);
        }
        if (found.length > 200) throw new Error('There are more than 200 solutions here. Search a smaller range.');
      }
      if (!found.length) return { rows: [['Solutions', 'None in this range']], note: 'Try a wider range. Only real numbers are searched.' };
      found.sort((a, b) => a - b);
      return { rows: [['Solutions', found.length]], text: found.map((x) => String(Number(x.toPrecision(12)))).join('\n'), textLabel: 'x =' };
    },
    about: {
      seo: 'Equation Solver: Solve Any Equation for x',
      intro: 'An equation solver that finds every x in a range for equations with powers, roots, logs and trigonometry, even where no formula exists.',
      notes: ['The range is searched at 20,000 points, and each crossing is refined to about 12 digits.', 'Solutions that lie closer together than that, or outside the range, can be missed.', 'For exact answers use the quadratic, cubic or system of equations solver.'],
      example: 'cos(x) = x\n0.739085133215',
      faq: [['Can it show the steps?', 'No, it searches numerically. The quadratic and cubic solvers show their formulas.'], ['How do I solve for another letter?', 'Rename it to x and put numbers in for all others.'], ['Why is only one solution of x^2 = 4 shown?', 'Both are shown if your range includes them. The default runs from -10 to 10.']],
    },
  },
  'eigenvalue-calculator': {
    fields: [area('m', 'Square matrix', '2 1 0\n1 3 1\n0 1 2', { rows: 5, hint: 'One row per line, numbers apart by spaces.' })],
    run: ({ s }) => {
      const A = parseMatrix(s.m);
      const n = A.length;
      if (A.some((r) => r.length !== n)) throw new Error('The matrix must have as many rows as columns.');
      if (n > 10) throw new Error('Use at most 10 rows.');
      // Characteristic polynomial by Faddeev–LeVerrier, then all its roots.
      const c = [1];
      let M = A.map((r) => r.map(() => 0));
      for (let k = 1; k <= n; k++) {
        const T = M.map((r, i) => r.map((v, j) => v + (i === j ? c[k - 1] : 0)));
        M = A.map((r) => r.map((_, j) => r.reduce((a, v, t) => a + v * T[t][j], 0)));
        c.push(-M.reduce((a, r, i) => a + r[i], 0) / k);
      }
      const size = Math.max(...A.flat().map(Math.abs), 1e-300);
      const cc = c.map((v, i) => (Math.abs(v) < 1e-12 * size ** i ? 0 : v));
      if (cc.some((v) => !Number.isFinite(v))) throw new Error('The numbers are too large.');
      const roots = polyRoots(cc);
      const clean = (v: number) => { const q = Math.round(v * 1e7) / 1e7; return Math.abs(v - q) < 1e-9 * Math.max(1, size) ? q || 0 : v; };
      const show = (z: Z) => zText(z, clean, 9);
      const rows: Cell[][] = [];
      const done: number[] = [];
      for (const [x, y] of roots) {
        const twin = y === 0 && done.some((d) => Math.abs(d - x) < 1e-5 * Math.max(1, size));
        if (twin) continue;
        if (y === 0) {
          done.push(x);
          const R = eliminate(A.map((r, i) => r.map((v, j) => { const w = v - (i === j ? clean(x) : 0); return w; }))).m;
          // Null space of the reduced matrix, with a tolerance for rounded eigenvalues.
          const lead = R.map((r) => r.findIndex((v) => Math.abs(v) > 1e-6));
          const free = Array.from({ length: n }, (_, j) => j).filter((j) => !lead.includes(j));
          for (const j of free.length ? free : []) {
            const v = Array.from({ length: n }, (_, i) => { const at = lead.indexOf(i); return i === j ? 1 : at >= 0 ? -R[at][j] / R[at][i] : 0; });
            rows.push([show([x, y]), `(${v.map((t) => sig(clean(t), 6)).join(', ')})`]);
          }
          if (!free.length) rows.push([show([x, y]), 'Too close to another one to separate']);
        } else rows.push([show([x, y]), 'Complex']);
      }
      return { rows: [['Eigenvalues', roots.map(show).join(', ')], ['Characteristic polynomial', writePoly(cc.map((v) => clean(v)))], ['Determinant', sig(clean(cc[n] * (n % 2 ? -1 : 1)))], ['Trace', sig(clean(-cc[1]))], ['Largest size', sig(Math.max(...roots.map((r) => Math.hypot(...r))))]], table: { caption: 'Eigenvectors', head: ['Eigenvalue', 'Vector'], rows } };
    },
    about: {
      seo: 'Eigenvalue and Eigenvector Calculator',
      intro: 'An eigenvalue calculator for square matrices up to 10 by 10 that also gives eigenvectors, the characteristic polynomial, determinant and trace.',
      notes: ['An eigenvector keeps its direction when the matrix is applied, and the eigenvalue is the factor by which it grows.', 'Eigenvalues are the roots of the characteristic polynomial. The variable x stands for λ there.', 'Vectors are scaled so that one entry is 1. Any multiple is equally right.'],
      example: '2 1 0 / 1 3 1 / 0 1 2\n1, 2, 4',
      faq: [['Can eigenvalues be complex?', 'Yes, for example for rotations. Symmetric matrices always have real ones.'], ['What are they used for?', 'Vibrations, search rankings, principal component analysis and quantum mechanics.'], ['Why are some vectors missing?', 'A matrix can have fewer independent eigenvectors than rows. Then it cannot be diagonalised.']],
    },
  },
  'set-operations-calculator': {
    lead: false,
    fields: [area('a', 'Set A', '1, 2, 3, 4, 5', { rows: 3, hint: 'Anything, apart by commas or lines.' }), area('b', 'Set B', '4, 5, 6, 7', { rows: 3 })],
    run: ({ s }) => {
      const parse = (t: string) => new Set(t.replace(/^\s*\{|\}\s*$/g, '').split(/[,;\n]/).map((x) => x.trim()).filter(Boolean));
      const [A, B] = [parse(s.a), parse(s.b)];
      if (A.size + B.size > 20000) throw new Error('Use at most 20,000 items.');
      const w = (x: Iterable<string>): Cell => {
        const l = [...x].sort((p, q) => p.localeCompare(q, 'en', { numeric: true }));
        const t = l.length ? `{${l.join(', ')}}` : '∅ (empty)';
        return t.length > 400 ? { show: `${t.slice(0, 400)}… (${l.length} items)`, copy: t } : t;
      };
      const both = [...A].filter((x) => B.has(x));
      const [ab, ba] = [[...A].filter((x) => !B.has(x)), [...B].filter((x) => !A.has(x))];
      const union = new Set([...A, ...B]);
      return { rows: [['Union A ∪ B', w(union)], ['Intersection A ∩ B', w(both)], ['A without B', w(ab)], ['B without A', w(ba)], ['In exactly one', w([...ab, ...ba])], ['Sizes', `|A| = ${A.size}, |B| = ${B.size}, |A ∪ B| = ${union.size}, |A ∩ B| = ${both.length}`], ['A is a subset of B', ab.length ? 'No' : 'Yes'], ['B is a subset of A', ba.length ? 'No' : 'Yes'], ['Equal', ab.length || ba.length ? 'No' : 'Yes'], ['Jaccard similarity', union.size ? percent((both.length / union.size) * 100, 2) : '–'], ['Pairs in A × B', A.size * B.size], ['Subsets of A', A.size <= 300 ? whole(2n ** BigInt(A.size)) : `2^${A.size}`]] };
    },
    about: {
      seo: 'Set Calculator: Union, Intersection, Difference',
      intro: 'A set operations calculator that finds union, intersection, differences and symmetric difference of two sets, with subset checks and similarity.',
      notes: ['Repeated items count once, as in mathematics.', 'Items are compared exactly, so “a” and “A” are different.', 'The Jaccard similarity is the size of the intersection divided by that of the union.'],
      example: '{1, 2, 3, 4, 5} and {4, 5, 6, 7}\nIntersection {4, 5}',
      faq: [['Can I compare two email lists?', 'Yes. Paste one list in each box, one address per line.'], ['What is the empty set?', 'A set without members, written ∅. It is a subset of every set.'], ['Does the order matter?', 'No. Results are sorted for reading.']],
    },
  },
  't-test-calculator': {
    fields: [select('m', 'Test', [['w', 'Two groups (Welch)'], ['s', 'Two groups, equal spread (Student)'], ['p', 'Paired: before and after'], ['o', 'One group against a value']]), area('a', 'Group 1', '27.5 21.0 19.0 23.6 17.0 17.9 16.9 20.1 21.9 22.6 23.1 19.6 19.0 21.7 21.4', { rows: 3 }), area('b', 'Group 2', '27.1 22.0 20.8 23.4 23.4 23.5 25.8 22.0 24.8 20.2 21.9 22.1 22.9 20.5 24.4', { rows: 3, when: (r) => r.m !== 'o' }), num('u', 'Compare with', 20, { min: -1e12, max: 1e12, when: (r) => r.m === 'o' }), num('c', 'Confidence (%)', 95, { min: 50, max: 99.99 })],
    run: ({ n, s }) => {
      const a = labelled(s.a, 'Group 1');
      const b = s.m === 'o' ? [] : labelled(s.b, 'Group 2');
      if (s.m === 'p' && a.length !== b.length) throw new Error(`A paired test needs as many values in both groups. They have ${a.length} and ${b.length}.`);
      const one = s.m === 'o' || s.m === 'p';
      const x = stats(s.m === 'p' ? a.map((v, i) => v - b[i]) : a);
      const y = one ? { n: 1, m: s.m === 'o' ? n.u : 0, s2: 0 } : stats(b);
      let [se, df, sd] = [Math.sqrt(x.s2 / x.n), x.n - 1, Math.sqrt(x.s2)];
      if (s.m === 's') {
        df = x.n + y.n - 2;
        sd = Math.sqrt(((x.n - 1) * x.s2 + (y.n - 1) * y.s2) / df);
        se = sd * Math.sqrt(1 / x.n + 1 / y.n);
      } else if (s.m === 'w') {
        const [p, q] = [x.s2 / x.n, y.s2 / y.n];
        se = Math.sqrt(p + q);
        df = (p + q) ** 2 / (p ** 2 / (x.n - 1) + q ** 2 / (y.n - 1));
        sd = Math.sqrt((x.s2 + y.s2) / 2);
      }
      const d = x.m - y.m;
      if (!(se > 0) || !Number.isFinite(se)) throw new Error('All values are the same, so there is no spread to test with.');
      const t = d / se;
      const p = tTwoTail(t, df);
      const half = tInv(n.c / 100, df) * se;
      const size = Math.abs(d / sd);
      return { rows: [['p-value (two-sided)', pText(p)], ['Significant at this level', p < 1 - n.c / 100 ? 'Yes' : 'No'], ['t', fix(t, 4)], ['Degrees of freedom', fix(df, 2)], ['Difference of the means', sig(d, 6)], [`${n.c}% confidence interval`, `${sig(d - half, 6)} to ${sig(d + half, 6)}`], ['Effect size (Cohen’s d)', `${fix(size, 3)}, ${size < 0.2 ? 'very small' : size < 0.5 ? 'small' : size < 0.8 ? 'medium' : 'large'}`]], table: { caption: 'Groups', head: ['', 'Values', 'Mean', 'Standard deviation'], rows: (s.m === 'p' ? [['Group 1', stats(a)], ['Group 2', stats(b)], ['Differences', x]] : s.m === 'o' ? [['Group 1', x]] : [['Group 1', x], ['Group 2', y]]).map(([l, g]) => { const q = g as ReturnType<typeof stats>; return [l as string, q.n, sig(q.m, 6), sig(Math.sqrt(q.s2), 6)]; }) } };
    },
    about: {
      seo: 'T-Test Calculator: Welch, Paired, One Sample',
      intro: 'A t-test calculator for two groups, paired values or one group, with p-value, confidence interval and effect size straight from your raw data.',
      notes: ['Welch’s test does not need equal spread in both groups, so it is the better default.', 'The p-value is the chance of a difference at least this large if there were none in truth.', 'The test expects independent values that are roughly normal. From about 30 per group on, that matters little.'],
      example: 'Two groups of 15\nt = -2.46, p = 0.0214',
      faq: [['Which test should I choose?', 'Paired if each value in one group belongs to one in the other, such as before and after. Otherwise Welch.'], ['What if I have three groups?', 'Use an analysis of variance (ANOVA). Many t-tests in a row find differences by accident.'], ['Is a significant result important?', 'Not by itself. Look at the effect size too, since large samples make tiny differences significant.']],
    },
  },
  'chi-square-calculator': {
    fields: [select('m', 'Test', [['i', 'Independence (table)'], ['g', 'Goodness of fit']]), area('t', 'Counts, one row per line', '60 54 46 41\n40 44 53 57', { rows: 4, when: (r) => r.m === 'i' }), area('o', 'Counts seen', '22 24 38 30 46 44', { rows: 2, when: (r) => r.m === 'g' }), area('e', 'Counts or shares expected', '', { rows: 2, optional: true, hint: 'Leave blank if all should be equal.', when: (r) => r.m === 'g' })],
    run: ({ s }) => {
      let O: number[][];
      let E: number[][];
      let df: number;
      if (s.m === 'g') {
        const o = labelled(s.o, 'The list');
        const total = o.reduce((a, b) => a + b, 0);
        const e = s.e.trim() ? labelled(s.e, 'The expected list') : o.map(() => 1);
        if (e.length !== o.length) throw new Error(`There are ${o.length} counts but ${e.length} expected values.`);
        const te = e.reduce((a, b) => a + b, 0);
        if (e.some((v) => v <= 0)) throw new Error('Expected values must be above zero.');
        [O, E, df] = [[o], [e.map((v) => (v / te) * total)], o.length - 1];
      } else {
        O = parseMatrix(s.t, 'table');
        const c = O[0].length;
        if (O.length < 2 || c < 2) throw new Error('The table needs at least two rows and two columns.');
        const col = O[0].map((_, j) => O.reduce((a, r) => a + r[j], 0));
        const total = col.reduce((a, b) => a + b, 0);
        E = O.map((r) => { const rs = r.reduce((a, b) => a + b, 0); return col.map((x) => (rs * x) / total); });
        df = (O.length - 1) * (c - 1);
      }
      if (O.flat().some((v) => v < 0)) throw new Error('Counts cannot be negative.');
      if (O.flat().every((v) => v === 0) || E.flat().some((v) => !(v > 0))) throw new Error('A row or column adds up to zero. Leave it out.');
      if (O.flat().some((v) => v > 1e12)) throw new Error('Use counts up to 1,000,000,000,000.');
      const x = O.flat().reduce((a, o, i) => a + (o - E.flat()[i]) ** 2 / E.flat()[i], 0);
      const N = O.flat().reduce((a, b) => a + b, 0);
      const k = Math.min(O.length, O[0].length) - 1;
      const p = chiTail(x, df);
      const low = E.flat().filter((v) => v < 5).length;
      return { rows: [['p-value', pText(p)], ['Significant at 5%', p < 0.05 ? 'Yes' : 'No'], ['Chi-square', fix(x, 4)], ['Degrees of freedom', df], ...((s.m === 'i' ? [['Strength (Cramér’s V)', fix(Math.sqrt(x / (N * k)), 4)]] : []) as [string, Cell][]), ['Total', N]], note: low ? `${low} expected counts are below 5, so the result is not reliable. Join small groups.` : undefined, table: { caption: 'Expected counts', head: E[0].map((_, i) => `Column ${i + 1}`), rows: E.map((r) => r.map((v) => fix(v, 2))) } };
    },
    about: {
      seo: 'Chi-Square Calculator: Independence and Fit',
      intro: 'A chi-square calculator that tests whether two features are linked or whether counts fit what you expect, with p-value, expected counts and strength.',
      notes: ['Chi-square adds up (seen − expected)² ÷ expected over all cells.', 'Enter counts, never percentages or averages.', 'No correction is made for tables of two by two. With small counts there, use Fisher’s exact test.'],
      example: '60 54 46 41 / 40 44 53 57\nChi-square 8.0061, p = 0.0459',
      faq: [['What does independence mean here?', 'That knowing the row says nothing about the column, for example that preference does not depend on age.'], ['How do I test a die?', 'Choose goodness of fit, enter how often each side came up and leave the expected values blank.'], ['How strong is the link?', 'See Cramér’s V: 0.1 is weak, 0.3 medium and 0.5 strong for a two by two table.']],
    },
  },
  'bayes-theorem-calculator': {
    fields: [num('p', 'How common it is (%)', 1, { gt: 0, max: 100 }), num('s', 'Test finds it when present (sensitivity, %)', 90, { min: 0, max: 100 }), num('c', 'Test is negative when absent (specificity, %)', 91, { min: 0, max: 100 }), num('n', 'People tested', 10000, { min: 1, max: 1e12, int: true })],
    run: ({ n }) => {
      const [p, s, c] = [n.p / 100, n.s / 100, n.c / 100];
      const [tp, fp, fnn, tn] = [p * s, (1 - p) * (1 - c), p * (1 - s), (1 - p) * c];
      const share = (a: number, b: number): Cell => (a + b > 0 ? percent((a / (a + b)) * 100, 3) : 'Cannot happen');
      const next = tp + fp > 0 ? tp / (tp + fp) : NaN;
      return { rows: [['Has it, given a positive test', share(tp, fp)], ['Has it, given a negative test', share(fnn, tn)], ['Free of it, given a negative test', share(tn, fnn)], ['Positive tests', percent((tp + fp) * 100, 3)], ['After a second positive test', nan(next) ? '–' : share(next * s, (1 - next) * (1 - c))], ['Likelihood ratio +', c < 1 ? fix(s / (1 - c), 3) : 'No false alarms'], ['Likelihood ratio −', c > 0 ? fix((1 - s) / c, 4) : '–']], table: { caption: `Out of ${showNumber(n.n)}`, head: ['', 'Has it', 'Does not', 'Together'], rows: [['Test positive', tp, fp], ['Test negative', fnn, tn], ['Together', p, 1 - p]].map(([l, a, b]) => [l as string, ...[a as number, b as number, (a as number) + (b as number)].map((v) => fix(v * n.n, 1))]) } };
    },
    about: {
      seo: 'Bayes’ Theorem Calculator for Test Results',
      intro: 'A Bayes’ theorem calculator that shows how likely something is after a positive or negative test, from how common it is and how good the test is.',
      notes: ['P(A | B) = P(B | A) × P(A) ÷ P(B).', 'If something is rare, most positive tests are false alarms, even with a good test.', 'The second test is assumed to err independently of the first, which is often not quite true.'],
      example: '1% common, 90% and 91%\n9.174% after a positive test',
      faq: [['Why is the result so low?', 'Out of 10,000 people 90 are found, but 891 healthy ones get a false alarm as well.'], ['Can I use it for things other than medicine?', 'Yes: spam filters, fraud alarms, court evidence or any other sign that can be wrong.'], ['What is a prior?', 'What you believe before the test: here, how common the thing is.']],
    },
  },
  'regular-polygon-calculator': {
    lead: 'Area',
    fields: [num('n', 'Number of sides', 6, { min: 3, max: 1000, int: true }), select('w', 'You know the', [['s', 'Side'], ['r', 'Distance centre to corner'], ['a', 'Distance centre to side'], ['A', 'Area'], ['p', 'Perimeter']]), pos('v', 'Its value', 10)],
    run: ({ n, s }) => {
      const t = Math.PI / n.n;
      const side = { s: n.v, r: 2 * n.v * Math.sin(t), a: 2 * n.v * Math.tan(t), A: Math.sqrt((4 * n.v * Math.tan(t)) / n.n), p: n.v / n.n }[s.w]!;
      const [R, r] = [side / 2 / Math.sin(t), side / 2 / Math.tan(t)];
      const names: Record<number, string> = { 3: 'Triangle', 4: 'Square', 5: 'Pentagon', 6: 'Hexagon', 7: 'Heptagon', 8: 'Octagon', 9: 'Nonagon', 10: 'Decagon', 12: 'Dodecagon', 20: 'Icosagon' };
      const pts = Array.from({ length: n.n }, (_, i) => { const a = -Math.PI / 2 + (n.n % 2 ? 0 : t) + 2 * t * i; return `${(110 + 100 * Math.cos(a)).toFixed(2)},${(110 + 100 * Math.sin(a)).toFixed(2)}`; }).join(' ');
      return { rows: [['Name', names[n.n] ?? `${n.n}-gon`], ['Side', sig(side)], ['Perimeter', sig(side * n.n)], ['Area', sig((n.n * side * r) / 2)], ['Centre to corner', sig(R)], ['Centre to side', sig(r)], ['Longest diagonal', n.n === 3 ? 'None' : sig(n.n % 2 ? side / 2 / Math.sin(t / 2) : 2 * R)], ['Inner angle', unit(180 - 360 / n.n, '°', 4)], ['Outer angle', unit(360 / n.n, '°', 4)], ['Diagonals', (n.n * (n.n - 3)) / 2], ['Tiles the plane', [3, 4, 6].includes(n.n) ? 'Yes' : 'No']], svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 220 220" width="220" height="220"><polygon points="${pts}" fill="#cfe5dc" stroke="#1f6f54" stroke-width="2"/></svg>` };
    },
    about: {
      seo: 'Regular Polygon Calculator: Area, Side, Angles',
      intro: 'A regular polygon calculator for hexagons, octagons and any other number of sides: area, perimeter, angles and diagonals from one measurement.',
      notes: ['Area = perimeter × distance from centre to side ÷ 2.', 'Inner angle = 180° − 360° ÷ number of sides.', 'All sides and angles are equal. For other shapes split the figure into triangles.'],
      example: 'Hexagon with side 10\nArea 259.80762',
      faq: [['How do I build an octagon table?', 'Enter 8 and half its width as the distance from centre to side. You get the side length and a cutting angle of 22.5°.'], ['Why do bees build hexagons?', 'Of the three regular shapes that fill a plane, they need the least wax for the space.'], ['What unit is the area in?', 'The square of your unit: centimetres give square centimetres.']],
    },
  },
  'magic-square-generator': {
    lead: false,
    fields: [num('n', 'Size', 5, { min: 3, max: 25, int: true }), num('s', 'Start with', 1, { min: -1e6, max: 1e6, int: true }), check('r', 'Turn or mirror at random', false)],
    action: 'New square',
    run: ({ n: { n, s: start }, b }) => {
      const odd = (k: number) => Array.from({ length: k }, (_, i) => Array.from({ length: k }, (_, j) => k * ((i + j + 1 + (k >> 1)) % k) + ((i + 2 * j + 1) % k) + 1));
      let m: number[][];
      if (n % 2) m = odd(n);
      else if (n % 4 === 0) m = Array.from({ length: n }, (_, i) => Array.from({ length: n }, (_, j) => { const v = i * n + j + 1; return (i % 4 === 0 || i % 4 === 3) === (j % 4 === 0 || j % 4 === 3) ? n * n + 1 - v : v; }));
      else {
        // Strachey's method for sizes 6, 10, 14 …
        const h = n / 2;
        const q = odd(h);
        const k = (n - 2) / 4;
        m = Array.from({ length: n }, (_, i) => Array.from({ length: n }, (_, j) => q[i % h][j % h] + h * h * (i < h ? (j < h ? 0 : 2) : j < h ? 3 : 1)));
        for (let i = 0; i < h; i++) for (let j = 0; j < n; j++) {
          const swap = j < h ? (i === k ? j >= 1 && j <= k : j < k) : j > n - k;
          if (swap) [m[i][j], m[i + h][j]] = [m[i + h][j], m[i][j]];
        }
      }
      if (b.r) {
        for (let i = randomInt(4); i > 0; i--) m = m[0].map((_, j) => m.map((r) => r[j]).reverse());
        if (randomInt(2)) m = m.map((r) => [...r].reverse());
      }
      m = m.map((r) => r.map((v) => v - 1 + start));
      const w = Math.max(...m.flat().map((v) => String(v).length));
      return { rows: [['Magic sum', (n * (2 * start + n * n - 1)) / 2], ['Numbers', `${start} to ${start + n * n - 1}`]], text: m.map((r) => r.map((v) => String(v).padStart(w)).join('  ')).join('\n'), textLabel: 'Square', file: 'magic-square.txt' };
    },
    about: {
      seo: 'Magic Square Generator: 3×3 up to 25×25',
      intro: 'A magic square generator for any size from 3 to 25, in which every row, column and both diagonals add up to the same number.',
      notes: ['Odd sizes use the Siamese method, multiples of four a mirror pattern, and the rest Strachey’s method.', 'With numbers from 1 to n², the magic sum is n(n² + 1) ÷ 2.', 'There is only one 3×3 square apart from turning and mirroring, but 880 of size 4.'],
      example: 'Size 3\nMagic sum 15',
      faq: [['Can a 2×2 magic square exist?', 'No, not with four different numbers.'], ['How do I make the sum a chosen number?', 'Change the start. For size 4 the sum grows by 4 for each step.'], ['Where can I see a famous one?', 'In Dürer’s engraving Melencolia I, with the year 1514 in the bottom row.']],
    },
  },
  'fractal-generator': {
    lead: false,
    fields: [select('f', 'Fractal', [['koch', 'Koch snowflake'], ['sierpinski', 'Sierpiński triangle'], ['dragon', 'Dragon curve'], ['hilbert', 'Hilbert curve'], ['gosper', 'Gosper curve'], ['levy', 'Lévy C curve'], ['plant', 'Plant'], ['tree', 'Pythagoras tree (lines)']]), num('n', 'Depth', 4, { min: 0, max: 14, int: true }), text('c', 'Line colour', '#1f6f54'), num('w', 'Line width', 1.5, { gt: 0, max: 20 })],
    run: ({ n, s }) => {
      const [axiom, rules, angle, max] = LSYS[s.f];
      if (n.n > max) throw new Error(`Use a depth of up to ${max} for this fractal.`);
      if (!/^(#[0-9a-f]{3,8}|[a-z]{3,20})$/i.test(s.c.trim())) throw new Error('Enter a colour such as #1f6f54 or teal.');
      let t = axiom;
      for (let i = 0; i < n.n; i++) t = [...t].map((c) => rules[c] ?? c).join('');
      let [x, y, a] = [0, 0, s.f === 'plant' || s.f === 'tree' ? -90 : 0];
      let [x0, x1, y0, y1] = [0, 0, 0, 0];
      const stack: [number, number, number][] = [];
      const pts: [boolean, number, number][] = [[true, 0, 0]];
      let segments = 0;
      for (const c of t) {
        if (c === '+') a += angle;
        else if (c === '-') a -= angle;
        else if (c === '[') stack.push([x, y, a]);
        else if (c === ']') { [x, y, a] = stack.pop()!; pts.push([true, x, y]); }
        else if (c === 'F' || c === 'G') {
          x += Math.cos((a * Math.PI) / 180);
          y += Math.sin((a * Math.PI) / 180);
          segments++;
          pts.push([false, x, y]);
          [x0, x1, y0, y1] = [Math.min(x0, x), Math.max(x1, x), Math.min(y0, y), Math.max(y1, y)];
        }
      }
      const k = 580 / Math.max(x1 - x0, y1 - y0, 1e-9);
      const [W, H] = [(x1 - x0) * k + 20, (y1 - y0) * k + 20];
      const d = pts.map(([move, px, py]) => `${move ? 'M' : 'L'}${+((px - x0) * k + 10).toFixed(1)} ${+((py - y0) * k + 10).toFixed(1)}`).join('');
      const dim: Record<string, string> = { koch: '1.2619', sierpinski: '1.585', dragon: '2', hilbert: '2', gosper: '2', levy: '2' };
      return { rows: [['Lines', segments], ...((dim[s.f] ? [['Fractal dimension', dim[s.f]]] : []) as [string, Cell][])], svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W.toFixed(1)} ${H.toFixed(1)}" width="${W.toFixed(0)}" height="${H.toFixed(0)}"><path d="${d}" fill="none" stroke="${s.c.trim()}" stroke-width="${n.w}" stroke-linecap="round" stroke-linejoin="round"/></svg>` };
    },
    about: {
      seo: 'Fractal Generator: Koch, Dragon, Sierpiński SVG',
      intro: 'A fractal generator that draws the Koch snowflake, Sierpiński triangle, dragon and Hilbert curves, plants and trees as SVG you can print or cut.',
      notes: ['Each fractal is an L-system: a short text in which every letter is replaced again and again, then drawn like a turtle’s walk.', 'One more step of depth means three to eight times as many lines.', 'The SVG scales without loss and suits plotters and laser cutters.'],
      example: 'Koch snowflake, depth 4\n768 lines',
      faq: [['What is a fractal dimension?', 'A measure of how much a curve fills the plane. A line has 1, an area 2, and the Koch curve 1.26.'], ['Does the Koch snowflake have an endless edge?', 'Yes. Each step makes it a third longer, while its area stays below 1.6 times the triangle.'], ['Can I draw my own rules?', 'Not here. The eight best-known ones are built in.']],
    },
  },
  'cellular-automaton-generator': {
    fields: [num('r', 'Rule', 30, { min: 0, max: 255, int: true, hint: 'Try 30, 90, 110 or 184.' }), num('h', 'Generations', 80, { min: 1, max: 200, int: true }), select('s', 'First row', [['1', 'One cell'], ['r', 'Random']])],
    action: 'Draw again',
    run: ({ n, s }) => {
      const w = 2 * n.h + 1;
      let row = Array.from({ length: w }, (_, i) => (s.s === '1' ? Number(i === n.h) : randomInt(2)));
      let d = '';
      let live = 0;
      for (let y = 0; y < n.h; y++) {
        for (let x = 0; x < w; x++) if (row[x]) {
          let e = x;
          while (row[e + 1]) e++;
          d += `M${x} ${y}h${e - x + 1}v1h-${e - x + 1}z`;
          live += e - x + 1;
          x = e;
        }
        row = row.map((_, i) => (n.r >> (4 * row[(i - 1 + w) % w] + 2 * row[i] + row[(i + 1) % w])) & 1);
      }
      const table = { caption: 'Rule', head: ['Pattern', 'Becomes'], rows: [7, 6, 5, 4, 3, 2, 1, 0].map((p) => [p.toString(2).padStart(3, '0').replace(/1/g, '■').replace(/0/g, '□'), (n.r >> p) & 1 ? '■' : '□']) };
      return { rows: [['Rule in binary', n.r.toString(2).padStart(8, '0')], ['Filled cells', live]], table, svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${n.h}" width="${w * 4}" height="${n.h * 4}" shape-rendering="crispEdges"><rect width="${w}" height="${n.h}" fill="#fff"/><path d="${d}" fill="#12303a"/></svg>` };
    },
    about: {
      seo: 'Cellular Automaton Generator: Rule 30, 90, 110',
      intro: 'A cellular automaton generator that draws any of Wolfram’s 256 elementary rules, from a single cell or a random row, as an SVG picture.',
      notes: ['Each cell looks at itself and its two neighbours, and the rule number tells what it becomes.', 'Rule 30 looks random, rule 90 draws the Sierpiński triangle, and rule 184 behaves like traffic.', 'The left and right edges are joined.'],
      example: 'Rule 90, one cell\nThe Sierpiński triangle',
      faq: [['What is special about rule 110?', 'It can carry out any computation, as Matthew Cook proved. A very simple rule is a full computer.'], ['Is this the Game of Life?', 'No, that one works in two dimensions. These are its one-dimensional relatives.'], ['Where does rule 30 occur in nature?', 'The shell of the cone snail Conus textile shows a very similar pattern.']],
    },
  },
  'shortest-path-calculator': {
    fields: [area('g', 'Connections: from, to, distance', 'A B 7\nA C 9\nA F 14\nB C 10\nB D 15\nC D 11\nC F 2\nD E 6\nE F 9', { rows: 9 }), text('a', 'Start', 'A'), text('b', 'Target', 'E'), check('d', 'One-way connections', false)],
    run: ({ s, b }) => {
      const adj = new Map<string, [string, number][]>();
      const edges: [string, string, number][] = [];
      for (const l of linesOf(s.g).filter((x) => x.trim())) {
        const p = l.trim().split(/[,;\t]/.test(l) ? /\s*[,;\t]\s*/ : /\s*(?:->|→|–)\s*|\s+/).filter(Boolean);
        const w = Number(p[2] ?? 1);
        if (p.length < 2 || p.length > 3 || !(w >= 0) || w > 1e12) throw new Error(`Write “${l.trim().slice(0, 30)}” as from, to and a distance of zero or more, such as A B 7.`);
        edges.push([p[0], p[1], w]);
        if (!adj.has(p[0])) adj.set(p[0], []);
        if (!adj.has(p[1])) adj.set(p[1], []);
        adj.get(p[0])!.push([p[1], w]);
        if (!b.d) adj.get(p[1])!.push([p[0], w]);
      }
      if (adj.size > 1000) throw new Error('Use at most 1,000 places.');
      const [from, to] = [s.a.trim(), s.b.trim()];
      for (const x of [from, to]) if (!adj.has(x)) throw new Error(`“${x.slice(0, 20)}” is not in the list. Capital letters matter.`);
      // ponytail: plain Dijkstra without a heap, quadratic but fine for 1,000 places.
      const dist = new Map<string, number>([[from, 0]]);
      const prev = new Map<string, string>();
      const done = new Set<string>();
      for (;;) {
        let u: string | undefined;
        for (const [k, v] of dist) if (!done.has(k) && (u === undefined || v < dist.get(u)!)) u = k;
        if (u === undefined) break;
        done.add(u);
        for (const [v, w] of adj.get(u)!) if (dist.get(u)! + w < (dist.get(v) ?? Infinity)) {
          dist.set(v, dist.get(u)! + w);
          prev.set(v, u);
        }
      }
      const path = (x: string) => { const p = [x]; while (p[0] !== from) p.unshift(prev.get(p[0])!); return p; };
      // Kruskal for the cheapest network that joins everything.
      const root = new Map([...adj.keys()].map((k) => [k, k]));
      const find = (x: string): string => { while (root.get(x) !== x) x = root.get(x)!; return x; };
      let tree = 0;
      let used = 0;
      for (const [p, q, w] of [...edges].sort((x, y) => x[2] - y[2])) if (find(p) !== find(q)) { root.set(find(p), find(q)); tree += w; used++; }
      return { rows: [['Shortest way', dist.has(to) ? path(to).join(' → ') : 'There is none'], ['Length', dist.has(to) ? sig(dist.get(to)!, 10) : '–'], ['Places', adj.size], ['Connections', edges.length], ...((!b.d && used === adj.size - 1 ? [['Cheapest network joining all', sig(tree, 10)]] : []) as [string, Cell][])], table: { caption: `From ${from.slice(0, 20)}`, head: ['To', 'Length', 'Way'], rows: [...adj.keys()].map((k) => [k, dist.has(k) ? sig(dist.get(k)!, 10) : '–', dist.has(k) ? path(k).join(' → ') : 'Cannot be reached']) } };
    },
    about: {
      seo: 'Shortest Path Calculator (Dijkstra Algorithm)',
      intro: 'A shortest path calculator with Dijkstra’s algorithm that finds the best way through a network of places, and the distance to every other one.',
      notes: ['List each connection once. A missing distance counts as 1.', 'Dijkstra’s algorithm needs distances of zero or more.', 'The cheapest network joining all places is the minimum spanning tree, for example for cables.'],
      example: 'A to E\nA → C → F → E, length 20',
      faq: [['What can the numbers stand for?', 'Kilometres, minutes, costs or anything else that adds up.'], ['Can place names have spaces?', 'Not between spaces, but you can separate with commas: New York, Boston, 346.'], ['Does it visit all places in one tour?', 'No, that is the travelling salesman problem, which is far harder.']],
    },
  },
  'number-sequence-solver': {
    fields: [text('s', 'Numbers', '2, 6, 12, 20, 30'), num('n', 'How many more', 5, { min: 1, max: 50, int: true })],
    run: ({ n, s }) => {
      const a = numberList(s.s);
      if (a.length < 3) throw new Error('Enter at least three numbers.');
      if (a.length > 200) throw new Error('Enter at most 200 numbers.');
      if (a.some((v) => Math.abs(v) > 1e12)) throw new Error('Use numbers up to 1,000,000,000,000.');
      const eq = (x: number, y: number) => Math.abs(x - y) <= 1e-9 * Math.max(1, Math.abs(x), Math.abs(y));
      const L = a.length;
      const found: { rule: string; next: number[] }[] = [];
      const push = (rule: string, step: (v: number[]) => number) => {
        const v = [...a];
        for (let i = 0; i < n.n; i++) v.push(step(v));
        if (v.every((x) => Number.isFinite(x) && Math.abs(x) < 1e290)) found.push({ rule, next: v.slice(L) });
      };
      const diffs = [a];
      while (diffs[diffs.length - 1].length > 1) diffs.push(diffs[diffs.length - 1].slice(1).map((v, i) => v - diffs[diffs.length - 1][i]));
      const deg = diffs.findIndex((d) => d.every((v) => eq(v, d[0]) || Math.abs(v - d[0]) < 1e-9));
      if (deg >= 0 && deg <= L - 2) {
        const name = ['always the same number', `add ${sig(diffs[1][0])} each time`, 'the steps grow evenly (quadratic)', 'the steps of the steps grow evenly (cubic)'][deg] ?? `polynomial of degree ${deg}`;
        const tails = diffs.slice(0, deg + 1).map((d) => d[d.length - 1]);
        push(name[0].toUpperCase() + name.slice(1), () => { for (let i = deg - 1; i >= 0; i--) tails[i] += tails[i + 1]; return tails[0]; });
      }
      if (deg !== 0 && a.every((v) => v !== 0)) {
        const q = a[1] / a[0];
        if (a.slice(1).every((v, i) => eq(v / a[i], q))) push(`Multiply by ${sig(q)} each time`, (v) => v[v.length - 1] * q);
      }
      const solve = (rows: number[][]) => { const e = eliminate(rows.map((r) => [...r]), rows[0].length - 1); return e.rank === rows[0].length - 1 ? e.m.map((r, i) => r[r.length - 1] / r[i]) : null; };
      const nice = (v: number) => { const r = Math.round(v * 1e6) / 1e6; return Math.abs(v - r) < 1e-8 ? r : v; };
      if (!found.length && L >= 4) {
        const c = solve([[a[0], 1, a[1]], [a[1], 1, a[2]]])?.map(nice);
        if (c && a.slice(1).every((v, i) => eq(v, c[0] * a[i] + c[1]))) push(`Multiply by ${sig(c[0])}, then add ${sig(c[1])}`, (v) => c[0] * v[v.length - 1] + c[1]);
      }
      if (!found.length && L >= 5) {
        const c = solve([[a[0], a[1], a[2]], [a[1], a[2], a[3]]])?.map(nice);
        if (c && a.slice(2).every((v, i) => eq(v, c[0] * a[i] + c[1] * a[i + 1]))) push(c[0] === 1 && c[1] === 1 ? 'Add the last two numbers' : `${sig(c[1])} × the last + ${sig(c[0])} × the one before`, (v) => c[0] * v[v.length - 2] + c[1] * v[v.length - 1]);
      }
      if (!found.length && a.every((v) => Number.isInteger(v) && v > 1) && a.every((v) => isPrime(BigInt(v)))) {
        const next = (v: number) => { let p = BigInt(v) + 1n; while (!isPrime(p)) p++; return Number(p); };
        if (a.slice(1).every((v, i) => v === next(a[i]))) push('Prime numbers', (v) => next(v[v.length - 1]));
      }
      if (!found.length && L >= 4 && a.every((v) => v !== 0)) {
        const r = a.slice(1).map((v, i) => v / a[i]);
        const d = r[1] - r[0];
        if (d !== 0 && r.slice(1).every((v, i) => eq(v - r[i], d))) push('The factor itself grows evenly', (v) => v[v.length - 1] * (r[0] + d * (v.length - 1)));
      }
      if (!found.length && L >= 6) {
        const [p, q] = [a.filter((_, i) => i % 2 === 0), a.filter((_, i) => i % 2)];
        const step = (x: number[]) => x.slice(1).every((v, i) => eq(v - x[i], x[1] - x[0]));
        if (p.length >= 3 && q.length >= 3 && step(p) && step(q)) push('Two sequences take turns', (v) => 2 * v[v.length - 2] - v[v.length - 4]);
      }
      if (!found.length) return { rows: [['Rule', 'None of the usual ones fits']], note: 'Check the numbers or add more of them. Puzzles can follow any rule, including ones about words or digits.' };
      return { rows: found.flatMap(({ rule, next }, i): [string, Cell][] => [[found.length > 1 ? `Rule ${i + 1}` : 'Rule', rule], [found.length > 1 ? `Next for rule ${i + 1}` : 'Next numbers', next.map((v) => String(nice(Number(v.toPrecision(12))))).join(', ')]]) };
    },
    about: {
      seo: 'Number Sequence Solver: Find the Next Number',
      intro: 'A number sequence solver that finds the rule behind a row of numbers and continues it, for steps, factors, squares, cubes, Fibonacci types and primes.',
      notes: ['It tries even steps, constant factors, polynomials, multiply-and-add rules, sums of the last two, primes, growing factors and two sequences in turn.', 'At least one number more than the rule needs must fit, so that not every row gets an answer.', 'Several rules can fit the same numbers. More numbers make the answer more certain.'],
      example: '2, 6, 12, 20, 30\n42, 56, 72, 90, 110',
      faq: [['Is there always one right answer?', 'No. Strictly speaking any number can follow. The solver looks for the simplest usual rule.'], ['Why was no rule found?', 'The sequence may be based on digits, dates or words, or contain a typing error.'], ['Where do such tasks appear?', 'In aptitude and intelligence tests and in many job applications.']],
    },
  },
  'linear-interpolation-calculator': {
    fields: [num('x1', 'x₁', 10, { min: -1e15, max: 1e15 }), num('y1', 'y₁', 100, { min: -1e15, max: 1e15 }), num('x2', 'x₂', 20, { min: -1e15, max: 1e15 }), num('y2', 'y₂', 180, { min: -1e15, max: 1e15 }), num('x', 'x you look for', 14, { optional: true, min: -1e15, max: 1e15 }), num('y', 'or y you look for', '', { optional: true, min: -1e15, max: 1e15 })],
    run: ({ n }) => {
      if (n.x1 === n.x2) throw new Error('x₁ and x₂ must differ.');
      const k = (n.y2 - n.y1) / (n.x2 - n.x1);
      if (nan(n.x) === nan(n.y)) throw new Error('Enter either x or y, and leave the other blank.');
      if (nan(n.x) && k === 0) throw new Error('y is the same at both points, so x cannot be found.');
      const x = nan(n.x) ? n.x1 + (n.y - n.y1) / k : n.x;
      const y = nan(n.y) ? n.y1 + (n.x - n.x1) * k : n.y;
      const t = (x - n.x1) / (n.x2 - n.x1);
      return { rows: [nan(n.x) ? ['x', sig(x, 10)] : ['y', sig(y, 10)], ['Share of the way', percent(t * 100, 3)], ['Slope', sig(k)], ['Line', `y = ${writePoly(k ? [k, n.y1 - k * n.x1] : [n.y1])}`]], note: t < 0 || t > 1 ? 'The point lies outside the two known ones. Such an extrapolation is less certain.' : undefined };
    },
    about: {
      seo: 'Linear Interpolation Calculator',
      intro: 'A linear interpolation calculator that finds a value between two known points of a table or chart, in both directions, with slope and line equation.',
      notes: ['y = y₁ + (x − x₁) × (y₂ − y₁) ÷ (x₂ − x₁).', 'It assumes a straight line between the points. The closer they are, the better that fits.', 'Outside the two points it extrapolates, and tells you so.'],
      example: '(10, 100) and (20, 180), x = 14\ny = 132',
      faq: [['When do I need it?', 'To read values between the lines of a table, such as steam tables, tax tables or lab calibrations.'], ['What if the curve is bent?', 'Use the two nearest points, or fit a curve through more of them.'], ['What is lerp in games and graphics?', 'The same thing: a mix of two values, controlled by the share of the way.']],
    },
  },
};

export default specs;
