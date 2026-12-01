/**
 * PDF helpers shared by Merge PDF, Split PDF and Images to PDF. The parsing
 * and layout functions are pure; the rest only needs pdf-lib, so
 * `scripts/check-media.mjs` runs all of it in Node.
 */
import { PDFDocument, degrees } from 'pdf-lib';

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

/** Opens a PDF, turning pdf-lib's errors into a sentence that can follow a file name. */
export async function loadPdf(bytes: Uint8Array | ArrayBuffer): Promise<PDFDocument> {
  let doc: PDFDocument;
  try {
    doc = await PDFDocument.load(bytes);
  } catch (e) {
    const encrypted = e instanceof Error && /encrypted/i.test(e.message);
    throw new Error(encrypted ? 'is password-protected. Remove the password first.' : 'could not be read as a PDF. It may be damaged.');
  }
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

/** Every page of every document, in order, as one PDF. */
export async function mergePdfs(sources: PDFDocument[]): Promise<Uint8Array> {
  const out = await PDFDocument.create();
  for (const source of sources) {
    for (const page of await out.copyPages(source, source.getPageIndices())) out.addPage(page);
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
