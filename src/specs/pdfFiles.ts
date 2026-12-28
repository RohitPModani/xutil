import { PDFArray, PDFDict, PDFDocument, PDFName, PDFNumber, PDFRawStream, PDFRef, StandardFonts, decodePDFRawStream, degrees, rgb, type PDFFont, type PDFPage } from 'pdf-lib';
import { zlibSync } from 'fflate';
import { hexToRgb } from '../utils/color';
import { sniffImage } from '../utils/media';
import { loadPdf, mmToPt, pageFrame, pagesOrAll, watermarkTextError } from '../utils/pdf';
import { crc32 } from '../utils/pixels';
import { area, check, color, fix, linesOf, money, num, pos, select, text, unit, type Cell, type Out, type Specs } from './engine';

type Pt = [number, number];
const SIZES: Record<string, Pt> = { a3: [841.89, 1190.55], a4: [595.28, 841.89], a5: [419.53, 595.28], letter: [612, 792], legal: [612, 1008] };
const SIZE_OPTIONS: [string, string][] = [['a4', 'A4'], ['letter', 'US Letter'], ['a5', 'A5'], ['a3', 'A3'], ['legal', 'US Legal']];
const paint = (hex: string) => { const c = hexToRgb(hex); return rgb(c.r / 255, c.g / 255, c.b / 255); };
const mm = (pt: number) => fix(pt / 72 * 25.4, 1);

const open = async (f: File, keep = true) => loadPdf(await f.arrayBuffer(), keep).catch((e: Error) => { throw new Error(`“${f.name.slice(0, 60)}” ${e.message}`); });
const save = async (doc: PDFDocument, name: string) => ({ name, blob: new Blob([(await doc.save()) as BlobPart], { type: 'application/pdf' }) });
const named = (f: File, suffix: string) => `${f.name.replace(/\.pdf$/i, '')}${suffix}.pdf`;
const pick = (expr: string, count: number) => { const p = pagesOrAll(expr, count); if (p.pages) return p.pages; const e = p.error.replace(/^"(.{40}).+?"/, '"$1…"'); throw new Error(/[.?)]$/.test(e) ? e : `${e} (to the end).`); };
const latin = (s: string) => { const bad = watermarkTextError(s.replace(/[\n\t]/g, ' ')); if (bad) throw new Error('The built-in PDF fonts hold only Western European letters. Remove other letters and emoji.'); return s.replace(/\t/g, '    '); };

/** Every page of a document as something that can be drawn elsewhere, upright and cut to what a reader sees. */
async function embed(out: PDFDocument, src: PDFDocument) {
  const list = [];
  for (const page of src.getPages()) {
    const f = pageFrame(page);
    const box = page.getCropBox();
    const [x, y, w, h] = [Math.min(box.x, box.x + box.width), Math.min(box.y, box.y + box.height), Math.abs(box.width), Math.abs(box.height)];
    // A page without content cannot be embedded, but still takes its place.
    const e = page.node.Contents() ? await out.embedPage(page, { left: x, bottom: y, right: x + w, top: y + h }) : null;
    list.push({
      w: f.width,
      h: f.height,
      /** Draws the page with its lower left corner at (X, Y), scaled by k. */
      at(to: PDFPage, X: number, Y: number, k: number) {
        if (!e) return;
        const r = f.rotation;
        const shift: Pt = r === 90 ? [0, f.height * k] : r === 180 ? [f.width * k, f.height * k] : r === 270 ? [f.width * k, 0] : [0, 0];
        to.drawPage(e, { x: X + shift[0], y: Y + shift[1], width: w * k, height: h * k, rotate: degrees(-r) });
      },
    });
  }
  return list;
}
const wrap = (font: PDFFont, size: number, width: number, s: string): string[] =>
  s.split('\n').flatMap((line) => {
    const out: string[] = [];
    let cur = '';
    for (let word of line.split(' ')) {
      if (cur && font.widthOfTextAtSize(`${cur} ${word}`, size) > width) { out.push(cur); cur = ''; } else if (cur) { cur = `${cur} ${word}`; continue; }
      // A word longer than the line is cut wherever it must be.
      while (word.length > 1 && font.widthOfTextAtSize(word, size) > width) {
        let n = Math.max(1, Math.floor((word.length * width) / font.widthOfTextAtSize(word, size)));
        while (n > 1 && font.widthOfTextAtSize(word.slice(0, n), size) > width) n--;
        out.push(word.slice(0, n));
        word = word.slice(n);
      }
      cur = word;
    }
    return [...out, cur];
  });

/** A few pages with a heading and lines, for “Try a sample”. */
export async function samplePdf(pages = 4, name = 'sample.pdf', size: Pt = SIZES.a4): Promise<File> {
  const doc = await PDFDocument.create();
  const [font, bold] = [await doc.embedFont(StandardFonts.Helvetica), await doc.embedFont(StandardFonts.HelveticaBold)];
  doc.setTitle('Sample');
  for (let i = 1; i <= pages; i++) {
    const p = doc.addPage(size);
    p.drawText(`Page ${i}`, { x: 56, y: size[1] - 90, size: 32, font: bold });
    for (let l = 0; l < 12; l++) p.drawText('The quick brown fox jumps over the lazy dog.', { x: 56, y: size[1] - 140 - l * 22, size: 13, font });
    p.drawRectangle({ x: 56, y: 56, width: size[0] - 112, height: 120, color: rgb(0.12 + i * 0.1, 0.48, 0.6) });
  }
  return new File([(await doc.save()) as BlobPart], name, { type: 'application/pdf' });
}
const PDF = '.pdf,application/pdf';
const one = { accept: PDF, label: 'PDF', maxMB: 200, sample: async () => [await samplePdf()] };
const PRIVATE: [string, string] = ['Is my PDF uploaded?', 'No. It is read and written in this tab. That suits contracts, bills and other private papers.'];
const LOCKED: [string, string] = ['Why is my file refused?', 'It is protected by a password or damaged. Open it in a PDF reader with the password and save a copy without one.'];
const count = (doc: PDFDocument): [string, number] => ['Pages', doc.getPageCount()];

/** A PNG from raw 8-bit samples, with the channel count PDF images use. */
function png(raw: Uint8Array, w: number, h: number, channels: 1 | 3): Uint8Array<ArrayBuffer> {
  const row = w * channels;
  const lines = new Uint8Array((row + 1) * h);
  for (let y = 0; y < h; y++) lines.set(raw.subarray(y * row, (y + 1) * row), y * (row + 1) + 1);
  const chunk = (type: string, d: Uint8Array) => { const o = new Uint8Array(12 + d.length); const v = new DataView(o.buffer); v.setUint32(0, d.length); for (let i = 0; i < 4; i++) o[4 + i] = type.charCodeAt(i); o.set(d, 8); v.setUint32(8 + d.length, crc32(o.subarray(4, 8 + d.length))); return o; };
  const head = new Uint8Array(13);
  const v = new DataView(head.buffer);
  v.setUint32(0, w);
  v.setUint32(4, h);
  head.set([8, channels === 1 ? 0 : 2, 0, 0, 0], 8);
  const parts = [Uint8Array.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', head), chunk('IDAT', zlibSync(lines)), chunk('IEND', new Uint8Array(0))];
  const out = new Uint8Array(parts.reduce((a, p) => a + p.length, 0));
  let at = 0;
  for (const p of parts) { out.set(p, at); at += p.length; }
  return out;
}

const specs: Specs = {
  'text-to-pdf': {
    fields: [area('t', 'Text', 'Dear reader,\n\nthis letter was typed into a box and turned into a PDF without leaving the browser.\n\nKind regards', { rows: 10 }), select('s', 'Paper', SIZE_OPTIONS), select('f', 'Font', [['Helvetica', 'Sans serif'], ['TimesRoman', 'Serif'], ['Courier', 'Typewriter']]), num('z', 'Size (pt)', 11, { min: 4, max: 72 }), num('m', 'Margin (mm)', 20, { min: 0, max: 80 }), num('l', 'Line spacing', 1.4, { min: 0.8, max: 4 })],
    run: async ({ n, s }) => {
      const doc = await PDFDocument.create();
      const font = await doc.embedFont(StandardFonts[s.f as 'Helvetica']);
      const [W, H] = SIZES[s.s];
      const m = mmToPt(n.m);
      const [width, lh] = [W - 2 * m, n.z * n.l];
      if (width < n.z * 2 || H - 2 * m < lh) throw new Error('The margins leave no room for text. Make them smaller.');
      const lines = wrap(font, n.z, width, latin(linesOf(s.t).join('\n')));
      const per = Math.floor((H - 2 * m) / lh);
      if (lines.length / per > 2000) throw new Error('That would be more than 2,000 pages. Use a shorter text.');
      for (let i = 0; i < lines.length; i += per) { const p = doc.addPage([W, H]); lines.slice(i, i + per).forEach((l, j) => l && p.drawText(l, { x: m, y: H - m - n.z * 0.8 - j * lh, size: n.z, font })); }
      return { files: [await save(doc, 'text.pdf')], rows: [count(doc), ['Lines', lines.length]] };
    },
    about: {
      seo: 'Text to PDF Converter: Type and Download',
      intro: 'Turn plain text into a PDF with the paper, font, size, margin and line spacing you choose. Long lines wrap, and long texts run over several pages.',
      notes: ['Line breaks and empty lines stay as you typed them.', 'The fonts are the ones every PDF reader has, so the file is tiny.', 'They hold Western European letters only, not Cyrillic, Greek, Arabic, Chinese or emoji.'],
      faq: [['How do I get bold text and headings?', 'Convert Markdown to HTML, open it in the browser and print it as a PDF.'], ['Can I copy text from the PDF?', 'Yes, it is real text and not a picture.'], ['Is my text uploaded?', 'No. The PDF is made in this tab.']],
    },
  },
  'pdf-page-resizer': {
    files: one,
    fields: [select('s', 'New size', SIZE_OPTIONS), select('o', 'Direction', [['a', 'As each page is'], ['p', 'Portrait'], ['l', 'Landscape']]), num('m', 'Margin (mm)', 0, { min: 0, max: 60 })],
    run: async ({ files, n, s }) => {
      const src = await open(files[0]);
      const out = await PDFDocument.create();
      const m = mmToPt(n.m);
      for (const e of await embed(out, src)) {
        const [a, b] = SIZES[s.s];
        const wide = s.o === 'l' || (s.o === 'a' && e.w > e.h);
        const [W, H] = wide ? [b, a] : [a, b];
        const k = Math.min((W - 2 * m) / e.w, (H - 2 * m) / e.h);
        e.at(out.addPage([W, H]), (W - e.w * k) / 2, (H - e.h * k) / 2, k);
      }
      const p = src.getPage(0).getSize();
      return { files: [await save(out, named(files[0], `-${s.s}`))], rows: [count(out), ['First page was', `${mm(p.width)} × ${mm(p.height)} mm`]], note: 'Links and form fields are not carried over, only what is printed.' };
    },
    about: {
      seo: 'PDF Page Resizer: A4 to Letter and Back',
      intro: 'Change the page size of a PDF to A4, Letter, A5, A3 or Legal. The content is scaled to fit and centred, with a margin if you want, in your browser.',
      notes: ['Text and drawings stay sharp, since nothing is turned into pictures.', 'Different page sizes in one file all become the same.', 'A4 is a little narrower and taller than Letter, so a narrow strip stays free.'],
      faq: [PRIVATE, ['Does the file get smaller?', 'No, only the pages do.'], LOCKED],
    },
  },
  'crop-pdf': {
    files: one,
    fields: [num('t', 'Cut off at the top (mm)', 15, { min: 0, max: 2000 }), num('b', 'Bottom (mm)', 15, { min: 0, max: 2000 }), num('l', 'Left (mm)', 15, { min: 0, max: 2000 }), num('r', 'Right (mm)', 15, { min: 0, max: 2000 }), text('p', 'Pages', '', { optional: true, placeholder: 'All, or 1-3, 5' })],
    run: async ({ files, n, s }) => {
      const doc = await open(files[0]);
      const [t, b, l, r] = [n.t, n.b, n.l, n.r].map(mmToPt);
      let last = { width: 0, height: 0 };
      for (const i of new Set(pick(s.p, doc.getPageCount()))) {
        const page = doc.getPage(i - 1);
        const f = pageFrame(page);
        if (l + r >= f.width - 1 || t + b >= f.height - 1) throw new Error(`Nothing would be left of page ${i}, which is ${mm(f.width)} × ${mm(f.height)} mm.`);
        const [a, z] = [f.at(l, b), f.at(f.width - r, f.height - t)];
        const [x, y, w, h] = [Math.min(a.x, z.x), Math.min(a.y, z.y), Math.abs(a.x - z.x), Math.abs(a.y - z.y)];
        page.setMediaBox(x, y, w, h);
        page.setCropBox(x, y, w, h);
        last = { width: f.width - l - r, height: f.height - t - b };
      }
      return { files: [await save(doc, named(files[0], '-cropped'))], rows: [count(doc), ['New size', `${mm(last.width)} × ${mm(last.height)} mm`]], note: 'What is cut off is hidden, not deleted: other programs can bring it back. Do not use this to hide secrets.' };
    },
    about: {
      seo: 'Crop PDF Margins Online: Cut White Borders',
      intro: 'Crop the margins of a PDF by millimetres on each side, on all pages or only some, so that text is larger on a phone, tablet or e-reader.',
      notes: ['The page area becomes smaller, and the content stays sharp.', 'Each side is counted as you see the page, also when it is rotated.', 'Cut off content remains in the file, unseen.'],
      example: 'A4 less 15 mm all round\n180 × 267 mm',
      faq: [['Can I enlarge the result to A4 again?', 'Yes, with the page resizer. The text is then larger.'], PRIVATE, LOCKED],
    },
  },
  'pdf-pages-per-sheet': {
    files: one,
    fields: [select('k', 'Pages on one sheet', [['2x1', '2'], ['2x2', '4'], ['3x2', '6'], ['3x3', '9'], ['4x4', '16'], ['1x2', '2, one below the other']]), select('s', 'Paper', SIZE_OPTIONS), num('g', 'Gap (mm)', 4, { min: 0, max: 40 }), select('d', 'Order', [['r', 'Row by row'], ['c', 'Column by column']]), check('f', 'Frame each page', true)],
    run: async ({ files, n, s, b }) => {
      const src = await open(files[0]);
      const out = await PDFDocument.create();
      const list = await embed(out, src);
      const [cols, rows] = s.k.split('x').map(Number);
      const g = mmToPt(n.g);
      const fit = ([W, H]: Pt) => { const [cw, ch] = [(W - g * (cols + 1)) / cols, (H - g * (rows + 1)) / rows]; return { W, H, cw, ch, k: Math.min(cw / list[0].w, ch / list[0].h) }; };
      const [a, z] = SIZES[s.s];
      const p = [fit([a, z]), fit([z, a])].sort((x, y) => y.k - x.k)[0];
      if (p.k <= 0) throw new Error('The gaps leave no room for the pages. Make them smaller.');
      const per = cols * rows;
      for (let i = 0; i < list.length; i += per) {
        const sheet = out.addPage([p.W, p.H]);
        list.slice(i, i + per).forEach((e, j) => {
          const [c, r] = s.d === 'r' ? [j % cols, Math.floor(j / cols)] : [Math.floor(j / rows), j % rows];
          const k = Math.min(p.cw / e.w, p.ch / e.h);
          const [x, y] = [g + c * (p.cw + g) + (p.cw - e.w * k) / 2, p.H - (r + 1) * (p.ch + g) + (p.ch - e.h * k) / 2];
          e.at(sheet, x, y, k);
          if (b.f) sheet.drawRectangle({ x, y, width: e.w * k, height: e.h * k, borderWidth: 0.5, borderColor: rgb(0.6, 0.6, 0.6) });
        });
      }
      return { files: [await save(out, named(files[0], `-${per}-up`))], rows: [['Sheets', out.getPageCount()], ['Pages before', list.length], ['Each page at', unit(p.k * 100, '%', 0)]] };
    },
    about: {
      seo: 'Multiple PDF Pages per Sheet: 2, 4, 6, 9, 16',
      intro: 'Put 2, 4, 6, 9 or 16 PDF pages on one sheet to save paper, for handouts, slides and drafts, with a gap, a thin frame and the order you want.',
      notes: ['The paper is turned by itself so that the pages get as large as possible.', 'Two A4 pages on one A4 sheet are shown at about 70 per cent.', 'The result stays sharp and can be printed double-sided as well.'],
      example: '20 pages, 4 per sheet\n5 sheets',
      faq: [['Is the text still readable?', 'With 4 per sheet, 12 pt text shrinks to about 6 pt, which is the limit for most eyes.'], PRIVATE, LOCKED],
    },
  },
  'pdf-booklet-maker': {
    files: one,
    fields: [select('s', 'Paper', SIZE_OPTIONS), num('g', 'Room at the fold (mm)', 0, { min: 0, max: 40 }), select('d', 'Read', [['l', 'Left to right'], ['r', 'Right to left']])],
    run: async ({ files, n, s }) => {
      const src = await open(files[0]);
      const out = await PDFDocument.create();
      const list = await embed(out, src);
      const total = Math.ceil(list.length / 4) * 4;
      const [H, W] = SIZES[s.s];
      const g = mmToPt(n.g) / 2;
      const order: Pt[] = [];
      for (let i = 0; i < total / 2; i++) order.push(i % 2 ? [i + 1, total - i] : [total - i, i + 1]);
      for (const pair of order) {
        const sheet = out.addPage([W, H]);
        (s.d === 'l' ? pair : [...pair].reverse()).forEach((p, side) => {
          const e = list[p - 1];
          if (!e) return;
          const w = W / 2 - g;
          const k = Math.min(w / e.w, H / e.h);
          e.at(sheet, (side ? W / 2 + g : 0) + (w - e.w * k) / 2, (H - e.h * k) / 2, k);
        });
      }
      return { files: [await save(out, named(files[0], '-booklet'))], rows: [['Sheets of paper', total / 4], ['Pages in the booklet', total], ['Empty pages', total - list.length], ['Order', order.map((o) => o.map((p) => (p > list.length ? 'empty' : p)).join(' + ')).slice(0, 8).join(', ') + (order.length > 8 ? ' …' : '')]], note: 'Print on both sides and choose “flip on short edge”. Then fold the stack in the middle.' };
    },
    about: {
      seo: 'PDF Booklet Maker: Print and Fold a Brochure',
      intro: 'Turn a PDF into a booklet: pages are put in the order that gives a folded brochure when you print on both sides, with room at the fold.',
      notes: ['Each sheet holds four pages, so empty ones are added at the end if needed.', 'Two A5 pages fit one A4 sheet without being made smaller.', 'Up to about 60 pages fold well. Thicker booklets need several stacks.'],
      example: '8 pages\n8 + 1, 2 + 7, 6 + 3, 4 + 5',
      faq: [['The back is upside down. What did I do wrong?', 'Set the printer to flip on the short edge instead of the long one.'], PRIVATE, LOCKED],
    },
  },
  'add-blank-pages-to-pdf': {
    files: one,
    fields: [select('m', 'Where', [['odd', 'At the end, if the page count is odd'], ['each', 'After every page'], ['at', 'After certain pages'], ['4', 'At the end, up to a multiple of 4']]), text('p', 'After pages', '1', { when: (r) => r.m === 'at', hint: 'Such as 1, 3-5. 0 puts one at the start.' })],
    run: async ({ files, s }) => {
      const doc = await open(files[0]);
      const k = doc.getPageCount();
      let after: number[] = [];
      if (s.m === 'each') after = doc.getPageIndices().map((i) => i + 1);
      else if (s.m === 'odd') after = k % 2 ? [k] : [];
      else if (s.m === '4') after = Array(Math.ceil(k / 4) * 4 - k).fill(k);
      else { const start = /(^|,)\s*0\s*(,|$)/.test(s.p); const rest = s.p.split(',').filter((x) => x.trim() !== '0').join(','); after = [...(start ? [0] : []), ...(rest.trim() ? pick(rest, k) : [])]; }
      for (const at of [...after].sort((a, b) => b - a)) { const f = pageFrame(doc.getPage(Math.max(0, at - 1))); doc.insertPage(at, [f.width, f.height]); }
      return { files: [await save(doc, named(files[0], '-blank'))], rows: [['Added', after.length], count(doc)], note: after.length ? undefined : 'No blank page was needed.' };
    },
    about: {
      seo: 'Add Blank Pages to PDF for Printing, Notes',
      intro: 'Add blank pages to a PDF after every page for notes, at places you choose, or at the end so that the next part starts on the front when printing.',
      notes: ['Each blank page has the size of the page before it.', 'After every page is handy for double-sided prints with room for notes at the back.', 'To take blank pages out, use the tool that deletes pages.'],
      faq: [['Can I add lined pages?', 'Make them with the printable paper generator and merge the two files.'], PRIVATE, LOCKED],
    },
  },
  'pdf-metadata-editor': {
    files: one,
    fields: [text('t', 'Title', '', { optional: true }), text('a', 'Author', '', { optional: true }), text('s', 'Subject', '', { optional: true }), text('k', 'Keywords, apart by commas', '', { optional: true }), text('l', 'Language', '', { optional: true, placeholder: 'en-GB', hint: 'Screen readers use it to choose a voice.' }), check('e', 'Empty fields delete what is there', false), check('w', 'Show the title in the window, not the file name', true)],
    run: async ({ files, s, b }) => {
      const doc = await open(files[0]);
      const old = { title: doc.getTitle() ?? '', author: doc.getAuthor() ?? '', subject: doc.getSubject() ?? '', keywords: doc.getKeywords() ?? '' };
      const set = (v: string, had: string) => (v.trim() || (b.e ? '' : had)).trim();
      const now = { title: set(s.t, old.title), author: set(s.a, old.author), subject: set(s.s, old.subject), keywords: set(s.k, old.keywords) };
      doc.setTitle(now.title, { showInWindowTitleBar: b.w });
      doc.setAuthor(now.author);
      doc.setSubject(now.subject);
      doc.setKeywords(now.keywords ? now.keywords.split(',').map((x) => x.trim()) : []);
      // Readers prefer the XMP copy, which would still show the old values.
      doc.catalog.delete(PDFName.of('Metadata'));
      if (s.l.trim()) { if (!/^[a-z]{2,3}(-[a-z0-9]{2,8})*$/i.test(s.l.trim())) throw new Error('Write the language like en, en-GB or de.'); doc.setLanguage(s.l.trim()); }
      doc.setModificationDate(new Date());
      return { files: [await save(doc, named(files[0], '-info'))], table: { caption: 'Information in the file', head: ['Field', 'Before', 'Now'], rows: (['title', 'author', 'subject', 'keywords'] as const).map((k) => [k[0].toUpperCase() + k.slice(1), old[k] || '–', now[k] || '–']) } };
    },
    about: {
      seo: 'PDF Metadata Editor: Change Title and Author',
      intro: 'Change the title, author, subject, keywords and language stored in a PDF, so that browsers, search engines and screen readers show the right name.',
      notes: ['The title appears in the browser tab and in search results instead of the file name.', 'Fields you leave empty keep their value unless you tick the box.', 'To remove everything including dates and the producer, use the tool that removes PDF metadata.'],
      faq: [['Why does a web page show an odd title for my PDF?', 'It takes the stored title, which often comes from an old template. Set it here.'], PRIVATE, LOCKED],
    },
  },
  'pdf-info': {
    files: { ...one, multiple: true, label: 'PDFs' },
    fields: [],
    run: async ({ files }) => {
      const rows: Cell[][] = [];
      let first: Out['rows'];
      let total = 0;
      for (const f of files) {
        const bytes = new Uint8Array(await f.arrayBuffer());
        const doc = await open(f);
        const k = doc.getPageCount();
        total += k;
        const sizes = new Map<string, number>();
        doc.getPages().forEach((p) => { const q = pageFrame(p); const name = Object.entries(SIZES).find(([, [a, b]]) => Math.abs(Math.min(q.width, q.height) - a) < 3 && Math.abs(Math.max(q.width, q.height) - b) < 3)?.[0]; const t = `${name ? `${name[0].toUpperCase()}${name.slice(1)}, ` : ''}${mm(q.width)} × ${mm(q.height)} mm`; sizes.set(t, (sizes.get(t) ?? 0) + 1); });
        const form = doc.catalog.lookupMaybe(PDFName.of('AcroForm'), PDFDict);
        const fields = form ? doc.getForm().getFields().length : 0;
        first ??= [['Pages', k], ['Page size', [...sizes].map(([t, c]) => (sizes.size > 1 ? `${c} × ${t}` : t)).slice(0, 4).join('; ')], ['PDF version', /%PDF-(\d\.\d)/.exec(String.fromCharCode(...bytes.subarray(0, 1024)))?.[1] ?? 'unknown'], ['Title', doc.getTitle() || '–'], ['Author', doc.getAuthor() || '–'], ['Made with', doc.getCreator() || '–'], ['Written by', doc.getProducer() || '–'], ['Created', doc.getCreationDate()?.toLocaleString() ?? '–'], ['Form fields', fields], ['Size per page', unit(f.size / 1024 / k, 'KB', 1)]];
        rows.push([f.name, k, [...sizes.keys()][0], unit(f.size / 1024, 'KB', 0)]);
      }
      return { rows: files.length > 1 ? [['Pages in all files', total], ...first!] : first, table: files.length > 1 ? { caption: 'All files', head: ['File', 'Pages', 'First size', 'File size'], rows } : undefined };
    },
    about: {
      seo: 'PDF Page Counter and Info Viewer Online',
      intro: 'Count the pages of one or many PDFs at once and see page size, version, title, author, program, date and form fields, without uploading them.',
      notes: ['Drop a whole folder of files to add up their pages, such as for a print quote.', 'Sizes are named when they match A4, Letter and other usual formats.', 'Dates and names are only notes in the file and can be changed by anyone.'],
      faq: [['Can I copy the list to a spreadsheet?', 'Yes, with Copy or CSV above the table.'], PRIVATE, LOCKED],
    },
  },
  'flatten-pdf-form': {
    files: { ...one, label: 'Filled PDF form', sample: async () => [await formSample()] },
    fields: [],
    run: async ({ files }) => {
      const doc = await open(files[0]);
      const fields = doc.catalog.lookupMaybe(PDFName.of('AcroForm'), PDFDict) ? doc.getForm().getFields().length : 0;
      if (!fields) throw new Error('This PDF has no form fields, so there is nothing to flatten.');
      try {
        doc.getForm().flatten();
        doc.catalog.delete(PDFName.of('AcroForm'));
      } catch {
        throw new Error('A field in this form is built in a way that cannot be flattened. Print the form to a PDF instead.');
      }
      return { files: [await save(doc, named(files[0], '-flat'))], rows: [['Fields fixed', fields], count(doc)] };
    },
    about: {
      seo: 'Flatten PDF Form: Make Fields Uneditable',
      intro: 'Flatten a filled PDF form so that entries become a normal part of the page and nobody can change them by clicking, and every reader shows them.',
      notes: ['What you typed stays readable and can be copied.', 'Some print shops and offices refuse forms with open fields. This solves it.', 'Keep the original if you want to change something later.'],
      faq: [['Is the file now safe from changes?', 'Not from someone with a PDF editor. Only a digital signature shows that nothing was changed.'], PRIVATE, LOCKED],
    },
  },
  'pdf-form-data-extractor': {
    files: { ...one, multiple: true, label: 'Filled PDF forms', sample: async () => [await formSample()] },
    fields: [],
    run: async ({ files }) => {
      const all: Record<string, string>[] = [];
      for (const f of files) {
        const doc = await open(f);
        const row: Record<string, string> = Object.create(null);
        if (doc.catalog.lookupMaybe(PDFName.of('AcroForm'), PDFDict)) for (const x of doc.getForm().getFields()) {
          const any = x as unknown as { getText?: () => string | undefined; isChecked?: () => boolean; getSelected?: () => string | string[] | undefined };
          let v: unknown;
          try { v = any.getText ? any.getText() : any.isChecked ? (any.isChecked() ? 'yes' : 'no') : any.getSelected?.(); } catch { v = ''; }
          row[x.getName()] = Array.isArray(v) ? v.join(', ') : String(v ?? '');
        }
        all.push(row);
      }
      const keys = [...new Set(all.flatMap((r) => Object.keys(r)))];
      if (!keys.length) throw new Error('There are no form fields in this PDF. A scanned or flattened form has none.');
      return { text: JSON.stringify(files.length === 1 ? { ...all[0] } : all.map((r, i) => ({ file: files[i].name, ...r })), null, 2), textLabel: 'JSON', file: 'form-data.json', table: { caption: 'Fields', head: ['Field', ...files.map((f) => f.name)], rows: keys.map((k) => [k, ...all.map((r) => r[k] ?? '')]) } };
    },
    about: {
      seo: 'Extract PDF Form Data to JSON, CSV or Table',
      intro: 'Read what was filled into a PDF form: text fields, ticks and choices of one or many forms at once, as a table, CSV or JSON, in your browser.',
      notes: ['Drop many forms of the same kind to get one column for each.', 'Field names are those the author gave, which are not always what is printed beside the field.', 'Handwritten and scanned forms hold no fields.'],
      faq: [['Can I fill a form with it?', 'No, it only reads. Every PDF reader and browser can fill forms.'], PRIVATE, LOCKED],
    },
  },
  'add-image-to-pdf': {
    files: { accept: '.pdf,application/pdf,.png,.jpg,.jpeg,image/png,image/jpeg', multiple: true, min: 2, label: 'One PDF and one PNG or JPEG', sample: async () => [await samplePdf(2), new File([png(Uint8Array.from({ length: 200 * 80 * 3 }, (_, i) => [200, 40, 60][i % 3]), 200, 80, 3)], 'stamp.png', { type: 'image/png' })] },
    fields: [text('p', 'Pages', '', { optional: true, placeholder: 'All, or 1-3, 5, or last' }), pos('w', 'Width (mm)', 50, { max: 2000 }), num('x', 'From the left (mm)', 130, { min: -500, max: 2000 }), num('y', 'From the top (mm)', 250, { min: -500, max: 2000 }), num('o', 'Strength (%)', 100, { min: 1, max: 100 }), num('a', 'Turn (degrees)', 0, { min: -180, max: 180 })],
    run: async ({ files, n, s }) => {
      const pdf = files.find((f) => /\.pdf$/i.test(f.name) || f.type === 'application/pdf');
      const pic = files.find((f) => f !== pdf && !/\.pdf$/i.test(f.name));
      if (!pdf || !pic) throw new Error('Choose one PDF and one picture.');
      const doc = await open(pdf);
      const bytes = new Uint8Array(await pic.arrayBuffer());
      const kind = sniffImage(bytes);
      if (!kind) throw new Error('The picture must be a PNG or JPEG.');
      const img = await (kind === 'png' ? doc.embedPng(bytes) : doc.embedJpg(bytes)).catch(() => { throw new Error('The picture could not be read. It may be damaged.'); });
      const pages = /^\s*last\s*$/i.test(s.p) ? [doc.getPageCount()] : [...new Set(pick(s.p, doc.getPageCount()))];
      const w = mmToPt(n.w);
      const h = (w * img.height) / img.width;
      let off = 0;
      for (const i of pages) {
        const page = doc.getPage(i - 1);
        const f = pageFrame(page);
        const [x, y] = [mmToPt(n.x), f.height - mmToPt(n.y) - h];
        if (x > f.width || x + w < 0 || y > f.height || y + h < 0) off++;
        page.drawImage(img, { ...f.at(x, y), width: w, height: h, opacity: n.o / 100, rotate: degrees(f.rotation + n.a) });
      }
      return { files: [await save(doc, named(pdf, '-stamped'))], rows: [['Pages with the picture', pages.length], ['Picture', `${mm(w)} × ${mm(h)} mm`]], note: off ? 'On some pages the picture lies outside the page. Change its place.' : undefined };
    },
    about: {
      seo: 'Add Image to PDF: Signature, Logo or Stamp',
      intro: 'Place a picture on the pages of a PDF: a scanned signature, a logo or a stamp, with place and width in millimetres, strength and angle.',
      notes: ['For a signature use a PNG with a transparent background, so that the line below shows through.', 'Places are counted from the top left corner. An A4 page is 210 × 297 mm.', '“last” puts the picture on the last page only.'],
      faq: [['Is a pasted signature valid?', 'It often does for simple agreements, but it proves little. Contracts that need a qualified signature need a certified service.'], PRIVATE, LOCKED],
    },
  },
  'split-pdf-pages-in-half': {
    files: { ...one, sample: async () => [await samplePdf(2, 'spread.pdf', [841.89, 595.28])] },
    fields: [select('d', 'Cut', [['v', 'Into left and right'], ['h', 'Into top and bottom']]), num('p', 'At (%)', 50, { min: 5, max: 95 }), select('o', 'Order', [['n', 'Left (top) first'], ['r', 'Right (bottom) first']]), check('f', 'Leave the first page whole (cover)', false)],
    run: async ({ files, n, s, b }) => {
      const src = await open(files[0]);
      const out = await PDFDocument.create();
      const all: number[] = [];
      src.getPages().forEach((_, i) => all.push(...(b.f && i === 0 ? [i] : [i, i])));
      const pages = await out.copyPages(src, all);
      let j = 0;
      src.getPages().forEach((page, i) => {
        if (b.f && i === 0) { out.addPage(pages[j++]); return; }
        const f = pageFrame(page);
        const k = n.p / 100;
        const parts = s.d === 'v' ? [[0, 0, f.width * k, f.height], [f.width * k, 0, f.width, f.height]] : [[0, f.height * (1 - k), f.width, f.height], [0, 0, f.width, f.height * (1 - k)]];
        for (const [x0, y0, x1, y1] of s.o === 'r' ? parts.reverse() : parts) {
          const [a, z] = [f.at(x0, y0), f.at(x1, y1)];
          const box = [Math.min(a.x, z.x), Math.min(a.y, z.y), Math.abs(a.x - z.x), Math.abs(a.y - z.y)] as const;
          const p = out.addPage(pages[j++]);
          p.setMediaBox(...box);
          p.setCropBox(...box);
        }
      });
      return { files: [await save(out, named(files[0], '-halves'))], rows: [count(out), ['Pages before', src.getPageCount()]] };
    },
    about: {
      seo: 'Split PDF Pages in Half: Scanned Book Spreads',
      intro: 'Split each PDF page down the middle into two, for scanned books with two pages on one image, or cut top from bottom, in the right reading order.',
      notes: ['The cut can be moved if the fold is not in the middle.', 'Leave the first page whole when it is a single cover.', 'For books read from right to left, put the right half first.'],
      example: '10 double pages\n20 single pages',
      faq: [['Is anything made less sharp?', 'No. Each half shows a part of the same page.'], PRIVATE, LOCKED],
    },
  },
  'interleave-pdf': {
    files: { ...one, multiple: true, min: 2, label: 'Two PDFs: fronts and backs', sample: async () => [await samplePdf(3, 'fronts.pdf'), await samplePdf(3, 'backs.pdf', SIZES.a5)] },
    fields: [check('r', 'The second file is in reverse order', true), num('k', 'Pages from each in turn', 1, { min: 1, max: 1000, int: true })],
    run: async ({ files, n, b }) => {
      const src = await Promise.all(files.map((f) => open(f)));
      const out = await PDFDocument.create();
      const lists = await Promise.all(src.map(async (d, i) => { const at = d.getPageIndices(); return out.copyPages(d, i === 1 && b.r ? at.reverse() : at); }));
      const most = Math.max(...lists.map((l) => l.length));
      for (let i = 0; i < most; i += n.k) for (const l of lists) for (const p of l.slice(i, i + n.k)) out.addPage(p);
      const counts = lists.map((l) => l.length);
      return { files: [await save(out, 'interleaved.pdf')], rows: [count(out), ['From each file', counts.join(' and ')]], note: new Set(counts).size > 1 ? 'The files have different page counts, so the rest of the longer one is at the end.' : undefined };
    },
    about: {
      seo: 'Interleave PDF: Merge Front and Back Scans',
      intro: 'Merge two PDFs page by page: first page of one, first of the other, and so on, for double-sided papers scanned as fronts and backs.',
      notes: ['Scanners without two-sided scanning give the backs in reverse order when you turn the stack over. The box at the top puts that right.', 'With more than two files, one page is taken from each in turn.', 'The order of the files can be changed with the arrows.'],
      example: 'Fronts 1, 3, 5 and backs 6, 4, 2\n1, 2, 3, 4, 5, 6',
      faq: [['How do I simply join two files?', 'Use the tool that merges PDFs one after the other.'], PRIVATE, LOCKED],
    },
  },
  'pdf-header-footer': {
    files: one,
    fields: [text('hl', 'Top left', '', { optional: true }), text('hc', 'Top middle', '{title}', { optional: true }), text('hr', 'Top right', '', { optional: true }), text('fl', 'Bottom left', '{date}', { optional: true }), text('fc', 'Bottom middle', '', { optional: true }), text('fr', 'Bottom right', '{page} / {pages}', { optional: true }), num('z', 'Size (pt)', 9, { min: 4, max: 40 }), num('m', 'Distance from the edge (mm)', 10, { min: 0, max: 100 }), color('c', 'Colour', '#555555'), check('f', 'Leave out the first page', false)],
    run: async ({ files, n, s, b }) => {
      const doc = await open(files[0]);
      const font = await doc.embedFont(StandardFonts.Helvetica);
      const m = mmToPt(n.m);
      const total = doc.getPageCount();
      const fill = (t: string, i: number) => latin(t.replace(/\{(page|pages|date|file|title)\}/g, (_, k: string) => ({ page: String(i + 1), pages: String(total), date: new Date().toLocaleDateString('en-GB'), file: files[0].name.replace(/\.pdf$/i, ''), title: doc.getTitle() || files[0].name.replace(/\.pdf$/i, '') })[k]!));
      doc.getPages().forEach((page, i) => {
        if (b.f && i === 0) return;
        const f = pageFrame(page);
        for (const [k, side] of [['hl', 0], ['hc', 0.5], ['hr', 1], ['fl', 0], ['fc', 0.5], ['fr', 1]] as [string, number][]) {
          if (!s[k].trim()) continue;
          const t = fill(s[k], i);
          const w = font.widthOfTextAtSize(t, n.z);
          page.drawText(t, { ...f.at(side === 0.5 ? (f.width - w) / 2 : side ? f.width - m - w : m, k[0] === 'h' ? f.height - m - n.z * 0.72 : m), size: n.z, font, color: paint(s.c), rotate: degrees(f.rotation) });
        }
      });
      return { files: [await save(doc, named(files[0], '-header'))], rows: [count(doc)] };
    },
    about: {
      seo: 'Add Header and Footer to PDF with Page Numbers',
      intro: 'Add a header and footer to every page of a PDF: title, file name, date, page number or your own words, left, middle and right, in your browser.',
      notes: ['{page} and {pages} give the number and the count, and {date}, {title} and {file} fill in themselves.', 'The text is drawn over the page, so choose a distance where nothing is printed.', 'Only Western European letters are possible.'],
      faq: [['Can I number from another page?', 'The tool for page numbers can start later and with any number.'], PRIVATE, LOCKED],
    },
  },
  'pdf-overlay': {
    files: { ...one, multiple: true, min: 2, label: 'Two PDFs: content, then letterhead', sample: async () => [await samplePdf(3, 'letter.pdf'), await samplePdf(1, 'letterhead.pdf')] },
    fields: [select('m', 'Place the second file', [['b', 'Behind the first'], ['f', 'In front of it']]), select('r', 'If it has fewer pages', [['l', 'Repeat its last page'], ['c', 'Start it again'], ['n', 'Stop']]), num('o', 'Strength (%)', 100, { min: 1, max: 100 })],
    run: async ({ files, n, s }) => {
      const [a, z] = [await open(files[0]), await open(files[1])];
      const out = await PDFDocument.create();
      const [top, back] = [await embed(out, a), await embed(out, z)];
      top.forEach((e, i) => {
        const page = out.addPage([e.w, e.h]);
        const o = back[i] ?? (s.r === 'l' ? back[back.length - 1] : s.r === 'c' ? back[i % back.length] : undefined);
        const under = () => { if (!o) return; const k = Math.min(e.w / o.w, e.h / o.h); o.at(page, (e.w - o.w * k) / 2, (e.h - o.h * k) / 2, k); if (n.o < 100) page.drawRectangle({ x: 0, y: 0, width: e.w, height: e.h, color: rgb(1, 1, 1), opacity: 1 - n.o / 100 }); };
        if (s.m === 'b') under();
        e.at(page, 0, 0, 1);
        if (s.m === 'f') { if (o) { const k = Math.min(e.w / o.w, e.h / o.h); o.at(page, (e.w - o.w * k) / 2, (e.h - o.h * k) / 2, k); } }
      });
      return { files: [await save(out, named(files[0], '-overlay'))], rows: [count(out)], note: s.m === 'f' && n.o < 100 ? 'The strength works only when the second file lies behind the first.' : 'If the first file has a white background of its own, it hides what lies behind it. Then place the second file in front.' };
    },
    about: {
      seo: 'PDF Overlay: Put a Letterhead Behind Pages',
      intro: 'Lay one PDF over or under another, to put a letterhead, a form or a background behind the pages of a letter, page by page, in your browser.',
      notes: ['The first file is the content and the second the letterhead.', 'If the letterhead has two pages, the first goes on page 1 and the second on all others.', 'Different page sizes are scaled to fit and centred.'],
      faq: [['The letterhead does not show. Why?', 'The content has a white background. Place the second file in front.'], PRIVATE, LOCKED],
    },
  },
  'pdf-poster-maker': {
    files: { ...one, label: 'PDF (the first page is used)' },
    fields: [num('c', 'Sheets across', 2, { min: 1, max: 20, int: true }), select('s', 'Paper', SIZE_OPTIONS), num('o', 'Overlap for gluing (mm)', 10, { min: 0, max: 60 }), num('m', 'Margin the printer needs (mm)', 5, { min: 0, max: 40 }), check('k', 'Marks for cutting', true)],
    run: async ({ files, n, s, b }) => {
      const src = await open(files[0]);
      const out = await PDFDocument.create();
      const e = (await embed(out, src))[0];
      const [o, m] = [mmToPt(n.o), mmToPt(n.m)];
      const plan = ([W, H]: Pt) => { const [w, h] = [W - 2 * m, H - 2 * m]; const full = n.c * w - (n.c - 1) * o; const k = full / e.w; return { W, H, w, h, k, rows: Math.max(1, Math.ceil((e.h * k - o) / (h - o) - 1e-6)) }; };
      const [a, z] = SIZES[s.s];
      const p = [plan([a, z]), plan([z, a])].filter((q) => q.w > o && q.h > o && q.k > 0).sort((x, y) => (x.rows * n.c) / x.k ** 2 - (y.rows * n.c) / y.k ** 2)[0];
      if (!p) throw new Error('Margin and overlap leave no room on the sheet. Make them smaller.');
      if (p.rows * n.c > 400) throw new Error('That would be more than 400 sheets.');
      for (let r = 0; r < p.rows; r++) for (let c = 0; c < n.c; c++) {
        const page = out.addPage([p.W, p.H]);
        e.at(page, m - c * (p.w - o), m + p.h + r * (p.h - o) - e.h * p.k, p.k);
        // White strips keep the picture inside what the printer can reach.
        for (const [x, y, w, h] of [[0, 0, p.W, m], [0, p.H - m, p.W, m], [0, 0, m, p.H], [p.W - m, 0, m, p.H]]) if (m) page.drawRectangle({ x, y, width: w, height: h, color: rgb(1, 1, 1) });
        if (b.k) page.drawRectangle({ x: m, y: m, width: p.w, height: p.h, borderWidth: 0.4, borderColor: rgb(0.6, 0.6, 0.6), borderDashArray: [4, 4] });
      }
      return { files: [await save(out, named(files[0], '-poster'))], rows: [['Sheets', p.rows * n.c], ['Laid out', `${n.c} across, ${p.rows} down`], ['Poster', `${fix(mm(e.w * p.k) / 10, 1)} × ${fix(mm(e.h * p.k) / 10, 1)} cm`], ['Enlarged to', unit(p.k * 100, '%', 0)]] };
    },
    about: {
      seo: 'PDF Poster Maker: Print Large on Many Sheets',
      intro: 'Print a PDF page as a large poster on several A4 or Letter sheets, with overlap for gluing, room for the printer’s margin and marks for cutting.',
      notes: ['Sheets come row by row, from the top left.', 'Text and drawings stay sharp at any size. Photos need enough pixels.', 'Print at 100 per cent, cut one edge of each seam and glue it over the next sheet.'],
      example: 'A4 page, 2 sheets across\n39 × 55.2 cm',
      faq: [['Can I use a photo?', 'Turn it into a PDF with the tool for images, then open that here.'], PRIVATE, LOCKED],
    },
  },
  'extract-images-from-pdf': {
    files: { ...one, sample: async () => { const d = await PDFDocument.load(await (await samplePdf(1)).arrayBuffer()); const i = await d.embedPng(png(Uint8Array.from({ length: 120 * 80 * 3 }, (_, k) => (k * 7) % 256), 120, 80, 3)); d.getPage(0).drawImage(i, { x: 60, y: 60, width: 240, height: 160 }); return [new File([(await d.save()) as BlobPart], 'with-image.pdf', { type: 'application/pdf' })]; } },
    fields: [num('m', 'Leave out pictures smaller than (px)', 32, { min: 0, max: 10000 })],
    run: async ({ files, n }) => {
      const doc = await open(files[0]);
      const out: { name: string; blob: Blob }[] = [];
      let [small, other] = [0, 0];
      const N = (k: string) => PDFName.of(k);
      const masks = new Set<string>();
      const objects = doc.context.enumerateIndirectObjects();
      for (const [, o] of objects) if (o instanceof PDFRawStream) for (const k of ['SMask', 'Mask']) { const r = o.dict.get(N(k)); if (r instanceof PDFRef) masks.add(r.toString()); }
      for (const [ref, o] of objects) {
        if (!(o instanceof PDFRawStream) || o.dict.lookup(N('Subtype')) !== N('Image') || masks.has(ref.toString())) continue;
        const [w, h] = ['Width', 'Height'].map((k) => (o.dict.lookup(N(k)) as PDFNumber | undefined)?.asNumber() ?? 0);
        if (Math.min(w, h) < Math.max(1, n.m)) { small++; continue; }
        const f = o.dict.lookup(N('Filter'));
        const filters = f instanceof PDFArray ? f.asArray().map(String) : f ? [String(f)] : [];
        const name = `image-${out.length + 1}`;
        const last = filters[filters.length - 1];
        if (last === '/DCTDecode' || last === '/JPXDecode') {
          if (filters.length > 1) { other++; continue; }
          out.push({ name: `${name}.${last === '/DCTDecode' ? 'jpg' : 'jp2'}`, blob: new Blob([o.contents as BlobPart], { type: last === '/DCTDecode' ? 'image/jpeg' : 'image/jp2' }) });
          continue;
        }
        try {
          const raw = decodePDFRawStream(o).decode();
          const parms = o.dict.lookup(N('DecodeParms'));
          const deep = (o.dict.lookup(N('BitsPerComponent')) as PDFNumber | undefined)?.asNumber() ?? 1;
          const predicted = parms instanceof PDFDict && Number(parms.lookup(N('Predictor'))?.toString() ?? 1) > 1;
          let c = raw.length / (w * h);
          let data: Uint8Array = raw;
          if (predicted) { c = raw.length / h - 1; c = c / w; data = unfilter(raw, w, h, c); }
          if (deep !== 8 || (c !== 1 && c !== 3)) { other++; continue; }
          let rgb8 = data;
          const cs = o.dict.lookup(N('ColorSpace'));
          if (c === 1 && cs instanceof PDFArray && String(cs.get(0)) === '/Indexed') {
            const t = cs.lookup(3);
            const table = t instanceof PDFRawStream ? decodePDFRawStream(t).decode() : (t as unknown as { asBytes?: () => Uint8Array })?.asBytes?.();
            if (!table || table.length % 3) { other++; continue; }
            rgb8 = new Uint8Array(w * h * 3);
            for (let i = 0; i < w * h; i++) rgb8.set(table.subarray(data[i] * 3, data[i] * 3 + 3), i * 3);
          }
          out.push({ name: `${name}.png`, blob: new Blob([png(rgb8, w, h, rgb8.length === w * h ? 1 : 3)], { type: 'image/png' }) });
        } catch { other++; }
      }
      if (!out.length) throw new Error(small ? 'Only very small pictures were found. Lower the limit to get them.' : other ? 'The pictures in this PDF are stored in a form this tool cannot read.' : 'There are no pictures in this PDF. Drawings made of lines do not count.');
      return { files: out, rows: [['Pictures', out.length], ...((small ? [['Left out as too small', small]] : []) as [string, Cell][]), ...((other ? [['Could not be read', other]] : []) as [string, Cell][])] };
    },
    about: {
      seo: 'Extract Images from PDF in Original Quality',
      intro: 'Save the pictures inside a PDF as files in their original size and quality, all at once as a ZIP, without taking screenshots or uploading anything.',
      notes: ['JPEG pictures are copied out byte by byte. Others are saved as PNG.', 'Pictures used on several pages appear once.', 'Diagrams made of lines and text are not pictures. Fax scans and print colours (CMYK) cannot be read here.'],
      faq: [['A logo has a black background. Why?', 'Its transparency is stored apart from the picture and is not joined to it.'], PRIVATE, LOCKED],
    },
  },
  'printable-paper-generator': {
    fields: [select('k', 'Kind', [['grid', 'Squared'], ['line', 'Lined'], ['dot', 'Dotted'], ['iso', 'Isometric'], ['hex', 'Hexagons'], ['music', 'Music staves'], ['cornell', 'Cornell notes'], ['graph', 'Graph paper, 1 mm']]), select('s', 'Paper', SIZE_OPTIONS), pos('g', 'Spacing (mm)', 5, { min: 2, max: 50, when: (r) => !['music', 'graph'].includes(r.k) }), num('m', 'Margin (mm)', 10, { min: 0, max: 60 }), color('c', 'Colour', '#8fb3c4'), num('n', 'Pages', 1, { min: 1, max: 200, int: true }), check('l', 'Landscape', false)],
    run: async ({ n, s, b }) => {
      const doc = await PDFDocument.create();
      const [a, z] = SIZES[s.s];
      const [W, H] = b.l ? [z, a] : [a, z];
      const m = mmToPt(n.m);
      const [w, h] = [W - 2 * m, H - 2 * m];
      if (w < 30 || h < 30) throw new Error('The margins leave no room. Make them smaller.');
      const c = paint(s.c);
      const g = mmToPt(s.k === 'graph' ? 1 : s.k === 'music' ? 2 : n.g);
      let ops = '';
      const line = (x0: number, y0: number, x1: number, y1: number) => { ops += `${fix(x0, 2)} ${fix(y0, 2)} m ${fix(x1, 2)} ${fix(y1, 2)} l\n`; };
      const width = (t: number) => { ops += `S ${t} w\n`; };
      const [nx, ny] = [Math.floor(w / g + 1e-6), Math.floor(h / g + 1e-6)];
      const [x0, y0] = [m + (w - nx * g) / 2, m + (h - ny * g) / 2];
      if (s.k === 'grid') { for (let i = 0; i <= nx; i++) line(x0 + i * g, y0, x0 + i * g, y0 + ny * g); for (let i = 0; i <= ny; i++) line(x0, y0 + i * g, x0 + nx * g, y0 + i * g); }
      if (s.k === 'graph') for (const [step, t] of [[1, 0.2], [5, 0.5], [10, 0.9]]) { width(t); for (let i = 0; i <= nx; i += step) line(x0 + i * g, y0, x0 + i * g, y0 + ny * g); for (let i = 0; i <= ny; i += step) line(x0, y0 + i * g, x0 + nx * g, y0 + i * g); }
      if (s.k === 'line') for (let y = m; y <= H - m + 0.01; y += g) line(m, H - y, W - m, H - y);
      if (s.k === 'dot') { ops += '1 J 1.2 w\n'; for (let i = 0; i <= nx; i++) for (let j = 0; j <= ny; j++) line(x0 + i * g, y0 + j * g, x0 + i * g, y0 + j * g); }
      if (s.k === 'cornell') { const [cue, sum] = [m + w * 0.28, m + h * 0.2]; for (let y = H - m - mmToPt(20); y >= sum - 0.01; y -= g) line(cue, y, W - m, y); width(1.2); line(cue, sum, cue, H - m - mmToPt(20)); line(m, sum, W - m, sum); line(m, H - m - mmToPt(20), W - m, H - m - mmToPt(20)); }
      if (s.k === 'music') for (let y = H - m; y - 4 * g >= m; y -= 11 * g) for (let i = 0; i < 5; i++) line(m, y - i * g, W - m, y - i * g);
      if (s.k === 'iso') { const u = (g * Math.sqrt(3)) / 2; const cols = Math.floor(w / u); const L = m + (w - cols * u) / 2; const R = L + cols * u; for (let i = 0; i <= cols; i++) line(L + i * u, m, L + i * u, H - m); const t = 1 / Math.sqrt(3); for (const q of [t, -t]) for (let k = Math.floor((-(R - L) * t) / g) - 1; k * g <= h + (R - L) * t + g; k++) { const at = (x: number) => (q > 0 ? m + k * g + (x - L) * q : m + k * g + (x - L) * q); let [xa, xb] = [L, R]; const clip = (y: number) => L + (y - m - k * g) / q; const [lo, hi] = q > 0 ? [clip(m), clip(H - m)] : [clip(H - m), clip(m)]; xa = Math.max(xa, lo); xb = Math.min(xb, hi); if (xb > xa) line(xa, at(xa), xb, at(xb)); } }
      if (s.k === 'hex') { const r = g; const [dx, dy] = [Math.sqrt(3) * r, 1.5 * r]; for (let j = 0; ; j++) { const y = H - m - r - j * dy; if (y - r < m - 0.01) break; for (let i = 0; ; i++) { const x = m + dx / 2 + i * dx + (j % 2 ? dx / 2 : 0); if (x + dx / 2 > W - m + 0.01) break; const v = [90, 150, 210, 270, 330, 30].map((d) => [x + r * Math.cos((d * Math.PI) / 180), y + r * Math.sin((d * Math.PI) / 180)]); ops += `${v.map(([X, Y], q) => `${fix(X, 2)} ${fix(Y, 2)} ${q ? 'l' : 'm'}`).join(' ')} h\n`; } } }
      const { red, green, blue } = c as unknown as { red: number; green: number; blue: number };
      const stream = doc.context.register(doc.context.flateStream(`q 0.5 w ${fix(red, 3)} ${fix(green, 3)} ${fix(blue, 3)} RG\n${ops}S Q`));
      for (let i = 0; i < n.n; i++) doc.addPage([W, H]).node.set(PDFName.of('Contents'), stream);
      return { files: [await save(doc, `${s.k}-paper.pdf`)], rows: [count(doc), ['Paper', `${mm(W)} × ${mm(H)} mm`]], note: 'Print at 100 per cent, not “fit to page”, so that the spacing is right.' };
    },
    about: {
      seo: 'Printable Paper: Graph, Lined, Dotted, Music',
      intro: 'Make printable paper as a PDF: squared, lined, dotted, isometric, hexagons, music staves, Cornell notes and 1 mm graph paper, in any colour.',
      notes: ['Spacing is exact when you print without scaling.', 'Pale grey or blue lines disappear behind your writing.', 'Lined paper is 8 mm in many schools, narrow is 6, and bullet journals use dots at 5 mm.'],
      faq: [['Can I print on both sides?', 'Yes. Make two or more pages and choose two-sided printing.'], ['Which grid suits role-playing maps?', 'Hexagons of 15 mm or squares of 25.4 mm (one inch).'], ['Does the PDF have a watermark?', 'No.']],
    },
  },
  'invoice-generator': {
    fields: [area('from', 'From', 'Anna Example\n12 High Street\nBristol BS1 1AA', { rows: 4 }), area('to', 'Bill to', 'Sample Ltd\n5 Dock Road\nLondon E1 6AN', { rows: 4 }), text('no', 'Invoice number', '2025-001'), { k: 'd', label: 'Date', type: 'date', value: '2025-01-15' }, num('due', 'Payable within (days)', 14, { min: 0, max: 365, int: true }), text('cur', 'Currency', 'GBP'), area('items', 'Items: description; quantity; price', 'Logo design; 1; 450\nWebsite, per hour; 12; 65\nHosting, one year; 1; 96', { rows: 5 }), num('tax', 'Tax (%)', 20, { min: 0, max: 100 }), num('disc', 'Discount (%)', 0, { min: 0, max: 100 }), text('tl', 'Name of the tax', 'VAT', { optional: true }), area('note', 'Note, such as bank details', 'Please pay to: Example Bank, account 12345678.', { rows: 3, optional: true })],
    run: async ({ n, s }) => {
      if (!/^[A-Za-z]{3}$/.test(s.cur.trim())) throw new Error('Write the currency as three letters, such as GBP, EUR or USD.');
      const items = linesOf(s.items).filter((l) => l.trim()).map((l, i) => {
        const p = l.split(';').map((x) => x.trim());
        const [q, price] = [Number(p[1]), Number((p[2] ?? '').replace(/,/g, ''))];
        if (p.length !== 3 || !p[0] || !p[1] || !p[2] || !Number.isFinite(q) || !Number.isFinite(price) || Math.abs(q * price) > 1e11) throw new Error(`Item ${i + 1} must be a description, a quantity and a price, such as Logo design; 1; 450.`);
        return { t: p[0], q, price, sum: Math.round((q * price + Number.EPSILON) * 100) / 100 };
      });
      if (!items.length) throw new Error('Enter at least one item.');
      if (items.length > 500) throw new Error('Enter at most 500 items.');
      const net = items.reduce((a, i) => a + i.sum, 0);
      const r2 = (x: number) => Math.round((x + Math.sign(x) * 1e-9) * 100) / 100;
      const off = r2((net * n.disc) / 100);
      const tax = r2(((net - off) * n.tax) / 100);
      const total = r2(net - off + tax);
      const doc = await PDFDocument.create();
      const [font, bold] = [await doc.embedFont(StandardFonts.Helvetica), await doc.embedFont(StandardFonts.HelveticaBold)];
      const cur = s.cur.trim().toUpperCase();
      const f = (x: number) => `${x < 0 ? '-' : ''}${Math.abs(x).toFixed(2).replace(/\B(?=(\d{3})+(?!\d))/g, ',')}`;
      const day = (iso: string, add = 0) => { const d = new Date(`${iso}T12:00:00Z`); d.setUTCDate(d.getUTCDate() + add); if (Number.isNaN(d.getTime())) throw new Error('Choose a valid date.'); return d.toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' }); };
      const [W, H] = SIZES.a4;
      const grey = rgb(0.4, 0.4, 0.4);
      let page = doc.addPage([W, H]);
      let y = H - 60;
      const put = (t: string, x: number, size = 10, o: { bold?: boolean; right?: boolean; grey?: boolean } = {}) => { const F = o.bold ? bold : font; const v = latin(t); page.drawText(v, { x: o.right ? x - F.widthOfTextAtSize(v, size) : x, y, size, font: F, color: o.grey ? grey : rgb(0, 0, 0) }); };
      const next = (d: number) => { y -= d; if (y < 70) { page = doc.addPage([W, H]); y = H - 60; } };
      put('INVOICE', 56, 24, { bold: true });
      for (const [i, l] of linesOf(s.from).slice(0, 12).entries()) { const F = i ? font : bold; page.drawText(latin(l), { x: W - 56 - F.widthOfTextAtSize(latin(l), 10), y: H - 50 - i * 14, size: 10, font: F }); }
      y = Math.min(H - 120, H - 60 - Math.min(12, linesOf(s.from).length) * 14);
      const top = y;
      put('Bill to', 56, 9, { grey: true });
      for (const l of linesOf(s.to).slice(0, 12)) { next(14); put(l, 56); }
      const low = y;
      y = top;
      for (const [a, b] of [['Invoice number', s.no], ['Date', day(s.d)], ['Due', day(s.d, n.due)]]) { put(a, 340, 10, { grey: true }); put(b, W - 56, 10, { right: true }); y -= 16; }
      y = Math.min(low, y) - 34;
      const head = () => { put('Description', 56, 9, { grey: true }); put('Quantity', 370, 9, { right: true, grey: true }); put('Price', 450, 9, { right: true, grey: true }); put(`Amount (${cur})`, W - 56, 9, { right: true, grey: true }); page.drawLine({ start: { x: 56, y: y - 6 }, end: { x: W - 56, y: y - 6 }, thickness: 0.7, color: grey }); next(22); };
      head();
      for (const i of items) { const lines = wrap(font, 10, 250, latin(i.t)); put(String(i.q), 370, 10, { right: true }); put(f(i.price), 450, 10, { right: true }); put(f(i.sum), W - 56, 10, { right: true }); for (const l of lines) { put(l, 56); next(14); } next(4); }
      page.drawLine({ start: { x: 330, y: y + 6 }, end: { x: W - 56, y: y + 6 }, thickness: 0.7, color: grey });
      const sums: [string, number][] = [['Subtotal', net], ...((off ? [[`Discount ${n.disc}%`, -off]] : []) as [string, number][]), ...((n.tax ? [[`${s.tl.trim() || 'Tax'} ${n.tax}%`, tax]] : []) as [string, number][])];
      next(10);
      for (const [a, v] of sums) { put(a, 340); put(f(v), W - 56, 10, { right: true }); next(16); }
      next(4);
      put('Total', 340, 13, { bold: true });
      put(`${cur} ${f(total)}`, W - 56, 13, { bold: true, right: true });
      next(44);
      if (s.note.trim()) for (const l of wrap(font, 10, W - 112, latin(linesOf(s.note).join('\n')))) { put(l, 56); next(14); }
      doc.setTitle(`Invoice ${latin(s.no)}`);
      return { files: [await save(doc, `invoice-${s.no.replace(/[^\w-]+/g, '-').slice(0, 60)}.pdf`)], rows: [['Total', money(total)], ['Subtotal', money(net)], ...((off ? [['Discount', money(-off)]] : []) as [string, Cell][]), [s.tl.trim() || 'Tax', money(tax)], ['Due', day(s.d, n.due)]] };
    },
    about: {
      seo: 'Invoice Generator: Free PDF without Sign-Up',
      intro: 'Write an invoice and download it as a PDF: sender, customer, items with quantity and price, discount, tax and due date, without an account.',
      notes: ['Each item is a line with semicolons: description; quantity; price.', 'Every line is rounded to two decimals first, and then added up, as most tax offices expect.', 'What must be on an invoice, such as a tax number, depends on the country. Add it to “From” or the note.'],
      example: '450 + 12 × 65 + 96, VAT 20%\nTotal 1,591.20',
      faq: [['Are my customers’ data stored?', 'No. Everything stays in this tab, and the PDF is made there. Keep the file yourself, since nothing is saved here.'], ['Is it an e-invoice?', 'No. Formats such as XRechnung or Peppol are structured data and need other software.'], ['Can I use letters such as ł or ш?', 'No, the built-in fonts hold only Western European letters.']],
    },
  },
  'address-label-maker': {
    fields: [area('t', 'Addresses, apart by an empty line', 'Anna Example\n12 High Street\nBristol BS1 1AA\n\nSample Ltd\n5 Dock Road\nLondon E1 6AN', { rows: 9 }), select('k', 'Sheet', [['a4,3,7,63.5,38.1,7.2,15.1,2.5,0', '21 on A4, 63.5 × 38.1 mm (L7160)'], ['a4,2,7,99.1,38.1,4.65,15.15,2.5,0', '14 on A4, 99.1 × 38.1 mm (L7163)'], ['a4,3,8,70,37,0,0.5,0,0', '24 on A4, 70 × 37 mm'], ['a4,2,4,99.1,67.7,4.65,13.1,2.5,0', '8 on A4, 99.1 × 67.7 mm (L7165)'], ['letter,3,10,66.7,25.4,4.8,12.7,3.1,0', '30 on Letter, 2⅝ × 1 in (5160)'], ['letter,2,5,101.6,50.8,4,12.7,4.8,0', '10 on Letter, 4 × 2 in (5163)']]), num('s', 'First free label', 1, { min: 1, max: 30, int: true, hint: 'For a sheet you have already used.' }), num('c', 'Copies of each', 1, { min: 1, max: 1000, int: true }), num('z', 'Largest size (pt)', 11, { min: 5, max: 40 }), check('b', 'Show borders for a test print', false)],
    run: async ({ n, s, b }) => {
      const list = linesOf(s.t).join('\n').split(/\n\s*\n/).map((x) => x.split('\n').map((l) => l.trim()).filter(Boolean)).filter((x) => x.length);
      if (!list.length) throw new Error('Enter at least one address.');
      const [size, ...v] = s.k.split(',');
      const [cols, rows, lw, lh, left, top, gx, gy] = v.map(Number);
      const per = cols * rows;
      if (n.s > per) throw new Error(`This sheet has only ${per} labels.`);
      const all = list.flatMap((x) => Array.from({ length: n.c }, () => x));
      if (all.length > 20000) throw new Error('That would be more than 20,000 labels. Make fewer copies.');
      const doc = await PDFDocument.create();
      const font = await doc.embedFont(StandardFonts.Helvetica);
      const [W, H] = SIZES[size];
      const pad = mmToPt(4);
      const [w, h] = [mmToPt(lw), mmToPt(lh)];
      const fitted = new Map<string[], number>();
      for (const x of list) { const widest = Math.max(...x.map((l) => font.widthOfTextAtSize(latin(l), 1))); fitted.set(x, Math.min(n.z, (w - 2 * pad) / widest, (h - pad) / (x.length * 1.2))); }
      let page: PDFPage | undefined;
      all.forEach((x, i) => {
        const at = (i + n.s - 1) % per;
        if (!page || at === 0) page = doc.addPage([W, H]);
        const [px, py] = [mmToPt(left + (at % cols) * (lw + gx)), H - mmToPt(top + Math.floor(at / cols) * (lh + gy))];
        if (b.b) page.drawRectangle({ x: px, y: py - h, width: w, height: h, borderWidth: 0.4, borderColor: rgb(0.7, 0.7, 0.7) });
        const z = fitted.get(x)!;
        const y = py - (h - x.length * z * 1.2) / 2 - z * 0.95;
        x.forEach((l, j) => page!.drawText(latin(l), { x: px + pad, y: y - j * z * 1.2, size: z, font }));
      });
      return { files: [await save(doc, 'labels.pdf')], rows: [['Labels', all.length], ['Sheets', doc.getPageCount()], ['Addresses', list.length]], note: 'Print at 100 per cent, not “fit to page”. Test on plain paper first and hold it against a label sheet.' };
    },
    about: {
      seo: 'Address Label Maker: Print Avery Sheets as PDF',
      intro: 'Make a PDF of address labels for common A4 and Letter label sheets: paste addresses, start at any free label, print copies, all in your browser.',
      notes: ['An empty line separates one address from the next.', 'Long lines are made smaller so that they fit.', 'Sheets of other brands with the same measures work as well.'],
      faq: [['The text is off by a few millimetres. Why?', 'The printer scales the page. Choose 100 per cent or “actual size”.'], ['Can I print return labels?', 'Yes. Enter your address once and set the copies to a full sheet.'], ['Are the addresses uploaded?', 'No. They stay in this tab.']],
    },
  },
};

/** Undoes PNG row filters, which PDF writers use before compressing. */
function unfilter(raw: Uint8Array, w: number, h: number, c: number): Uint8Array {
  const row = Math.round(w * c);
  const out = new Uint8Array(row * h);
  const bpp = Math.max(1, Math.round(c));
  for (let y = 0; y < h; y++) {
    const type = raw[y * (row + 1)];
    for (let x = 0; x < row; x++) {
      const v = raw[y * (row + 1) + 1 + x];
      const a = x >= bpp ? out[y * row + x - bpp] : 0;
      const b = y ? out[(y - 1) * row + x] : 0;
      const d = y && x >= bpp ? out[(y - 1) * row + x - bpp] : 0;
      const p = a + b - d;
      const [pa, pb, pd] = [Math.abs(p - a), Math.abs(p - b), Math.abs(p - d)];
      out[y * row + x] = v + (type === 1 ? a : type === 2 ? b : type === 3 ? (a + b) >> 1 : type === 4 ? (pa <= pb && pa <= pd ? a : pb <= pd ? b : d) : 0);
    }
  }
  return out;
}

async function formSample(): Promise<File> {
  const doc = await PDFDocument.load(await (await samplePdf(1)).arrayBuffer());
  const page = doc.getPage(0);
  const form = doc.getForm();
  const name = form.createTextField('name');
  name.setText('Anna Example');
  name.addToPage(page, { x: 56, y: 300, width: 220, height: 24 });
  const news = form.createCheckBox('newsletter');
  news.addToPage(page, { x: 56, y: 260, width: 18, height: 18 });
  news.check();
  const country = form.createDropdown('country');
  country.addOptions(['France', 'India', 'Norway']);
  country.select('India');
  country.addToPage(page, { x: 56, y: 220, width: 160, height: 22 });
  return new File([(await doc.save()) as BlobPart], 'form.pdf', { type: 'application/pdf' });
}

export default specs;
