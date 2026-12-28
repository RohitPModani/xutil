/**
 * A small arithmetic parser for the scientific calculator and the function
 * grapher. Compiles text to a function of its variables; never uses eval.
 *
 * Precedence, loosest first: + −, × ÷ % and implied multiplication (2x, 3(4)),
 * unary minus, ^ (right-associative, so −2^2 is −4), postfix !.
 */
export type Env = Record<string, number>;
type Node = (env: Env) => number;

const CONSTANTS: Record<string, number> = { pi: Math.PI, π: Math.PI, tau: 2 * Math.PI, e: Math.E, phi: (1 + Math.sqrt(5)) / 2 };

function factorial(n: number): number {
  if (n < 0 || !Number.isInteger(n)) throw new Error('Factorial needs a whole number of zero or more.');
  if (n > 170) throw new Error('Factorials above 170! are too large for this calculator.');
  let r = 1;
  for (let i = 2; i <= n; i++) r *= i;
  return r;
}

const inTurns = ['sin', 'cos', 'tan'];
const outTurns = ['asin', 'acos', 'atan'];
/** Snaps values such as sin(π) = 1.2e-16 to what they stand for. */
const snap = (n: number) => (Math.abs(n) < 1e-15 ? 0 : n);

const FUNCTIONS: Record<string, [arity: number, fn: (...a: number[]) => number]> = {
  sin: [1, (x) => snap(Math.sin(x))], cos: [1, (x) => snap(Math.cos(x))],
  tan: [1, (x) => (snap(Math.cos(x)) === 0 ? NaN : snap(Math.tan(x)))],
  asin: [1, Math.asin], acos: [1, Math.acos], atan: [1, Math.atan],
  sinh: [1, Math.sinh], cosh: [1, Math.cosh], tanh: [1, Math.tanh],
  sqrt: [1, Math.sqrt], cbrt: [1, Math.cbrt], abs: [1, Math.abs], exp: [1, Math.exp],
  ln: [1, Math.log], log: [1, Math.log10], log2: [1, Math.log2],
  floor: [1, Math.floor], ceil: [1, Math.ceil], round: [1, (x) => Math.sign(x) * Math.round(Math.abs(x))], sign: [1, Math.sign],
  min: [-1, Math.min], max: [-1, Math.max], root: [2, (x, n) => (x < 0 && Math.abs(n % 2) === 1 ? -((-x) ** (1 / n)) : x ** (1 / n))],
  mod: [2, (a, b) => a - b * Math.floor(a / b)],
};

export const FUNCTION_NAMES = Object.keys(FUNCTIONS);

export function compile(source: string, { variables = [], degrees = false }: { variables?: string[]; degrees?: boolean } = {}): Node {
  const s = source.replace(/×|·/g, '*').replace(/÷/g, '/').replace(/[−–]/g, '-').replace(/\*\*/g, '^').replace(/√/g, 'sqrt').replace(/²/g, '^2').replace(/³/g, '^3');
  if (s.length > 2000) throw new Error('Keep the expression under 2,000 characters.');
  const tokens = s.match(/\d+\.?\d*(?:e[-+]?\d+)?|\.\d+(?:e[-+]?\d+)?|[a-zπ]+[0-9]*|[-+*/^%!(),]|\S/giu) ?? [];
  if (!tokens.length) throw new Error('Enter an expression.');
  let i = 0;
  let depth = 0;
  const peek = () => tokens[i];
  const expect = (t: string) => {
    if (tokens[i] !== t) throw new Error(tokens[i] === undefined ? `Add a closing “${t}”.` : `Expected “${t}” but found “${tokens[i]}”.`);
    i++;
  };

  const sum = (): Node => {
    let a = product();
    while (peek() === '+' || peek() === '-') {
      const op = tokens[i++];
      const l = a;
      const r = product();
      a = op === '+' ? (v) => l(v) + r(v) : (v) => l(v) - r(v);
    }
    return a;
  };
  const startsValue = (t: string | undefined) => t !== undefined && /^[\d.a-zπ(]/iu.test(t);
  const product = (): Node => {
    let a = unary();
    for (;;) {
      const t = peek();
      if (t === '*' || t === '/' || t === '%') {
        i++;
        const l = a;
        const r = unary();
        a = t === '*' ? (v) => l(v) * r(v) : t === '/' ? (v) => l(v) / r(v) : (v) => l(v) % r(v);
      } else if (startsValue(t)) {
        const l = a;
        const r = power();
        a = (v) => l(v) * r(v);
      } else return a;
    }
  };
  const unary = (): Node => {
    let sign = 1;
    while (peek() === '-' || peek() === '+') if (tokens[i++] === '-') sign = -sign;
    const a = power();
    return sign < 0 ? (v) => -a(v) : a;
  };
  const power = (): Node => {
    const base = postfix();
    if (peek() !== '^') return base;
    i++;
    const ex = unary();
    return (v) => base(v) ** ex(v);
  };
  const postfix = (): Node => {
    let a = atom();
    while (peek() === '!') {
      i++;
      const x = a;
      a = (v) => factorial(x(v));
    }
    return a;
  };
  const atom = (): Node => {
    const t = tokens[i++];
    if (t === undefined) throw new Error('The expression ends too early.');
    if (++depth > 500) throw new Error('The expression is nested too deeply.');
    try {
      if (/^[\d.]/.test(t) && t !== '.') {
        const n = Number(t);
        if (tokens[i] !== undefined && /^[\d.]/.test(tokens[i])) throw new Error(`“${t}${tokens[i]}” is not a number.`);
        return () => n;
      }
      if (t === '(') {
        const a = sum();
        expect(')');
        return a;
      }
      const name = t.toLowerCase();
      if (variables.includes(name)) return (v) => v[name];
      if (Object.hasOwn(CONSTANTS, name)) return () => CONSTANTS[name];
      if (Object.hasOwn(FUNCTIONS, name)) {
        const [arity, fn] = FUNCTIONS[name];
        if (peek() !== '(') throw new Error(`Put brackets after ${name}, for example ${name}(2${arity === 2 ? ', 3' : ''}).`);
        i++;
        const args = [sum()];
        while (peek() === ',') {
          i++;
          args.push(sum());
        }
        expect(')');
        if (arity > 0 && args.length !== arity) throw new Error(arity > 1 ? `${name} takes ${arity} values.` : `${name} takes ${arity} value.`);
        if (degrees && inTurns.includes(name)) return (v) => fn((args[0](v) * Math.PI) / 180);
        if (degrees && outTurns.includes(name)) return (v) => (fn(args[0](v)) * 180) / Math.PI;
        return (v) => fn(...args.map((a) => a(v)));
      }
      if (/^[a-zπ]/iu.test(t)) throw new Error(`“${t}” is not a function or constant this page knows.`);
      throw new Error(`“${t}” cannot be used there.`);
    } finally {
      depth--;
    }
  };

  const out = sum();
  if (i < tokens.length) throw new Error(tokens[i] === ')' ? 'There is a closing bracket without an opening one.' : `“${tokens[i]}” cannot be used there.`);
  return out;
}
