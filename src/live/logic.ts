/** The rules behind the live pages, apart from React so that they can be checked by themselves. */

/** One generation of Conway's Life. The edges join up. */
export function lifeStep(cells: Uint8Array, w: number, h: number): Uint8Array<ArrayBuffer> {
  const out = new Uint8Array(cells.length);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    let n = 0;
    for (let j = -1; j < 2; j++) for (let i = -1; i < 2; i++) if (i || j) n += cells[((y + j + h) % h) * w + ((x + i + w) % w)];
    out[y * w + x] = Number(n === 3 || (n === 2 && cells[y * w + x] === 1));
  }
  return out;
}

export type Dir = 'left' | 'right' | 'up' | 'down';
/** A move in 2048 on 16 cells, 0 for empty. */
export function slide(cells: number[], dir: Dir): { cells: number[]; gain: number; moved: boolean } {
  const out = [...cells];
  let gain = 0;
  for (let l = 0; l < 4; l++) {
    const at = [0, 1, 2, 3].map((i) => (dir === 'left' ? l * 4 + i : dir === 'right' ? l * 4 + 3 - i : dir === 'up' ? i * 4 + l : (3 - i) * 4 + l));
    const line = at.map((i) => cells[i]).filter(Boolean);
    for (let i = 0; i < line.length - 1; i++) if (line[i] === line[i + 1]) { line[i] *= 2; gain += line[i]; line.splice(i + 1, 1); }
    at.forEach((c, i) => { out[c] = line[i] ?? 0; });
  }
  return { cells: out, gain, moved: out.some((v, i) => v !== cells[i]) };
}
export const stuck = (cells: number[]) => (['left', 'right', 'up', 'down'] as Dir[]).every((d) => !slide(cells, d).moved);

export const around = (i: number, w: number, h: number): number[] => {
  const [x, y] = [i % w, Math.floor(i / w)];
  const out: number[] = [];
  for (let b = Math.max(0, y - 1); b <= Math.min(h - 1, y + 1); b++) for (let a = Math.max(0, x - 1); a <= Math.min(w - 1, x + 1); a++) if (b * w + a !== i) out.push(b * w + a);
  return out;
};
/** Mines anywhere but on and around the first field, as long as there is room. */
export function layMines(w: number, h: number, mines: number, first: number, rand: () => number = Math.random): boolean[] {
  const near = new Set([first, ...around(first, w, h)]);
  let free = Array.from({ length: w * h }, (_, i) => i).filter((i) => !near.has(i));
  if (free.length < mines) free = Array.from({ length: w * h }, (_, i) => i).filter((i) => i !== first);
  const out = Array<boolean>(w * h).fill(false);
  for (let k = 0; k < mines; k++) out[free.splice(Math.floor(rand() * free.length), 1)[0]] = true;
  return out;
}
/** Everything that opens with a click on `at`: fields without mines nearby open their neighbours. */
export function opened(mine: boolean[], open: boolean[], flag: boolean[], w: number, h: number, at: number): boolean[] {
  const out = [...open];
  const todo = [at];
  while (todo.length) {
    const i = todo.pop()!;
    if (out[i] || flag[i]) continue;
    out[i] = true;
    if (!mine[i] && around(i, w, h).every((k) => !mine[k])) todo.push(...around(i, w, h));
  }
  return out;
}

export type Mark = 'X' | 'O' | '';
const LINES = [[0, 1, 2], [3, 4, 5], [6, 7, 8], [0, 3, 6], [1, 4, 7], [2, 5, 8], [0, 4, 8], [2, 4, 6]];
export const winLine = (b: Mark[]) => LINES.find(([a, c, d]) => b[a] && b[a] === b[c] && b[a] === b[d]);
/** The best field for `me`, found by trying every game to its end. */
export function bestMove(b: Mark[], me: Mark): number {
  const other = me === 'X' ? 'O' : 'X';
  const worth = (g: Mark[], turn: Mark, depth: number): number => {
    const w = winLine(g);
    if (w) return g[w[0]] === me ? 10 - depth : depth - 10;
    const free = g.flatMap((v, i) => (v ? [] : [i]));
    if (!free.length) return 0;
    const all = free.map((i) => worth(g.map((v, k) => (k === i ? turn : v)), turn === 'X' ? 'O' : 'X', depth + 1));
    return turn === me ? Math.max(...all) : Math.min(...all);
  };
  let [best, at] = [-99, -1];
  b.forEach((v, i) => { if (!v) { const s = worth(b.map((x, k) => (k === i ? me : x)), other, 1); if (s > best) [best, at] = [s, i]; } });
  return at;
}

/** The first of four in a line on a 7 x 6 board, column by column from the bottom. */
export function four(b: number[]): number[] | undefined {
  for (let i = 0; i < 42; i++) if (b[i]) for (const [dx, dy] of [[1, 0], [0, 1], [1, 1], [1, -1]]) {
    const [x, y] = [i % 7, Math.floor(i / 7)];
    if (x + 3 * dx > 6 || y + 3 * dy > 5 || y + 3 * dy < 0) continue;
    const l = [0, 1, 2, 3].map((k) => (y + k * dy) * 7 + x + k * dx);
    if (l.every((c) => b[c] === b[i])) return l;
  }
}
/** Where a disc lands, or -1 if the column is full. Row 0 is the bottom. */
export const drop = (b: number[], col: number) => { for (let y = 0; y < 6; y++) if (!b[y * 7 + col]) return y * 7 + col; return -1; };
/** Column for player 2, looking `depth` moves ahead. */
export function fourMove(board: number[], depth = 6): number {
  const b = [...board];
  const score = () => { let s = 0; for (let i = 0; i < 42; i++) for (const [dx, dy] of [[1, 0], [0, 1], [1, 1], [1, -1]]) { const [x, y] = [i % 7, Math.floor(i / 7)]; if (x + 3 * dx > 6 || y + 3 * dy > 5 || y + 3 * dy < 0) continue; let [me, you] = [0, 0]; for (let k = 0; k < 4; k++) { const v = b[(y + k * dy) * 7 + x + k * dx]; if (v === 2) me++; else if (v) you++; } if (!you) s += [0, 1, 6, 40, 0][me]; if (!me) s -= [0, 1, 6, 40, 0][you]; } return s; };
  const order = [3, 2, 4, 1, 5, 0, 6];
  const go = (who: number, d: number, lo: number, hi: number): number => {
    if (four(b)) return who === 2 ? -10000 - d : 10000 + d;
    if (d === 0) return score();
    let best = who === 2 ? -1e9 : 1e9;
    let any = false;
    for (const c of order) {
      const at = drop(b, c);
      if (at < 0) continue;
      any = true;
      b[at] = who;
      const v = go(3 - who, d - 1, lo, hi);
      b[at] = 0;
      if (who === 2) { best = Math.max(best, v); lo = Math.max(lo, v); } else { best = Math.min(best, v); hi = Math.min(hi, v); }
      if (lo >= hi) break;
    }
    return any ? best : 0;
  };
  let [best, col] = [-1e9, -1];
  for (const c of order) { const at = drop(b, c); if (at < 0) continue; b[at] = 2; const v = go(1, depth - 1, best, 1e9); b[at] = 0; if (v > best || col < 0) [best, col] = [v, c]; }
  return col;
}

export interface Typed { wpm: number; raw: number; accuracy: number }
/** Speed counts right characters, five to a word; accuracy counts every key pressed. */
export function typing(goal: string, typed: string, wrongKeys: number, ms: number): Typed {
  let right = 0;
  for (let i = 0; i < typed.length; i++) if (typed[i] === goal[i]) right++;
  const min = Math.max(ms, 1) / 60000;
  const keys = right + wrongKeys;
  return { wpm: right / 5 / min, raw: typed.length / 5 / min, accuracy: keys ? (right / keys) * 100 : 100 };
}

/** Steps of a sorting method: pairs compared, and pairs swapped. */
export function sortSteps(kind: string, input: number[]): { swap: boolean; a: number; b: number }[] {
  const x = [...input];
  const out: { swap: boolean; a: number; b: number }[] = [];
  const less = (a: number, b: number) => { out.push({ swap: false, a, b }); return x[a] < x[b]; };
  const swap = (a: number, b: number) => { if (a === b) return; out.push({ swap: true, a, b }); [x[a], x[b]] = [x[b], x[a]]; };
  const n = x.length;
  if (kind === 'bubble') for (let e = n; e > 1; ) { let last = 0; for (let i = 1; i < e; i++) if (less(i, i - 1)) { swap(i, i - 1); last = i; } e = last; }
  else if (kind === 'insertion') for (let i = 1; i < n; i++) for (let k = i; k > 0 && less(k, k - 1); k--) swap(k, k - 1);
  else if (kind === 'selection') for (let i = 0; i < n - 1; i++) { let m = i; for (let k = i + 1; k < n; k++) if (less(k, m)) m = k; swap(i, m); }
  else if (kind === 'shell') for (let g = n >> 1; g > 0; g >>= 1) for (let i = g; i < n; i++) for (let k = i; k >= g && less(k, k - g); k -= g) swap(k, k - g);
  else if (kind === 'heap') {
    const sift = (i: number, end: number) => { for (;;) { let c = 2 * i + 1; if (c >= end) return; if (c + 1 < end && less(c, c + 1)) c++; if (!less(i, c)) return; swap(i, c); i = c; } };
    for (let i = (n >> 1) - 1; i >= 0; i--) sift(i, n);
    for (let e = n - 1; e > 0; e--) { swap(0, e); sift(0, e); }
  } else {
    const quick = (lo: number, hi: number) => { if (lo >= hi) return; swap((lo + hi) >> 1, hi); let k = lo; for (let i = lo; i < hi; i++) if (less(i, hi)) swap(i, k++); swap(k, hi); quick(lo, k - 1); quick(k + 1, hi); };
    quick(0, n - 1);
  }
  return out;
}

/** Double pendulum with unit masses and rods, one step of the classical Runge-Kutta method. State: angles, then speeds. */
export function pendulum(s: number[], dt: number, g = 9.81): number[] {
  const f = ([a, b, p, q]: number[]) => {
    const d = a - b;
    const den = 3 - Math.cos(2 * d);
    return [p, q, (-3 * g * Math.sin(a) - g * Math.sin(a - 2 * b) - 2 * Math.sin(d) * (q * q + p * p * Math.cos(d))) / den, (2 * Math.sin(d) * (2 * p * p + 2 * g * Math.cos(a) + q * q * Math.cos(d))) / den];
  };
  const add = (u: number[], v: number[], k: number) => u.map((x, i) => x + v[i] * k);
  const k1 = f(s);
  const k2 = f(add(s, k1, dt / 2));
  const k3 = f(add(s, k2, dt / 2));
  const k4 = f(add(s, k3, dt));
  return s.map((x, i) => x + (dt / 6) * (k1[i] + 2 * k2[i] + 2 * k3[i] + k4[i]));
}
export const pendulumEnergy = ([a, b, p, q]: number[], g = 9.81) => p * p + 0.5 * q * q + p * q * Math.cos(a - b) - 2 * g * Math.cos(a) - g * Math.cos(b);

/** Most common refresh rate behind a list of frame times, in Hz. */
export function frameRate(gaps: number[]): number | null {
  const x = gaps.filter((g) => g > 1).sort((a, b) => a - b);
  if (x.length < 10) return null;
  const mid = x[x.length >> 1];
  const near = x.filter((g) => Math.abs(g - mid) < mid * 0.2);
  return 1000 / (near.reduce((a, b) => a + b, 0) / near.length);
}
