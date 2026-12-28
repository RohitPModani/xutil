/**
 * PDF helpers shared by the PDF tools. The parsing and layout functions are
 * pure; the rest only needs pdf-lib, so `scripts/check-media.mjs` and
 * `scripts/check-pdf-pages.mjs` run all of it in Node. Keep this file free of
 * relative imports: the checks load it on its own.
 */
import {
  PDFDict,
  PDFDocument,
  PDFHexString,
  PDFName,
  PDFRef,
  PDFStream,
  PDFString,
  StandardFontEmbedder,
  StandardFonts,
  degrees,
  rgb,
  type Color,
  type PDFImage,
  type PDFPage,
  type RGB,
  type Rotation,
} from 'pdf-lib';

/** `[a, b, c]` with the item at `from` moved to `to`; unchanged when either index is out of range. */
export function moveItem<T>(list: T[], from: number, to: number): T[] {
  if (from === to || from < 0 || to < 0 || from >= list.length || to >= list.length) return list;
  const next = [...list];
  next.splice(to, 0, ...next.splice(from, 1));
  return next;
}

/* ---- Page ranges ------------------------------------------------------- */

export type PageSelection = { pages: number[]; error?: undefined } | { pages?: undefined; error: string };

/**
 * Parses `1-3, 5, 8-` into 1-based page numbers, in the order written.
 * `8-` runs to the last page and `-3` starts at the first. A reversed range
 * (`5-3`) counts down, and a page named twice is included twice. Anything
 * outside 1 to `pageCount` is an error, not silently clipped.
 */
export function parsePageRanges(expression: string, pageCount: number): PageSelection {
  const pages: number[] = [];
  const parts = expression.split(',').map((p) => p.trim()).filter(Boolean);
  if (parts.length === 0) return { error: 'Enter the pages to extract, such as 1-3, 5, 8-' };
  const pageWord = pageCount === 1 ? 'page' : 'pages';
  for (const part of parts) {
    const m = part.match(/^(\d*)\s*(-?)\s*(\d*)$/);
    // Needs at least one number; a lone "-" is not a range.
    if (!m || (!m[1] && !m[3])) return { error: `"${part}" is not a page or a range. Use numbers such as 4, 2-6 or 8-` };
    const isRange = m[2] === '-';
    if (!isRange && m[1] && m[3]) return { error: `"${part}" is not a page or a range. Use numbers such as 4, 2-6 or 8-` };
    const first = m[1] ? Number(m[1]) : 1;
    const last = isRange ? (m[3] ? Number(m[3]) : pageCount) : first;
    for (const n of [first, last]) {
      if (n < 1 || n > pageCount) return { error: `Page ${n} is out of range: this PDF has ${pageCount} ${pageWord}.` };
    }
    const step = first <= last ? 1 : -1;
    for (let n = first; n !== last + step; n += step) pages.push(n);
    // ponytail: a flat cap; a selection this long is a typo or an attempt to exhaust memory.
    if (pages.length > 20000) return { error: 'That selection is more than 20,000 pages.' };
  }
  return { pages };
}

/** 1-based page numbers in groups of `every`: `chunkPages(5, 2)` is `[[1, 2], [3, 4], [5]]`. */
export function chunkPages(pageCount: number, every: number): number[][] {
  const size = Math.max(1, Math.floor(every) || 1);
  const out: number[][] = [];
  for (let start = 1; start <= pageCount; start += size) {
    out.push(Array.from({ length: Math.min(size, pageCount - start + 1) }, (_, i) => start + i));
  }
  return out;
}

/** `[1, 2, 3]` as `1-3`, `[4]` as `4`: for naming a part after its pages. */
export const pageSpan = (pages: number[]) => (pages.length > 1 ? `${pages[0]}-${pages[pages.length - 1]}` : String(pages[0]));

/* ---- Reading and writing ----------------------------------------------- */

/** The key that `withoutLeftovers` puts in place of /Type. */
export const LEFTOVER = PDFName.of('Dead');

/**
 * The bytes pdf-lib can be trusted with. pdf-lib reads a file from top to bottom
 * and unpacks every object stream it meets, without asking the file's index
 * (xref) whether that stream is in use. Apple's PDFKit, which Preview saves
 * with, writes each object out plainly under a new number and still carries the
 * old object stream and index stream along. Unpacked, their objects take the
 * place of the live ones that now have those numbers: the title goes and pages
 * lose their content.
 *
 * An index made of plain tables alone cannot point into an object stream, so in
 * such a file each of them is a leftover. Their /Type becomes /Dead in a copy,
 * which makes pdf-lib read them as ordinary streams; `loadPdf` then drops them.
 * A file indexed in any other way comes back as it is.
 * ponytail: a file indexed by a stream is trusted as before. If one turns up with a dead object stream in it, read the index entries to see which streams are in use.
 */
export function withoutLeftovers(bytes: Uint8Array): Uint8Array {
  const read = (part: Uint8Array) => new TextDecoder('latin1').decode(part);
  // The last startxref says where the index starts, and a plain table starts with the word xref.
  let at = Number(/startxref\s+(\d+)\D*$/.exec(read(bytes.subarray(-1024)))?.[1]);
  if (read(bytes.subarray(at, at + 4)) !== 'xref') return bytes;
  const text = read(bytes);
  // Where the objects are, from every table: the trailer after a table names the table of the edit before it.
  const offsets = new Set<number>();
  for (const seen = new Set<number>(); ; ) {
    const trailer = text.indexOf('trailer', at);
    const dict = text.slice(trailer, text.indexOf('startxref', trailer));
    // A table that points on to an index stream (a hybrid file) has object streams in use.
    if (seen.has(at) || !text.startsWith('xref', at) || trailer < 0 || dict.includes('/XRefStm')) return bytes;
    seen.add(at);
    for (const [, offset] of text.slice(at, trailer).matchAll(/(\d{10}) \d{5} n/g)) offsets.add(Number(offset));
    const prev = /\/Prev\s+(\d+)/.exec(dict);
    if (!prev) break;
    at = Number(prev[1]);
  }
  // Only what the index calls an object is looked at, and only up to the word stream, so no stream's own bytes are ever changed.
  const head = /(\s*\d+\s+\d+\s+obj\s*<<(?:(?!endobj|stream)[^])*?\/)Type\s*\/(?:ObjStm|XRef)\b(?:(?!endobj|stream)[^])*stream/y;
  let out = bytes;
  for (const offset of offsets) {
    head.lastIndex = offset;
    const found = head.exec(text);
    if (!found) continue;
    if (out === bytes) out = new Uint8Array(bytes);
    out.set([68, 101, 97, 100], offset + found[1].length); // "Dead" over "Type"
  }
  return out;
}

/**
 * Opens a PDF, turning pdf-lib's errors into a sentence that can follow a file name.
 * pdf-lib stamps its own Producer and modification date on anything it opens;
 * `keepMetadata` stops that, for tools that show or preserve the original values.
 */
export async function loadPdf(bytes: Uint8Array | ArrayBuffer, keepMetadata = false): Promise<PDFDocument> {
  const given = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  const safe = withoutLeftovers(given);
  let doc: PDFDocument;
  try {
    doc = await PDFDocument.load(safe, { updateMetadata: !keepMetadata });
  } catch (e) {
    const encrypted = e instanceof Error && /encrypted/i.test(e.message);
    throw new Error(encrypted ? 'is password-protected. Remove the password first.' : 'could not be read as a PDF. It may be damaged.');
  }
  // The leftovers hold the file's earlier title and author, and pdf-lib writes every object it holds.
  if (safe !== given) for (const [ref, o] of doc.context.enumerateIndirectObjects()) if (o instanceof PDFStream && o.dict.has(LEFTOVER)) doc.context.delete(ref);
  // A damaged page tree makes pdf-lib throw here, not in load().
  let count = 0;
  try {
    count = doc.getPageCount();
  } catch {
    // handled below
  }
  if (count === 0) throw new Error('could not be read as a PDF. It may be damaged.');
  return doc;
}

/** A new PDF holding the given 1-based pages of `source`, in that order. */
export async function extractPages(source: PDFDocument, pages: number[]): Promise<Uint8Array> {
  const out = await PDFDocument.create();
  for (const page of await out.copyPages(source, pages.map((p) => p - 1))) out.addPage(page);
  return out.save();
}

/** Every document in order as one PDF: all its pages, or the 1-based `pages[i]` of document i, in that order. */
export async function mergePdfs(sources: PDFDocument[], pages: number[][] = []): Promise<Uint8Array> {
  const out = await PDFDocument.create();
  for (const [i, source] of sources.entries()) {
    const wanted = pages[i]?.map((p) => p - 1) ?? source.getPageIndices();
    for (const page of await out.copyPages(source, wanted)) out.addPage(page);
  }
  return out.save();
}

/* ---- Images to pages --------------------------------------------------- */

export type PageSizeName = 'a4' | 'letter' | 'fit';
export type PageOrientation = 'auto' | 'portrait' | 'landscape';

/** Portrait sizes in PDF points (1/72 inch). */
export const PAGE_SIZES: Record<Exclude<PageSizeName, 'fit'>, [number, number]> = {
  a4: [595.28, 841.89],
  letter: [612, 792],
};

export const mmToPt = (mm: number) => (mm * 72) / 25.4;

export interface PageLayout {
  pageW: number;
  pageH: number;
  /** The image box, with the origin at the bottom-left of the page as PDF has it. */
  x: number;
  y: number;
  w: number;
  h: number;
}

/**
 * Where an image of `imgW` by `imgH` pixels (as displayed, after any EXIF
 * rotation) goes on its page. `fit` makes the page the image's size at one
 * point per pixel plus the margin; otherwise the image is scaled, up or down,
 * to fill the area inside the margin without distortion and centred. `auto`
 * turns the page to match the image.
 */
export function layoutImagePage(imgW: number, imgH: number, size: PageSizeName, orientation: PageOrientation, margin: number): PageLayout {
  if (size === 'fit') return { pageW: imgW + 2 * margin, pageH: imgH + 2 * margin, x: margin, y: margin, w: imgW, h: imgH };
  const [short, long] = PAGE_SIZES[size];
  const landscape = orientation === 'landscape' || (orientation === 'auto' && imgW > imgH);
  const pageW = landscape ? long : short;
  const pageH = landscape ? short : long;
  // A margin that would leave no room is ignored instead of producing a negative box.
  const m = Math.min(margin, (Math.min(pageW, pageH) - 1) / 2);
  const scale = Math.min((pageW - 2 * m) / imgW, (pageH - 2 * m) / imgH);
  const w = imgW * scale;
  const h = imgH * scale;
  return { pageW, pageH, x: (pageW - w) / 2, y: (pageH - h) / 2, w, h };
}

/** EXIF orientations that only rotate. The mirrored ones (2, 4, 5, 7) have to be redrawn first. */
export const isPlainRotation = (orientation: number) => orientation === 1 || orientation === 3 || orientation === 6 || orientation === 8;

/** True when the EXIF orientation swaps width and height on display. */
export const swapsSides = (orientation: number) => orientation >= 5 && orientation <= 8;

export interface ImagePlacement {
  x: number;
  y: number;
  width: number;
  height: number;
  /** Counter-clockwise degrees about (x, y), as pdf-lib's `drawImage` takes it. */
  rotate: number;
}

/**
 * `drawImage` options that make stored pixels with EXIF orientation 1, 3, 6
 * or 8 fill `box` the right way up. PDF viewers ignore the EXIF tag, so the
 * rotation has to be drawn; doing it here keeps the JPEG data untouched.
 */
export function placeImage(box: { x: number; y: number; w: number; h: number }, orientation: number): ImagePlacement {
  if (orientation === 6) return { x: box.x, y: box.y + box.h, width: box.h, height: box.w, rotate: -90 };
  if (orientation === 8) return { x: box.x + box.w, y: box.y, width: box.h, height: box.w, rotate: 90 };
  if (orientation === 3) return { x: box.x + box.w, y: box.y + box.h, width: box.w, height: box.h, rotate: 180 };
  return { x: box.x, y: box.y, width: box.w, height: box.h, rotate: 0 };
}

export interface PdfImage {
  bytes: Uint8Array;
  kind: 'jpeg' | 'png';
  /** EXIF orientation; only 1, 3, 6 and 8 are drawn (see `isPlainRotation`). */
  orientation?: number;
  /** Used to say which image failed. */
  name?: string;
}

/** One image per page. `margin` is in points. */
export async function imagesToPdf(images: PdfImage[], size: PageSizeName, orientation: PageOrientation, margin: number): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  for (const [i, image] of images.entries()) {
    let embedded;
    try {
      embedded = image.kind === 'jpeg' ? await doc.embedJpg(image.bytes) : await doc.embedPng(image.bytes);
    } catch {
      throw new Error(`${image.name ?? `Image ${i + 1}`} could not be added. It may be damaged, or use a JPEG or PNG variant that PDF cannot hold.`);
    }
    const turn = image.orientation ?? 1;
    const [w, h] = swapsSides(turn) ? [embedded.height, embedded.width] : [embedded.width, embedded.height];
    const layout = layoutImagePage(w, h, size, orientation, margin);
    const { rotate, ...at } = placeImage(layout, turn);
    doc.addPage([layout.pageW, layout.pageH]).drawImage(embedded, { ...at, rotate: degrees(rotate) });
  }
  return doc.save();
}

/* ---- Page tools: rotate, delete, reorder -------------------------------- */

const allPages = (pageCount: number) => Array.from({ length: pageCount }, (_, i) => i + 1);

/** As `parsePageRanges`, but an empty expression means every page. */
export const pagesOrAll = (expression: string, pageCount: number): PageSelection => (expression.trim() ? parsePageRanges(expression, pageCount) : { pages: allPages(pageCount) });

/** A page's /Rotate as 0, 90, 180 or 270, whatever multiple of 90 the file stores (450, -90). Inherited values count. */
export const pageRotation = (page: PDFPage) => (((Math.round(page.getRotation().angle / 90) * 90) % 360) + 360) % 360;

/** Turns the given 1-based pages clockwise by `by` degrees, on top of any rotation they already have. */
export async function rotatePdf(bytes: Uint8Array, pages: number[], by: number): Promise<Uint8Array> {
  const doc = await loadPdf(bytes, true);
  // A page named twice is still turned once.
  for (const p of new Set(pages)) {
    const page = doc.getPage(p - 1);
    page.setRotation(degrees((pageRotation(page) + by) % 360));
  }
  return doc.save();
}

/** The pages left after removing `remove`, in document order. Removing every page is an error. */
export function pagesToKeep(remove: number[], pageCount: number): PageSelection {
  const gone = new Set(remove);
  const pages = allPages(pageCount).filter((p) => !gone.has(p));
  return pages.length ? { pages } : { error: 'That would delete every page, and a PDF needs at least one. Leave at least one page out of the list.' };
}

export type PageOrder = { pages: number[]; missing: number[]; error?: undefined } | { pages?: undefined; missing?: undefined; error: string };

/** A typed page order such as `3, 1, 2, 5-9`: each page at most once. `missing` lists the pages it leaves out. */
export function parsePageOrder(expression: string, pageCount: number): PageOrder {
  const parsed = parsePageRanges(expression, pageCount);
  if (parsed.error !== undefined) return { error: parsed.error };
  const seen = new Set<number>();
  for (const p of parsed.pages) {
    if (seen.has(p)) return { error: `Page ${p} is listed more than once. List each page once.` };
    seen.add(p);
  }
  return { pages: parsed.pages, missing: allPages(pageCount).filter((p) => !seen.has(p)) };
}

/**
 * A new PDF holding only the given 1-based pages, in that order. The pages
 * are copied into a fresh document, so what is dropped is not in the file at all.
 */
export async function keepPages(bytes: Uint8Array, pages: number[]): Promise<Uint8Array> {
  const doc = await loadPdf(bytes, true);
  const kept = new Set(pages);
  // A link or form field on a kept page can point at a dropped one, and copying follows
  // the reference. Emptying the dropped pages first means none of their content travels.
  doc.getPages().forEach((page, i) => {
    if (!kept.has(i + 1)) for (const key of page.node.keys()) page.node.delete(key);
  });
  return extractPages(doc, pages);
}

/* ---- Drawing on existing pages ------------------------------------------ */

export interface PageFrame {
  /** Size of the visible page as a reader shows it, after rotation. */
  width: number;
  height: number;
  /** The page's own rotation; text drawn with this many degrees reads upright. */
  rotation: number;
  /** A point measured from the bottom-left of the page as displayed, in the page's own coordinates. */
  at: (x: number, y: number) => { x: number; y: number };
}

/**
 * The visible page (its crop box, which defaults to the media box) as the
 * reader sees it. Drawing coordinates do not follow /Rotate or start at 0, 0
 * when the box does not, so anything placed "bottom right" has to go through here.
 */
export function pageFrame(page: PDFPage): PageFrame {
  const box = page.getCropBox();
  // Some files give the corners the other way round.
  const x0 = Math.min(box.x, box.x + box.width);
  const y0 = Math.min(box.y, box.y + box.height);
  const w = Math.abs(box.width);
  const h = Math.abs(box.height);
  const rotation = pageRotation(page);
  const turned = rotation % 180 !== 0;
  const at = (x: number, y: number) =>
    rotation === 90 ? { x: x0 + w - y, y: y0 + x } : rotation === 180 ? { x: x0 + w - x, y: y0 + h - y } : rotation === 270 ? { x: x0 + y, y: y0 + h - x } : { x: x0 + x, y: y0 + y };
  return { width: turned ? h : w, height: turned ? w : h, rotation, at };
}

// pdf-lib wraps a page's existing content in q ... Q before the first thing drawn on it, so a
// scale or clip the page leaves in force does not move what is drawn here.

/** Helvetica's capital-letter height as a fraction of the font size. */
const CAP_HEIGHT = 0.718;

/* ---- Page numbers -------------------------------------------------------- */

export type NumberPosition = 'top-left' | 'top-centre' | 'top-right' | 'bottom-left' | 'bottom-centre' | 'bottom-right';
export type NumberFormat = 'n' | 'n-of' | 'page-n' | 'page-n-of';

export interface PageNumberOptions {
  position: NumberPosition;
  format: NumberFormat;
  /** The number drawn on the first numbered page. */
  start: number;
  /** 1-based page that gets the first number; earlier pages get none. */
  firstPage: number;
  /** Font size and margin, in points. */
  size: number;
  margin: number;
}

/**
 * The text for each page, `null` where none is drawn. N in `1 / N` is the
 * number on the last page, so it follows `start` and `firstPage`.
 */
export function pageNumberLabels(pageCount: number, { format, start, firstPage }: Pick<PageNumberOptions, 'format' | 'start' | 'firstPage'>): (string | null)[] {
  const last = start + pageCount - firstPage;
  return allPages(pageCount).map((p) => {
    if (p < firstPage) return null;
    const n = start + p - firstPage;
    return format === 'n' ? `${n}` : format === 'n-of' ? `${n} / ${last}` : format === 'page-n' ? `Page ${n}` : `Page ${n} of ${last}`;
  });
}

/** Draws a number on each page from `firstPage` on, in black Helvetica. */
export async function addPageNumbers(bytes: Uint8Array, options: PageNumberOptions): Promise<Uint8Array> {
  const doc = await loadPdf(bytes, true);
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const labels = pageNumberLabels(doc.getPageCount(), options);
  const { position, size, margin } = options;
  doc.getPages().forEach((page, i) => {
    const text = labels[i];
    if (text === null) return;
    const frame = pageFrame(page);
    const textWidth = font.widthOfTextAtSize(text, size);
    const x = position.endsWith('left') ? margin : position.endsWith('right') ? frame.width - margin - textWidth : (frame.width - textWidth) / 2;
    // At the top the margin is measured to the top of the digits; at the bottom, to the baseline.
    const y = position.startsWith('top') ? frame.height - margin - size * CAP_HEIGHT : margin;
    page.drawText(text, { ...frame.at(x, y), size, font, color: rgb(0, 0, 0), rotate: degrees(frame.rotation) });
  });
  return doc.save();
}

/* ---- Watermark ----------------------------------------------------------- */

export interface WatermarkOptions {
  text: string;
  /** 1-based pages to stamp. */
  pages: number[];
  /** Font size in points. */
  size: number;
  /** Red, green and blue, each 0 to 1. */
  color: [number, number, number];
  /** 0 (invisible) to 1 (solid). */
  opacity: number;
  /** Degrees anticlockwise from horizontal, as the page is displayed. */
  angle: number;
  layout: 'centre' | 'tile';
}

/** Characters the fonts built into every PDF reader lack: they hold the WinAnsi set, Western European Latin. */
function foreign(text: string): string[] {
  // pdf-lib's embedder is typed against its font package's own enum, which has the same names.
  const { encoding } = StandardFontEmbedder.for(StandardFonts.Helvetica as string as Parameters<typeof StandardFontEmbedder.for>[0]);
  return [...new Set(text)].filter((c) => !encoding.canEncodeUnicodeCodePoint(c.codePointAt(0) ?? 0));
}

const pictures = new WeakMap<PDFDocument, Promise<void>[]>();
/** Saves a document once the text drawn as pictures is in it. */
export const finish = async (doc: PDFDocument) => {
  await Promise.all(pictures.get(doc) ?? []);
  return doc.save();
};

export interface Pen {
  widthOfTextAtSize: (text: string, size: number) => number;
  draw: (page: PDFPage, text: string, o: { x: number; y: number; size: number; color?: Color; opacity?: number; rotate?: Rotation }) => void;
}
/**
 * Writes text with a built-in PDF font, or, for letters that font lacks
 * (Cyrillic, Chinese, ł, emoji), as a sharp picture drawn with the fonts of the
 * device. Save with `finish`.
 * ponytail: such text cannot be selected or searched. Embed a font with fontkit if that is wanted.
 */
export async function pen(doc: PDFDocument, name: keyof typeof StandardFonts = 'Helvetica'): Promise<Pen> {
  const font = await doc.embedFont(StandardFonts[name]);
  const ctx = typeof document === 'undefined' ? null : document.createElement('canvas').getContext('2d');
  const css = (size: number) => `${name.endsWith('Bold') ? 'bold ' : ''}${size}px ${name.startsWith('Times') ? 'Times New Roman, serif' : name.startsWith('Courier') ? 'Courier New, monospace' : 'Helvetica, Arial, sans-serif'}`;
  const known = new Map<string, boolean>();
  const drawn = (text: string) => { if (!ctx) return false; let f = known.get(text); if (f === undefined) known.set(text, (f = foreign(text).length > 0)); return f; };
  const widthOfTextAtSize = (text: string, size: number) => {
    if (!drawn(text)) return font.widthOfTextAtSize(text, size);
    ctx!.font = css(100);
    return (ctx!.measureText(text).width * size) / 100;
  };
  const made = new Map<string, { image: Promise<PDFImage>; width: number; height: number }>();
  return {
    widthOfTextAtSize,
    draw(page, text, { x, y, size, color = rgb(0, 0, 0), opacity, rotate = degrees(0) }) {
      if (!drawn(text)) return page.drawText(text, { x, y, size, font, color, opacity, rotate });
      const [side, below, height] = [size * 0.1, size * 0.35, size * 1.45];
      const { red = 0, green = 0, blue = 0 } = color as Partial<RGB>;
      const ink = `rgb(${[red, green, blue].map((v) => Math.round(v * 255)).join(' ')})`;
      const key = `${size} ${ink} ${text}`;
      let picture = made.get(key);
      if (!picture) {
        const width = widthOfTextAtSize(text, size) + 2 * side;
        const scale = Math.min(4, 8000 / width);
        const canvas = document.createElement('canvas');
        canvas.width = Math.ceil(width * scale);
        canvas.height = Math.ceil(height * scale);
        const c = canvas.getContext('2d')!;
        c.scale(scale, scale);
        c.font = css(size);
        c.fillStyle = ink;
        c.fillText(text, side, height - below);
        made.set(key, (picture = { image: doc.embedPng(canvas.toDataURL('image/png')), width: canvas.width / scale, height: canvas.height / scale }));
      }
      const { image, ...box } = picture;
      const turn = rotate.type === 'degrees' ? (rotate.angle * Math.PI) / 180 : rotate.angle;
      const [cos, sin] = [Math.cos(turn), Math.sin(turn)];
      const jobs = pictures.get(doc) ?? [];
      pictures.set(doc, jobs);
      jobs.push(image.then((i) => page.drawImage(i, { ...box, x: x - cos * side + sin * below, y: y - sin * side - cos * below, opacity, rotate })));
    },
  };
}

/** Why `text` cannot be stamped, or '' when it can. Outside a browser there is no canvas to draw other scripts on. */
export function watermarkTextError(text: string): string {
  if (!text.trim()) return 'Enter the text to stamp.';
  const bad = typeof document === 'undefined' ? foreign(text) : [];
  if (!bad.length) return '';
  return `The built-in font cannot draw ${bad.slice(0, 5).map((c) => `"${c}"`).join(', ')}${bad.length > 5 ? ' and others' : ''}. Use Western European letters, digits and common punctuation.`;
}

/** Stamps `text` over the given pages: once in the middle, or repeated across the page. */
export async function watermarkPdf(bytes: Uint8Array, options: WatermarkOptions): Promise<Uint8Array> {
  const problem = watermarkTextError(options.text);
  if (problem) throw new Error(problem);
  const doc = await loadPdf(bytes, true);
  const font = await pen(doc);
  const { text, size, opacity, angle, layout } = options;
  const color = rgb(...options.color);
  const textWidth = font.widthOfTextAtSize(text, size);
  const radians = (angle * Math.PI) / 180;
  // Unit vectors along the text and across it.
  const [ux, uy] = [Math.cos(radians), Math.sin(radians)];
  const [vx, vy] = [-uy, ux];
  const stepX = textWidth + 3 * size;
  const stepY = 5 * size;

  for (const p of new Set(options.pages)) {
    const page = doc.getPage(p - 1);
    const frame = pageFrame(page);
    /** Draws the text with its middle at (cx, cy) on the displayed page. */
    const stamp = (cx: number, cy: number) => {
      const x = cx - (ux * textWidth) / 2 - (vx * size * CAP_HEIGHT) / 2;
      const y = cy - (uy * textWidth) / 2 - (vy * size * CAP_HEIGHT) / 2;
      font.draw(page, text, { ...frame.at(x, y), size, color, opacity, rotate: degrees(angle + frame.rotation) });
    };
    const [midX, midY] = [frame.width / 2, frame.height / 2];
    if (layout === 'centre') {
      stamp(midX, midY);
      continue;
    }
    // A grid turned with the text and centred on the page, every other row shifted half a step.
    // ponytail: one drawText per copy; small text on a very large page makes a few hundred. Draw one Form XObject and repeat it if files get too big.
    const reach = Math.hypot(frame.width, frame.height) / 2;
    const cols = Math.ceil(reach / stepX) + 1;
    const rows = Math.ceil(reach / stepY);
    const slack = textWidth / 2 + size;
    for (let row = -rows; row <= rows; row++) {
      for (let col = -cols; col <= cols; col++) {
        const along = col * stepX + (row % 2 ? stepX / 2 : 0);
        const cx = midX + ux * along + vx * row * stepY;
        const cy = midY + uy * along + vy * row * stepY;
        if (cx < -slack || cy < -slack || cx > frame.width + slack || cy > frame.height + slack) continue;
        stamp(cx, cy);
      }
    }
  }
  return finish(doc);
}

/* ---- Metadata ------------------------------------------------------------ */

export interface PdfMetadata {
  title: string;
  author: string;
  subject: string;
  keywords: string;
  creator: string;
  producer: string;
  created: string;
  modified: string;
  /** True when the catalog carries an XMP metadata stream. */
  xmp: boolean;
}

const METADATA = PDFName.of('Metadata');

/** The Info dictionary's standard fields, '' where one is not set. Open the document with `keepMetadata`, or Producer and the modification date are pdf-lib's. */
export function readMetadata(doc: PDFDocument): PdfMetadata {
  const info = doc.context.lookup(doc.context.trailerInfo.Info);
  const value = (key: string) => {
    const v = info instanceof PDFDict ? info.lookup(PDFName.of(key)) : undefined;
    return v instanceof PDFString || v instanceof PDFHexString ? v : undefined;
  };
  const text = (key: string) => value(key)?.decodeText() ?? '';
  const date = (key: string) => {
    const v = value(key);
    if (!v) return '';
    try {
      return v.decodeDate().toISOString().replace('T', ' ').replace(/\.\d+Z$/, ' UTC');
    } catch {
      // Not a PDF date: show what the file says.
      return v.decodeText();
    }
  };
  return {
    title: text('Title'),
    author: text('Author'),
    subject: text('Subject'),
    keywords: text('Keywords'),
    creator: text('Creator'),
    producer: text('Producer'),
    created: date('CreationDate'),
    modified: date('ModDate'),
    xmp: doc.catalog.has(METADATA),
  };
}

/**
 * A copy without the Info dictionary (title, author, dates, producer and any
 * custom fields), without XMP metadata streams, and without the file
 * identifier. The objects themselves are deleted, not just unlinked: pdf-lib
 * writes every object it holds, referenced or not.
 */
export async function removeMetadata(bytes: Uint8Array): Promise<Uint8Array> {
  const doc = await loadPdf(bytes, true);
  const { context } = doc;
  const info = context.trailerInfo.Info;
  if (info instanceof PDFRef) context.delete(info);
  context.trailerInfo.Info = undefined;
  context.trailerInfo.ID = undefined;
  // XMP: the catalog's stream, and any that a page, image or font carries.
  // ponytail: no sweep for objects that earlier edits left unreferenced (an old Info dictionary under another number, say); the explainer says so. Walk the graph from the catalog and delete the rest if that is ever wanted.
  for (const [, object] of context.enumerateIndirectObjects()) {
    const dict = object instanceof PDFDict ? object : object instanceof PDFStream ? object.dict : undefined;
    const target = dict?.get(METADATA);
    if (!dict || !target) continue;
    if (target instanceof PDFRef) context.delete(target);
    dict.delete(METADATA);
  }
  return doc.save();
}
