import { PDFDocument, rgb } from 'pdf-lib';
import type { PDFDocumentProxy } from 'pdfjs-dist';
import { finish, mmToPt, pagesOrAll, pen, type Pen } from '../utils/pdf';
import { all, attr, unzip, xml, zipped } from './documents';
import { check, escapeXml, num, select, text, type Specs } from './engine';
import { HERE, bytesOf } from './files';
import { PRIVATE } from './pdfFiles';

/* ---- pdf.js, loaded when a tool first runs. Its worker is the packaged file; nothing is fetched from elsewhere. ---- */
let lib: Promise<typeof import('pdfjs-dist')> | undefined;
export const pdfjs = () => (lib ??= import('pdfjs-dist').then((m) => { m.GlobalWorkerOptions.workerSrc = new URL('pdfjs-dist/build/pdf.worker.min.mjs', import.meta.url).href; return m; }));

export async function openPdf(f: File): Promise<PDFDocumentProxy> {
  const m = await pdfjs();
  try {
    // ponytail: no CMap, standard-font or wasm folders are given, so nothing is fetched. Serve them from the package if old CJK files without their own tables matter.
    return await m.getDocument({ data: await bytesOf(f), useWorkerFetch: false, fontExtraProperties: true }).promise;
  } catch (e) {
    throw new Error((e as Error).name === 'PasswordException' ? 'This PDF is protected by a password. Open it in a PDF reader with the password and save a copy without one.' : `“${f.name.slice(0, 60)}” is not a PDF, or it is damaged.`);
  }
}

const stem = (n: string) => n.replace(/(?!^)\.[^.]*$/, '');
const countWords = (s: string) => (s.match(/[\p{L}\p{N}]+(?:['’-][\p{L}\p{N}]+)*/gu) ?? []).length;
const RTL = /[\u0590-\u08FF\uFB1D-\uFDFF\uFE70-\uFEFF]/;
// Scripts written without spaces between words.
const CJK = /[\u3000-\u30FF\u3400-\u9FFF\uF900-\uFAFF\uFF00-\uFFEF]/;
const BULLET = /^([•▪◦‣·*–-]|\(?\d{1,3}[.)])\s/;

type Run = { t: string; b: boolean; i: boolean };
type Item = Run & { x: number; w: number; size: number; rtl: boolean; gap: boolean };
type Line = { items: Item[]; runs: Run[]; x: number; y: number; size: number; n: number };
// Some PDF writers store Chinese characters as their look-alike radicals.
export const han = (s: string) => s.replace(/[\u2E80-\u2EF3\u2F00-\u2FD5]/g, (c) => c.normalize('NFKC'));
type Para = { runs: Run[]; lines: string[]; size: number; page: number; head: number };
const put = (runs: Run[], t: string, b: boolean, i: boolean) => { const l = runs[runs.length - 1]; if (l && l.b === b && l.i === i) l.t += t; else runs.push({ t, b, i }); };
const flat = (runs: Run[]) => runs.map((r) => r.t).join('');

/**
 * The lines of every page, in the order the PDF stores its text.
 * ponytail: that order is the reading order in almost every file, columns included; sort by position if files with shuffled text turn up. Text turned on its side comes out letter by letter.
 */
async function readPdf(f: File, styled: boolean): Promise<{ pages: Line[][]; first: [number, number] }> {
  const doc = await openPdf(f);
  try {
    if (doc.numPages > 3000) throw new Error('This PDF has more than 3,000 pages. Split it first.');
    const pages: Line[][] = [];
    let first: [number, number] = [595.28, 841.89];
    for (let p = 1; p <= doc.numPages; p++) {
      const page = await doc.getPage(p);
      if (p === 1) { const v = page.getViewport({ scale: 1 }); first = [v.width, v.height]; }
      const content = await page.getTextContent();
      // The real font names, which say bold and italic, arrive with the drawing commands.
      if (styled) await page.getOperatorList().catch(() => null);
      const styles = new Map<string, [boolean, boolean]>();
      const style = (id: string) => {
        let s = styles.get(id);
        if (!s) {
          let o: { name?: string; bold?: boolean; black?: boolean; italic?: boolean } = {};
          try { if (styled && page.commonObjs.has(id)) o = page.commonObjs.get(id) ?? {}; } catch { /* not loaded: plain */ }
          const name = String(o.name ?? '');
          styles.set(id, (s = [Boolean(o.bold || o.black) || /bold|black|heavy|semibold|demi/i.test(name), Boolean(o.italic) || /italic|oblique/i.test(name)]));
        }
        return s;
      };
      const lines: Line[] = [];
      let cur: Line | undefined;
      for (const it of content.items) {
        if (!('str' in it)) continue;
        const last = cur?.items[cur.items.length - 1];
        if (!it.str.trim()) { if (last && (it.str || it.hasEOL)) last.gap = true; continue; }
        const [, , c, d, x, y] = it.transform as number[];
        const size = Math.round((Math.hypot(c, d) || it.height || 1) * 2) / 2;
        const [b, i] = style(it.fontName);
        const item: Item = { t: han(it.str), b, i, x, w: it.width, size, rtl: it.dir === 'rtl', gap: Boolean(it.hasEOL) };
        if (cur && Math.abs(y - cur.y) < 0.5 * Math.max(size, cur.size)) cur.items.push(item);
        else lines.push((cur = { items: [item], runs: [], x, y, size, n: 0 }));
      }
      for (const l of lines) {
        let list = l.items;
        const turned = list.filter((q) => q.rtl).length * 2 > list.length;
        if (turned) {
          // A right-to-left line is stored as it looks. Put it in reading order, and keep runs of Latin text and numbers as they are.
          list = [...list].sort((p, q) => q.x - p.x);
          for (let k = 0; k < list.length;) { let e = k; while (e < list.length && !list[e].rtl) e++; if (e > k) { list.splice(k, e - k, ...list.slice(k, e).reverse()); k = e; } else k++; }
        }
        list.forEach((q, k) => {
          const p = list[k - 1];
          if (p) { const far = Math.max(q.x - (p.x + p.w), p.x - (q.x + q.w)); if (((turned ? q.gap : p.gap) || far > 0.15 * q.size) && !/\s$/.test(p.t) && !/^\s/.test(q.t)) put(l.runs, far > 2.5 * q.size ? '\t' : ' ', q.b, q.i); }
          put(l.runs, q.t, q.b, q.i);
        });
        const long = list.reduce((m, q) => (q.t.length > m.t.length ? q : m));
        const [first, end] = [l.runs[0], l.runs[l.runs.length - 1]];
        first.t = first.t.trimStart();
        end.t = end.t.trimEnd();
        [l.size, l.x, l.n] = [long.size, Math.min(...list.map((q) => q.x)), flat(l.runs).length];
      }
      pages.push(lines.filter((l) => l.n));
      page.cleanup();
    }
    if (pages.every((l) => !l.length)) throw new Error('This PDF holds no text, only pictures of its pages: it is a scan. This tool does not read pictures of text.');
    return { pages, first };
  } finally {
    await doc.loadingTask.destroy();
  }
}

/** Lines into paragraphs, by the gaps between them, by indents and by the size of the letters. */
function paragraphs(pages: Line[][]): { paras: Para[]; body: number } {
  const count = new Map<number, number>();
  for (const l of pages.flat()) count.set(l.size, (count.get(l.size) ?? 0) + l.n);
  const body = [...count].sort((a, b) => b[1] - a[1])[0]?.[0] ?? 11;
  const gaps = pages.flatMap((ls) => ls.slice(1).map((l, i) => (l.size === body && ls[i].size === body ? ls[i].y - l.y : 0))).filter((g) => g > 0.5 * body && g < 3 * body).sort((a, b) => a - b);
  const lead = gaps[gaps.length >> 1] ?? body * 1.2;
  const heads = [...count.keys()].filter((s) => s >= body * 1.15).sort((a, b) => b - a);
  const paras: Para[] = [];
  pages.forEach((ls, page) => {
    let prev: Line | undefined;
    for (const l of ls) {
      const t = flat(l.runs);
      const p = paras[paras.length - 1];
      const gap = prev ? prev.y - l.y : 0;
      // A line indented under a full paragraph opens the next one; under a first line it is a hanging indent.
      if (prev && p && p.page === page && prev.size === l.size && gap > 0.3 * l.size && gap <= Math.min((1.45 * lead * l.size) / body, 2.2 * l.size) && !BULLET.test(t) && !(l.x - prev.x > 0.9 * l.size && p.lines.length > 1)) {
        const last = p.runs[p.runs.length - 1];
        if (/\p{L}-$/u.test(last.t) && /^\p{Ll}/u.test(t)) last.t = last.t.slice(0, -1);
        else if (!(CJK.test(last.t.slice(-1)) && CJK.test(t[0]))) last.t += ' ';
        l.runs.forEach((r) => put(p.runs, r.t, r.b, r.i));
        p.lines.push(t);
      } else paras.push({ runs: l.runs.map((r) => ({ ...r })), lines: [t], size: l.size, page, head: 0 });
      prev = l;
    }
  });
  for (const p of paras) { const rank = heads.indexOf(p.size); p.head = rank >= 0 && flat(p.runs).length <= 200 ? Math.min(rank + 1, 3) : 0; }
  return { paras, body };
}

/* ---- Writing .docx ---- */
const W = 'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"';
const DOCX = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';
const HEAD = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';
// Characters XML does not allow are dropped.
const clean = (s: string) => escapeXml(s.replace(/[^\t\n\r\u0020-\uD7FF\uE000-\uFFFD\u{10000}-\u{10FFFF}]/gu, '')).replace(/\t/g, '</w:t><w:tab/><w:t xml:space="preserve">');
const PACKAGE: Record<string, string> = {
  '[Content_Types].xml': `${HEAD}<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/><Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/></Types>`,
  '_rels/.rels': `${HEAD}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>`,
  'word/_rels/document.xml.rels': `${HEAD}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>`,
};
const headingStyle = (n: number, half: number) => `<w:style w:type="paragraph" w:styleId="Heading${n}"><w:name w:val="heading ${n}"/><w:basedOn w:val="Normal"/><w:next w:val="Normal"/><w:qFormat/><w:pPr><w:keepNext/><w:spacing w:before="240" w:after="120"/><w:outlineLvl w:val="${n - 1}"/></w:pPr><w:rPr><w:b/><w:bCs/><w:sz w:val="${half}"/><w:szCs w:val="${half}"/></w:rPr></w:style>`;

function docxParts(paras: Para[], body: number, [pw, ph]: [number, number], breaks: boolean): Record<string, string> {
  const half = Math.min(28, Math.max(16, Math.round(body * 2)));
  const twips = (pt: number) => Math.round(Math.min(1584, Math.max(144, pt)) * 20);
  const ps = paras.map((p, k) => {
    const rtl = RTL.test(flat(p.runs));
    const pPr = (p.head ? `<w:pStyle w:val="Heading${p.head}"/>` : '') + (breaks && k && paras[k - 1].page !== p.page ? '<w:pageBreakBefore/>' : '') + (rtl ? '<w:bidi/>' : '');
    const rs = p.runs.filter((r) => r.t).map((r) => { const rPr = (r.b && !p.head ? '<w:b/><w:bCs/>' : '') + (r.i ? '<w:i/><w:iCs/>' : '') + (rtl ? '<w:rtl/>' : ''); return `<w:r>${rPr ? `<w:rPr>${rPr}</w:rPr>` : ''}<w:t xml:space="preserve">${clean(r.t)}</w:t></w:r>`; });
    return `<w:p>${pPr ? `<w:pPr>${pPr}</w:pPr>` : ''}${rs.join('')}</w:p>`;
  });
  return {
    ...PACKAGE,
    'word/document.xml': `${HEAD}<w:document ${W}><w:body>${ps.join('')}<w:sectPr><w:pgSz w:w="${twips(pw)}" w:h="${twips(ph)}"/><w:pgMar w:top="1134" w:right="1134" w:bottom="1134" w:left="1134" w:header="567" w:footer="567" w:gutter="0"/></w:sectPr></w:body></w:document>`,
    'word/styles.xml': `${HEAD}<w:styles ${W}><w:docDefaults><w:rPrDefault><w:rPr><w:rFonts w:ascii="Calibri" w:hAnsi="Calibri" w:cs="Arial"/><w:sz w:val="${half}"/><w:szCs w:val="${half}"/></w:rPr></w:rPrDefault><w:pPrDefault><w:pPr><w:spacing w:after="160" w:line="259" w:lineRule="auto"/></w:pPr></w:pPrDefault></w:docDefaults><w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/><w:qFormat/></w:style>${headingStyle(1, 40)}${headingStyle(2, 32)}${headingStyle(3, 26)}</w:styles>`,
  };
}

/* ---- Reading .docx ---- */
type Block = { runs: Run[]; head: number; mark: string; level: number } | { rows: Run[][][] } | { turn: true };
const roman = (n: number) => [[1000, 'm'], [900, 'cm'], [500, 'd'], [400, 'cd'], [100, 'c'], [90, 'xc'], [50, 'l'], [40, 'xl'], [10, 'x'], [9, 'ix'], [5, 'v'], [4, 'iv'], [1, 'i']].reduce((s, [v, r]) => { while (n >= (v as number)) { s += r; n -= v as number; } return s; }, '');
const letter = (n: number): string => (n <= 0 ? '' : letter(Math.floor((n - 1) / 26)) + String.fromCharCode(97 + ((n - 1) % 26)));

async function readDocx(f: File): Promise<Block[]> {
  const start = await bytesOf(f.slice(0, 4));
  if (start[0] === 0xd0 && start[1] === 0xcf) throw new Error('This is an old Word file (.doc). Open it in Word or LibreOffice and save it as .docx first.');
  const z = await unzip(f, 'Word file (.docx)');
  if (!z['word/document.xml']) throw new Error('This is not a Word file (.docx).');
  const kid = (e: Element | undefined, n: string) => (e ? [...e.children].find((c) => c.localName === n) : undefined);
  const on = (e?: Element) => Boolean(e) && !/^(0|false)$/.test(attr(e!, 'val'));
  const styles = new Map(all(xml(z['word/styles.xml']), 'style').map((s) => [attr(s, 'styleId'), s]));
  const numbering = xml(z['word/numbering.xml']);
  const abstract = new Map(all(numbering, 'abstractNum').map((a) => [attr(a, 'abstractNumId'), a]));
  const lists = new Map(all(numbering, 'num').map((n) => [attr(n, 'numId'), abstract.get(attr(kid(n, 'abstractNumId') ?? n, 'val'))]));
  const counters = new Map<string, number[]>();
  const marker = (id: string, level: number) => {
    const lvl = all(lists.get(id) ?? numbering.documentElement, 'lvl').find((l) => Number(attr(l, 'ilvl')) === level);
    const fmt = lvl ? attr(kid(lvl, 'numFmt') ?? lvl, 'val') || 'decimal' : 'bullet';
    const c = counters.get(id) ?? [];
    counters.set(id, c);
    c[level] = (c[level] ?? Number(lvl ? attr(kid(lvl, 'start') ?? lvl, 'val') || 1 : 1) - 1) + 1;
    c.length = level + 1;
    const n = c[level];
    return fmt === 'bullet' ? '•' : fmt === 'none' ? '' : `${fmt === 'lowerLetter' ? letter(n) : fmt === 'upperLetter' ? letter(n).toUpperCase() : fmt === 'lowerRoman' ? roman(n) : fmt === 'upperRoman' ? roman(n).toUpperCase() : n}.`;
  };
  const runsOf = (p: Element, bold: boolean, italic: boolean): Run[] => {
    const out: Run[] = [];
    const walk = (e: Element) => {
      for (const c of e.children) {
        const n = c.localName;
        if (n === 'r') {
          const pr = kid(c, 'rPr');
          let t = '';
          // \f marks a page break.
          for (const x of c.children) t += x.localName === 't' ? x.textContent ?? '' : x.localName === 'tab' ? '\t' : x.localName === 'br' ? (attr(x, 'type') === 'page' ? '\f' : '\n') : x.localName === 'cr' ? '\n' : x.localName === 'noBreakHyphen' ? '-' : '';
          if (t) put(out, t, kid(pr, 'b') ? on(kid(pr, 'b')) : bold, kid(pr, 'i') ? on(kid(pr, 'i')) : italic);
        } else if (!/^(del|moveFrom|Fallback|rPr|pPr|instrText)$/.test(n)) walk(c);
      }
    };
    walk(p);
    return out;
  };
  const blocks = (e: Element): Block[] => [...e.children].flatMap((c): Block[] => {
    if (c.localName === 'p') {
      const pPr = kid(c, 'pPr');
      const style = styles.get(attr(kid(pPr, 'pStyle') ?? c, 'val'));
      const name = style ? attr(kid(style, 'name') ?? style, 'val') : '';
      const head = Number(/^heading (\d)/i.exec(name)?.[1] ?? (/^title$/i.test(name) ? 1 : 0));
      const numPr = kid(pPr, 'numPr') ?? kid(kid(style, 'pPr'), 'numPr');
      const id = numPr ? attr(kid(numPr, 'numId') ?? numPr, 'val') : '';
      const level = numPr ? Number(attr(kid(numPr, 'ilvl') ?? numPr, 'val')) || 0 : 0;
      const sPr = kid(style, 'rPr');
      const runs = runsOf(c, on(kid(sPr, 'b')), on(kid(sPr, 'i')));
      const listed = Boolean(id) && id !== '0' && !head && flat(runs).trim() !== '';
      const out: Block[] = on(kid(pPr, 'pageBreakBefore')) ? [{ turn: true }] : [];
      let part: Run[] = [];
      const close = () => { out.push({ runs: part, head, mark: listed && out.every((b) => !('runs' in b)) ? marker(id, level) : '', level: listed ? level + 1 : 0 }); part = []; };
      for (const r of runs) r.t.split('\f').forEach((t, k) => { if (k) { close(); out.push({ turn: true }); } if (t) part.push({ ...r, t }); });
      close();
      return out;
    }
    if (c.localName === 'tbl') return [{ rows: [...c.children].filter((r) => r.localName === 'tr').map((r) => [...r.children].filter((x) => x.localName === 'tc').map((x) => blocks(x).flatMap((b, k): Run[] => ('runs' in b ? [...(k ? [{ t: '\n', b: false, i: false }] : []), ...(b.mark ? [{ t: `${b.mark} `, b: false, i: false }] : []), ...b.runs] : 'rows' in b ? b.rows.flatMap((row) => [{ t: '\n', b: false, i: false }, ...row.flatMap((cell) => [...cell, { t: ' ', b: false, i: false }])]) : [])))) }];
    return /^(sdt|sdtContent|ins|smartTag|customXml|body)$/.test(c.localName) ? blocks(c) : [];
  });
  return blocks(all(xml(z['word/document.xml']), 'body')[0] ?? xml(undefined).documentElement);
}

/* ---- Drawing the blocks of a Word file on pages ---- */
type Frag = { t: string; f: Pen };
async function blocksToPdf(list: Block[], [PW, PH]: [number, number], m: number, z: number): Promise<PDFDocument> {
  const doc = await PDFDocument.create();
  const pens = { n: await pen(doc), b: await pen(doc, 'HelveticaBold'), i: await pen(doc, 'HelveticaOblique'), bi: await pen(doc, 'HelveticaBoldOblique') };
  const width = PW - 2 * m;
  if (width < z * 4 || PH - 2 * m < z * 4) throw new Error('The margins leave no room for text. Make them smaller.');
  let page = doc.addPage([PW, PH]);
  let y = PH - m;
  let fresh = true;
  const turn = () => { if (doc.getPageCount() >= 2000) throw new Error('That would be more than 2,000 pages. Use a shorter document.'); page = doc.addPage([PW, PH]); y = PH - m; fresh = true; };
  const lay = (runs: Run[], size: number, wide: number, bold = false): Frag[][] => {
    const lines: Frag[][] = [[]];
    let [w, group]: [number, Frag[]] = [0, []];
    const sp = pens.n.widthOfTextAtSize(' ', size);
    const flush = () => {
      if (!group.length) return;
      // A word longer than the line is cut wherever it must be.
      while (group.length === 1 && group[0].t.length > 1 && group[0].f.widthOfTextAtSize(group[0].t, size) > wide) {
        const { t, f } = group[0];
        let n = t.length - 1;
        while (n > 1 && f.widthOfTextAtSize(t.slice(0, n), size) > wide) n--;
        if (lines[lines.length - 1].length) lines.push([]);
        lines[lines.length - 1].push({ t: t.slice(0, n), f });
        lines.push([]);
        w = 0;
        group = [{ t: t.slice(n), f }];
      }
      const gw = group.reduce((a, g) => a + g.f.widthOfTextAtSize(g.t, size), 0);
      if (lines[lines.length - 1].length && w + sp + gw > wide) { lines.push([]); w = 0; }
      const line = lines[lines.length - 1];
      if (line.length) { line.push({ t: ' ', f: pens.n }); w += sp; }
      line.push(...group);
      w += gw;
      group = [];
    };
    for (const r of runs) for (const part of r.t.split(/([ \t\u00a0]+|\n)/)) {
      if (!part) continue;
      if (part === '\n') { flush(); lines.push([]); w = 0; } else if (/^[ \t\u00a0]+$/.test(part)) flush();
      else group.push({ t: part, f: pens[r.b || bold ? (r.i ? 'bi' : 'b') : r.i ? 'i' : 'n'] });
    }
    flush();
    return lines;
  };
  const draw = (line: Frag[], x: number, base: number, size: number) => {
    for (let i = 0, at = x; i < line.length;) {
      const f = line[i].f;
      let t = '';
      while (i < line.length && line[i].f === f) t += line[i++].t;
      if (t.trim()) f.draw(page, t, { x: at, y: base, size });
      at += f.widthOfTextAtSize(t, size);
    }
  };
  const para = (runs: Run[], size: number, left: number, mark: string, bold: boolean) => {
    const lh = size * 1.35;
    if (!flat(runs).trim()) { y -= z * 0.7; return; }
    lay(runs, size, width - left, bold).forEach((line, k) => {
      if (y - lh < m) turn();
      if (!k && mark) pens.n.draw(page, mark, { x: m + left - z * 1.5, y: y - size * 0.95, size });
      draw(line, m + left, y - size * 0.95, size);
      y -= lh;
      fresh = false;
    });
    y -= size * 0.45;
  };
  list.forEach((b, k) => {
    if ('turn' in b) { if (k && !(fresh && doc.getPageCount() === 1)) turn(); return; }
    if ('runs' in b) {
      const size = z * (b.head ? [1.8, 1.45, 1.2][b.head - 1] ?? 1.05 : 1);
      if (b.head && !fresh) y -= size * 0.5;
      // A heading is not left alone at the foot of a page.
      if (b.head && y - size * 1.35 - z * 2 < m && !fresh) turn();
      para(b.runs, size, b.level * z * 1.7, b.mark, b.head > 0);
      return;
    }
    const cols = Math.max(0, ...b.rows.map((r) => r.length));
    if (!cols) return;
    const [cw, pad, lh] = [width / cols, z * 0.35, z * 1.35];
    for (const r of b.rows) {
      const cells = r.map((c) => lay(c, z, cw - 2 * pad));
      const h = Math.max(1, ...cells.map((c) => c.length)) * lh + 2 * pad;
      // A row taller than a page is written as paragraphs, so that no text falls off the sheet.
      if (h > PH - 2 * m) { r.forEach((c) => para(c, z, 0, '', false)); continue; }
      if (y - h < m) turn();
      cells.forEach((c, i) => {
        page.drawRectangle({ x: m + i * cw, y: y - h, width: cw, height: h, borderColor: rgb(0.55, 0.55, 0.55), borderWidth: 0.5 });
        c.forEach((line, j) => draw(line, m + i * cw + pad, y - pad - j * lh - z * 0.95, z));
      });
      y -= h;
      fresh = false;
    }
    y -= z * 0.7;
  });
  return doc;
}

/* ---- Samples ---- */
const PAPER: Record<string, [number, number]> = { a4: [595.28, 841.89], letter: [612, 792] };
/** A report with a title, headings and paragraphs over two pages. */
export async function sampleReport(): Promise<File> {
  const doc = await PDFDocument.create();
  const [plain, bold, slant] = [await pen(doc), await pen(doc, 'HelveticaBold'), await pen(doc, 'HelveticaOblique')];
  const [, H] = PAPER.a4;
  doc.setTitle('Quarterly Report');
  let p = doc.addPage(PAPER.a4);
  bold.draw(p, 'Quarterly Report', { x: 72, y: H - 96, size: 24 });
  ['Sales went up in every region this year. The northern', 'branches did best, with new shops in three towns and a', 'better web shop.'].forEach((l, i) => plain.draw(p, l, { x: 72, y: H - 136 - i * 15, size: 11 }));
  ['Costs stayed level. Rent rose a little, while trans-', 'port became cheaper after the summer.'].forEach((l, i) => plain.draw(p, l, { x: 72, y: H - 194 - i * 15, size: 11 }));
  bold.draw(p, 'Outlook', { x: 72, y: H - 250, size: 16 });
  plain.draw(p, 'We expect the same growth next year.', { x: 72, y: H - 276, size: 11 });
  slant.draw(p, 'Figures are not yet audited.', { x: 72, y: H - 304, size: 11 });
  p = doc.addPage(PAPER.a4);
  bold.draw(p, 'Notes', { x: 72, y: H - 96, size: 16 });
  plain.draw(p, 'Prices are in euros. Café tables seat four.', { x: 72, y: H - 124, size: 11 });
  return new File([(await finish(doc)) as BlobPart], 'report.pdf', { type: 'application/pdf' });
}
const wp = (inner: string, pPr = '') => `<w:p>${pPr ? `<w:pPr>${pPr}</w:pPr>` : ''}${inner}</w:p>`;
const wr = (t: string, rPr = '') => `<w:r>${rPr ? `<w:rPr>${rPr}</w:rPr>` : ''}<w:t xml:space="preserve">${t}</w:t></w:r>`;
const item = (t: string, id: number) => wp(wr(t), `<w:numPr><w:ilvl w:val="0"/><w:numId w:val="${id}"/></w:numPr>`);
const row = (...cells: string[]) => `<w:tr>${cells.map((c) => `<w:tc>${wp(wr(c))}</w:tc>`).join('')}</w:tr>`;
const PLAN: Record<string, string> = {
  ...PACKAGE,
  'word/document.xml': `${HEAD}<w:document ${W}><w:body>${wp(wr('Project plan'), '<w:pStyle w:val="Heading1"/>')}${wp(wr('The new shop opens in ') + wr('March', '<w:b/>') + wr(', and the ') + wr('web shop', '<w:i/>') + wr(' follows in summer.'))}${wp(wr('To buy'), '<w:pStyle w:val="Heading2"/>')}${item('Shelves', 1)}${item('Lamps', 1)}${wp(wr('Steps'), '<w:pStyle w:val="Heading2"/>')}${item('Sign the lease', 2)}${item('Paint the walls', 2)}${item('Open the doors', 2)}<w:tbl>${row('Month', 'Cost')}${row('March', '1200')}${row('April', '800')}</w:tbl></w:body></w:document>`,
  'word/styles.xml': `${HEAD}<w:styles ${W}>${headingStyle(1, 40)}${headingStyle(2, 32)}</w:styles>`,
  'word/numbering.xml': `${HEAD}<w:numbering ${W}><w:abstractNum w:abstractNumId="0"><w:lvl w:ilvl="0"><w:numFmt w:val="bullet"/><w:lvlText w:val="•"/></w:lvl></w:abstractNum><w:abstractNum w:abstractNumId="1"><w:lvl w:ilvl="0"><w:start w:val="1"/><w:numFmt w:val="decimal"/><w:lvlText w:val="%1."/></w:lvl></w:abstractNum><w:num w:numId="1"><w:abstractNumId w:val="0"/></w:num><w:num w:numId="2"><w:abstractNumId w:val="1"/></w:num></w:numbering>`,
};

const pdfIn = { accept: '.pdf,application/pdf', label: 'PDF', maxMB: 200, sample: async () => [await sampleReport()] };
const SCAN: [string, string] = ['Does it read scanned PDFs?', 'No. A scan is a picture of each page and holds no text. This tool does not read pictures of text.'];
const MAX_PAGES = 60;
const MAX_PIXELS = 16e6;

const specs: Specs = {
  'pdf-to-word': {
    files: pdfIn,
    fields: [check('b', 'Start a new page where the PDF does', true)],
    run: async ({ files: [f], b }) => {
      const { pages, first } = await readPdf(f, true);
      const { paras, body } = paragraphs(pages);
      const empty = pages.filter((l) => !l.length).length;
      return {
        files: [{ name: `${stem(f.name)}.docx`, blob: await zipped(docxParts(paras, body, first, b.b), `${stem(f.name)}.docx`, DOCX) }],
        rows: [['Pages', pages.length], ['Paragraphs', paras.length], ['Words', countWords(paras.map((p) => flat(p.runs)).join('\n'))]],
        note: empty ? `${empty} of ${pages.length} pages hold no text, only pictures, and are left out.` : 'Text and headings are carried over. The exact layout, pictures and tables are not.',
      };
    },
    about: {
      seo: 'PDF to Word Converter: Editable DOCX, No Upload',
      intro: 'Turn a PDF into an editable Word file in your browser: the text comes over as paragraphs, with headings, bold and italics, and nothing is uploaded.',
      notes: ['Lines are joined into paragraphs, and words split with a hyphen at the end of a line are put together again.', 'Larger letters become Word headings, so the document has an outline you can restyle.', 'The exact layout, pictures and tables are not carried over. A table arrives as lines of text.', 'Text in any script comes through as it is, including Chinese, Japanese, Arabic and Hebrew.'],
      faq: [['Will the Word file look like the PDF?', 'No. You get the text with its headings and paragraphs, ready to edit. Columns, pictures and fonts are not rebuilt.'], SCAN, PRIVATE],
    },
  },
  'word-to-pdf': {
    files: { accept: `.docx,${DOCX}`, label: 'Word file (.docx)', maxMB: 100, sample: async () => [await zipped(PLAN, 'plan.docx', DOCX)] },
    fields: [select('s', 'Paper', [['a4', 'A4'], ['letter', 'US Letter']]), num('m', 'Margin (mm)', 25, { min: 5, max: 60 }), num('z', 'Font size (pt)', 11, { min: 6, max: 24 })],
    run: async ({ files: [f], n, s }) => {
      const list = await readDocx(f);
      const words = countWords(list.map((b) => ('runs' in b ? flat(b.runs) : 'rows' in b ? b.rows.map((r) => r.map(flat).join(' ')).join(' ') : '')).join(' '));
      if (!words) throw new Error('This Word file holds no text.');
      const doc = await blocksToPdf(list, PAPER[s.s], mmToPt(n.m), n.z);
      return { files: [{ name: `${stem(f.name)}.pdf`, blob: new Blob([(await finish(doc)) as BlobPart], { type: 'application/pdf' }) }], rows: [['Pages', doc.getPageCount()], ['Words', words]], note: 'Fonts, pictures, headers, footers and the exact spacing of the original are not reproduced.' };
    },
    about: {
      seo: 'Word to PDF Converter: DOCX to PDF, No Upload',
      intro: 'Turn a Word file into a PDF without Word, in your browser: headings, bold and italics, lists, tables and page breaks are kept, on A4 or Letter paper.',
      notes: ['Headings are set larger and bold, lists keep their bullets and numbers, and tables are drawn as a simple grid.', 'The text is set in one clean sans-serif font. The fonts, pictures, headers, footers and exact spacing of the original are not reproduced.', 'Lines with letters outside Western European alphabets, such as Cyrillic or Chinese, are placed as pictures, so that text cannot be selected.'],
      faq: [['Will the PDF look exactly like my document in Word?', 'No. The words and their structure are kept, and the pages are set afresh. For an exact copy, use “Save as PDF” in Word or LibreOffice.'], ['Can it open old .doc files?', 'No. Save the file as .docx first, for example with LibreOffice.'], HERE],
    },
  },
  'pdf-to-text': {
    files: pdfIn,
    fields: [select('m', 'Lines', [['p', 'Joined into paragraphs'], ['l', 'As laid out on the page']]), check('s', 'A line with the page number between pages', false)],
    run: async ({ files: [f], s, b }) => {
      const { pages } = await readPdf(f, false);
      const { paras } = paragraphs(pages);
      const out = pages.map((_, i) => (b.s ? `--- Page ${i + 1} ---\n\n` : '') + paras.filter((p) => p.page === i).map((p) => (s.m === 'l' ? p.lines.join('\n') : flat(p.runs))).join('\n\n')).filter((t) => t).join('\n\n');
      const body = paras.map((p) => flat(p.runs)).join('\n');
      const empty = pages.filter((l) => !l.length).length;
      return { text: `${out}\n`, textLabel: 'Text', file: `${stem(f.name)}.txt`, rows: [['Pages', pages.length], ['Words', countWords(body)], ['Characters', [...body].length]], note: empty ? `${empty} of ${pages.length} pages hold no text, only pictures.` : undefined };
    },
    about: {
      seo: 'PDF to Text Converter: Extract Text, No Upload',
      intro: 'Get every word out of a PDF as plain text in your browser, page by page, with lines joined into paragraphs or kept as they are laid out.',
      notes: ['Joined lines read well in an editor, and words split with a hyphen at the end of a line are put together again.', 'Lines as laid out suit lists, addresses and poems. Wide gaps in a line become tabs.', 'Pictures are left out, and a table arrives as lines of text.'],
      faq: [['Why are some words in the wrong order?', 'The text is read in the order the PDF stores it. A few files store it out of order, mostly ones with many boxes and columns.'], SCAN, PRIVATE],
    },
  },
  'pdf-to-jpg': {
    files: pdfIn,
    fields: [select('f', 'Format', [['jpg', 'JPG'], ['png', 'PNG']]), select('d', 'Resolution', [['72', '72 DPI, for screens'], ['96', '96 DPI'], ['150', '150 DPI'], ['300', '300 DPI, for print']], '150'), num('q', 'JPG quality', 90, { min: 1, max: 100, when: (r) => r.f === 'jpg' }), text('p', 'Pages', '', { optional: true, placeholder: '1-3, 5', hint: 'Empty for all pages.' })],
    run: async ({ files: [f], n, s }) => {
      const doc = await openPdf(f);
      try {
        const chosen = pagesOrAll(s.p, doc.numPages);
        if (!chosen.pages) throw new Error(/[.?)]$/.test(chosen.error) ? chosen.error : `${chosen.error}.`);
        const list = chosen.pages.slice(0, MAX_PAGES);
        const type = s.f === 'png' ? 'image/png' : 'image/jpeg';
        const canvas = document.createElement('canvas');
        const files = [];
        let [small, size] = [0, ''];
        for (const p of list) {
          const page = await doc.getPage(p);
          const at = page.getViewport({ scale: 1 });
          let scale = Number(s.d) / 72;
          const fit = Math.sqrt(MAX_PIXELS / (at.width * at.height * scale * scale));
          if (fit < 1) { scale *= fit; small++; }
          const viewport = page.getViewport({ scale });
          [canvas.width, canvas.height] = [Math.max(1, Math.round(viewport.width)), Math.max(1, Math.round(viewport.height))];
          // pdf.js paints the paper white first, which JPG needs.
          await page.render({ canvas, viewport }).promise;
          const blob = await new Promise<Blob | null>((ok) => canvas.toBlob(ok, type, n.q / 100 || 0.9));
          if (!blob) throw new Error('The browser could not make this picture. Choose a lower resolution.');
          files.push({ name: `${stem(f.name)}-${p}.${s.f}`, blob });
          size ||= `${canvas.width} × ${canvas.height} px`;
          page.cleanup();
        }
        const notes = [chosen.pages.length > MAX_PAGES ? `Only the first ${MAX_PAGES} of ${chosen.pages.length} pages were made. Enter a page range for the others.` : '', small ? `${small} very large pages were made at a lower resolution, with 16 megapixels each.` : ''].filter(Boolean);
        return { files, rows: [['Pictures', files.length], ['Size of the first', size]], note: notes.join(' ') || undefined };
      } finally {
        await doc.loadingTask.destroy();
      }
    },
    about: {
      seo: 'PDF to JPG Converter: Pages to JPG or PNG',
      intro: 'Turn each page of a PDF into a JPG or PNG picture in your browser, at 72 to 300 DPI, for all pages or just the ones you name.',
      notes: ['150 DPI suits screens and email. 300 DPI suits print, and makes larger files.', 'PNG keeps text and lines sharp. JPG gives smaller files for pages with photos.', `One run makes up to ${MAX_PAGES} pages. Enter a page range such as 61-120 for the next ones.`, 'A page is at most 16 megapixels, so very large sheets come out at a lower resolution.'],
      faq: [['How do I get only one page?', 'Type its number into Pages, for example 3. Ranges such as 1-3, 5 work too.'], ['Which resolution should I choose?', 'A4 at 150 DPI is 1240 × 1754 pixels, enough for a screen. Choose 300 DPI for printing.'], PRIVATE],
    },
  },
};

export default specs;
