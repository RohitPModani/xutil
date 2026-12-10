/**
 * Pure helpers for the image tools: crop and resize geometry, the JPEG and
 * PNG metadata strippers, EXIF formatting, SVG sizing and the palette
 * quantiser. Nothing here touches the DOM, so `scripts/check-media.mjs` can
 * run all of it in Node.
 */

/* ---- Geometry ---------------------------------------------------------- */

/** Largest canvas side every current browser accepts. */
export const MAX_SIDE = 8192;
/** iOS Safari refuses canvases above 16,777,216 pixels in area. */
export const MAX_PIXELS = 16_777_216;

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}
export interface Size {
  w: number;
  h: number;
}

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

/** Rounds a rectangle to whole pixels and keeps it inside a `W` by `H` image. */
export function clampRect(r: Rect, W: number, H: number): Rect {
  const w = clamp(Math.round(r.w) || 1, 1, W);
  const h = clamp(Math.round(r.h) || 1, 1, H);
  return { x: clamp(Math.round(r.x) || 0, 0, W - w), y: clamp(Math.round(r.y) || 0, 0, H - h), w, h };
}

/** The largest rectangle of `ratio` (width / height) centred in the image; the whole image when `ratio` is 0. */
export function aspectRect(ratio: number, W: number, H: number): Rect {
  if (!ratio) return { x: 0, y: 0, w: W, h: H };
  const w = Math.min(W, H * ratio);
  return clampRect({ x: (W - w) / 2, y: (H - w / ratio) / 2, w, h: w / ratio }, W, H);
}

export type Handle = 'move' | 'n' | 's' | 'e' | 'w' | 'ne' | 'nw' | 'se' | 'sw';

/**
 * The crop rectangle after dragging `handle` by (dx, dy) image pixels from
 * `start`. With a `ratio` the opposite corner (or the middle of the opposite
 * edge) stays put and the rectangle keeps its shape.
 */
export function dragRect(start: Rect, handle: Handle, dx: number, dy: number, W: number, H: number, ratio = 0): Rect {
  if (handle === 'move') return clampRect({ ...start, x: start.x + dx, y: start.y + dy }, W, H);
  let l = start.x;
  let t = start.y;
  let r = start.x + start.w;
  let b = start.y + start.h;
  if (handle.includes('w')) l = clamp(l + dx, 0, r - 1);
  if (handle.includes('e')) r = clamp(r + dx, l + 1, W);
  if (handle.includes('n')) t = clamp(t + dy, 0, b - 1);
  if (handle.includes('s')) b = clamp(b + dy, t + 1, H);
  if (!ratio) return clampRect({ x: l, y: t, w: r - l, h: b - t }, W, H);

  // Direction the rectangle grows in from its anchor: 1, -1, or 0 for "both ways from the middle".
  const sx = handle.includes('e') ? 1 : handle.includes('w') ? -1 : 0;
  const sy = handle.includes('s') ? 1 : handle.includes('n') ? -1 : 0;
  const ax = sx === 1 ? start.x : sx === -1 ? start.x + start.w : start.x + start.w / 2;
  const ay = sy === 1 ? start.y : sy === -1 ? start.y + start.h : start.y + start.h / 2;
  const room = (s: number, a: number, max: number) => (s === 1 ? max - a : s === -1 ? a : 2 * Math.min(a, max - a));
  const wanted = sx === 0 ? (b - t) * ratio : sy === 0 ? r - l : Math.max(r - l, (b - t) * ratio);
  const w = Math.max(1, Math.min(wanted, room(sx, ax, W), room(sy, ay, H) * ratio));
  const h = w / ratio;
  return clampRect({ x: sx === 1 ? ax : sx === -1 ? ax - w : ax - w / 2, y: sy === 1 ? ay : sy === -1 ? ay - h : ay - h / 2, w, h }, W, H);
}

/** Sets one field of the crop from a typed number; with a `ratio` the other dimension follows. */
export function editRect(rect: Rect, field: keyof Rect, value: number, W: number, H: number, ratio = 0): Rect {
  const next = { ...rect, [field]: value };
  if (ratio && field === 'w') {
    next.w = Math.min(value, W, H * ratio);
    next.h = next.w / ratio;
  }
  if (ratio && field === 'h') {
    next.h = Math.min(value, H, W / ratio);
    next.w = next.h * ratio;
  }
  return clampRect(next, W, H);
}

/** Shrinks a requested canvas size, keeping its shape, until both the side and the area limits hold. */
export function capSize(w: number, h: number, maxSide = MAX_SIDE, maxPixels = MAX_PIXELS): Size & { capped: boolean } {
  const s = Math.min(1, maxSide / w, maxSide / h, Math.sqrt(maxPixels / (w * h)));
  // Floor, so rounding can never push the area back over the limit.
  return s < 1 ? { w: Math.max(1, Math.floor(w * s)), h: Math.max(1, Math.floor(h * s)), capped: true } : { w, h, capped: false };
}

export interface ResizeChoice {
  mode: 'pct' | 'px';
  pct: number;
  /** Typed pixel values; blank or invalid falls back to the source size. */
  w: string;
  h: string;
  lock: boolean;
  /** Which pixel field was typed in last; with `lock` the other one follows it. */
  driver: 'w' | 'h';
}

/** The output size, before capping, for a source of `sw` by `sh`. */
export function outputSize(sw: number, sh: number, c: ResizeChoice): Size {
  const px = (v: string, fallback: number) => {
    const n = Math.round(Number(v));
    return Number.isFinite(n) && n >= 1 ? n : fallback;
  };
  if (c.mode === 'pct') {
    const p = Number.isFinite(c.pct) && c.pct > 0 ? c.pct : 100;
    return { w: Math.max(1, Math.round((sw * p) / 100)), h: Math.max(1, Math.round((sh * p) / 100)) };
  }
  if (!c.lock) return { w: px(c.w, sw), h: px(c.h, sh) };
  if (c.driver === 'w') {
    const w = px(c.w, sw);
    return { w, h: Math.max(1, Math.round((w * sh) / sw)) };
  }
  const h = px(c.h, sh);
  return { w: Math.max(1, Math.round((h * sw) / sh)), h };
}

/**
 * Typed pixel sizes for a batch, where no one image can fill in the other
 * field. Locked, the side that was typed drives (the width when both were)
 * and each image works out the other from its own shape.
 */
export const batchChoice = (w: string, h: string, lock: boolean): ResizeChoice => ({ mode: 'px', pct: 100, w, h, lock, driver: w.trim() === '' && h.trim() !== '' ? 'h' : 'w' });

/* ---- File signatures --------------------------------------------------- */

const PNG_SIGNATURE = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];

/** Reads the file's own signature, which is more reliable than its name or MIME type. */
export function sniffImage(bytes: Uint8Array): 'jpeg' | 'png' | null {
  if (bytes.length > 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return 'jpeg';
  if (bytes.length > 8 && PNG_SIGNATURE.every((b, i) => bytes[i] === b)) return 'png';
  return null;
}

/* ---- Metadata removal, byte level -------------------------------------- */

const ascii = (bytes: Uint8Array, at: number, length: number) => String.fromCharCode(...bytes.subarray(at, at + length));

function concat(parts: Uint8Array[]) {
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let at = 0;
  for (const p of parts) {
    out.set(p, at);
    at += p.length;
  }
  return out;
}

/** An APP1 segment holding a TIFF block with one tag: Orientation. 36 bytes. */
function orientationSegment(orientation: number) {
  return new Uint8Array([
    0xff, 0xe1, 0x00, 0x22, // APP1, length 34
    0x45, 0x78, 0x69, 0x66, 0x00, 0x00, // "Exif\0\0"
    0x4d, 0x4d, 0x00, 0x2a, 0x00, 0x00, 0x00, 0x08, // big-endian TIFF, IFD0 at offset 8
    0x00, 0x01, // one entry
    0x01, 0x12, 0x00, 0x03, 0x00, 0x00, 0x00, 0x01, 0x00, orientation, 0x00, 0x00, // Orientation, SHORT, count 1
    0x00, 0x00, 0x00, 0x00, // no next IFD
  ]);
}

/**
 * Removes metadata from a JPEG without touching the compressed image data.
 *
 * Every application segment is dropped except the three a decoder needs for
 * correct colour: APP0 when it is the JFIF header, APP2 when it is an ICC
 * profile, and APP14 (Adobe). That takes out APP1 (EXIF, XMP), APP13 (IPTC /
 * Photoshop), JFXX thumbnails, multi-picture indexes, content credentials and
 * maker segments. COM (comment) segments go too, and so does everything
 * after the end-of-image marker (embedded previews, gain maps, motion-photo
 * video), since those can carry metadata of their own. The same segments as
 * `jpegtran -copy icc` keeps.
 *
 * `keepOrientation` (2 to 8) writes back a minimal EXIF block with only the
 * Orientation tag, so a rotated photo still displays the right way up.
 */
export function stripJpegMetadata(bytes: Uint8Array, keepOrientation = 1): Uint8Array {
  if (sniffImage(bytes) !== 'jpeg') throw new Error('This is not a JPEG file.');
  const parts: Uint8Array[] = [bytes.subarray(0, 2)];
  let pendingOrientation = keepOrientation >= 2 && keepOrientation <= 8 ? orientationSegment(keepOrientation) : null;
  let at = 2;
  while (at < bytes.length) {
    if (bytes[at] !== 0xff) throw new Error('This JPEG is damaged: a segment marker is missing.');
    // Fill bytes before a marker are legal.
    while (bytes[at + 1] === 0xff) at++;
    const marker = bytes[at + 1];
    if (marker === undefined) break;
    const isApp0 = marker === 0xe0;
    if (pendingOrientation && !isApp0) {
      // After JFIF, before everything else: where readers look for EXIF.
      parts.push(pendingOrientation);
      pendingOrientation = null;
    }
    if (marker === 0xd9) {
      parts.push(bytes.subarray(at, at + 2));
      break;
    }
    // Stand-alone markers have no length: TEM and RST0 to RST7.
    if (marker === 0x01 || (marker >= 0xd0 && marker <= 0xd7)) {
      parts.push(bytes.subarray(at, at + 2));
      at += 2;
      continue;
    }
    const length = (bytes[at + 2] << 8) | bytes[at + 3];
    if (!(length >= 2) || at + 2 + length > bytes.length) throw new Error('This JPEG is damaged: a segment runs past the end of the file.');
    let end = at + 2 + length;
    if (marker === 0xda) {
      // Entropy-coded data follows the scan header and runs to the next real marker.
      while (end < bytes.length) {
        end = bytes.indexOf(0xff, end);
        if (end === -1) {
          end = bytes.length;
          break;
        }
        const next = bytes[end + 1];
        if (next === 0x00 || next === 0xff || (next >= 0xd0 && next <= 0xd7)) end += next === 0xff ? 1 : 2;
        else break;
      }
    }
    const keptApp = (marker === 0xe0 && ascii(bytes, at + 4, 5) === 'JFIF\0') || (marker === 0xe2 && ascii(bytes, at + 4, 12) === 'ICC_PROFILE\0') || marker === 0xee;
    const drop = marker === 0xfe || (marker >= 0xe0 && marker <= 0xef && !keptApp);
    if (!drop) parts.push(bytes.subarray(at, end));
    at = end;
  }
  return concat(parts);
}

const PNG_METADATA_CHUNKS = new Set(['eXIf', 'tEXt', 'zTXt', 'iTXt', 'tIME']);

/**
 * Removes the `eXIf`, `tEXt`, `zTXt`, `iTXt` and `tIME` chunks from a PNG,
 * and anything after `IEND`. Every other chunk is copied byte for byte.
 */
export function stripPngMetadata(bytes: Uint8Array): Uint8Array {
  if (sniffImage(bytes) !== 'png') throw new Error('This is not a PNG file.');
  const parts: Uint8Array[] = [bytes.subarray(0, 8)];
  let at = 8;
  while (at < bytes.length) {
    if (at + 12 > bytes.length) throw new Error('This PNG is damaged: a chunk is cut short.');
    const length = bytes[at] * 0x1000000 + ((bytes[at + 1] << 16) | (bytes[at + 2] << 8) | bytes[at + 3]);
    const type = ascii(bytes, at + 4, 4);
    const end = at + 12 + length;
    if (end > bytes.length) throw new Error('This PNG is damaged: a chunk runs past the end of the file.');
    if (!PNG_METADATA_CHUNKS.has(type)) parts.push(bytes.subarray(at, end));
    at = end;
    if (type === 'IEND') break;
  }
  return concat(parts);
}

/* ---- EXIF formatting --------------------------------------------------- */

export interface TagRow {
  label: string;
  value: string;
}

const pad = (n: number) => String(n).padStart(2, '0');

/** One tag value as text: dates as stored wall-clock time, byte arrays as a length. */
export function formatTagValue(v: unknown): string {
  if (v === null || v === undefined) return '';
  if (v instanceof Date) {
    if (Number.isNaN(v.getTime())) return '';
    return `${v.getFullYear()}-${pad(v.getMonth() + 1)}-${pad(v.getDate())} ${pad(v.getHours())}:${pad(v.getMinutes())}:${pad(v.getSeconds())}`;
  }
  if (ArrayBuffer.isView(v)) {
    const list = Array.from(v as unknown as ArrayLike<number>);
    return list.length > 16 ? `${list.length} bytes` : list.join(' ');
  }
  if (Array.isArray(v)) return v.map(formatTagValue).join(', ');
  if (typeof v === 'number') return Number.isInteger(v) ? String(v) : String(Number(v.toFixed(6)));
  if (typeof v === 'object') return JSON.stringify(v);
  return String(v).trim();
}

/** `0.004` becomes `1/250 s`; a second or longer stays decimal. */
export function formatExposure(seconds: number): string {
  if (!(seconds > 0)) return '';
  return seconds >= 1 ? `${Number(seconds.toFixed(1))} s` : `1/${Math.round(1 / seconds)} s`;
}

/** Decimal degrees as `48.858370° N, 2.294481° E`. */
export function formatCoordinates(latitude: number, longitude: number): string {
  return `${Math.abs(latitude).toFixed(6)}° ${latitude < 0 ? 'S' : 'N'}, ${Math.abs(longitude).toFixed(6)}° ${longitude < 0 ? 'W' : 'E'}`;
}

type Tags = Record<string, unknown>;
const num = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? v : undefined);
/** True when the merged result carries decimal coordinates. */
export const hasGps = (tags: Tags) => num(tags.latitude) !== undefined && num(tags.longitude) !== undefined;

/** The headline rows of a merged exifr result; rows with nothing to show are left out. */
export function summariseTags(tags: Tags, size?: Size): TagRow[] {
  const text = (...keys: string[]) => keys.map((k) => formatTagValue(tags[k])).find(Boolean) ?? '';
  const camera = [text('Make'), text('Model')].filter(Boolean);
  // Most cameras repeat the make in the model: "Canon" + "Canon EOS R6".
  const cameraName = camera.length === 2 && camera[1].toLowerCase().startsWith(camera[0].toLowerCase()) ? camera[1] : camera.join(' ');
  const width = size?.w ?? num(tags.ExifImageWidth) ?? num(tags.ImageWidth);
  const height = size?.h ?? num(tags.ExifImageHeight) ?? num(tags.ImageHeight);
  const exposure = num(tags.ExposureTime);
  const aperture = num(tags.FNumber);
  const focal = num(tags.FocalLength);
  const altitude = num(tags.GPSAltitude);
  const rows: TagRow[] = [
    { label: 'Camera', value: cameraName },
    { label: 'Lens', value: text('LensModel', 'Lens', 'LensMake') },
    { label: 'Exposure', value: exposure === undefined ? '' : formatExposure(exposure) },
    { label: 'Aperture', value: aperture === undefined ? '' : `f/${Number(aperture.toFixed(1))}` },
    { label: 'ISO', value: text('ISO') },
    { label: 'Focal length', value: focal === undefined ? '' : `${Number(focal.toFixed(1))} mm` },
    { label: 'Flash', value: text('Flash') },
    { label: 'Date taken', value: text('DateTimeOriginal', 'CreateDate', 'ModifyDate') },
    { label: 'Software', value: text('Software', 'CreatorTool') },
    { label: 'Dimensions', value: width && height ? `${width} × ${height} px` : '' },
    { label: 'Orientation', value: text('Orientation') },
    { label: 'Author', value: text('Artist', 'Byline', 'creator') },
    { label: 'Copyright', value: text('Copyright', 'CopyrightNotice', 'rights') },
    { label: 'GPS position', value: hasGps(tags) ? formatCoordinates(tags.latitude as number, tags.longitude as number) : '' },
    { label: 'GPS altitude', value: altitude === undefined ? '' : `${Number(altitude.toFixed(1))} m` },
  ];
  return rows.filter((r) => r.value);
}

/** Every tag as a row, sorted by name, for the full listing. */
export function allTagRows(tags: Tags): TagRow[] {
  return Object.keys(tags)
    .sort((a, b) => a.localeCompare(b))
    .map((k) => ({ label: k, value: formatTagValue(tags[k]) }))
    .filter((r) => r.value);
}

/* ---- SVG sizing -------------------------------------------------------- */

const UNIT_PX: Record<string, number> = { '': 1, px: 1, in: 96, cm: 96 / 2.54, mm: 96 / 25.4, pt: 96 / 72, pc: 16 };

/** An SVG length in CSS pixels; null for percentages, font-relative units and anything unreadable. */
export function svgLength(value: string | null | undefined): number | null {
  const m = value?.trim().match(/^(\d*\.?\d+(?:e[-+]?\d+)?)\s*([a-z]*)$/i);
  if (!m) return null;
  const unit = UNIT_PX[m[2].toLowerCase()];
  const n = Number(m[1]) * (unit ?? NaN);
  return Number.isFinite(n) && n > 0 ? n : null;
}

/**
 * The size an SVG draws at by default: its `width` and `height` when both are
 * absolute lengths, otherwise the `viewBox` (scaled to whichever one of the
 * two is given), otherwise the 300 by 150 the CSS specification falls back to.
 */
export function svgSize(attrs: { width?: string | null; height?: string | null; viewBox?: string | null }): Size {
  const w = svgLength(attrs.width);
  const h = svgLength(attrs.height);
  if (w && h) return { w, h };
  const box = (attrs.viewBox ?? '').trim().split(/[\s,]+/).map(Number);
  const bw = box.length === 4 && box[2] > 0 ? box[2] : 0;
  const bh = box.length === 4 && box[3] > 0 ? box[3] : 0;
  if (bw && bh) {
    if (w) return { w, h: (w * bh) / bw };
    if (h) return { w: (h * bw) / bh, h };
    return { w: bw, h: bh };
  }
  return { w: w ?? 300, h: h ?? 150 };
}

/* ---- Palette ----------------------------------------------------------- */

export interface Swatch {
  r: number;
  g: number;
  b: number;
  /** Fraction of the counted pixels this colour stands for, 0 to 1. */
  share: number;
}

interface Bin {
  /** Position in the 32-level colour cube, used for splitting. */
  c: [number, number, number];
  /** Sums of the real 8-bit values, so a box averages to a true colour. */
  sum: [number, number, number];
  n: number;
}

/**
 * A median-cut style quantiser over RGBA pixel data. Pixels are grouped into
 * a 5-bit-per-channel histogram that starts as one box. The box whose colours
 * vary most is split along its most varied channel, at the point that
 * separates its two halves best (the cut with the largest between-group
 * variance, not the plain median, which would slice a large flat area in
 * two). Cuts fall between histogram entries, so one colour is never divided.
 * Pixels under half the opacity of the most opaque one are skipped, so soft
 * edges do not count but an image that is see-through all over still does.
 * Returns at most `count` colours,
 * each the mean of its box, most common first.
 */
export function quantise(data: ArrayLike<number>, count: number): Swatch[] {
  const bins = new Map<number, Bin>();
  let total = 0;
  let opaque = 0;
  for (let i = 3; i < data.length; i += 4) opaque = Math.max(opaque, data[i]);
  if (!opaque) return [];
  for (let i = 0; i + 3 < data.length; i += 4) {
    if (data[i + 3] < opaque / 2) continue;
    const r = data[i];
    const g = data[i + 1];
    const b = data[i + 2];
    const key = ((r >> 3) << 10) | ((g >> 3) << 5) | (b >> 3);
    let bin = bins.get(key);
    if (!bin) bins.set(key, (bin = { c: [r >> 3, g >> 3, b >> 3], sum: [0, 0, 0], n: 0 }));
    bin.sum[0] += r;
    bin.sum[1] += g;
    bin.sum[2] += b;
    bin.n++;
    total++;
  }
  if (!total) return [];

  const population = (box: Bin[]) => box.reduce((n, bin) => n + bin.n, 0);
  /** The channel a box varies most along, and its sum of squared deviations there. */
  const spread = (box: Bin[]) => {
    let channel = 0;
    let error = -1;
    for (let ch = 0; ch < 3; ch++) {
      let n = 0;
      let sum = 0;
      let squares = 0;
      for (const bin of box) {
        n += bin.n;
        sum += bin.n * bin.c[ch];
        squares += bin.n * bin.c[ch] * bin.c[ch];
      }
      const e = squares - (sum * sum) / n;
      if (e > error) {
        error = e;
        channel = ch;
      }
    }
    return { channel, error };
  };

  const boxes: Bin[][] = [[...bins.values()]];
  while (boxes.length < count) {
    let best = -1;
    let bestError = 0;
    let channel = 0;
    boxes.forEach((box, i) => {
      if (box.length < 2) return;
      const s = spread(box);
      if (s.error > bestError) {
        bestError = s.error;
        channel = s.channel;
        best = i;
      }
    });
    if (best === -1) break;
    const box = boxes[best].sort((a, b) => a.c[channel] - b.c[channel]);
    const n = population(box);
    const sum = box.reduce((s, bin) => s + bin.n * bin.c[channel], 0);
    let leftN = 0;
    let leftSum = 0;
    let cut = 1;
    let bestGap = -1;
    for (let i = 1; i < box.length; i++) {
      leftN += box[i - 1].n;
      leftSum += box[i - 1].n * box[i - 1].c[channel];
      if (box[i].c[channel] === box[i - 1].c[channel]) continue;
      const gap = leftSum / leftN - (sum - leftSum) / (n - leftN);
      const between = leftN * (n - leftN) * gap * gap;
      if (between > bestGap) {
        bestGap = between;
        cut = i;
      }
    }
    boxes.splice(best, 1, box.slice(0, cut), box.slice(cut));
  }

  return boxes
    .map((box) => {
      const n = population(box);
      const mean = (ch: number) => Math.round(box.reduce((s, bin) => s + bin.sum[ch], 0) / n);
      return { r: mean(0), g: mean(1), b: mean(2), share: n / total };
    })
    .sort((a, b) => b.share - a.share);
}
