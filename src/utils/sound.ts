/**
 * Work on audio samples as plain Float32Arrays, one per channel, so that
 * scripts/check-files.mjs can run it in Node.
 */
export type Samples = Float32Array<ArrayBuffer>;
export interface Sound {
  channels: Samples[];
  rate: number;
}
const each = (s: Sound, f: (c: Samples, i: number) => Samples): Sound => ({ ...s, channels: s.channels.map(f) });
export const seconds = (s: Sound) => s.channels[0].length / s.rate;

/** 16- or 24-bit PCM, or 32-bit float, in a RIFF/WAVE file. */
export function toWav({ channels, rate }: Sound, bits: 16 | 24 | 32 = 16): Uint8Array<ArrayBuffer> {
  const [n, k, size] = [channels[0].length, channels.length, bits / 8];
  const out = new Uint8Array(44 + n * k * size);
  const v = new DataView(out.buffer);
  const tag = (at: number, s: string) => { for (let i = 0; i < 4; i++) out[at + i] = s.charCodeAt(i); };
  tag(0, 'RIFF');
  v.setUint32(4, out.length - 8, true);
  tag(8, 'WAVE');
  tag(12, 'fmt ');
  v.setUint32(16, 16, true);
  v.setUint16(20, bits === 32 ? 3 : 1, true);
  v.setUint16(22, k, true);
  v.setUint32(24, rate, true);
  v.setUint32(28, rate * k * size, true);
  v.setUint16(32, k * size, true);
  v.setUint16(34, bits, true);
  tag(36, 'data');
  v.setUint32(40, n * k * size, true);
  let at = 44;
  for (let i = 0; i < n; i++)
    for (let c = 0; c < k; c++, at += size) {
      const x = channels[c][i];
      if (bits === 32) { v.setFloat32(at, x, true); continue; }
      const y = Math.max(-1, Math.min(1, x));
      const q = Math.round(y * (bits === 16 ? 32767 : 8388607));
      if (bits === 16) v.setInt16(at, q, true);
      else { out[at] = q & 255; out[at + 1] = (q >> 8) & 255; out[at + 2] = (q >> 16) & 255; }
    }
  return out;
}

export const cut = (s: Sound, from: number, to: number): Sound => each(s, (c) => c.slice(Math.max(0, Math.round(from * s.rate)), Math.max(0, Math.round(to * s.rate))));
export const reverse = (s: Sound): Sound => each(s, (c) => c.slice().reverse());
export const gain = (s: Sound, k: number): Sound => each(s, (c) => c.map((x) => x * k));
export const mono = (s: Sound): Sound => (s.channels.length === 1 ? s : { ...s, channels: [s.channels[0].map((_, i) => s.channels.reduce((a, c) => a + c[i], 0) / s.channels.length)] });
export const peak = (s: Sound) => { let m = 0; for (const c of s.channels) for (const x of c) if (Math.abs(x) > m) m = Math.abs(x); return m; };
export const rms = (s: Sound) => { let t = 0; let n = 0; for (const c of s.channels) { for (const x of c) t += x * x; n += c.length; } return n ? Math.sqrt(t / n) : 0; };
export const dB = (x: number) => 20 * Math.log10(x);
/** Bends what passes 0.8 softly towards 1, so that louder music does not crackle. */
export const limit = (s: Sound): Sound => each(s, (c) => c.map((x) => (Math.abs(x) <= 0.8 ? x : Math.sign(x) * (0.8 + 0.2 * Math.tanh((Math.abs(x) - 0.8) / 0.2)))));

/** Fades in and out, by equal power (a sine) or in a straight line. */
export function fade(s: Sound, inS: number, outS: number, curve: 'sine' | 'line'): Sound {
  const f = (t: number) => (curve === 'line' ? t : Math.sin((t * Math.PI) / 2));
  return each(s, (c) => {
    const [a, b] = [inS * s.rate, outS * s.rate];
    return c.map((x, i) => x * (i < a ? f(i / a) : 1) * (c.length - 1 - i < b ? f((c.length - 1 - i) / b) : 1));
  });
}

/** Plays `k` times as fast, which also raises the pitch. */
export const resample = (s: Sound, k: number): Sound => each(s, (c) => {
  const n = Math.max(1, Math.round(c.length / k));
  // Average over what is skipped, or speeding up folds high notes back down.
  const w = Math.max(1, k);
  return Float32Array.from({ length: n }, (_, i) => {
    if (w === 1) { const p = i * k; const j = Math.floor(p); const [y0, y1, y2, y3] = [c[Math.max(0, j - 1)], c[Math.min(j, c.length - 1)], c[Math.min(j + 1, c.length - 1)], c[Math.min(j + 2, c.length - 1)]]; const t = p - j; return y1 + 0.5 * t * (y2 - y0 + t * (2 * y0 - 5 * y1 + 4 * y2 - y3 + t * (3 * (y1 - y2) + y3 - y0))); }
    let [sum, weight] = [0, 0];
    const mid = i * k;
    for (let j = Math.ceil(mid - w); j <= mid + w; j++) { const g = 1 - Math.abs(j - mid) / w; if (j >= 0 && j < c.length && g > 0) { sum += c[j] * g; weight += g; } }
    return weight ? sum / weight : 0;
  });
});

/** Longer or shorter at the same pitch: WSOLA, pieces of 50 ms laid over each other where their waves fit best. */
export function stretch(s: Sound, k: number): Sound {
  const win = Math.round(s.rate * 0.05);
  const [hop, seek] = [win >> 1, Math.round(s.rate * 0.012)];
  const m = mono(s).channels[0];
  if (m.length < win * 2) return resample(s, k);
  const n = Math.round(m.length / k);
  const w = Float32Array.from({ length: win }, (_, i) => 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / win));
  const out = s.channels.map(() => new Float32Array(n + win));
  const sum = new Float32Array(n + win);
  let prev = 0;
  for (let at = 0; at < n; at += hop) {
    const want = Math.min(m.length - win, Math.round(at * k));
    let best = want;
    if (at) {
      const natural = prev + hop;
      let top = -Infinity;
      for (let d = -seek; d <= seek; d += 2) {
        const p = want + d;
        if (p < 0 || p + win > m.length || natural + hop > m.length) continue;
        let r = 0;
        let e = 1e-9;
        for (let i = 0; i < hop; i += 4) { r += m[natural + i] * m[p + i]; e += m[p + i] * m[p + i]; }
        r /= Math.sqrt(e);
        if (r > top) [top, best] = [r, p];
      }
    }
    for (let c = 0; c < out.length; c++) for (let i = 0; i < win; i++) out[c][at + i] += (s.channels[c][best + i] ?? 0) * w[i];
    for (let i = 0; i < win; i++) sum[at + i] += w[i];
    prev = best;
  }
  return { ...s, channels: out.map((c) => c.slice(0, n).map((x, i) => (sum[i] > 1e-3 ? x / sum[i] : x))) };
}

/** Parts louder than `level`, joined when the pause between them is shorter than `pause` seconds and widened by `keep`. */
export function loudParts(s: Sound, level: number, pause: number, keep: number): [from: number, to: number][] {
  const step = Math.max(1, Math.round(s.rate / 100));
  const n = s.channels[0].length;
  const parts: [number, number][] = [];
  for (let i = 0; i < n; i += step) {
    let loud = false;
    for (const c of s.channels) for (let j = i; j < Math.min(n, i + step) && !loud; j++) if (Math.abs(c[j]) >= level) loud = true;
    if (!loud) continue;
    const last = parts[parts.length - 1];
    if (last && (i - last[1]) / s.rate < pause) last[1] = Math.min(n, i + step);
    else parts.push([i, Math.min(n, i + step)]);
  }
  const out: [number, number][] = [];
  for (const [a, b] of parts) {
    const [x, y] = [Math.max(0, a / s.rate - keep), Math.min(n / s.rate, b / s.rate + keep)];
    if (out.length && x <= out[out.length - 1][1]) out[out.length - 1][1] = y;
    else out.push([x, y]);
  }
  return out;
}

/** One sound after another at the rate and channel count of the first, with a gap or a cross-fade (negative gap). */
export function join(list: Sound[], gap: number): Sound {
  const rate = list[0].rate;
  const k = Math.max(...list.map((s) => s.channels.length));
  const same = list.map((s) => { const r = s.rate === rate ? s : resample(s, s.rate / rate); return Array.from({ length: k }, (_, i) => r.channels[Math.min(i, r.channels.length - 1)]); });
  const over = (i: number) => (i === 0 ? 0 : gap >= 0 ? Math.round(gap * rate) : -Math.min(Math.round(-gap * rate), same[i - 1][0].length >> 1, same[i][0].length >> 1));
  let at = 0;
  const starts = same.map((s, i) => { at += over(i); const start = at; at += s[0].length; return start; });
  const channels = Array.from({ length: k }, () => new Float32Array(at));
  same.forEach((s, i) => s.forEach((c, j) => {
    const [a, b] = [Math.max(0, -over(i)), i + 1 < same.length ? Math.max(0, -over(i + 1)) : 0];
    for (let x = 0; x < c.length; x++) channels[j][starts[i] + x] += c[x] * (x < a ? Math.sin((x / a) * (Math.PI / 2)) : 1) * (c.length - x <= b ? Math.sin(((c.length - x) / b) * (Math.PI / 2)) : 1);
  }));
  return { rate, channels };
}

/** Second-order filter by the Audio EQ Cookbook (R. Bristow-Johnson). Gain in dB for shelves and peaks. */
export function biquad(s: Sound, type: 'lowpass' | 'highpass' | 'lowshelf' | 'highshelf' | 'peak' | 'notch', hz: number, q = Math.SQRT1_2, db = 0): Sound {
  const w = (2 * Math.PI * Math.min(hz, s.rate * 0.49)) / s.rate;
  const [c, a, A] = [Math.cos(w), Math.sin(w) / (2 * q), 10 ** (db / 40)];
  const r = 2 * Math.sqrt(A) * a;
  const [b0, b1, b2, a0, a1, a2] = {
    lowpass: [(1 - c) / 2, 1 - c, (1 - c) / 2, 1 + a, -2 * c, 1 - a],
    highpass: [(1 + c) / 2, -1 - c, (1 + c) / 2, 1 + a, -2 * c, 1 - a],
    notch: [1, -2 * c, 1, 1 + a, -2 * c, 1 - a],
    peak: [1 + a * A, -2 * c, 1 - a * A, 1 + a / A, -2 * c, 1 - a / A],
    lowshelf: [A * (A + 1 - (A - 1) * c + r), 2 * A * (A - 1 - (A + 1) * c), A * (A + 1 - (A - 1) * c - r), A + 1 + (A - 1) * c + r, -2 * (A - 1 + (A + 1) * c), A + 1 + (A - 1) * c - r],
    highshelf: [A * (A + 1 + (A - 1) * c + r), -2 * A * (A - 1 + (A + 1) * c), A * (A + 1 + (A - 1) * c - r), A + 1 - (A - 1) * c + r, 2 * (A - 1 - (A + 1) * c), A + 1 - (A - 1) * c - r],
  }[type];
  return each(s, (x) => {
    const y = new Float32Array(x.length);
    let [x1, x2, y1, y2] = [0, 0, 0, 0];
    for (let i = 0; i < x.length; i++) {
      const v = (b0 * x[i] + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2) / a0;
      [x2, x1, y2, y1] = [x1, x[i], y1, v];
      y[i] = v;
    }
    return y;
  });
}

/** In-place radix-2 transform of `re` and `im`, whose length is a power of two. */
export function fft(re: Float64Array, im: Float64Array) {
  const n = re.length;
  for (let i = 1, j = 0; i < n; i++) {
    let bit = n >> 1;
    for (; j & bit; bit >>= 1) j ^= bit;
    j ^= bit;
    if (i < j) { [re[i], re[j]] = [re[j], re[i]]; [im[i], im[j]] = [im[j], im[i]]; }
  }
  for (let len = 2; len <= n; len <<= 1) {
    const a = (-2 * Math.PI) / len;
    const half = len >> 1;
    for (let k = 0; k < half; k++) {
      const [c, z] = [Math.cos(a * k), Math.sin(a * k)];
      for (let i = k; i < n; i += len) {
        const j = i + half;
        const [x, y] = [re[j] * c - im[j] * z, re[j] * z + im[j] * c];
        re[j] = re[i] - x; im[j] = im[i] - y;
        re[i] += x; im[i] += y;
      }
    }
  }
}

/** Beats per minute from how the energy of successive moments rises: the lag at which that curve repeats best. */
export function tempo(s: Sound): { bpm: number; confidence: number } | null {
  const m = mono(s).channels[0];
  const hop = Math.round(s.rate / 200);
  const n = Math.floor(m.length / hop);
  if (n < 800) return null;
  const e = new Float32Array(n);
  for (let i = 0; i < n; i++) { let t = 0; for (let j = 0; j < hop; j++) t += m[i * hop + j] ** 2; e[i] = Math.log10(1e-7 + t / hop); }
  let on = e.map((x, i) => (i ? Math.max(0, x - e[i - 1]) : 0));
  const mean = on.reduce((a, b) => a + b, 0) / n;
  on = on.map((x) => x - mean);
  const auto = (lag: number) => { let t = 0; for (let i = 0; i + lag < n; i++) t += on[i] * on[i + lag]; return t / (n - lag); };
  const zero = auto(0);
  if (zero <= 1e-9) return null;
  const r = Float32Array.from({ length: 1300 }, (_, l) => (l < 20 ? 0 : auto(l) / zero));
  const smooth = (l: number) => { const j = Math.floor(l); const t = l - j; return (r[j] ?? 0) * (1 - t) + (r[j + 1] ?? 0) * t; };
  // Notes rarely fall on the exact 5 ms step, so neighbours count too.
  const near = (l: number) => Math.max(smooth(l - 0.5), smooth(l), smooth(l + 0.5));
  let best = { bpm: 0, score: -Infinity };
  for (let bpm = 60; bpm < 200; bpm += 0.1) {
    const lag = (60 * s.rate) / hop / bpm;
    // People tap along near 120, which settles whether it is 70 or 140.
    const taste = Math.exp(-0.5 * (Math.log2(bpm / 120) / 0.9) ** 2);
    const score = ((near(lag) + near(lag * 2) + near(lag * 3) + near(lag * 4)) / 4) * taste;
    if (score > best.score) best = { bpm, score };
  }
  return { bpm: best.bpm, confidence: Math.max(0, Math.min(1, best.score)) };
}

/** Pitch of a short piece by the YIN method, or null when it has no clear one. */
export function pitch(x: Float32Array, rate: number, min = 50, max = 1500): number | null {
  const hi = Math.min(Math.floor(rate / min), x.length >> 1);
  const lo = Math.max(2, Math.floor(rate / max));
  let e = 0;
  for (const v of x) e += v * v;
  if (Math.sqrt(e / x.length) < 0.004) return null;
  const n = x.length - hi;
  const d = new Float64Array(hi + 1);
  let run = 0;
  d[0] = 1;
  for (let t = 1; t <= hi; t++) {
    let sum = 0;
    for (let i = 0; i < n; i++) { const q = x[i] - x[i + t]; sum += q * q; }
    run += sum;
    d[t] = run ? (sum * t) / run : 1;
  }
  for (let t = lo; t < hi; t++)
    if (d[t] < 0.15) {
      while (t + 1 < hi && d[t + 1] < d[t]) t++;
      const [a, b, c] = [d[t - 1], d[t], d[t + 1]];
      const k = a - 2 * b + c;
      return rate / (t + (k ? (a - c) / (2 * k) : 0));
    }
  return null;
}
