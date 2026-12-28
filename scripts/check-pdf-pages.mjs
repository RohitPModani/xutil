// Checks for the PDF page tools (rotate, delete, reorder, page numbers,
// watermark, remove metadata) in src/utils/pdf.ts. Each test builds a small
// PDF with pdf-lib, runs the tool's function, reloads the bytes it returns and
// looks at the result. Pages get distinct sizes so their order can be read
// back. Expected text positions are worked out by hand from Helvetica's
// published metrics (digits 556 wide, "A" 667, capitals 718 high, per 1000).
import ts from 'typescript';
import { readFileSync } from 'node:fs';
import pdfkitSample from './pdfkit-sample.mjs';
import { PDFDict, PDFDocument, PDFHexString, PDFName, PDFNumber, PDFRawStream, PDFString, StandardFonts, decodePDFRawStream, degrees } from 'pdf-lib';

/** A whole src/utils module, transpiled; bare imports are pointed at node_modules. */
async function load(file) {
  const src = readFileSync(file, 'utf8').replace(/from '(pdf-lib)'/g, (_, name) => `from ${JSON.stringify(import.meta.resolve(name))}`);
  const js = ts.transpileModule(src, { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2020 } }).outputText;
  return import('data:text/javascript,' + encodeURIComponent(js));
}

let bad = 0;
let total = 0;
const eq = (name, got, want) => {
  total++;
  if (JSON.stringify(got) !== JSON.stringify(want)) {
    bad++;
    console.log('FAIL', name, '\n  got ', JSON.stringify(got), '\n  want', JSON.stringify(want));
  }
};
const throws = async (name, fn, pattern) => {
  let message = 'did not throw';
  try {
    await fn();
  } catch (e) {
    message = e.message;
  }
  eq(name, pattern.test(message) ? 'ok' : message, 'ok');
};

const P = await load('src/utils/pdf.ts');

const name = (s) => PDFName.of(s);
const round = (n) => Math.round(n * 100) / 100;
const latin1 = (u8) => Buffer.from(u8).toString('latin1');
const hex = (s) => Buffer.from(s, 'latin1').toString('hex').toUpperCase();
/** Reopens a result without letting pdf-lib touch its metadata. */
const reopen = (pdfBytes) => PDFDocument.load(pdfBytes, { updateMetadata: false });
const pageSizes = async (pdfBytes) => (await reopen(pdfBytes)).getPages().map((p) => [round(p.getWidth()), round(p.getHeight())]);
const rotations = async (pdfBytes) => (await reopen(pdfBytes)).getPages().map((p) => p.getRotation().angle);

/** The decoded content streams of a 1-based page, in drawing order. */
function contents(doc, pageNumber) {
  const list = doc.getPage(pageNumber - 1).node.Contents();
  if (!list) return [];
  const streams = list instanceof PDFRawStream ? [list] : list.asArray().map((ref) => doc.context.lookup(ref));
  return streams.map((s) => latin1(decodePDFRawStream(s).decode()));
}
/** Every decoded stream in a file, joined: for proving some content is nowhere in it. */
function allStreams(doc) {
  return doc.context
    .enumerateIndirectObjects()
    .filter(([, o]) => o instanceof PDFRawStream)
    .map(([, o]) => {
      try {
        return latin1(decodePDFRawStream(o).decode());
      } catch {
        return latin1(o.contents);
      }
    })
    .join('\n');
}
/** The text matrices in a content stream, rounded: [a, b, c, d, x, y] per piece of text. */
const matrices = (stream) => [...stream.matchAll(/((?:-?[\d.]+\s+){6})Tm/g)].map((m) => m[1].trim().split(/\s+/).map((n) => round(Number(n)) + 0));

// Ten pages, each 10 pt wider and taller than the one before: page n is (100 + 10n) by (200 + 10n).
const sizeOf = (n) => [100 + 10 * n, 200 + 10 * n];
const makePdf = async (count, edit) => {
  const doc = await PDFDocument.create();
  for (let n = 1; n <= count; n++) doc.addPage(sizeOf(n));
  edit?.(doc);
  return doc.save();
};
const ten = await makePdf(10);

/* ---- Page ranges -------------------------------------------------------- */

eq('ranges: empty means every page', P.pagesOrAll('  ', 4), { pages: [1, 2, 3, 4] });
eq('ranges: otherwise the pages written', P.pagesOrAll('2, 4-', 5), { pages: [2, 4, 5] });
eq('ranges: page 0 is out of range', P.pagesOrAll('0', 5).error, 'Page 0 is out of range: this PDF has 5 pages.');
eq('ranges: a page past the end is out of range', P.parsePageRanges('2, 11', 10).error, 'Page 11 is out of range: this PDF has 10 pages.');
eq('ranges: words are not pages', /is not a page or a range/.test(P.parsePageRanges('two', 10).error), true);
eq('ranges: nor are two numbers with a space', /is not a page or a range/.test(P.pagesOrAll('2 5', 10).error), true);
eq('ranges: nor is a lone dash', /is not a page or a range/.test(P.parsePageRanges('1, -', 10).error), true);

/* ---- Rotate ------------------------------------------------------------- */

// Page 1 upright, 2 at 90, 3 at 270, 4 stored as 450 (which is 90), 5 with no rotation of its own under a 180 set on the page tree.
const turned = await makePdf(5, (doc) => {
  doc.getPage(1).setRotation(degrees(90));
  doc.getPage(2).setRotation(degrees(270));
  doc.getPage(3).setRotation(degrees(450));
});
const inherited = await (async () => {
  const doc = await PDFDocument.create();
  doc.addPage(sizeOf(1));
  doc.addPage(sizeOf(2));
  doc.catalog.Pages().set(name('Rotate'), PDFNumber.of(180));
  return doc.save();
})();
eq('rotation: read as 0, 90, 180 or 270', (await reopen(turned)).getPages().map(P.pageRotation), [0, 90, 270, 90, 0]);
eq('rotation: an inherited value counts', (await reopen(inherited)).getPages().map(P.pageRotation), [180, 180]);
eq('rotate: 90 is added to what each page has', await rotations(await P.rotatePdf(turned, [1, 2, 3, 4, 5], 90)), [90, 180, 0, 180, 90]);
eq('rotate: 270 likewise', await rotations(await P.rotatePdf(turned, [1, 2, 3, 4, 5], 270)), [270, 0, 180, 0, 270]);
eq('rotate: only the pages named', await rotations(await P.rotatePdf(turned, [2, 5], 180)), [0, 270, 270, 450, 180]);
eq('rotate: a page named twice turns once', await rotations(await P.rotatePdf(turned, [1, 1, 1], 90)), [90, 90, 270, 450, 0]);
eq('rotate: added to an inherited rotation, for that page only', await rotations(await P.rotatePdf(inherited, [1], 90)), [270, 180]);
const rotatedTwice = await P.rotatePdf(await P.rotatePdf(ten, [3], 90), [3], 90);
eq('rotate: two runs accumulate', (await rotations(rotatedTwice))[2], 180);
eq('rotate: pages keep their order and size', await pageSizes(rotatedTwice), await pageSizes(ten));

/* ---- Delete ------------------------------------------------------------- */

eq('delete: 2, 5-7 of 10 keeps the rest', P.pagesToKeep(P.parsePageRanges('2, 5-7', 10).pages, 10), { pages: [1, 3, 4, 8, 9, 10] });
eq('delete: order and repeats in the list do not matter', P.pagesToKeep([7, 2, 2, 6, 5], 10), { pages: [1, 3, 4, 8, 9, 10] });
eq('delete: every page is refused', P.pagesToKeep(P.parsePageRanges('1-10', 10).pages, 10), { error: 'That would delete every page, and a PDF needs at least one. Leave at least one page out of the list.' });
eq('delete: the only page is refused', 'error' in P.pagesToKeep([1], 1), true);
const afterDelete = await P.keepPages(ten, P.pagesToKeep([2, 5, 6, 7], 10).pages);
eq('delete: the file has the six pages left, in order', await pageSizes(afterDelete), [1, 3, 4, 8, 9, 10].map(sizeOf));
eq('delete: the source bytes still open as ten pages', (await pageSizes(ten)).length, 10);

// Page 1 links to page 2. Copying page 1 follows that link, so page 2 has to be emptied first or its content stays in the file.
const linked = await (async () => {
  const doc = await PDFDocument.create();
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const [p1, p2] = [doc.addPage(sizeOf(1)), doc.addPage(sizeOf(2))];
  p1.drawText('KEPTPAGE', { font, size: 12, x: 10, y: 10 });
  p2.drawText('SECRETPAGE', { font, size: 12, x: 10, y: 10 });
  p1.node.set(name('Annots'), doc.context.obj([doc.context.obj({ Type: 'Annot', Subtype: 'Link', Rect: [0, 0, 10, 10], Dest: [p2.ref, 'Fit'] })]));
  return doc.save();
})();
const linkedOut = await reopen(await P.keepPages(linked, [1]));
eq('delete: the test file does hold the second page’s text', allStreams(await reopen(linked)).includes(hex('SECRETPAGE')), true);
eq('delete: a deleted page’s content is gone even when a kept page links to it', [linkedOut.getPageCount(), allStreams(linkedOut).includes(hex('KEPTPAGE')), allStreams(linkedOut).includes(hex('SECRETPAGE'))], [1, true, false]);

/* ---- Reorder ------------------------------------------------------------ */

eq('order: 3, 1, 2, 5-9 of 9 leaves out page 4', P.parsePageOrder('3, 1, 2, 5-9', 9), { pages: [3, 1, 2, 5, 6, 7, 8, 9], missing: [4] });
eq('order: a full order leaves nothing out', P.parsePageOrder('3-1', 3), { pages: [3, 2, 1], missing: [] });
eq('order: a page listed twice is refused', P.parsePageOrder('1, 2, 2-3', 3), { error: 'Page 2 is listed more than once. List each page once.' });
eq('order: range errors pass through', P.parsePageOrder('1, 12', 10), { error: 'Page 12 is out of range: this PDF has 10 pages.' });
eq('reorder: pages come out in the order given', await pageSizes(await P.keepPages(ten, P.parsePageOrder('3, 1, 2, 5-9', 10).pages)), [3, 1, 2, 5, 6, 7, 8, 9].map(sizeOf));
eq('reorder: reversed', await pageSizes(await P.keepPages(ten, [10, 9, 8, 7, 6, 5, 4, 3, 2, 1])), [10, 9, 8, 7, 6, 5, 4, 3, 2, 1].map(sizeOf));
eq('reorder: move page 5 to position 1, as the list does', await pageSizes(await P.keepPages(ten, P.moveItem([1, 2, 3, 4, 5, 6, 7, 8, 9, 10], 4, 0))), [5, 1, 2, 3, 4, 6, 7, 8, 9, 10].map(sizeOf));
const turnedReordered = await P.keepPages(turned, [3, 2, 1]);
eq('reorder: each page keeps its own rotation', await rotations(turnedReordered), [270, 90, 0]);

/* ---- The page as displayed ---------------------------------------------- */

// A crop box from (100, 200) to (400, 600): 300 wide and 400 high, origin not at 0, 0.
const frameOf = async (rotation, box = [100, 200, 300, 400]) => {
  const doc = await PDFDocument.create();
  const page = doc.addPage([1000, 1000]);
  page.setCropBox(...box);
  page.setRotation(degrees(rotation));
  const f = P.pageFrame(page);
  // The four corners of the displayed page, anticlockwise from bottom-left, and where they fall in page coordinates.
  return [f.width, f.height, f.rotation, f.at(0, 0), f.at(f.width, 0), f.at(f.width, f.height), f.at(0, f.height)].map((v) => (typeof v === 'number' ? v : [v.x, v.y]));
};
const [BL, BR, TR, TL] = [[100, 200], [400, 200], [400, 600], [100, 600]];
eq('frame: upright, displayed corners are the box corners', await frameOf(0), [300, 400, 0, BL, BR, TR, TL]);
eq('frame: turned 90 clockwise, the box’s bottom-right shows at bottom-left', await frameOf(90), [400, 300, 90, BR, TR, TL, BL]);
eq('frame: turned 180, top-right shows at bottom-left', await frameOf(180), [300, 400, 180, TR, TL, BL, BR]);
eq('frame: turned 270, top-left shows at bottom-left', await frameOf(270), [400, 300, 270, TL, BL, BR, TR]);
eq('frame: -90 is 270', (await frameOf(-90)).slice(0, 4), [400, 300, 270, TL]);
const reversed = await (async () => {
  const doc = await PDFDocument.create();
  const page = doc.addPage([1000, 1000]);
  // Corners given upper-right first.
  page.node.set(name('CropBox'), doc.context.obj([400, 600, 100, 200]));
  const f = P.pageFrame(page);
  return [f.width, f.height, f.at(0, 0)];
})();
eq('frame: a box with its corners the other way round', reversed, [300, 400, { x: 100, y: 200 }]);
const noCrop = await (async () => {
  const doc = await PDFDocument.create();
  const page = doc.addPage([10, 10]);
  page.setMediaBox(50, 60, 200, 300);
  const f = P.pageFrame(page);
  return [f.width, f.height, f.at(0, 0)];
})();
eq('frame: without a crop box the media box is used', noCrop, [200, 300, { x: 50, y: 60 }]);

/* ---- Page numbers ------------------------------------------------------- */

eq('numbers: plain', P.pageNumberLabels(3, { format: 'n', start: 1, firstPage: 1 }), ['1', '2', '3']);
eq('numbers: 1 / N', P.pageNumberLabels(3, { format: 'n-of', start: 1, firstPage: 1 }), ['1 / 3', '2 / 3', '3 / 3']);
eq('numbers: Page 1', P.pageNumberLabels(2, { format: 'page-n', start: 1, firstPage: 1 }), ['Page 1', 'Page 2']);
eq('numbers: Page 1 of N', P.pageNumberLabels(2, { format: 'page-n-of', start: 1, firstPage: 1 }), ['Page 1 of 2', 'Page 2 of 2']);
eq('numbers: skipping a cover, N is the last number drawn', P.pageNumberLabels(5, { format: 'n-of', start: 1, firstPage: 2 }), [null, '1 / 4', '2 / 4', '3 / 4', '4 / 4']);
eq('numbers: starting at 5', P.pageNumberLabels(3, { format: 'page-n-of', start: 5, firstPage: 1 }), ['Page 5 of 7', 'Page 6 of 7', 'Page 7 of 7']);
eq('numbers: cover skipped but counted', P.pageNumberLabels(3, { format: 'n', start: 2, firstPage: 2 }), [null, '2', '3']);

// Page 1: 200 x 300, upright, with content that leaves a doubling scale in force.
// Page 2: crop box (100, 200) + 300 x 400, turned 90, so it displays 400 wide and 300 high.
// Page 3: 200 x 300, turned 180.
const numberDoc = async () => {
  const doc = await PDFDocument.create();
  const p1 = doc.addPage([200, 300]);
  p1.node.set(name('Contents'), doc.context.register(doc.context.stream('2 0 0 2 0 0 cm')));
  const p2 = doc.addPage([1000, 1000]);
  p2.setCropBox(100, 200, 300, 400);
  p2.setRotation(degrees(90));
  doc.addPage([200, 300]).setRotation(degrees(180));
  doc.setTitle('Kept title');
  doc.setProducer('Kept producer');
  return doc.save();
};
const numberBase = { format: 'n', start: 1, firstPage: 1, size: 10, margin: 20 };
const numbered = async (options) => {
  const doc = await reopen(await P.addPageNumbers(await numberDoc(), { ...numberBase, ...options }));
  return [1, 2, 3].map((n) => contents(doc, n));
};
const lastMatrix = (streams) => matrices(streams[streams.length - 1])[0];

const bottomLeft = await numbered({ position: 'bottom-left' });
eq('numbers: existing content is closed off in q ... Q before the number', [bottomLeft[0].length, bottomLeft[0][0].trim(), bottomLeft[0][1].trim(), bottomLeft[0][2].trim()], [4, 'q', '2 0 0 2 0 0 cm', 'Q']);
eq('numbers: the digit is drawn as text', [bottomLeft[0][3].includes(`<${hex('1')}> Tj`), bottomLeft[1][bottomLeft[1].length - 1].includes(`<${hex('2')}> Tj`)], [true, true]);
eq('numbers: bottom-left, upright page: margin from both edges', lastMatrix(bottomLeft[0]), [1, 0, 0, 1, 20, 20]);
// Displayed bottom-left of the turned page is the box's bottom-right (400, 200); 20 in and 20 up from there is (380, 220), text running up the page.
eq('numbers: bottom-left on the page turned 90', lastMatrix(bottomLeft[1]), [0, 1, -1, 0, 380, 220]);
// Displayed bottom-left of the 180 page is (200, 300).
eq('numbers: bottom-left on the page turned 180', lastMatrix(bottomLeft[2]), [-1, 0, 0, -1, 180, 280]);

const bottomRight = await numbered({ position: 'bottom-right' });
// One digit is 5.56 pt wide at 10 pt.
eq('numbers: bottom-right, upright: the digit ends at the margin', lastMatrix(bottomRight[0]), [1, 0, 0, 1, 200 - 20 - 5.56, 20]);
// Displayed x = 400 - 20 - 5.56 = 374.44, y = 20: page x = 100 + 300 - 20, page y = 200 + 374.44.
eq('numbers: bottom-right on the page turned 90, crop origin included', lastMatrix(bottomRight[1]), [0, 1, -1, 0, 380, 574.44]);

const topCentre = await numbered({ position: 'top-centre' });
// Baseline is 20 + 7.18 (cap height) below the top edge; the digit is centred.
eq('numbers: top-centre, upright', lastMatrix(topCentre[0]), [1, 0, 0, 1, round((200 - 5.56) / 2), round(300 - 20 - 7.18)]);
// Displayed (197.22, 272.82) on the 400 x 300 view: page x = 400 - 272.82, page y = 200 + 197.22.
eq('numbers: top-centre on the page turned 90', lastMatrix(topCentre[1]), [0, 1, -1, 0, 127.18, 397.22]);
// 180: page x = 200 - 97.22, page y = 300 - 272.82.
eq('numbers: top-centre on the page turned 180', lastMatrix(topCentre[2]), [-1, 0, 0, -1, 102.78, 27.18]);

const skipped = await numbered({ position: 'bottom-left', firstPage: 2, format: 'page-n-of' });
eq('numbers: a skipped cover is left exactly as it was', skipped[0], ['2 0 0 2 0 0 cm']);
eq('numbers: and the next page is Page 1 of 2', skipped[1][skipped[1].length - 1].includes(`<${hex('Page 1 of 2')}> Tj`), true);
const numberedDoc = await reopen(await P.addPageNumbers(await numberDoc(), { ...numberBase, position: 'bottom-centre' }));
eq('numbers: page count, rotation and document properties are unchanged', [numberedDoc.getPageCount(), numberedDoc.getPages().map((p) => p.getRotation().angle), numberedDoc.getTitle(), numberedDoc.getProducer()], [3, [0, 90, 180], 'Kept title', 'Kept producer']);

/* ---- Watermark ---------------------------------------------------------- */

eq('watermark text: plain Latin is fine', [P.watermarkTextError('DRAFT'), P.watermarkTextError('Café – £5 €6 ©')], ['', '']);
eq('watermark text: empty', P.watermarkTextError('   '), 'Enter the text to stamp.');
eq('watermark text: Chinese is named', P.watermarkTextError('草稿 DRAFT'), 'The built-in font cannot draw "草", "稿". Use Western European letters, digits and common punctuation.');
eq('watermark text: an emoji is one character, not two halves', /cannot draw "😀"\./.test(P.watermarkTextError('ok 😀')), true);
eq('watermark text: a long list is cut short', /^The built-in font cannot draw "а", "б", "в", "г", "д" and others\./.test(P.watermarkTextError('абвгдежз')), true);

const markBase = { text: 'A', pages: [1, 2, 3], size: 100, color: [1, 0, 0], opacity: 0.5, angle: 0, layout: 'centre' };
const marked = async (options) => {
  const doc = await reopen(await P.watermarkPdf(await numberDoc(), { ...markBase, ...options }));
  return [1, 2, 3].map((n) => contents(doc, n));
};
await throws('watermark: text the font cannot draw is a sentence, not a pdf-lib error', () => P.watermarkPdf(ten, { ...markBase, text: '機密' }), /^The built-in font cannot draw "機", "密"\./);
await throws('watermark: empty text is refused', () => P.watermarkPdf(ten, { ...markBase, text: '' }), /^Enter the text to stamp\.$/);

const flat = await marked({});
// "A" is 66.7 wide and 71.8 high at 100 pt, so centred on 200 x 300 it starts at (100 - 33.35, 150 - 35.9).
eq('watermark: centred, level, upright page', lastMatrix(flat[0]), [1, 0, 0, 1, 66.65, 114.1]);
// The turned page displays 400 x 300; the start (200 - 33.35, 150 - 35.9) maps to page (400 - 114.1, 200 + 166.65).
eq('watermark: centred on the page turned 90, reading level', lastMatrix(flat[1]), [0, 1, -1, 0, 285.9, 366.65]);
eq('watermark: centred on the page turned 180', lastMatrix(flat[2]), [-1, 0, 0, -1, 133.35, 185.9]);
eq('watermark: one stamp per page', flat.map((s) => matrices(s[s.length - 1]).length), [1, 1, 1]);
eq('watermark: colour and opacity are set', [/\b1 0 0 rg\b/.test(flat[0][3]), /\/GS-?\w+ gs\b/.test(flat[0][3]), flat[0][3].includes(`<${hex('A')}> Tj`)], [true, true, true]);
eq('watermark: existing content is closed off first', [flat[0][0].trim(), flat[0][2].trim()], ['q', 'Q']);

const upward = await marked({ angle: 90 });
// Running up the page: starts 33.35 below centre and 35.9 to the right of it.
eq('watermark: turned 90 anticlockwise stays centred', lastMatrix(upward[0]), [0, 1, -1, 0, 135.9, 116.65]);
const diagonal = await marked({ angle: 45 });
const [a, b, c, d, x, y] = lastMatrix(diagonal[0]);
// The middle of the text is the start plus half its width along the text and half its height across it.
const middle = [x + (33.35 - 35.9) * Math.SQRT1_2, y + (33.35 + 35.9) * Math.SQRT1_2];
eq('watermark: at 45 degrees the middle of the text is the middle of the page', [a, b, c, d, Math.abs(middle[0] - 100) < 0.02, Math.abs(middle[1] - 150) < 0.02], [0.71, 0.71, -0.71, 0.71, true, true]);

const some = await marked({ pages: [2, 2] });
eq('watermark: only the pages named, once each', [some[0], matrices(some[1][some[1].length - 1]).length, some[2].length], [['2 0 0 2 0 0 cm'], 1, 0]);

const tiled = await marked({ layout: 'tile', size: 20, text: 'DRAFT', angle: 45 });
const tiles = matrices(tiled[0][3]);
eq('watermark: tiled repeats the text across the page', [tiles.length > 8, tiles.length < 60, tiles.every((m) => m[0] === 0.71 && m[1] === 0.71)], [true, true, true]);
// Every part of the page has a copy nearby: each quarter of the 200 x 300 page holds at least one start point.
const quarters = [0, 1, 2, 3].map((q) => tiles.some((m) => (q % 2 ? m[4] >= 100 : m[4] < 100) && (q > 1 ? m[5] >= 150 : m[5] < 150) && m[4] >= 0 && m[4] <= 200 && m[5] >= 0 && m[5] <= 300));
eq('watermark: tiles reach all four quarters of the page', quarters, [true, true, true, true]);
eq('watermark: tiles differ in position', new Set(tiles.map((m) => `${m[4]},${m[5]}`)).size, tiles.length);

/* ---- Metadata ----------------------------------------------------------- */

const withMetadata = async () => {
  const doc = await PDFDocument.create();
  const page = doc.addPage(sizeOf(1));
  doc.addPage(sizeOf(2));
  doc.setTitle('Secret Title');
  doc.setAuthor('Ada Example');
  doc.setSubject('Quarterly figures');
  doc.setKeywords(['alpha', 'beta']);
  doc.setCreator('Writer 9');
  doc.setProducer('Distiller 4');
  doc.setCreationDate(new Date('2020-01-02T03:04:05Z'));
  doc.setModificationDate(new Date('2021-06-07T08:09:10Z'));
  const info = doc.context.lookup(doc.context.trailerInfo.Info);
  info.set(name('Company'), PDFString.of('custom-field-marker'));
  const xmp = (marker) => doc.context.register(doc.context.stream(`<x:xmpmeta><dc:creator>${marker}</dc:creator></x:xmpmeta>`, { Type: 'Metadata', Subtype: 'XML' }));
  doc.catalog.set(name('Metadata'), xmp('catalog-xmp-marker'));
  page.node.set(name('Metadata'), xmp('page-xmp-marker'));
  doc.context.trailerInfo.ID = doc.context.obj([PDFHexString.of('0123456789ABCDEF'), PDFHexString.of('FEDCBA9876543210')]);
  // No object streams, so the Info dictionary is in plain sight for the "before" checks.
  return doc.save({ useObjectStreams: false });
};
const dirty = await withMetadata();
const markers = ['custom-field-marker', 'catalog-xmp-marker', 'page-xmp-marker', '0123456789ABCDEF'];
eq('metadata: the test file holds every marker', markers.map((m) => latin1(dirty).includes(m)), [true, true, true, true]);

const expected = { title: 'Secret Title', author: 'Ada Example', subject: 'Quarterly figures', keywords: 'alpha beta', creator: 'Writer 9', producer: 'Distiller 4', created: '2020-01-02 03:04:05 UTC', modified: '2021-06-07 08:09:10 UTC', xmp: true };
eq('metadata: read as the file has it, producer and dates included', P.readMetadata(await P.loadPdf(dirty, true)), expected);
eq('metadata: rotating a file leaves its properties alone', P.readMetadata(await P.loadPdf(await P.rotatePdf(dirty, [1], 90), true)), expected);

const cleanBytes = await P.removeMetadata(dirty);
const clean = await reopen(cleanBytes);
eq('metadata: after removal the trailer has no Info dictionary or file identifier', [clean.context.trailerInfo.Info, clean.context.trailerInfo.ID].map((v) => v === undefined), [true, true]);
eq('metadata: the catalog has no Metadata entry', clean.catalog.has(name('Metadata')), false);
eq('metadata: nor does the page', clean.getPage(0).node.has(name('Metadata')), false);
eq('metadata: every field reads as empty', P.readMetadata(clean), { title: '', author: '', subject: '', keywords: '', creator: '', producer: '', created: '', modified: '', xmp: false });
eq('metadata: pdf-lib’s own getters find nothing either (no producer of its own)', [clean.getTitle(), clean.getAuthor(), clean.getSubject(), clean.getKeywords(), clean.getCreator(), clean.getProducer(), clean.getCreationDate(), clean.getModificationDate()].map((v) => v === undefined), Array(8).fill(true));
// Not merely unlinked: no object left in the file looks like an Info dictionary or a metadata stream.
const infoKeys = ['Title', 'Author', 'Subject', 'Keywords', 'Creator', 'Producer', 'CreationDate', 'ModDate', 'Company'];
const cleanAgain = await reopen(cleanBytes);
const leftovers = cleanAgain.context.enumerateIndirectObjects().filter(([, o]) => {
  const dict = o instanceof PDFDict ? o : o.dict;
  return dict instanceof PDFDict && (infoKeys.some((k) => dict.has(name(k))) || dict.get(name('Type')) === name('Metadata'));
});
eq('metadata: no orphaned Info dictionary or XMP stream is left in the file', leftovers.length, 0);
eq('metadata: none of the markers is in the bytes or in any stream', markers.map((m) => latin1(cleanBytes).includes(m) || allStreams(cleanAgain).includes(m)), [false, false, false, false]);
eq('metadata: the pages are untouched', await pageSizes(cleanBytes), [sizeOf(1), sizeOf(2)]);
eq('metadata: a second pass has nothing left to do and still gives a readable file', await pageSizes(await P.removeMetadata(cleanBytes)), [sizeOf(1), sizeOf(2)]);

const oddDates = await (async () => {
  const doc = await PDFDocument.create();
  doc.addPage(sizeOf(1));
  const info = doc.context.lookup(doc.context.trailerInfo.Info);
  info.set(name('CreationDate'), PDFString.of('last Tuesday'));
  info.set(name('Title'), PDFNumber.of(7));
  return doc.save();
})();
const odd = P.readMetadata(await P.loadPdf(oddDates, true));
eq('metadata: a date that is not a PDF date is shown as written, and a non-text title as empty', [odd.created, odd.title, odd.xmp], ['last Tuesday', '', false]);

/* ---- Password-protected files ------------------------------------------- */

const encrypted = new TextEncoder().encode(
  '%PDF-1.4\n1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n3 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 200 200] >>\nendobj\n4 0 obj\n<< /Filter /Standard /V 1 /R 2 /O (0123456789abcdef0123456789abcdef) /U (0123456789abcdef0123456789abcdef) /P -44 >>\nendobj\ntrailer\n<< /Size 5 /Root 1 0 R /Encrypt 4 0 R >>\n%%EOF\n'
);
const refused = /^is password-protected\. Remove the password first\.$/;
await throws('encrypted: loadPdf names it, with or without keepMetadata', () => P.loadPdf(encrypted, true), refused);
await throws('encrypted: rotate writes nothing', () => P.rotatePdf(encrypted, [1], 90), refused);
await throws('encrypted: delete and reorder write nothing', () => P.keepPages(encrypted, [1]), refused);
await throws('encrypted: page numbers write nothing', () => P.addPageNumbers(encrypted, { ...numberBase, position: 'bottom-centre' }), refused);
await throws('encrypted: watermark writes nothing', () => P.watermarkPdf(encrypted, { ...markBase, pages: [1] }), refused);
await throws('encrypted: remove metadata writes nothing', () => P.removeMetadata(encrypted), refused);
await throws('damaged: a file that is not a PDF is reported', () => P.rotatePdf(new TextEncoder().encode('not a pdf'), [1], 90), /^could not be read as a PDF/);

/* ---- A file saved again by Apple's PDFKit --------------------------------- */

// pdf-lib alone unpacks the object stream that PDFKit left behind over the live objects: the title goes, and page 1 points at a font where its text was.
{
  const pdfkit = Buffer.from(pdfkitSample, 'base64');
  const pdfkitText = latin1(pdfkit);
  const words = [hex('Page one alpha'), hex('Page two bravo')];
  /** The text each of two pages draws, as written in its content stream. */
  const said = (doc) => [1, 2].map((p) => { try { return /<([0-9A-F]+)> Tj/.exec(contents(doc, p).join(''))?.[1]; } catch (e) { return e.message; } });
  const saved = await P.loadPdf(pdfkit, true);
  eq('pdfkit: title and author are the live ones', [P.readMetadata(saved).title, P.readMetadata(saved).author], ['Quarterly Report', 'Anna Example']);
  eq('pdfkit: each page keeps its own text', said(saved), words);
  eq('pdfkit: the eight live objects are held, the two leftovers are not', saved.context.enumerateIndirectObjects().map(([ref]) => ref.objectNumber), [1, 2, 3, 4, 5, 6, 7, 8]);
  eq('pdfkit: the bytes given are not changed', latin1(pdfkit), pdfkitText);
  const turnedAgain = await reopen(await P.rotatePdf(pdfkit, [1], 90));
  eq('pdfkit: a rotated copy keeps text, title and turn', [said(turnedAgain), turnedAgain.getTitle(), turnedAgain.getPages().map((p) => p.getRotation().angle)], [words, 'Quarterly Report', [90, 0]]);
  eq('pdfkit: a kept page is the page asked for', said(await reopen(await P.keepPages(pdfkit, [2, 1]))), [words[1], words[0]]);
  const numbered = await reopen(await P.addPageNumbers(pdfkit, { position: 'bottom-centre', format: 'n', start: 1, firstPage: 1, size: 10, margin: 20 }));
  eq('pdfkit: page numbers go on top of the text, not in place of it', said(numbered), words);
  const bare = await P.removeMetadata(pdfkit);
  // "Qu" and "An" as PDFKit and pdf-lib write them (UTF-16 in hex), and as plain text.
  const traces = (t) => ['feff00510075', 'feff0041006e', 'Quarterly', 'Anna'].filter((m) => t.toLowerCase().includes(m.toLowerCase()));
  // Once in the live Info dictionary, in the open, and once packed inside the leftover object stream.
  eq('pdfkit: the file holds the title and author twice', [traces(pdfkitText), traces(allStreams(await PDFDocument.load(P.withoutLeftovers(pdfkit))))], [['feff00510075', 'feff0041006e'], ['feff00510075', 'feff0041006e']]);
  eq('pdfkit: remove metadata leaves neither in the bytes nor in any stream, the leftover one included', [traces(latin1(bare)), traces(allStreams(await reopen(bare))), said(await reopen(bare))], [[], [], words]);

  // Which files are changed before pdf-lib reads them, and how.
  const marked = P.withoutLeftovers(pdfkit);
  eq('pdfkit: only the two leftovers are renamed, byte for byte', [marked.length, latin1(marked).match(/\/\w+\s*\/(?:ObjStm|XRef)\b/g), [...marked].filter((b, i) => b !== pdfkit[i]).length], [pdfkit.length, ['/Dead /ObjStm', '/Dead /XRef'], 8]);
  // The same file after one more edit that appends a table of its own: the first table is found through /Prev.
  const appended = Buffer.from(`${pdfkitText}xref\n0 1\n0000000000 65535 f \ntrailer\n<< /Size 11 /Root 4 0 R /Info 5 0 R /Prev ${/startxref\s+(\d+)\s+%%EOF\s*$/.exec(pdfkitText)[1]} >>\nstartxref\n${pdfkit.length}\n%%EOF\n`, 'latin1');
  eq('pdfkit: an edit appended later does not hide the leftovers', [said(await P.loadPdf(appended, true)), P.readMetadata(await P.loadPdf(appended, true)).title], [words, 'Quarterly Report']);
  // A plain table that points on to an index stream has object streams in use.
  const hybrid = Buffer.from(pdfkitText.replace(/trailer\s*<</, '$& /XRefStm 16 '), 'latin1');
  eq('pdfkit: a hybrid file is left as it is', [latin1(hybrid).includes('/XRefStm 16'), P.withoutLeftovers(hybrid) === hybrid], [true, true]);
  const packed = await PDFDocument.create().then((doc) => (doc.addPage(sizeOf(1)), doc.save()));
  const plain = await PDFDocument.create().then((doc) => (doc.addPage(sizeOf(1)), doc.save({ useObjectStreams: false })));
  // An attachment stored as it is can hold the words of an object stream. Those bytes belong to the attachment.
  const attached = await PDFDocument.create().then((doc) => {
    doc.addPage(sizeOf(1));
    doc.context.register(doc.context.stream('9 0 obj\n<< /Type /ObjStm /N 1 /First 4 >>\nstream\n1 0 <<>>\nendstream\nendobj\n'));
    return doc.save({ useObjectStreams: false });
  });
  eq('pdfkit: files without leftovers come back as the same bytes', [packed, plain, attached, ten, encrypted, new Uint8Array(0)].map((b) => P.withoutLeftovers(b) === b), [true, true, true, true, true, true]);
  eq('pdfkit: and an attachment that looks like an object stream is still there', [latin1(attached).includes('/Type /ObjStm'), (await P.loadPdf(attached)).getPageCount()], [true, 1]);
}

console.log(bad ? `${bad} of ${total} checks failed` : `all ${total} checks pass`);
process.exit(bad ? 1 : 0);
