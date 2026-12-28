/**
 * Pixel work for the image tools on plain RGBA arrays, so that
 * scripts/check-files.mjs can run all of it in Node. `Px` has the shape of ImageData.
 */
export interface Px {
  data: Uint8ClampedArray<ArrayBuffer>;
  width: number;
  height: number;
}
export type Rgb = [number, number, number];

/** Name, what is missing, and the matrix for linear light by Machado, Oliveira and Fernandes (2009). */
export const BLIND: [string, string, number[]][] = [
  ['Protanopia', 'no red cones, 1% of men', [0.152286, 1.052583, -0.204868, 0.114503, 0.786281, 0.099216, -0.003882, -0.048116, 1.051998]],
  ['Deuteranopia', 'no green cones, 1% of men', [0.367322, 0.860646, -0.227968, 0.280085, 0.672501, 0.047413, -0.01182, 0.04294, 0.968881]],
  ['Tritanopia', 'no blue cones, very rare', [1.255528, -0.076749, -0.178779, -0.078411, 0.930809, 0.147602, 0.004733, 0.691367, 0.3039]],
  ['Achromatopsia', 'no colour at all, very rare', [0.2126, 0.7152, 0.0722, 0.2126, 0.7152, 0.0722, 0.2126, 0.7152, 0.0722]],
];
const LIN = Float64Array.from({ length: 256 }, (_, v) => (v / 255 <= 0.04045 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4));
const unlin = (v: number) => (v <= 0 ? 0 : v >= 1 ? 255 : 255 * (v <= 0.0031308 ? 12.92 * v : 1.055 * v ** (1 / 2.4) - 0.055));
/** The picture as seen with one of the kinds in `BLIND`. */
export function simulateSight(p: Px, kind: string): Px {
  const m = BLIND.find((x) => x[0] === kind)![2];
  return mapPixels(p, (r, g, b) => { const [x, y, z] = [LIN[r], LIN[g], LIN[b]]; return [unlin(m[0] * x + m[1] * y + m[2] * z), unlin(m[3] * x + m[4] * y + m[5] * z), unlin(m[6] * x + m[7] * y + m[8] * z)]; });
}

export const blank = (width: number, height: number): Px => ({ data: new Uint8ClampedArray(width * height * 4), width, height });
export const luma = (r: number, g: number, b: number) => 0.2126 * r + 0.7152 * g + 0.0722 * b;

/** Runs `f` on every pixel's colour; alpha stays. */
export function mapPixels(p: Px, f: (r: number, g: number, b: number) => Rgb): Px {
  const d = new Uint8ClampedArray(p.data);
  for (let i = 0; i < d.length; i += 4) {
    const [r, g, b] = f(d[i], d[i + 1], d[i + 2]);
    d[i] = r;
    d[i + 1] = g;
    d[i + 2] = b;
  }
  return { ...p, data: d };
}

export interface Look { brightness: number; contrast: number; saturation: number; hue: number; sepia: number; warmth: number }
/** The CSS filter functions as one pass, in the order brightness, contrast, saturate, hue-rotate, sepia. All in per cent, 100 is unchanged; hue in degrees; warmth from -100. */
export function adjust(p: Px, o: Look): Px {
  const s = o.saturation / 100;
  const a = (o.hue * Math.PI) / 180;
  const [c, z] = [Math.cos(a), Math.sin(a)];
  const mul = (x: number[], y: number[]) => [0, 1, 2].flatMap((i) => [0, 1, 2].map((j) => x[i * 3] * y[j] + x[i * 3 + 1] * y[j + 3] + x[i * 3 + 2] * y[j + 6]));
  const sat = [0.213 + 0.787 * s, 0.715 - 0.715 * s, 0.072 - 0.072 * s, 0.213 - 0.213 * s, 0.715 + 0.285 * s, 0.072 - 0.072 * s, 0.213 - 0.213 * s, 0.715 - 0.715 * s, 0.072 + 0.928 * s];
  const hue = [0.213 + c * 0.787 - z * 0.213, 0.715 - c * 0.715 - z * 0.715, 0.072 - c * 0.072 + z * 0.928, 0.213 - c * 0.213 + z * 0.143, 0.715 + c * 0.285 + z * 0.14, 0.072 - c * 0.072 - z * 0.283, 0.213 - c * 0.213 - z * 0.787, 0.715 - c * 0.715 + z * 0.715, 0.072 + c * 0.928 + z * 0.072];
  const k = 1 - o.sepia / 100;
  const sep = [0.393 + 0.607 * k, 0.769 - 0.769 * k, 0.189 - 0.189 * k, 0.349 - 0.349 * k, 0.686 + 0.314 * k, 0.168 - 0.168 * k, 0.272 - 0.272 * k, 0.534 - 0.534 * k, 0.131 + 0.869 * k];
  const m = mul(sep, mul(hue, sat));
  const [br, co, w] = [o.brightness / 100, o.contrast / 100, o.warmth * 0.4];
  const lin = (v: number) => Math.min(255, Math.max(0, (Math.min(255, v * br) - 127.5) * co + 127.5));
  return mapPixels(p, (r0, g0, b0) => {
    const [r, g, b] = [lin(r0), lin(g0), lin(b0)];
    return [m[0] * r + m[1] * g + m[2] * b + w, m[3] * r + m[4] * g + m[5] * b, m[6] * r + m[7] * g + m[8] * b - w];
  });
}

/** Three box blurs, which come within a few per cent of a Gaussian of that sigma. Colours are weighted by alpha so transparent edges do not darken. */
export function blur(p: Px, sigma: number): Px {
  if (sigma <= 0) return { ...p, data: new Uint8ClampedArray(p.data) };
  const { width: W, height: H } = p;
  const n = W * H;
  let a = new Float32Array(n * 4);
  for (let i = 0; i < n * 4; i += 4) {
    const al = p.data[i + 3] / 255;
    a[i] = p.data[i] * al;
    a[i + 1] = p.data[i + 1] * al;
    a[i + 2] = p.data[i + 2] * al;
    a[i + 3] = p.data[i + 3];
  }
  let b = new Float32Array(n * 4);
  const ideal = Math.sqrt((12 * sigma * sigma) / 3 + 1);
  let lo = Math.floor(ideal);
  if (lo % 2 === 0) lo--;
  const m = Math.round((12 * sigma * sigma - 3 * lo * lo - 12 * lo - 9) / (-4 * lo - 4));
  const pass = (src: Float32Array, dst: Float32Array, r: number, len: number, count: number, step: number, jump: number) => {
    for (let row = 0; row < count; row++) {
      const at = row * jump;
      for (let c = 0; c < 4; c++) {
        const first = src[at + c];
        const last = src[at + (len - 1) * step + c];
        let sum = first * (r + 1);
        for (let i = 0; i < r; i++) sum += src[at + Math.min(i, len - 1) * step + c];
        for (let i = 0; i < len; i++) {
          sum += (i + r < len ? src[at + (i + r) * step + c] : last) - (i - r - 1 >= 0 ? src[at + (i - r - 1) * step + c] : first);
          dst[at + i * step + c] = sum / (2 * r + 1);
        }
      }
    }
  };
  for (let i = 0; i < 3; i++) {
    const r = ((i < m ? lo : lo + 2) - 1) / 2;
    pass(a, b, r, W, H, 4, W * 4);
    [a, b] = [b, a];
    pass(a, b, r, H, W, W * 4, 4);
    [a, b] = [b, a];
  }
  const out = blank(W, H);
  for (let i = 0; i < n * 4; i += 4) {
    const al = a[i + 3] / 255;
    if (al > 0) {
      out.data[i] = a[i] / al;
      out.data[i + 1] = a[i + 1] / al;
      out.data[i + 2] = a[i + 2] / al;
    }
    out.data[i + 3] = a[i + 3];
  }
  return out;
}

/** Unsharp mask: adds back what a blur takes away. */
export function sharpen(p: Px, amount: number, radius: number): Px {
  const soft = blur(p, radius);
  const d = new Uint8ClampedArray(p.data);
  for (let i = 0; i < d.length; i += 4) for (let c = 0; c < 3; c++) d[i + c] = p.data[i + c] + (p.data[i + c] - soft.data[i + c]) * amount;
  return { ...p, data: d };
}

/** Each block of `size` pixels becomes its average colour. */
export function pixelate(p: Px, size: number, box = { x: 0, y: 0, w: p.width, h: p.height }): Px {
  const d = new Uint8ClampedArray(p.data);
  const [X, Y] = [Math.min(p.width, box.x + box.w), Math.min(p.height, box.y + box.h)];
  for (let y0 = box.y; y0 < Y; y0 += size)
    for (let x0 = box.x; x0 < X; x0 += size) {
      const [x1, y1] = [Math.min(X, x0 + size), Math.min(Y, y0 + size)];
      const s = [0, 0, 0, 0];
      for (let y = y0; y < y1; y++)
        for (let x = x0; x < x1; x++) {
          const i = (y * p.width + x) * 4;
          const al = p.data[i + 3];
          for (let c = 0; c < 3; c++) s[c] += p.data[i + c] * al;
          s[3] += al;
        }
      const n = (x1 - x0) * (y1 - y0);
      for (let y = y0; y < y1; y++)
        for (let x = x0; x < x1; x++) {
          const i = (y * p.width + x) * 4;
          for (let c = 0; c < 3; c++) d[i + c] = s[3] ? s[c] / s[3] : 0;
          d[i + 3] = s[3] / n;
        }
    }
  return { ...p, data: d };
}

export const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5].map((v) => (v + 0.5) / 16);
/** Reduces to the palette, by nearest colour, by the Floyd–Steinberg or Atkinson error spread, or with a 4 × 4 pattern. */
export function dither(p: Px, palette: Rgb[], how: 'none' | 'floyd' | 'atkinson' | 'bayer'): Px {
  const { width: W, height: H } = p;
  const buf = Float32Array.from(p.data);
  const out = new Uint8ClampedArray(p.data);
  const spread: [number, number, number][] = how === 'floyd' ? [[1, 0, 7 / 16], [-1, 1, 3 / 16], [0, 1, 5 / 16], [1, 1, 1 / 16]] : how === 'atkinson' ? [[1, 0, 1 / 8], [2, 0, 1 / 8], [-1, 1, 1 / 8], [0, 1, 1 / 8], [1, 1, 1 / 8], [0, 2, 1 / 8]] : [];
  const range = 255 / Math.max(1, palette.length ** (1 / 3));
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      const i = (y * W + x) * 4;
      const push = how === 'bayer' ? (BAYER[(y % 4) * 4 + (x % 4)] - 0.5) * range : 0;
      const [r, g, b] = [buf[i] + push, buf[i + 1] + push, buf[i + 2] + push];
      let best = palette[0];
      let bd = Infinity;
      for (const q of palette) {
        const e = 0.3 * (q[0] - r) ** 2 + 0.59 * (q[1] - g) ** 2 + 0.11 * (q[2] - b) ** 2;
        if (e < bd) [bd, best] = [e, q];
      }
      for (let c = 0; c < 3; c++) {
        out[i + c] = best[c];
        const err = buf[i + c] - best[c];
        for (const [dx, dy, k] of spread) if (x + dx >= 0 && x + dx < W && y + dy < H) buf[i + (dy * W + dx) * 4 + c] += err * k;
      }
    }
  return { ...p, data: out };
}

/** Makes pixels near `target` transparent, with a soft step of `soft`. With `flood` only the ones joined to the edge of the image. Distances are 0 to 100. */
export function keyOut(p: Px, target: Rgb, tolerance: number, soft: number, flood: boolean): Px {
  const { width: W, height: H } = p;
  const d = new Uint8ClampedArray(p.data);
  const dist = (i: number) => Math.sqrt(((p.data[i] - target[0]) ** 2 + (p.data[i + 1] - target[1]) ** 2 + (p.data[i + 2] - target[2]) ** 2) / 195075) * 100;
  const clear = (i: number) => {
    const e = dist(i);
    if (e <= tolerance) d[i + 3] = 0;
    else if (e < tolerance + soft) d[i + 3] = (p.data[i + 3] * (e - tolerance)) / soft;
  };
  if (!flood) {
    for (let i = 0; i < d.length; i += 4) clear(i);
    return { ...p, data: d };
  }
  const seen = new Uint8Array(W * H);
  const queue: number[] = [];
  const add = (x: number, y: number) => {
    const n = y * W + x;
    if (x < 0 || y < 0 || x >= W || y >= H || seen[n] || dist(n * 4) > tolerance + soft) return;
    seen[n] = 1;
    queue.push(n);
  };
  for (let x = 0; x < W; x++) { add(x, 0); add(x, H - 1); }
  for (let y = 0; y < H; y++) { add(0, y); add(W - 1, y); }
  while (queue.length) {
    const n = queue.pop()!;
    clear(n * 4);
    if (dist(n * 4) > tolerance) continue;
    const [x, y] = [n % W, Math.floor(n / W)];
    add(x + 1, y); add(x - 1, y); add(x, y + 1); add(x, y - 1);
  }
  return { ...p, data: d };
}

/** Marks what differs between two images of the same size; returns the picture and the share of pixels that do. */
export function difference(a: Px, b: Px, tolerance: number): { px: Px; share: number; box: { x: number; y: number; w: number; h: number } | null } {
  const px = blank(a.width, a.height);
  let n = 0;
  let [x0, y0, x1, y1] = [a.width, a.height, -1, -1];
  for (let i = 0; i < a.data.length; i += 4) {
    const e = Math.max(...[0, 1, 2, 3].map((c) => Math.abs(a.data[i + c] - b.data[i + c])));
    if (e > tolerance * 2.55) {
      n++;
      const [x, y] = [(i / 4) % a.width, Math.floor(i / 4 / a.width)];
      [x0, y0, x1, y1] = [Math.min(x0, x), Math.min(y0, y), Math.max(x1, x), Math.max(y1, y)];
      px.data.set([255, 0, 60, 255], i);
    } else {
      const g = 255 - (255 - luma(a.data[i], a.data[i + 1], a.data[i + 2])) * 0.25;
      px.data.set([g, g, g, 255], i);
    }
  }
  return { px, share: n / (a.width * a.height), box: n ? { x: x0, y: y0, w: x1 - x0 + 1, h: y1 - y0 + 1 } : null };
}

/** Tangent-space normal map from brightness as height, with the Sobel operator. */
export function normalMap(p: Px, strength: number, flipY: boolean): Px {
  const { width: W, height: H } = p;
  const h = (x: number, y: number) => {
    const i = (Math.min(H - 1, Math.max(0, y)) * W + Math.min(W - 1, Math.max(0, x))) * 4;
    return luma(p.data[i], p.data[i + 1], p.data[i + 2]) / 255;
  };
  const out = blank(W, H);
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      const dx = (h(x + 1, y - 1) + 2 * h(x + 1, y) + h(x + 1, y + 1) - h(x - 1, y - 1) - 2 * h(x - 1, y) - h(x - 1, y + 1)) * strength;
      const dy = (h(x - 1, y + 1) + 2 * h(x, y + 1) + h(x + 1, y + 1) - h(x - 1, y - 1) - 2 * h(x, y - 1) - h(x + 1, y - 1)) * strength * (flipY ? -1 : 1);
      const l = Math.hypot(dx, dy, 1);
      out.data.set([(-dx / l + 1) * 127.5, (dy / l + 1) * 127.5, (1 / l + 1) * 127.5, 255], (y * W + x) * 4);
    }
  return out;
}

/* ---- Hidden text ------------------------------------------------------------ */

const MAGIC = [0x58, 0x55, 0x54, 0x31];
/** Bytes an image can hide: one bit in each colour of each pixel, less an eight-byte head. */
export const hideCapacity = (p: Px) => Math.max(0, Math.floor((p.width * p.height * 3) / 8) - 8);
export function hideBytes(p: Px, bytes: Uint8Array): Px {
  if (bytes.length > hideCapacity(p)) throw new Error(`This image can hide ${hideCapacity(p).toLocaleString('en-GB')} bytes, and the text needs ${bytes.length.toLocaleString('en-GB')}. Use a larger image or a shorter text.`);
  const all = Uint8Array.from([...MAGIC, ...[24, 16, 8, 0].map((s) => (bytes.length >>> s) & 255), ...bytes]);
  const d = new Uint8ClampedArray(p.data);
  // Browsers round the colours of see-through pixels, which would lose the bits.
  for (let i = 3; i < d.length; i += 4) d[i] = 255;
  for (let b = 0; b < all.length * 8; b++) {
    const i = Math.floor(b / 3) * 4 + (b % 3);
    d[i] = (d[i] & 254) | ((all[b >> 3] >> (7 - (b & 7))) & 1);
  }
  return { ...p, data: d };
}
export function findBytes(p: Px): Uint8Array | null {
  const read = (from: number, count: number) => Uint8Array.from({ length: count }, (_, k) => { let v = 0; for (let b = (from + k) * 8; b < (from + k + 1) * 8; b++) v = (v << 1) | (p.data[Math.floor(b / 3) * 4 + (b % 3)] & 1); return v; });
  if (p.width * p.height * 3 < 64) return null;
  const head = read(0, 8);
  if (!MAGIC.every((m, i) => head[i] === m)) return null;
  const n = ((head[4] << 24) | (head[5] << 16) | (head[6] << 8) | head[7]) >>> 0;
  return n > hideCapacity(p) ? null : read(8, n);
}

/* ---- Writing files ------------------------------------------------------------ */

const crcTable = Uint32Array.from({ length: 256 }, (_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0; });
export const crc32 = (b: Uint8Array) => { let c = 0xffffffff; for (const x of b) c = crcTable[(c ^ x) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };

/** Reads the print resolution of a PNG or JPEG, or null when it states none. */
export function readDpi(b: Uint8Array): number | null {
  const v = new DataView(b.buffer, b.byteOffset, b.byteLength);
  if (b[0] === 0x89) {
    for (let i = 8; i + 12 <= b.length; i += 12 + v.getUint32(i)) {
      const type = String.fromCharCode(...b.subarray(i + 4, i + 8));
      if (type === 'pHYs' && b[i + 16] === 1) return v.getUint32(i + 8) * 0.0254;
      if (type === 'IDAT') return null;
    }
    return null;
  }
  if (b[0] === 0xff && b[2] === 0xff && b[3] === 0xe0 && b[6] === 0x4a) return b[13] === 1 ? v.getUint16(14) : b[13] === 2 ? v.getUint16(14) * 2.54 : null;
  return null;
}
/** Writes the print resolution into a PNG (pHYs) or JPEG (JFIF head) without touching the picture. */
export function setDpi(b: Uint8Array, dpi: number): Uint8Array<ArrayBuffer> {
  const join = (...x: Uint8Array[]) => { const o = new Uint8Array(x.reduce((a, c) => a + c.length, 0)); let at = 0; for (const c of x) { o.set(c, at); at += c.length; } return o; };
  if (b[0] === 0x89 && b[1] === 0x50) {
    const v = new DataView(b.buffer, b.byteOffset, b.byteLength);
    const parts = [b.subarray(0, 8)];
    for (let i = 8; i + 12 <= b.length; ) {
      const end = i + 12 + v.getUint32(i);
      const type = String.fromCharCode(...b.subarray(i + 4, i + 8));
      if (type !== 'pHYs') parts.push(b.subarray(i, end));
      if (type === 'IHDR') {
        const c = new Uint8Array(21);
        const w = new DataView(c.buffer);
        w.setUint32(0, 9);
        c.set([0x70, 0x48, 0x59, 0x73], 4);
        w.setUint32(8, Math.round(dpi / 0.0254));
        w.setUint32(12, Math.round(dpi / 0.0254));
        c[16] = 1;
        w.setUint32(17, crc32(c.subarray(4, 17)));
        parts.push(c);
      }
      i = end;
    }
    return join(...parts);
  }
  if (b[0] === 0xff && b[1] === 0xd8) {
    const n = Math.round(dpi);
    const head = Uint8Array.from([0xff, 0xe0, 0, 16, 0x4a, 0x46, 0x49, 0x46, 0, 1, 2, 1, n >> 8, n & 255, n >> 8, n & 255, 0, 0]);
    const jfif = b[2] === 0xff && b[3] === 0xe0 && b[6] === 0x4a;
    return join(b.subarray(0, 2), head, b.subarray(jfif ? 4 + ((b[4] << 8) | b[5]) : 2));
  }
  throw new Error('Only PNG and JPEG files store a print resolution this tool can change.');
}

/** An uncompressed 24-bit BMP; see-through parts are laid on `back`. */
export function toBmp(p: Px, back: Rgb = [255, 255, 255]): Uint8Array<ArrayBuffer> {
  const row = Math.ceil((p.width * 3) / 4) * 4;
  const out = new Uint8Array(54 + row * p.height);
  const v = new DataView(out.buffer);
  out.set([0x42, 0x4d]);
  v.setUint32(2, out.length, true);
  v.setUint32(10, 54, true);
  v.setUint32(14, 40, true);
  v.setInt32(18, p.width, true);
  v.setInt32(22, p.height, true);
  v.setUint16(26, 1, true);
  v.setUint16(28, 24, true);
  v.setUint32(34, row * p.height, true);
  v.setInt32(38, 2835, true);
  v.setInt32(42, 2835, true);
  for (let y = 0; y < p.height; y++)
    for (let x = 0; x < p.width; x++) {
      const i = (y * p.width + x) * 4;
      const a = p.data[i + 3] / 255;
      const o = 54 + (p.height - 1 - y) * row + x * 3;
      for (let c = 0; c < 3; c++) out[o + c] = Math.round(p.data[i + 2 - c] * a + back[2 - c] * (1 - a));
    }
  return out;
}

/** Nearest palette entry for every pixel, cached per 5-bit colour. */
export function indexed(p: Px, palette: Rgb[]): Uint8Array {
  const cache = new Int16Array(32768).fill(-1);
  const out = new Uint8Array(p.width * p.height);
  for (let n = 0; n < out.length; n++) {
    const i = n * 4;
    const k = ((p.data[i] >> 3) << 10) | ((p.data[i + 1] >> 3) << 5) | (p.data[i + 2] >> 3);
    if (cache[k] < 0) {
      let bd = Infinity;
      palette.forEach((q, j) => { const e = (q[0] - p.data[i]) ** 2 + (q[1] - p.data[i + 1]) ** 2 + (q[2] - p.data[i + 2]) ** 2; if (e < bd) [bd, cache[k]] = [e, j]; });
    }
    out[n] = cache[k];
  }
  return out;
}

/** GIF's LZW: codes start one bit wider than the pixels and grow to 12 bits. */
export function lzw(pixels: Uint8Array, bits: number): Uint8Array {
  const out: number[] = [];
  const [clear, end] = [1 << bits, (1 << bits) + 1];
  let [size, next, acc, held] = [bits + 1, end + 1, 0, 0];
  let dict = new Map<number, number>();
  const emit = (code: number) => {
    acc |= code << held;
    held += size;
    while (held >= 8) { out.push(acc & 255); acc >>>= 8; held -= 8; }
  };
  emit(clear);
  let cur = pixels[0];
  for (let i = 1; i < pixels.length; i++) {
    const key = (cur << 8) | pixels[i];
    const hit = dict.get(key);
    if (hit !== undefined) { cur = hit; continue; }
    emit(cur);
    if (next === 4096) { emit(clear); dict = new Map(); size = bits + 1; next = end + 1; }
    else { dict.set(key, next); if (next++ === 1 << size && size < 12) size++; }
    cur = pixels[i];
  }
  emit(cur);
  emit(end);
  if (held) out.push(acc & 255);
  return Uint8Array.from(out);
}

export interface Frame { px: Px; palette: Rgb[]; delay: number }
/** An animated GIF. `delay` in milliseconds; `loops` 0 is for ever, -1 plays once. */
export function toGif(frames: Frame[], loops: number): Uint8Array<ArrayBuffer> {
  const { width: W, height: H } = frames[0].px;
  const parts: number[][] = [[...'GIF89a'].map((c) => c.charCodeAt(0)), [W & 255, W >> 8, H & 255, H >> 8, 0x70, 0, 0]];
  if (loops >= 0) parts.push([0x21, 0xff, 11, ...[...'NETSCAPE2.0'].map((c) => c.charCodeAt(0)), 3, 1, loops & 255, loops >> 8, 0]);
  const chunks: Uint8Array[] = [Uint8Array.from(parts.flat())];
  for (const f of frames) {
    const bits = Math.max(2, Math.ceil(Math.log2(Math.max(2, f.palette.length))));
    const cs = Math.max(1, Math.round(f.delay / 10));
    const table = Array.from({ length: 1 << bits }, (_, i) => f.palette[i] ?? [0, 0, 0]).flat();
    chunks.push(Uint8Array.from([0x21, 0xf9, 4, 4, cs & 255, cs >> 8, 0, 0, 0x2c, 0, 0, 0, 0, W & 255, W >> 8, H & 255, H >> 8, 0x80 | (bits - 1), ...table, bits]));
    const code = lzw(indexed(f.px, f.palette), bits);
    for (let i = 0; i < code.length; i += 255) chunks.push(Uint8Array.from([Math.min(255, code.length - i)]), code.subarray(i, i + 255));
    chunks.push(Uint8Array.from([0]));
  }
  chunks.push(Uint8Array.from([0x3b]));
  const out = new Uint8Array(chunks.reduce((a, c) => a + c.length, 0));
  let at = 0;
  for (const c of chunks) { out.set(c, at); at += c.length; }
  return out;
}

/** Where each frame's delay sits in a GIF, and the loop count's place (-1 when it has none). */
export function gifTimes(b: Uint8Array): { delays: { at: number; ms: number }[]; loop: number; width: number; height: number } {
  if (String.fromCharCode(...b.subarray(0, 4)) !== 'GIF8') throw new Error('This file is not a GIF.');
  const cut = () => new Error('This GIF is cut off or damaged.');
  let i = 13 + (b[10] & 0x80 ? 3 * 2 ** ((b[10] & 7) + 1) : 0);
  const delays: { at: number; ms: number }[] = [];
  let loop = -1;
  const skip = () => { while (b[i]) { i += b[i] + 1; if (i >= b.length) throw cut(); } i++; };
  while (i < b.length && b[i] !== 0x3b) {
    if (b[i] === 0x21) {
      if (b[i + 1] === 0xf9) delays.push({ at: i + 4, ms: (b[i + 4] | (b[i + 5] << 8)) * 10 });
      if (b[i + 1] === 0xff && String.fromCharCode(...b.subarray(i + 3, i + 11)) === 'NETSCAPE') loop = i + 16;
      i += 2;
      skip();
    } else if (b[i] === 0x2c) {
      i += 10 + (b[i + 9] & 0x80 ? 3 * 2 ** ((b[i + 9] & 7) + 1) : 0) + 1;
      skip();
    } else throw cut();
  }
  return { delays, loop, width: b[6] | (b[7] << 8), height: b[8] | (b[9] << 8) };
}

/* ---- Trimming, grain and histograms ------------------------------------------- */

/** The box left when edges that are see-through, or have the colour of the top-left pixel, are cut away. Null when nothing else is there. */
export function trimBox(p: Px, tolerance: number): { x: number; y: number; w: number; h: number } | null {
  const d = p.data;
  const ta = tolerance * 2.55;
  const solid = d[3] > ta;
  const empty = (i: number) => d[i + 3] <= ta || (solid && Math.sqrt(((d[i] - d[0]) ** 2 + (d[i + 1] - d[1]) ** 2 + (d[i + 2] - d[2]) ** 2) / 195075) * 100 <= tolerance);
  let [l, t, r, b] = [p.width, p.height, -1, -1];
  for (let y = 0, i = 0; y < p.height; y++) for (let x = 0; x < p.width; x++, i += 4) if (!empty(i)) { if (x < l) l = x; if (x > r) r = x; if (y < t) t = y; b = y; }
  return r < 0 ? null : { x: l, y: t, w: r - l + 1, h: b - t + 1 };
}

/** Grain. The same seed gives the same picture. `amount` is 0 to 100; `colour` shifts each channel on its own. */
export function addNoise(p: Px, amount: number, colour: boolean, seed: number): Px {
  let a = seed >>> 0;
  // mulberry32
  const rand = () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  const out: Px = { data: new Uint8ClampedArray(p.data), width: p.width, height: p.height };
  const k = amount * 2.55;
  for (let i = 0; i < out.data.length; i += 4) {
    const g = (rand() + rand() - 1) * k;
    for (let c = 0; c < 3; c++) out.data[i + c] += colour && c ? (rand() + rand() - 1) * k : g;
  }
  return out;
}

/** How many pixels have each value of red, green, blue and brightness. Fully see-through pixels are left out. */
export function histogram(p: Px) {
  const [r, g, b, l] = [0, 1, 2, 3].map(() => new Array<number>(256).fill(0));
  let n = 0;
  for (let i = 0; i < p.data.length; i += 4) {
    if (!p.data[i + 3]) continue;
    n++; r[p.data[i]]++; g[p.data[i + 1]]++; b[p.data[i + 2]]++; l[Math.round(luma(p.data[i], p.data[i + 1], p.data[i + 2]))]++;
  }
  return { r, g, b, l, n };
}
