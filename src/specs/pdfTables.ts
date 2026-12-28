import { PDFDocument, rgb, type PDFPage } from 'pdf-lib';
import { parseDelimited } from '../utils/csvTable';
import { PAGE_SIZES, finish, pen, type Pen } from '../utils/pdf';
import { XLSX, colName, readXlsx, xlsxParts, zipped } from './documents';
import { check, num, select, type Specs } from './engine';
import { HERE, bytesOf, decode, file, writeCsv } from './files';
import { han, openPdf, pdfjs } from './pdfConvert';
import { PRIVATE, wrap } from './pdfFiles';

type Sheet = { name: string; rows: string[][] };
const stem = (n: string) => n.replace(/(?!^)\.[^.]*$/, '');
const sum = (list: number[]) => list.reduce((a, b) => a + b, 0);
const widest = (rows: string[][]) => rows.reduce((a, r) => Math.max(a, r.length), 0);
const even = (rows: string[][]) => { const w = widest(rows); return rows.map((r) => (r.length < w ? [...r, ...Array<string>(w - r.length).fill('')] : r)); };
const some = (names: string[]) => names.slice(0, 5).join(', ') + (names.length > 5 ? ' and others' : '');
/** For a long loop: lets the page answer about every 50 ms. */
const pace = () => {
  let t = performance.now();
  return async () => {
    if (performance.now() - t < 50) return;
    await ((globalThis as { scheduler?: { yield?: () => Promise<void> } }).scheduler?.yield?.() ?? new Promise((r) => setTimeout(r)));
    t = performance.now();
  };
};

/* ---- A spreadsheet drawn as tables ---- */
async function readSheets(f: File): Promise<Sheet[]> {
  const b = await bytesOf(f);
  const is = (...sign: number[]) => sign.every((c, i) => b[i] === c);
  if (is(0x50, 0x4b) || is(0xd0, 0xcf)) return readXlsx(f);
  // A CSV is text: no control bytes, unless a byte order mark says that it is UTF-16.
  if (is(0x25, 0x50, 0x44, 0x46) || (!is(0xff, 0xfe) && !is(0xfe, 0xff) && b.subarray(0, 4096).some((c) => c < 9 || (c > 13 && c < 32 && c !== 27)))) throw new Error('This is not a spreadsheet. Choose an Excel file (.xlsx) or a CSV file.');
  return [{ name: stem(f.name), rows: even(parseDelimited(decode(b).text).rows) }];
}

const [MARGIN, FLOOR, PAD] = [36, 6, 0.45];
const [LINE, SHADE] = [rgb(0.6, 0.6, 0.6), rgb(0.93, 0.93, 0.93)];
const FIGURE = /^[-+]?\d[\d.,]*%?$/;
const TOO_LONG = 'That would be more than 2,000 pages. Use a smaller spreadsheet.';
// One kind of space, and nothing a font cannot draw.
const tidy = (s: string) => s.replace(/\r\n?/g, '\n').replace(/[^\S\n]/g, ' ').replace(/[^\P{Cc}\n]/gu, '').trimEnd();

interface Look { paper: [number, number]; turn: string; size: number; grid: boolean; head: boolean; title: boolean }
/** Each sheet from a new page. `small` and `cut` name the sheets set in smaller letters and those whose columns did not fit side by side. */
async function tablesToPdf(sheets: Sheet[], o: Look): Promise<{ doc: PDFDocument; small: string[]; cut: string[] }> {
  const doc = await PDFDocument.create();
  const [plain, bold] = [await pen(doc), await pen(doc, 'HelveticaBold')];
  const [short, long] = o.paper;
  const [small, cut]: string[][] = [[], []];
  const rest = pace();
  for (const sheet of sheets) {
    const rows = sheet.rows.map((r) => r.map(tidy));
    const n = widest(rows);
    if (!n) continue;
    // At the smallest letters a page holds some 70 rows, so more than this can never fit.
    if (rows.length > 150000) throw new Error(TOO_LONG);
    // In ems: the width each column would like, and its longest word, below which it is not squeezed.
    const [want, word, kind] = [Array<number>(n).fill(0), Array<number>(n).fill(0), Array<number>(n).fill(0)];
    for (const [r, row] of rows.entries()) {
      const f = o.head && !r ? bold : plain;
      row.forEach((c, i) => {
        // A column of figures and nothing else (1) is set to the right, its heading too.
        if (c && f === plain) kind[i] = Math.max(kind[i], FIGURE.test(c) ? 1 : 2);
        for (const line of c ? c.split('\n') : []) {
          const w = f.widthOfTextAtSize(line, 1);
          want[i] = Math.max(want[i], w);
          word[i] = Math.max(word[i], line.includes(' ') ? Math.max(...line.split(' ').map((x) => f.widthOfTextAtSize(x, 1))) : w);
        }
      });
      await rest();
    }
    const nat = want.map((w) => Math.min(w, 40) + 2 * PAD);
    const min = word.map((w, i) => Math.min(nat[i], Math.min(Math.max(w, 2), 8) + 2 * PAD));
    const land = o.turn === 'l' || (o.turn === 'auto' && sum(nat) * o.size > short - 2 * MARGIN);
    const [PW, PH] = land ? [long, short] : [short, long];
    const room = PW - 2 * MARGIN;
    // Too wide even with every column at its least: smaller letters, down to the floor, then the columns in groups that fit.
    const z = Math.min(o.size, Math.max(Math.min(FLOOR, o.size), Math.floor((room / sum(min)) * 2) / 2));
    if (z < o.size) small.push(`${sheet.name} (${z} pt)`);
    const bands: number[][] = [[]];
    let used = 0;
    min.forEach((w, i) => {
      const last = bands[bands.length - 1];
      if (last.length && (used + w) * z > room + 0.01) { bands.push([i]); used = w; } else { last.push(i); used += w; }
    });
    if (bands.length > 1) cut.push(sheet.name);

    for (const band of bands) {
      const wish = sum(band.map((i) => nat[i] - min[i]));
      const k = wish > 0 ? Math.min(1, (room / z - sum(band.map((i) => min[i]))) / wish) : 0;
      const ws = band.map((i) => (min[i] + k * (nat[i] - min[i])) * z);
      const xs = ws.map((_, i) => MARGIN + sum(ws.slice(0, i)));
      const W = sum(ws);
      const [padX, padY, lh] = [z * PAD, z * 0.3, z * 1.3];
      const lay = (row: string[], f: Pen) => band.map((c, i) => wrap(f, z, ws[i] - 2 * padX + 0.01, row[c] ?? ''));
      const tall = (cells: string[][]) => cells.reduce((a, c) => Math.max(a, c.length), 1) * lh + 2 * padY;
      const label = `${o.title ? sheet.name : ''}${bands.length > 1 ? ` (${colName(band[0])}–${colName(band[band.length - 1])})` : ''}`.trim();
      const head = o.head ? lay(rows[0], bold) : null;
      // ponytail: a first row taller than a third of the page is drawn once, not on every page.
      const again = head && tall(head) <= (PH - 2 * MARGIN) / 3 ? head : null;
      const fresh = PH - 2 * MARGIN - (again ? tall(again) : 0);
      let page!: PDFPage;
      let [y, top] = [0, 0];
      const rule = (x0: number, y0: number, x1: number, y1: number) => page.drawLine({ start: { x: x0, y: y0 }, end: { x: x1, y: y1 }, thickness: 0.5, color: LINE });
      const close = () => { if (o.grid) { for (const x of [...xs, MARGIN + W]) rule(x, top, x, y); rule(MARGIN, top, MARGIN + W, top); } };
      const put = (cells: string[][], f: Pen) => {
        const lines = cells.reduce((a, c) => Math.max(a, c.length), 1);
        for (let done = 0; done < lines;) {
          const fits = Math.floor((y - MARGIN - 2 * padY) / lh);
          // A row stays whole where a page can hold it. A taller one runs on over the page break.
          if (fits < 1 || (lines - done > fits && tall(cells) <= fresh)) { close(); open(false); continue; }
          const take = Math.min(lines - done, fits);
          const h = take * lh + 2 * padY;
          if (f === bold) page.drawRectangle({ x: MARGIN, y: y - h, width: W, height: h, color: SHADE });
          cells.forEach((c, i) => c.slice(done, done + take).forEach((line, j) => {
            if (line.trim()) f.draw(page, line, { x: kind[band[i]] === 1 ? xs[i] + ws[i] - padX - f.widthOfTextAtSize(line, z) : xs[i] + padX, y: y - padY - j * lh - z * 0.95, size: z });
          }));
          y -= h;
          done += take;
          if (o.grid) rule(MARGIN, y, MARGIN + W, y);
        }
      };
      const open = (first: boolean) => {
        if (doc.getPageCount() >= 2000) throw new Error(TOO_LONG);
        page = doc.addPage([PW, PH]);
        y = PH - MARGIN;
        if (first && label) { for (const line of wrap(bold, z * 1.4, room, label)) { bold.draw(page, line, { x: MARGIN, y: y - z * 1.4, size: z * 1.4 }); y -= z * 1.8; } y -= z * 0.4; }
        top = y;
        if (again) put(again, bold);
      };
      open(true);
      for (let r = again ? 1 : 0; r < rows.length; r++) {
        const f = o.head && !r ? bold : plain;
        put(lay(rows[r], f), f);
        await rest();
      }
      close();
    }
  }
  return { doc, small, cut };
}
const asPdf = async (doc: PDFDocument, name: string) => new File([(await finish(doc)) as BlobPart], name, { type: 'application/pdf' });

/* ---- The text of a PDF page as rows and columns ---- */
type Bit = { t: string; x: number; x1: number; y: number; size: number };

/**
 * Rows by the line the text stands on, columns by the white gaps that run down the page.
 * ponytail: every page on its own, and left-to-right text only. A cell that wraps comes out as several rows, and text across columns lands in the column where it starts; reading the drawn lines of a table would be the next step.
 */
function grid(bits: Bit[]): string[][] {
  bits.sort((p, q) => p.y - q.y);
  const lines: Bit[][] = [];
  for (const b of bits) {
    const l = lines[lines.length - 1];
    if (l && b.y - l[0].y < 0.45 * Math.max(b.size, l[0].size)) l.push(b); else lines.push([b]);
  }
  // Pieces that touch are one cell: a bold word, a figure after its currency sign.
  const rows = lines.map((l) => l.sort((p, q) => p.x - q.x).reduce<Bit[]>((out, b) => {
    const a = out[out.length - 1];
    const gap = a ? b.x - a.x1 : 0;
    if (a && gap < 0.3 * Math.max(a.size, b.size)) { a.t += (gap > 0.1 * b.size ? ' ' : '') + b.t; a.x1 = Math.max(a.x1, b.x1); } else out.push({ ...b });
    return out;
  }, []));
  const many = rows.filter((r) => r.length > 1);
  if (!many.length) return rows.map((r) => [r[0].t]);
  // How many rows have text over each half point of the width.
  const all = many.flat();
  const lo = Math.floor(all.reduce((a, p) => Math.min(a, p.x), Infinity));
  const n = Math.ceil((all.reduce((a, p) => Math.max(a, p.x1), 0) - lo) * 2) + 1;
  const span = (p: Bit) => { const from = Math.min(n - 1, Math.max(0, Math.floor((p.x - lo) * 2))); return [from, Math.min(n, Math.max(from + 1, Math.ceil((p.x1 - lo) * 2)))]; };
  const count = (list: Bit[][]) => { const c = new Uint32Array(n); for (const p of list.flat()) { const [from, to] = span(p); for (let i = from; i < to; i++) c[i]++; } return c; };
  // A piece that reaches from one column into the next, where nearly every other row keeps the two apart, is a heading or a note across the table and says nothing about the columns.
  // ponytail: one row in five may do that; a table with more merged cells than that loses the border between those columns.
  const first = count(many);
  const few = Math.floor(many.length / 5);
  const across = (p: Bit) => { const [from, to] = span(p); let [runs, was] = [0, false]; for (let i = from; i < to; i++) { const full = first[i] > few; if (full && !was) runs++; was = full; } return runs > 1; };
  const regular = many.filter((r) => !r.some(across));
  const cover = regular.length ? count(regular) : first;
  const sizes = all.map((p) => p.size).sort((a, b) => a - b);
  const least = 0.3 * sizes[sizes.length >> 1] * 2;
  const cuts: number[] = [];
  for (let i = 0, from = -1, seen = false; i < n; i++) {
    if (!cover[i]) { if (from < 0) from = i; continue; }
    if (seen && from >= 0 && i - from >= least) cuts.push(lo + (from + i) / 4);
    [from, seen] = [-1, true];
  }
  return rows.map((r) => {
    const out = Array<string>(cuts.length + 1).fill('');
    for (const p of r) { const k = cuts.filter((c) => c <= p.x).length; out[k] = out[k] ? `${out[k]} ${p.t}` : p.t; }
    return out;
  });
}

async function readTables(f: File): Promise<string[][][]> {
  const [m, doc] = [await pdfjs(), await openPdf(f)];
  try {
    if (doc.numPages > 3000) throw new Error('This PDF has more than 3,000 pages. Split it first.');
    const pages: string[][][] = [];
    for (let p = 1; p <= doc.numPages; p++) {
      const page = await doc.getPage(p);
      // As the page is shown: turned pages upright, and y counted from the top.
      const view = page.getViewport({ scale: 1 }).transform;
      const bits: Bit[] = [];
      for (const it of (await page.getTextContent()).items) {
        if (!('str' in it) || !it.str.trim()) continue;
        const [a, b, c, d, x, y] = m.Util.transform(view, it.transform) as number[];
        const size = Math.hypot(c, d) || it.height || 1;
        // Text on its side keeps its place and has no width.
        const along = Math.abs(a) / (Math.hypot(a, b) || 1);
        // The width counts the spaces at either end, which are no part of the cell.
        const [before, after] = [it.str.length - it.str.trimStart().length, it.str.length - it.str.trimEnd().length];
        bits.push({ t: han(it.str.trim().replace(/\s+/g, ' ')), x: x + before * 0.25 * size * along, x1: x + Math.max(0, it.width - after * 0.25 * size) * along, y, size });
      }
      pages.push(grid(bits));
      page.cleanup();
    }
    if (pages.every((rows) => !rows.length)) throw new Error('This PDF holds no text. If it is a scan, its pages are pictures, and this tool does not read pictures of text.');
    return pages;
  } finally {
    await doc.loadingTask.destroy();
  }
}

/** 1,234.56 or 1.234,56 as 1234.56, so that it is stored as a number. Anything else stays as it is. */
function figure(v: string, mark: string): string {
  const s = v.replace(/^\u2212/, '-');
  if (mark === '.') return /^-?\d{1,3}(,\d{3})+(\.\d+)?$/.test(s) ? s.replace(/,/g, '') : /^-?\d+(\.\d+)?$/.test(s) ? s : v;
  return /^-?(\d{1,3}(\.\d{3})+|\d+)(,\d+)?$/.test(s) ? s.replace(/\./g, '').replace(',', '.') : v;
}

/* ---- Samples ---- */
const BOOK: Sheet[] = [
  { name: 'Orders', rows: [['Item', 'Quantity', 'Price', 'Note'], ['Desk lamp', '2', '24.75', 'Ships in a week'], ['Oak shelf', '1', '129', 'Needs two people to carry, so book a delivery slot'], ['Wall paint', '6', '11.95', '']] },
  { name: 'Shops', rows: [['City', 'Opened'], ['Leeds', '2019'], ['Bristol', '2022']] },
];
const PRICES: Sheet = { name: 'Price list', rows: [['Item', 'Code', 'In stock', 'Price'], ['Desk lamp', 'L-204', '12', '24.50'], ['Oak shelf, 80 cm', 'S-118', '3', '129.00'], ['Wall paint, white', '', '40', '31.90'], ['Door mat', 'M-007', '0', '9.95'], ['Garden bench', 'B-310', '2', '1,149.00']] };
const PAPER: [string, string][] = [['a4', 'A4'], ['letter', 'US Letter']];

const specs: Specs = {
  'excel-to-pdf': {
    files: { accept: `.xlsx,.xlsm,.csv,.tsv,text/csv,${XLSX}`, label: 'Excel or CSV file', maxMB: 100, sample: async () => [await zipped(xlsxParts(BOOK, true, true), 'orders.xlsx', XLSX)] },
    fields: [
      select('s', 'Paper', PAPER),
      select('o', 'Orientation', [['auto', 'Chosen by the width of the table'], ['p', 'Portrait'], ['l', 'Landscape']]),
      num('z', 'Font size (pt)', 10, { min: FLOOR, max: 16 }),
      check('g', 'Grid lines', true),
      check('h', 'First row bold and repeated on every page', true),
      check('t', 'Name of the sheet above its table', true),
    ],
    run: async ({ files: [f], n, s, b }) => {
      const sheets = await readSheets(f);
      const full = sheets.filter((x) => widest(x.rows));
      if (!full.length) throw new Error('This spreadsheet holds no rows.');
      const { doc, small, cut } = await tablesToPdf(full, { paper: PAGE_SIZES[s.s as 'a4'], turn: s.o, size: n.z, grid: b.g, head: b.h, title: b.t });
      const notes = [small.length ? `Set in smaller letters so that every column fits across the page: ${some(small)}.` : '', cut.length ? `Too wide for one page even at ${FLOOR} pt, so the columns go on in further tables, each marked with the letters of its columns: ${some(cut)}.` : ''].filter(Boolean);
      return {
        files: [{ name: `${stem(f.name)}.pdf`, blob: await asPdf(doc, `${stem(f.name)}.pdf`) }],
        rows: [['Pages', doc.getPageCount()], ...sheets.slice(0, 50).map((x): [string, string] => [x.name, widest(x.rows) ? `${x.rows.length} rows, ${widest(x.rows)} columns` : 'Empty, so left out'])],
        note: notes.join(' ') || 'Values are shown as the file stores them. Colours, merged cells and charts are not carried over.',
      };
    },
    about: {
      seo: 'Excel to PDF Converter: XLSX and CSV, No Upload',
      intro: 'Turn an Excel workbook or a CSV file into a PDF in your browser, with one table for each sheet and the first row repeated at the top of every page.',
      notes: [
        'Each column is as wide as its content needs. Long cells wrap, and rows run on over as many pages as it takes.',
        `A table too wide for the page is set in smaller letters, down to ${FLOOR} pt. If it is still too wide, its columns go on in a further table, and a note under the result says so.`,
        'Values are shown as the file stores them: numbers in full, dates as 2025-01-31, and formulas as their last result, which is not worked out again.',
        'Colours, merged cells, pictures and charts are not carried over. Text outside Western European alphabets is placed as pictures, so it cannot be selected.',
      ],
      faq: [['Why does a number look different from Excel?', 'Excel shows numbers rounded or formatted, such as 1,234.50 or 25%. The file stores 1234.5 and 0.25, and that is what the PDF shows.'], ['Does it open old .xls files?', 'No. Save them as .xlsx in Excel or LibreOffice first.'], HERE],
    },
  },
  'pdf-to-excel': {
    files: { accept: '.pdf,application/pdf', label: 'PDF', maxMB: 200, sample: async () => [await asPdf((await tablesToPdf([PRICES], { paper: PAGE_SIZES.a4, turn: 'p', size: 11, grid: true, head: true, title: true })).doc, 'price-list.pdf')] },
    fields: [
      select('f', 'Format', [['xlsx', 'Excel (.xlsx)'], ['csv', 'CSV']]),
      select('m', 'Sheets', [['page', 'One for each page'], ['one', 'All pages in one sheet']]),
      select('n', 'Numbers', [['.', 'Written like 1,234.56'], [',', 'Written like 1.234,56'], ['t', 'Kept as text']], '.', { when: (r) => r.f === 'xlsx' }),
    ],
    run: async ({ files: [f], s }) => {
      const pages = await readTables(f);
      const blank = pages.filter((rows) => !rows.length).length;
      const sheets: Sheet[] = s.m === 'one' ? [{ name: 'All pages', rows: even(pages.flat()) }] : pages.flatMap((rows, i) => (rows.length ? [{ name: `Page ${i + 1}`, rows }] : []));
      if (sheets.some((x) => x.rows.length > 1048576)) throw new Error('Excel can hold at most 1,048,576 rows. Choose one sheet for each page.');
      const mark = s.f === 'csv' ? 't' : s.n;
      const out = s.f === 'csv'
        ? sheets.map((x) => file(`${stem(f.name)}${s.m === 'one' ? '' : `-${x.name.replace(/[^\p{L}\p{N}]+/gu, '-')}`}.csv`, writeCsv(x.rows), 'text/csv'))
        : [{ name: `${stem(f.name)}.xlsx`, blob: await zipped(xlsxParts(mark === 't' ? sheets : sheets.map((x) => ({ name: x.name, rows: x.rows.map((r) => r.map((c) => figure(c, mark))) })), mark !== 't', false), `${stem(f.name)}.xlsx`, XLSX) }];
      const show = sheets[0];
      return {
        files: out,
        rows: sheets.slice(0, 50).map((x) => [x.name, `${x.rows.length} rows, ${x.rows[0].length} columns`]),
        table: { caption: `Start of ${show.name}`, head: show.rows[0].map((_, i) => colName(i)), rows: show.rows.slice(0, 30) },
        note: blank ? `${blank} of ${pages.length} pages hold no text, only pictures, and are left out.` : 'The table is read by where the text stands, not by drawn lines. Check the columns before you rely on them.',
      };
    },
    about: {
      seo: 'PDF to Excel Converter: Tables to XLSX, No Upload',
      intro: 'Turn the tables of a PDF into an Excel or CSV file in your browser: rows and columns are found by where the text stands, and figures become numbers.',
      notes: [
        'It suits statements, price lists and reports whose text stands in columns. Each page becomes a sheet, or all pages go into one.',
        'Rows are found by the line the text stands on, and columns by the white gaps that run down the page, not by drawn lines.',
        'A cell that wraps over several lines comes out as several rows, and text that runs across columns lands in the column where it starts.',
        'Figures such as 1,234.56 become numbers. Codes with leading zeros, dates and figures with a currency sign stay text.',
      ],
      faq: [['Does it read scanned PDFs?', 'No. A scan is a picture of each page and holds no text. This tool does not read pictures of text.'], ['Why are two columns joined into one?', 'Columns are told apart by the white gap between them. Where the text of several rows reaches into that gap, the two come out as one. Split them in the spreadsheet afterwards.'], PRIVATE],
    },
  },
};

export default specs;
