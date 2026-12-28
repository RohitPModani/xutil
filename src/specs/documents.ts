import { parseDelimited } from '../utils/csvTable';
import { loadZip } from '../utils/zip';
import { check, escapeXml, fix, num, select, text, unit, type Cell, type Out, type Specs } from './engine';
import { bytesOf, decode, file, HERE, readText, size, textFile, writeCsv } from './files';

const stem = (n: string) => n.replace(/(?!^)\.[^.]*$/, '');
const enc = new TextEncoder();
export async function unzip(f: File, what: string): Promise<Record<string, Uint8Array>> {
  const b = await bytesOf(f);
  if (b[0] === 0xd0 && b[1] === 0xcf) throw new Error(`This is an old or password-protected ${what}. Save it again in the new format without a password.`);
  if (b[0] !== 0x50 || b[1] !== 0x4b) throw new Error(`This is not a ${what}.`);
  const z = await loadZip();
  let total = 0;
  return new Promise((ok, no) => z.unzip(b, { filter: (x) => { total += x.originalSize; return total < 5e8; } }, (e, d) => (e || total >= 5e8 ? no(new Error(`This ${what} is damaged or too large.`)) : ok(d))));
}
export const xml = (b: Uint8Array | undefined, type: DOMParserSupportedType = 'application/xml') => { const d = new DOMParser().parseFromString(b ? decode(b).text : '<x/>', type); if (type !== 'text/html' && d.querySelector('parsererror')) throw new Error('The file is damaged.'); return d; };
export const all = (d: Document | Element, tag: string) => [...d.getElementsByTagNameNS('*', tag)];
/** Attribute whatever its prefix. */
export const attr = (e: Element, name: string) => [...e.attributes].find((a) => a.localName === name)?.value ?? '';
export const zipped = async (files: Record<string, string>, name: string, type: string) => new File([(await loadZip()).zipSync(Object.fromEntries(Object.entries(files).map(([k, v]) => [k, enc.encode(v)]))) as BlobPart], name, { type });

/* ---- Excel ---- */
const colOf = (ref: string) => [...ref.replace(/\d/g, '')].reduce((a, c) => a * 26 + c.charCodeAt(0) - 64, 0) - 1;
export const colName = (i: number): string => (i < 0 ? '' : colName(Math.floor(i / 26) - 1) + String.fromCharCode(65 + (i % 26)));
/** Which built-in and custom number formats show a date (d) or a time (t). */
function dateKind(id: number, code: string): '' | 'd' | 't' | 'dt' {
  if (!code) return (id >= 14 && id <= 17) || (id >= 27 && id <= 36) || (id >= 50 && id <= 58) ? 'd' : (id >= 18 && id <= 21) || (id >= 45 && id <= 47) ? 't' : id === 22 ? 'dt' : '';
  const c = code.replace(/"[^"]*"|\\.|\[(?!h|m|s)[^\]]*\]|_./gi, '').split(';')[0].toLowerCase();
  if (/general|[#0?]/.test(c.replace(/s\.0+/g, 's'))) return '';
  const [d, t] = [/[dy]|mmm/.test(c) || (/m/.test(c) && !/[hs]/.test(c)), /[hs]/.test(c)];
  return d && t ? 'dt' : d ? 'd' : t ? 't' : '';
}
function serial(v: number, kind: string, from1904: boolean): string {
  const day = v + (from1904 ? 1462 : 0);
  // Excel believes that 1900 was a leap year, so days before March 1900 are one off.
  const ms = Math.round((day < 60 ? day + 1 : day) * 86400) * 1000 + Date.UTC(1899, 11, 30);
  const iso = new Date(ms);
  if (Number.isNaN(iso.getTime())) return String(v);
  if (kind === 't') { const s = Math.round(v * 86400); return `${String(Math.floor(s / 3600)).padStart(2, '0')}:${String(Math.floor(s / 60) % 60).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`; }
  return kind === 'd' ? iso.toISOString().slice(0, 10) : iso.toISOString().slice(0, 19).replace('T', ' ');
}
export async function readXlsx(f: File): Promise<{ name: string; rows: string[][] }[]> {
  const z = await unzip(f, 'Excel file (.xlsx)');
  const book = xml(z['xl/workbook.xml']);
  const sheets = all(book, 'sheet');
  if (!sheets.length) throw new Error('This is not an Excel file (.xlsx).');
  const rels = new Map(all(xml(z['xl/_rels/workbook.xml.rels']), 'Relationship').map((r) => [r.getAttribute('Id'), r.getAttribute('Target') ?? '']));
  const texts = (e: Element) => all(e, 't').filter((t) => t.parentElement?.localName !== 'rPh').map((t) => t.textContent).join('');
  const shared = all(xml(z['xl/sharedStrings.xml']), 'si').map(texts);
  const style = xml(z['xl/styles.xml']);
  const codes = new Map(all(style, 'numFmt').map((x) => [x.getAttribute('numFmtId'), x.getAttribute('formatCode') ?? '']));
  const kinds = all(all(style, 'cellXfs')[0] ?? style, 'xf').map((x) => dateKind(Number(x.getAttribute('numFmtId')), codes.get(x.getAttribute('numFmtId')) ?? ''));
  const old = /^(1|true)$/.test(all(book, 'workbookPr')[0]?.getAttribute('date1904') ?? '');
  return sheets.map((s) => {
    const target = rels.get(attr(s, 'id')) ?? '';
    const path = target.startsWith('/') ? target.slice(1) : `xl/${target}`;
    const rows: string[][] = [];
    if (z[path]) all(xml(z[path]), 'row').forEach((r) => {
      const at = (Number(r.getAttribute('r')) || rows.length + 1) - 1;
      if (at > 1048575) return;
      while (rows.length <= at) rows.push([]);
      let next = 0;
      for (const c of r.children) {
        if (c.localName !== 'c') continue;
        const i = c.getAttribute('r') ? colOf(c.getAttribute('r')!) : next;
        next = i + 1;
        const [v, t] = [all(c, 'v')[0]?.textContent ?? '', c.getAttribute('t')];
        const kind = kinds[Number(c.getAttribute('s') ?? 0)];
        while (rows[at].length <= i) rows[at].push('');
        rows[at][i] = t === 's' ? shared[Number(v)] ?? '' : t === 'inlineStr' ? texts(c) : t === 'b' ? (v === '1' ? 'TRUE' : 'FALSE') : v && !t && kind ? serial(Number(v), kind, old) : v && (!t || t === 'n') ? String(Number(v)) : v;
      }
    });
    while (rows.length && rows[rows.length - 1].every((c) => !c)) rows.pop();
    const w = rows.reduce((a, r) => Math.max(a, r.length), 0);
    return { name: s.getAttribute('name') ?? 'Sheet', rows: rows.map((r) => [...r, ...Array(w - r.length).fill('')]) };
  });
}
const NS = 'http://schemas.openxmlformats.org';
const HEAD = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';
/** What XML 1.0 allows, escaped. */
const xe = (s: string) => escapeXml(s.replace(/[^\t\n\r\u0020-\ud7ff\ue000-\ufffd\u{10000}-\u{10ffff}]/gu, ''));
export function xlsxParts(sheets: { name: string; rows: string[][] }[], numbers: boolean, bold: boolean): Record<string, string> {
  const cell = (v: string, ref: string, s: number) => {
    // 007 and long numbers such as card or phone numbers would lose digits.
    if (numbers && /^-?(0|[1-9]\d{0,14})(\.\d+)?$/.test(v) && v.replace(/\D/g, '').length <= 15) return `<c r="${ref}"${s ? ` s="${s}"` : ''}><v>${v}</v></c>`;
    return v ? `<c r="${ref}"${s ? ` s="${s}"` : ''} t="inlineStr"><is><t xml:space="preserve">${xe(v)}</t></is></c>` : '';
  };
  const used = new Set<string>();
  const names = sheets.map((s) => { const b = s.name.replace(/[[\]:*?/\\]/g, ' ').trim().slice(0, 31) || 'Sheet'; let n = b; for (let i = 2; used.has(n.toLowerCase()); i++) n = `${b.slice(0, 27)} ${i}`; used.add(n.toLowerCase()); return n; });
  return {
    '[Content_Types].xml': `${HEAD}<Types xmlns="${NS}/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>${sheets.map((_, i) => `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`).join('')}</Types>`,
    '_rels/.rels': `${HEAD}<Relationships xmlns="${NS}/package/2006/relationships"><Relationship Id="rId1" Type="${NS}/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>`,
    'xl/workbook.xml': `${HEAD}<workbook xmlns="${NS}/spreadsheetml/2006/main" xmlns:r="${NS}/officeDocument/2006/relationships"><bookViews><workbookView/></bookViews><sheets>${names.map((n, i) => `<sheet name="${xe(n)}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join('')}</sheets></workbook>`,
    'xl/_rels/workbook.xml.rels': `${HEAD}<Relationships xmlns="${NS}/package/2006/relationships">${sheets.map((_, i) => `<Relationship Id="rId${i + 1}" Type="${NS}/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`).join('')}<Relationship Id="rId${sheets.length + 1}" Type="${NS}/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>`,
    'xl/styles.xml': `${HEAD}<styleSheet xmlns="${NS}/spreadsheetml/2006/main"><fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font></fonts><fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills><borders count="1"><border/></borders><cellStyleXfs count="1"><xf/></cellStyleXfs><cellXfs count="2"><xf xfId="0"/><xf xfId="0" fontId="1" applyFont="1"/></cellXfs></styleSheet>`,
    ...Object.fromEntries(sheets.map((s, i) => {
      const w = Array.from({ length: s.rows.reduce((a, r) => Math.max(a, r.length), 1) }, (_, c) => Math.min(60, Math.max(6, ...s.rows.slice(0, 200).map((r) => (r[c] ?? '').length)) + 2));
      return [`xl/worksheets/sheet${i + 1}.xml`, `${HEAD}<worksheet xmlns="${NS}/spreadsheetml/2006/main">${bold ? '<sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews>' : ''}<cols>${w.map((x, c) => `<col min="${c + 1}" max="${c + 1}" width="${x}" customWidth="1"/>`).join('')}</cols><sheetData>${s.rows.map((r, y) => `<row r="${y + 1}">${r.map((v, x) => cell(v, `${colName(x)}${y + 1}`, bold && !y ? 1 : 0)).join('')}</row>`).join('')}</sheetData></worksheet>`];
    })),
  };
}
export const XLSX = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';

/* ---- Contacts, calendars and mail: lines that are folded and escaped alike ---- */
interface Line { name: string; params: string; value: string }
const unfold = (t: string): Line[] => t.replace(/^\ufeff/, '').replace(/\r\n?/g, '\n').replace(/=\n(?=[^\n]*)/g, '=\n').replace(/\n[ \t]/g, '').split('\n').flatMap((l) => { const m = /^([\w.-]+)((?:;(?:"[^"]*"|[^":])*)?):(.*)$/.exec(l); return m ? [{ name: m[1].toUpperCase().replace(/^.*\./, ''), params: m[2].toUpperCase(), value: m[3] }] : []; });
const unescape = (v: string) => v.replace(/\\([\\;,nN])/g, (_, c: string) => (/n/i.test(c) ? '\n' : c));
const pieces = (v: string) => v.split(/(?<!\\);/).map(unescape);
const escapeV = (v: string) => v.replace(/[\\;,]/g, '\\$&').replace(/\r?\n/g, '\\n');
const fold = (l: string) => { let out = ''; let n = 0; for (const c of l) { const k = enc.encode(c).length; if (n + k > 74) { out += '\r\n '; n = 1; } out += c; n += k; } return out; };
const blocks = (lines: Line[], kind: string) => { const out: Line[][] = []; let cur: Line[] | null = null; let skip = 0; for (const l of lines) { if (l.name === 'BEGIN') { if (l.value.trim().toUpperCase() === kind) cur = []; else if (cur) skip++; } else if (l.name === 'END') { if (l.value.trim().toUpperCase() === kind) { if (cur) out.push(cur); cur = null; skip = 0; } else if (cur) skip = Math.max(0, skip - 1); } else if (cur && !skip) cur.push(l); } return out; };
const quoted = (s: string, charset = 'utf-8') => { const b: number[] = []; const t = s.replace(/=\n/g, ''); for (let i = 0; i < t.length; i++) { const h = t[i] === '=' && /^[0-9a-f]{2}$/i.test(t.slice(i + 1, i + 3)); if (h) { b.push(parseInt(t.slice(i + 1, i + 3), 16)); i += 2; } else b.push(...enc.encode(t[i])); } return td(charset).decode(Uint8Array.from(b)); };
const td = (charset: string) => { try { return new TextDecoder(charset); } catch { return new TextDecoder('windows-1252'); } };

/* ---- Email ---- */
const unB64 = (s: string) => { const c = s.replace(/[^A-Za-z0-9+/]/g, ''); try { return Uint8Array.from(atob(c.slice(0, c.length - (c.length % 4 === 1 ? 1 : 0))), (x) => x.charCodeAt(0)); } catch { return new Uint8Array(0); } };
export const latin = (b: Uint8Array) => { let s = ''; for (let i = 0; i < b.length; i += 32768) s += String.fromCharCode(...b.subarray(i, i + 32768)); return s; };
const bin = (s: string) => Uint8Array.from(s, (c) => c.charCodeAt(0));
export const words = (s: string) => s.replace(/(=\?[^?]+\?[bq]\?[^?]*\?=)\s+(?==\?)/gi, '$1').replace(/=\?([^?]+)\?([bq])\?([^?]*)\?=/gi, (_, cs: string, k: string, v: string) => (/b/i.test(k) ? td(cs).decode(unB64(v)) : quoted(v.replace(/_/g, ' '), cs)));
interface Part { head: Map<string, string>; type: string; param: (k: string, of?: string) => string; body: string; parts: Part[] }
/** A message or one part of it, held as one character per byte. */
function mime(raw: string, depth = 0): Part {
  const m = /\n\n/.exec(raw);
  const head = new Map<string, string>();
  const top = raw.startsWith('\n') ? '' : m ? raw.slice(0, m.index) : raw;
  const body = raw.startsWith('\n') ? raw.slice(1) : m ? raw.slice(m.index + 2) : '';
  for (const l of top.replace(/\n[ \t]+/g, ' ').split('\n')) { const x = /^([!-9;-~]+):\s*(.*)$/.exec(l); if (x && !head.has(x[1].toLowerCase())) head.set(x[1].toLowerCase(), x[2]); }
  const param = (k: string, of = 'content-type') => { const h = head.get(of) ?? ''; const x = new RegExp(`;\\s*${k}\\*?(?:0\\*?)?=(?:"([^"]*)"|([^;\\s]*))`, 'i').exec(h); const v = x?.[1] ?? x?.[2] ?? ''; const star = /^([\w-]+)'[^']*'(.*)$/.exec(v); return star ? quoted(star[2].replace(/%/g, '='), star[1]) : words(v); };
  const type = (head.get('content-type') ?? 'text/plain').split(';')[0].trim().toLowerCase();
  const b = param('boundary');
  const parts = type.startsWith('multipart/') && b && depth < 12 ? `\n${body}`.split(`\n--${b}`).slice(1).filter((x) => !x.startsWith('--')).map((x) => mime(x.replace(/^[^\n]*\n/, ''), depth + 1)) : [];
  return { head, type, param, body, parts };
}
const content = (p: Part): Uint8Array => { const e = (p.head.get('content-transfer-encoding') ?? '').trim().toLowerCase(); if (e === 'base64') return unB64(p.body); if (e === 'quoted-printable') return bin(p.body.replace(/[ \t]+\n/g, '\n').replace(/=\n/g, '').replace(/=([0-9a-f]{2})/gi, (_, h: string) => String.fromCharCode(parseInt(h, 16)))); return bin(p.body); };
/** Text of an HTML page, with line breaks where a reader sees them. */
function htmlText(html: string): string {
  const d = new DOMParser().parseFromString(html, 'text/html');
  d.querySelectorAll('script,style,head,template').forEach((e) => e.remove());
  const walk = (n: Node): string => {
    if (n.nodeType === 3) return (n.textContent ?? '').replace(/\s+/g, ' ');
    const inner = [...n.childNodes].map(walk).join('');
    const t = n.nodeName;
    return t === 'BR' ? '\n' : t === 'LI' ? `\n• ${inner.trim()}` : /^(P|H[1-6]|BLOCKQUOTE|UL|OL|TABLE|SECTION|ARTICLE|PRE)$/.test(t) ? `\n\n${inner.trim()}\n\n` : /^(DIV|TR|HEADER|FOOTER)$/.test(t) ? `\n${inner.trim()}\n` : t === 'TD' || t === 'TH' ? `${inner.trim()}\t` : inner;
  };
  return walk(d.body).replace(/[ \t]+\n/g, '\n').replace(/\n[ ]+/g, '\n').replace(/\n{3,}/g, '\n\n').trim();
}

/* ---- Word ---- */
function docxText(z: Record<string, Uint8Array>, md: boolean): string {
  if (!z['word/document.xml']) throw new Error('This is not a Word file (.docx).');
  const doc = xml(z['word/document.xml']);
  const heads = new Map(all(xml(z['word/styles.xml']), 'style').map((s) => [attr(s, 'styleId'), /^heading (\d)/i.exec(attr(all(s, 'name')[0] ?? s, 'val'))?.[1] ?? '']));
  const run = (e: Element): string => {
    let out = '';
    for (const c of e.children) {
      const n = c.localName;
      if (n === 't') out += c.textContent;
      else if (n === 'tab') out += '\t';
      else if (n === 'br' || n === 'cr') out += '\n';
      else if (n === 'noBreakHyphen') out += '-';
      else if (n === 'r') { const t = run(c); const on = (k: string) => { const p = [...c.children].find((x) => x.localName === 'rPr'); const x = p && [...p.children].find((y) => y.localName === k); return x && !/^(0|false)$/.test(attr(x, 'val')); }; const w = md && t.trim() ? (on('b') ? '**' : '') + (on('i') ? '*' : '') : ''; out += w ? t.replace(/^(\s*)([\s\S]*?)(\s*)$/, (_, a: string, x: string, b: string) => a + w + x + [...w].reverse().join('') + b) : t; }
      // Deleted text of tracked changes is <del>, and drawings repeat their text in a fallback.
      else if (!/^(del|moveFrom|Fallback|rPr|pPr|instrText|p|tbl)$/.test(n)) out += run(c);
    }
    return out;
  };
  const block = (e: Element): string[] => [...e.children].flatMap((c) => {
    if (c.localName === 'p') {
      const p = [...c.children].find((x) => x.localName === 'pPr');
      const style = attr(all(p ?? c, 'pStyle')[0] ?? c, 'val');
      const level = heads.get(style);
      const num = p && all(p, 'numPr')[0];
      const t = run(c).replace(/\*\*\*\*/g, '');
      if (!t.trim()) return [''];
      if (md && level) return [`${'#'.repeat(Number(level))} ${t.replace(/\*\*/g, '')}`];
      if (num) return [`${'  '.repeat(Number(attr(all(num, 'ilvl')[0] ?? num, 'val')) || 0)}- ${t}`];
      return [t];
    }
    if (c.localName === 'tbl') { const rows = [...c.children].filter((r) => r.localName === 'tr').map((r) => [...r.children].filter((x) => x.localName === 'tc').map((x) => block(x).join(' ').trim())); return md ? [rows.map((r, i) => `| ${r.map((v) => v.replace(/\|/g, '\\|')).join(' | ')} |${i ? '' : `\n|${' --- |'.repeat(r.length)}`}`).join('\n')] : [rows.map((r) => r.join('\t')).join('\n')]; }
    return /^(sdt|sdtContent|ins|smartTag|customXml|body)$/.test(c.localName) ? block(c) : [];
  });
  return block(all(doc, 'body')[0]).join(md ? '\n\n' : '\n').replace(/\n{3,}/g, '\n\n').trim() + '\n';
}

/* ---- Sums over logs and chats ---- */
const top = (m: Map<string, number>, k = 10) => [...m].sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1)).slice(0, k);
const add = (m: Map<string, number>, k: string, by = 1) => m.set(k, (m.get(k) ?? 0) + by);
const bars = (rows: [string, number][], title: string): string => { const most = Math.max(1, ...rows.map((r) => r[1])); const w = 640 / rows.length; return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 680 190" font-family="sans-serif" font-size="11"><title>${escapeXml(title)}</title><rect width="680" height="190" fill="#fff"/>${rows.map(([l, v], i) => `<rect x="${fix(20 + i * w + w * 0.12, 1)}" y="${fix(160 - (v / most) * 135, 1)}" width="${fix(w * 0.76, 1)}" height="${fix((v / most) * 135, 1)}" fill="#1f7a99"/><text x="${fix(20 + (i + 0.5) * w, 1)}" y="176" text-anchor="middle" fill="#333">${escapeXml(l)}</text>`).join('')}<text x="20" y="15" fill="#333">${escapeXml(title)}</text></svg>`; };
export const one = (label: string, accept: string, sample: () => Promise<File[]>, maxMB = 100) => ({ accept, label, maxMB, sample });

const CHAT = '12/01/2025, 09:15 - Messages and calls are end-to-end encrypted.\n12/01/2025, 09:16 - Anna: Good morning 🌞\n12/01/2025, 09:17 - Ben: Morning! Coffee?\n12/01/2025, 09:18 - Anna: Yes please\nat ten?\n13/01/2025, 18:40 - Ben: <Media omitted>\n13/01/2025, 21:05 - Anna: Nice 😂😂\n';
const GPX = `<?xml version="1.0"?><gpx version="1.1" xmlns="http://www.topografix.com/GPX/1/1"><trk><name>Lake walk</name><trkseg>${Array.from({ length: 41 }, (_, i) => `<trkpt lat="${(47 + 0.01 * Math.sin((i / 40) * 2 * Math.PI)).toFixed(6)}" lon="${(8 + 0.015 * Math.cos((i / 40) * 2 * Math.PI)).toFixed(6)}"><ele>${Math.round(400 + 60 * Math.sin((i / 40) * Math.PI))}</ele><time>2025-05-01T08:${String(i).padStart(2, '0')}:00Z</time></trkpt>`).join('')}</trkseg></trk></gpx>`;
const LOG = Array.from({ length: 40 }, (_, i) => `203.0.113.${i % 4} - - [10/Oct/2025:${String(8 + (i % 6)).padStart(2, '0')}:55:36 +0000] "GET ${['/', '/about', '/img/logo.png', '/missing'][i % 4]} HTTP/1.1" ${i % 4 === 3 ? 404 : 200} ${1000 + i * 10} "-" "${i % 5 ? 'Mozilla/5.0 (Windows NT 10.0) Chrome/120' : 'Googlebot/2.1'}"`).join('\n');
const EML = 'From: =?utf-8?B?QW5uYSBNw7xsbGVy?= <anna@example.com>\r\nTo: ben@example.com\r\nSubject: =?utf-8?Q?Caf=C3=A9_on_Friday=3F?=\r\nDate: Fri, 10 Jan 2025 09:30:00 +0100\r\nMIME-Version: 1.0\r\nContent-Type: multipart/mixed; boundary="b1"\r\n\r\n--b1\r\nContent-Type: text/plain; charset=utf-8\r\nContent-Transfer-Encoding: quoted-printable\r\n\r\nShall we meet at the caf=C3=A9 at ten =\r\nor later?\r\n--b1\r\nContent-Type: text/csv; name="list.csv"\r\nContent-Disposition: attachment; filename="list.csv"\r\nContent-Transfer-Encoding: base64\r\n\r\nYSxiCjEsMgo=\r\n--b1--\r\n';
const VCF = 'BEGIN:VCARD\r\nVERSION:3.0\r\nN:Example;Anna;;;\r\nFN:Anna Example\r\nORG:Sample Ltd\r\nTITLE:Designer\r\nTEL;TYPE=CELL:+44 7700 900123\r\nEMAIL:anna@example.com\r\nADR;TYPE=HOME:;;12 High Street;Bristol;;BS1 1AA;UK\r\nBDAY:1990-05-17\r\nEND:VCARD\r\nBEGIN:VCARD\r\nVERSION:3.0\r\nFN:Ben Sample\r\nTEL:+44 7700 900456\r\nEND:VCARD\r\n';
const ICS = 'BEGIN:VCALENDAR\r\nVERSION:2.0\r\nBEGIN:VEVENT\r\nUID:1\r\nDTSTART:20250310T090000Z\r\nDTEND:20250310T103000Z\r\nSUMMARY:Team meeting\r\nLOCATION:Room 2\\, first floor\r\nEND:VEVENT\r\nBEGIN:VEVENT\r\nUID:2\r\nDTSTART;VALUE=DATE:20250401\r\nDTEND;VALUE=DATE:20250403\r\nSUMMARY:Trip\r\nEND:VEVENT\r\nEND:VCALENDAR\r\n';
const BOOK: Record<string, string> = {
  'META-INF/container.xml': '<container xmlns="urn:oasis:names:tc:opendocument:xmlns:container"><rootfiles><rootfile full-path="OEBPS/a.opf"/></rootfiles></container>',
  'OEBPS/a.opf': '<package xmlns="http://www.idpf.org/2007/opf" xmlns:dc="http://purl.org/dc/elements/1.1/"><metadata><dc:title>Two Chapters</dc:title><dc:creator>A. Writer</dc:creator><dc:language>en</dc:language></metadata><manifest><item id="b" href="c%202.xhtml"/><item id="a" href="c1.xhtml"/></manifest><spine><itemref idref="a"/><itemref idref="b"/></spine></package>',
  'OEBPS/c1.xhtml': '<html xmlns="http://www.w3.org/1999/xhtml"><head><title>x</title></head><body><h1>One</h1><p>It was a <i>dark</i> night.</p></body></html>',
  'OEBPS/c 2.xhtml': '<html xmlns="http://www.w3.org/1999/xhtml"><body><h1>Two</h1><p>Then came<br/>the morning.</p></body></html>',
};
const WORD: Record<string, string> = {
  'word/document.xml': '<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body><w:p><w:pPr><w:pStyle w:val="Heading1"/></w:pPr><w:r><w:t>Report</w:t></w:r></w:p><w:p><w:r><w:t xml:space="preserve">Sales went </w:t></w:r><w:r><w:rPr><w:b/></w:rPr><w:t>up</w:t></w:r><w:r><w:t xml:space="preserve"> this year.</w:t></w:r></w:p><w:tbl><w:tr><w:tc><w:p><w:r><w:t>Year</w:t></w:r></w:p></w:tc><w:tc><w:p><w:r><w:t>Sum</w:t></w:r></w:p></w:tc></w:tr><w:tr><w:tc><w:p><w:r><w:t>2024</w:t></w:r></w:p></w:tc><w:tc><w:p><w:r><w:t>120</w:t></w:r></w:p></w:tc></w:tr></w:tbl></w:body></w:document>',
  'word/styles.xml': '<w:styles xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:style w:styleId="Heading1"><w:name w:val="heading 1"/></w:style></w:styles>',
};
const NOTEBOOK = JSON.stringify({ cells: [{ cell_type: 'markdown', source: ['# Analysis\n', 'First steps.'] }, { cell_type: 'code', source: ['x = 2\n', 'print(x ** 10)'], outputs: [{ output_type: 'stream', text: ['1024\n'] }] }], metadata: { kernelspec: { language: 'python' } }, nbformat: 4, nbformat_minor: 5 });
const HAR = JSON.stringify({ log: { entries: [['https://example.com/', 'text/html', 200, 5120, 120, 0], ['https://example.com/app.js', 'application/javascript', 200, 90210, 340, 80], ['https://cdn.example.net/photo.jpg', 'image/jpeg', 200, 412000, 610, 90], ['https://example.com/api', 'application/json', 500, 90, 60, 500]].map(([url, mimeType, status, bodySize, time, at]) => ({ startedDateTime: new Date(1.75e12 + Number(at)).toISOString(), time, request: { method: 'GET', url }, response: { status, bodySize, content: { size: Number(bodySize) * 2, mimeType } } })) } });
const CLIPS = 'Walden (Henry David Thoreau)\r\n- Your Highlight on page 12 | Location 170-171 | Added on Friday, January 10, 2025 9:30:00 AM\r\n\r\nSimplify, simplify.\r\n==========\r\nWalden (Henry David Thoreau)\r\n- Your Note on page 12 | Location 171 | Added on Friday, January 10, 2025 9:31:00 AM\r\n\r\nThink about this\r\n==========\r\nEmma (Jane Austen)\r\n- Your Bookmark on Location 300 | Added on Saturday, January 11, 2025 9:31:00 AM\r\n\r\n\r\n==========\r\n';

const specs: Specs = {
  'xlsx-to-csv': {
    files: one('Excel file (.xlsx)', '.xlsx,.xlsm', async () => [await zipped(xlsxParts([{ name: 'People', rows: [['name', 'age', 'code'], ['Anna, B.', '31', '007'], ['Ben', '28', '042']] }, { name: 'Cities', rows: [['city'], ['Oslo']] }], true, true), 'sample.xlsx', XLSX)]),
    fields: [select('d', 'Separator', [[',', 'Comma'], [';', 'Semicolon'], ['\\t', 'Tab'], ['json', 'JSON instead of CSV']]), check('b', 'Byte order mark, so that Excel shows accents', false)],
    run: async ({ files: [f], s, b }) => {
      const sheets = await readXlsx(f);
      const json = s.d === 'json';
      const out = sheets.map((x) => { const body = json ? JSON.stringify(x.rows.slice(1).map((r) => Object.fromEntries(r.map((v, i) => [x.rows[0][i] || colName(i), v]))), null, 2) : (b.b ? '\ufeff' : '') + writeCsv(x.rows, s.d === '\\t' ? '\t' : s.d); return file(`${stem(f.name)}-${x.name.replace(/[^\p{L}\p{N}]+/gu, '-')}.${json ? 'json' : s.d === '\\t' ? 'tsv' : 'csv'}`, body, json ? 'application/json' : 'text/csv'); });
      const show = sheets.find((x) => x.rows.length) ?? sheets[0];
      return { files: out, rows: sheets.slice(0, 50).map((x) => [x.name, `${x.rows.length} rows, ${x.rows[0]?.length ?? 0} columns`]), table: show.rows.length ? { caption: `Start of ${show.name}`, head: show.rows[0].map((h, i) => h || colName(i)), rows: show.rows.slice(1, 30) } : undefined };
    },
    about: {
      seo: 'XLSX to CSV Converter: Every Sheet, Offline',
      intro: 'Convert an Excel file to CSV, TSV or JSON in your browser, one file for each sheet, with dates as 2025-01-31 and formulas as their results.',
      notes: ['Dates and times are recognised by the format of the cell.', 'Numbers are written in full, without the rounding you see in Excel.', 'Colours, charts and merged cells are lost, since CSV holds only text.'],
      faq: [['Does it open old .xls files?', 'No. Save them as .xlsx in Excel or LibreOffice first.'], ['Why are some formulas empty?', 'The file stores no result for them. Open and save it once in Excel.'], HERE],
    },
  },
  'csv-to-xlsx': {
    files: { ...one('CSV files', '.csv,.tsv,.txt,text/csv', async () => [textFile('people.csv', 'name,age,phone\n"Müller, Anna",31,0044123\nBen,28.5,12345678901234567\n')]), multiple: true },
    fields: [check('n', 'Store numbers as numbers', true), check('h', 'First row bold and always visible', true)],
    run: async ({ files, b }) => {
      const sheets = [];
      for (const f of files) sheets.push({ name: stem(f.name), rows: parseDelimited((await readText(f)).replace(/^\ufeff/, '')).rows });
      const most = Math.max(...sheets.map((x) => x.rows.length));
      if (!most) throw new Error('The file holds no rows.');
      if (most > 1048576) throw new Error('Excel can hold at most 1,048,576 rows. Split the file first.');
      const { zipSync } = await loadZip();
      const out = zipSync(Object.fromEntries(Object.entries(xlsxParts(sheets, b.n, b.h)).map(([k, v]) => [k, enc.encode(v)])));
      return { files: [file(`${files.length > 1 ? 'workbook' : stem(files[0].name)}.xlsx`, out as BlobPart, XLSX)], rows: sheets.map((x) => [x.name, `${x.rows.length} rows, ${Math.max(0, ...x.rows.map((r) => r.length))} columns`]) };
    },
    about: {
      seo: 'CSV to Excel Converter: XLSX with Many Sheets',
      intro: 'Turn CSV files into an Excel workbook in your browser, one sheet per file, with correct accents, leading zeros kept and a fixed header row.',
      notes: ['Numbers that start with 0 or have more than 15 digits stay text, so phone and card numbers keep every digit.', 'Dates stay text, so 1/2 never turns into the wrong month.', 'Comma, semicolon and tab are recognised.'],
      faq: [['Why not open the CSV in Excel directly?', 'Excel guesses: it drops leading zeros, turns codes into dates and often breaks accents.'], ['Does it open in Google Sheets and LibreOffice?', 'Yes.'], HERE],
    },
  },
  'docx-to-text': {
    files: one('Word file (.docx)', '.docx', async () => [await zipped(WORD, 'report.docx', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document')]),
    fields: [select('f', 'As', [['txt', 'Plain text'], ['md', 'Markdown']])],
    run: async ({ files: [f], s }) => { const t = docxText(await unzip(f, 'Word file (.docx)'), s.f === 'md'); return { text: t, textLabel: s.f === 'md' ? 'Markdown' : 'Text', file: `${stem(f.name)}.${s.f}`, rows: [['Words', (t.match(/[\p{L}\p{N}]+(?:['’-][\p{L}\p{N}]+)*/gu) ?? []).length], ['Characters', [...t.trim()].length]] }; },
    about: {
      seo: 'DOCX to Text or Markdown Converter',
      intro: 'Get the text out of a Word file without Word: as plain text or as Markdown with headings, bold, italics, lists and tables, in your browser.',
      notes: ['Text that was deleted with tracked changes is left out, and inserted text is kept.', 'Pictures, headers, footers and footnotes are not included.', 'Tables become rows with tabs, or Markdown tables.'],
      faq: [['Can it open .doc files?', 'No. Save the file as .docx first, for example with LibreOffice.'], ['Is the layout kept?', 'No, only the text and its structure.'], HERE],
    },
  },
  'epub-to-text': {
    files: one('EPUB book', '.epub,application/epub+zip', async () => [await zipped(BOOK, 'book.epub', 'application/epub+zip')]),
    fields: [],
    run: async ({ files: [f] }) => {
      const z = await unzip(f, 'EPUB book');
      if (z['META-INF/encryption.xml'] && z['META-INF/rights.xml']) throw new Error('This book has copy protection (DRM) and cannot be read here.');
      const opf = attr(all(xml(z['META-INF/container.xml']), 'rootfile')[0] ?? document.createElement('i'), 'full-path');
      if (!z[opf]) throw new Error('This is not an EPUB book.');
      const pack = xml(z[opf]);
      const dir = opf.includes('/') ? opf.replace(/[^/]*$/, '') : '';
      const items = new Map(all(pack, 'item').map((i) => [i.getAttribute('id'), i.getAttribute('href') ?? '']));
      const chapters = all(pack, 'itemref').flatMap((r) => { const path = decodeURIComponent(new URL(dir + (items.get(r.getAttribute('idref')) ?? ''), 'http://x/').pathname.slice(1)); const t = z[path] ? htmlText(decode(z[path]).text) : ''; return t ? [t] : []; });
      if (!chapters.length) throw new Error('No text was found in this book.');
      const t = `${chapters.join('\n\n\n')}\n`;
      const n = (t.match(/[\p{L}\p{N}]+(?:['’-][\p{L}\p{N}]+)*/gu) ?? []).length;
      const meta = (k: string) => all(pack, k).map((e) => e.textContent?.trim()).filter(Boolean).join(', ') || '–';
      return { files: [file(`${stem(f.name)}.txt`, t, 'text/plain')], text: t.length > 100000 ? `${t.slice(0, 100000)}\n…` : t, textLabel: 'Text', rows: [['Title', meta('title')], ['Author', meta('creator')], ['Language', meta('language')], ['Words', n], ['Chapters', chapters.length], ['Reading time', unit(n / 238 / 60, 'hours', 1)]] };
    },
    about: {
      seo: 'EPUB to Text Converter and Word Counter',
      intro: 'Turn an EPUB e-book into plain text and see title, author, number of words and reading time, all in your browser, for books without copy protection.',
      notes: ['Chapters come in reading order, with empty lines between them.', 'The reading time counts 238 words per minute, the average for adults.', 'Books with copy protection (DRM) cannot be opened.'],
      faq: [['Does it read Kindle files?', 'No. MOBI and AZW are other formats. Calibre turns them into EPUB.'], ['Can I convert text to EPUB?', 'Not here.'], HERE],
    },
  },
  'eml-viewer': {
    files: one('Email (.eml)', '.eml,.mht,.mhtml,message/rfc822', async () => [new File([EML], 'mail.eml')]),
    fields: [],
    run: async ({ files: [f] }) => {
      const b = await bytesOf(f);
      if (b[0] === 0xd0 && b[1] === 0xcf) throw new Error('This is an Outlook .msg file. Save the mail as .eml first.');
      const m = mime(latin(b).replace(/\r\n?/g, '\n'));
      const h = (k: string) => { const v = m.head.get(k) ?? ''; return words(/[\x80-\xff]/.test(v) ? decode(bin(v)).text : v); };
      if (!['from', 'to', 'subject', 'date', 'received'].some((k) => m.head.has(k))) throw new Error('This is not an email. Choose a file that ends in .eml.');
      const leaves: Part[] = [];
      const walk = (p: Part) => (p.parts.length ? p.parts.forEach(walk) : void leaves.push(p));
      walk(m);
      const attached = leaves.filter((p) => /^attachment/i.test(p.head.get('content-disposition') ?? '') || !p.type.startsWith('text/') || p.param('filename', 'content-disposition') || p.param('name'));
      const texts = leaves.filter((p) => !attached.includes(p));
      const read = (p: Part) => td(p.param('charset') || 'utf-8').decode(content(p));
      const main = texts.find((p) => p.type === 'text/plain') ?? texts.find((p) => p.type === 'text/html');
      const body = main ? (main.type === 'text/html' ? htmlText(read(main)) : read(main).trim()) : '';
      const auth = h('authentication-results').match(/\b(spf|dkim|dmarc)=(\w+)/gi);
      const names = attached.map((p, i) => (p.param('filename', 'content-disposition') || p.param('name') || `attachment-${i + 1}`).replace(/[\\/:*?"<>|]|\p{Cc}/gu, '-').slice(0, 150));
      return { rows: [['Subject', h('subject') || '–'], ['From', h('from') || '–'], ['To', h('to') || '–'], ...((h('cc') ? [['Copy to', h('cc')]] : []) as [string, Cell][]), ['Date', h('date') || '–'], ...((h('reply-to') ? [['Answers go to', h('reply-to')]] : []) as [string, Cell][]), ['Attachments', attached.length], ...((auth ? [['Sender checks', auth.join(', ')]] : []) as [string, Cell][])], text: body || '(no text)', textLabel: 'Message', file: `${stem(f.name)}.txt`, files: attached.length ? attached.map((p, i) => file(names[i], content(p) as BlobPart, /^image\/(png|jpeg|gif|webp)$/.test(p.type) ? p.type : 'application/octet-stream')) : undefined };
    },
    about: {
      seo: 'EML Viewer: Open Email Files and Attachments',
      intro: 'Open an .eml file without a mail program: read subject, sender, date and text, and save the attachments. Pictures from the web are never loaded.',
      notes: ['Only text is shown, so tracking pixels and scripts in the mail do nothing.', '“Answers go to” another address than the sender can be a sign of fraud.', 'Outlook’s .msg is another format and cannot be opened.'],
      faq: [['How do I get an .eml file?', 'In Gmail choose “Download message”, and in most programs drag the mail to the desktop.'], ['Is it safe to open attachments?', 'Only when you expected them. The viewer does not check for viruses.'], HERE],
    },
  },
  'vcf-to-csv': {
    files: { ...one('Contacts (.vcf)', '.vcf,text/vcard', async () => [textFile('contacts.vcf', VCF)]), multiple: true },
    fields: [select('f', 'Columns', [['s', 'Simple'], ['g', 'For Google Contacts']])],
    run: async ({ files, s }) => {
      const people: Record<string, string>[] = [];
      for (const f of files) for (const c of blocks(unfold((await readText(f)).replace(/(ENCODING=QUOTED-PRINTABLE[^\n]*)((?:=\r?\n[^\n]*)+)/gi, (_, a: string, b: string) => a + b.replace(/=\r?\n/g, ''))), 'VCARD')) {
        const p: Record<string, string> = {};
        const put = (k: string, v: string) => { if (v.trim()) p[k] = p[k] ? `${p[k]}; ${v.trim()}` : v.trim(); };
        for (const l of c) {
          const raw = /QUOTED-PRINTABLE/.test(l.params) ? quoted(l.value, /CHARSET=([\w-]+)/.exec(l.params)?.[1] ?? 'utf-8') : l.value;
          const v = pieces(raw);
          if (l.name === 'FN') p.name = unescape(raw).trim();
          if (l.name === 'N') { p.last = v[0]?.trim() ?? ''; p.first = v[1]?.trim() ?? ''; }
          if (l.name === 'TEL') put(/CELL|MOBILE/.test(l.params) ? 'mobile' : 'phone', unescape(raw).replace(/^tel:/i, ''));
          if (l.name === 'EMAIL') put('email', unescape(raw));
          if (l.name === 'ORG') p.company = v.filter(Boolean).join(', ');
          if (l.name === 'TITLE') p.title = unescape(raw);
          if (l.name === 'ADR') put('address', v.filter((x) => x.trim()).join(', '));
          if (l.name === 'BDAY') p.birthday = raw.replace(/^(\d{4})(\d\d)(\d\d).*$/, '$1-$2-$3').replace(/T.*$/, '');
          if (l.name === 'URL') put('website', raw);
          if (l.name === 'NOTE') p.note = unescape(raw);
        }
        p.name ||= [p.first, p.last].filter(Boolean).join(' ') || p.company || p.email || '';
        people.push(p);
      }
      if (!people.length) throw new Error('No contacts were found. Choose a file that ends in .vcf.');
      const cols: [string, string, string][] = [['name', 'Name', 'Name'], ['first', 'First name', 'First Name'], ['last', 'Last name', 'Last Name'], ['mobile', 'Mobile', 'Phone 1 - Value'], ['phone', 'Phone', 'Phone 2 - Value'], ['email', 'Email', 'E-mail 1 - Value'], ['company', 'Company', 'Organization Name'], ['title', 'Job title', 'Organization Title'], ['address', 'Address', 'Address 1 - Formatted'], ['birthday', 'Birthday', 'Birthday'], ['website', 'Website', 'Website 1 - Value'], ['note', 'Note', 'Notes']];
      const head = cols.map((c) => c[s.f === 'g' ? 2 : 1]);
      const rows = people.map((p) => cols.map((c) => p[c[0]] ?? ''));
      return { files: [file('contacts.csv', `\ufeff${writeCsv([head, ...rows])}`, 'text/csv')], rows: [['Contacts', people.length], ['With a phone number', people.filter((p) => p.mobile || p.phone).length], ['With an email', people.filter((p) => p.email).length]], table: { caption: 'Contacts', head, rows: rows.slice(0, 200) } };
    },
    about: {
      seo: 'VCF to CSV Converter: Contacts to Excel',
      intro: 'Convert contacts from an iPhone, Android phone or Outlook (.vcf) to a CSV table for Excel or Google Contacts, without sending them anywhere.',
      notes: ['Several numbers or addresses of one person are separated by semicolons.', 'Old vCards of version 2.1 with coded accents are read as well.', 'Photos are left out.'],
      faq: [['How do I export contacts from an iPhone?', 'In iCloud on the web, select all contacts and choose “Export vCard”.'], ['How do I go back from CSV to VCF?', 'With the CSV to VCF converter.'], HERE],
    },
  },
  'csv-to-vcf': {
    files: one('Table with contacts (.csv)', '.csv,.tsv,.txt,text/csv', async () => [textFile('contacts.csv', 'First name,Last name,Mobile,Email,Company,City\nAnna,Müller,+44 7700 900123,anna@example.com,"Sample, Ltd",Bristol\nBen,,07700 900456,,,\n')]),
    fields: [select('v', 'Version', [['3.0', 'vCard 3.0 (works everywhere)'], ['4.0', 'vCard 4.0']])],
    run: async ({ files: [f], s }) => {
      const { rows } = parseDelimited((await readText(f)).replace(/^\ufeff/, ''));
      const kinds: [string, RegExp][] = [['last', /last|sur|family|nachname|^nom$|apellido/], ['first', /first|given|vorname|prénom|prenom/], ['email', /mail/], ['mobile', /mobile|cell|handy|móvil/], ['phone', /phone|tel|number|nummer/], ['title', /title|job|position/], ['company', /company|organi[sz]ation|firm|employer/], ['street', /street|address|straße|strasse/], ['city', /city|town|^ort$|stadt/], ['zip', /zip|post ?code|postal|plz/], ['country', /country|land$/], ['birthday', /birth|bday|geburt/], ['website', /website|url|homepage/], ['note', /note|comment/], ['name', /name|contact/]];
      const used = new Set<string>();
      const map = (rows[0] ?? []).map((h) => { const t = h.trim().toLowerCase(); const k = kinds.find(([k, re]) => re.test(t) && (!used.has(k) || k === 'phone' || k === 'mobile' || k === 'email'))?.[0] ?? ''; used.add(k); return k; });
      if (!['name', 'first', 'last', 'company'].some((k) => used.has(k))) throw new Error('No column with a name was found. The first row must hold headings such as Name, Phone and Email.');
      const cards: string[] = [];
      for (const r of rows.slice(1)) {
        const g = (k: string) => map.flatMap((m, i) => (m === k && r[i]?.trim() ? [r[i].trim()] : []));
        const [first, last] = [g('first')[0] ?? '', g('last')[0] ?? ''];
        const name = g('name')[0] || [first, last].filter(Boolean).join(' ') || g('company')[0] || g('email')[0];
        if (!name) continue;
        const e = escapeV;
        const adr = [g('street')[0], g('city')[0], '', g('zip')[0], g('country')[0]].map((x) => e(x ?? ''));
        const b = g('birthday')[0];
        cards.push(['BEGIN:VCARD', `VERSION:${s.v}`, `N:${first || last ? `${e(last)};${e(first)}` : `${e(name.split(' ').slice(1).join(' '))};${e(name.split(' ')[0])}`};;;`, `FN:${e(name)}`, ...g('company').map((x) => `ORG:${e(x)}`), ...g('title').map((x) => `TITLE:${e(x)}`), ...g('mobile').map((x) => `TEL;TYPE=CELL:${e(x)}`), ...g('phone').map((x) => `TEL;TYPE=VOICE:${e(x)}`), ...g('email').map((x) => `EMAIL:${e(x)}`), ...(adr.some(Boolean) ? [`ADR;TYPE=HOME:;;${adr.join(';')}`] : []), ...(b && /^\d{4}-\d\d-\d\d$/.test(b) ? [`BDAY:${s.v === '4.0' ? b.replace(/-/g, '') : b}`] : []), ...g('website').map((x) => `URL:${x}`), ...g('note').map((x) => `NOTE:${e(x)}`), 'END:VCARD'].map(fold).join('\r\n'));
      }
      if (!cards.length) throw new Error('There are no rows with a name.');
      const names: Record<string, string> = { '': 'not used', first: 'First name', last: 'Last name', name: 'Name', zip: 'Postcode' };
      return { files: [file(`${stem(f.name)}.vcf`, `${cards.join('\r\n')}\r\n`, 'text/vcard')], rows: [['Contacts', cards.length], ['Rows without a name', rows.length - 1 - cards.length]], table: { caption: 'Columns', head: ['Column', 'Used as'], rows: rows[0].map((h, i) => [h, names[map[i]] ?? map[i][0].toUpperCase() + map[i].slice(1)]) } };
    },
    about: {
      seo: 'CSV to VCF Converter: Excel Contacts to Phone',
      intro: 'Turn a table of contacts into a VCF file that iPhone, Android, Outlook and Gmail can import. Columns are recognised by their headings.',
      notes: ['Headings such as Name, First name, Mobile, Phone, Email, Company, Street and City are understood.', 'In Excel, save the sheet as “CSV UTF-8”.', 'Birthdays must be written like 1990-05-17.'],
      faq: [['How do I put it on my phone?', 'Send the file to yourself and open it. The phone offers to add all contacts.'], ['Phone numbers lost their first 0. Why?', 'Excel removed it. Format the column as text before typing, or write +44 and so on.'], HERE],
    },
  },
  'ics-to-csv': {
    files: { ...one('Calendar (.ics)', '.ics,text/calendar', async () => [textFile('calendar.ics', ICS)]), multiple: true },
    fields: [],
    run: async ({ files }) => {
      const rows: string[][] = [];
      let repeated = 0;
      for (const f of files) for (const e of blocks(unfold(await readText(f)), 'VEVENT')) {
        const g = (k: string) => e.find((l) => l.name === k);
        const when = (l?: Line) => { const m = /^(\d{4})(\d\d)(\d\d)(?:T(\d\d)(\d\d)(\d\d)?(Z)?)?/.exec(l?.value ?? ''); return m ? { d: `${m[1]}-${m[2]}-${m[3]}`, t: m[4] ? `${m[4]}:${m[5]}` : '', zone: m[7] ? 'UTC' : /TZID="?([^";:]+)/.exec(l!.params)?.[1] ?? '', at: Date.UTC(+m[1], +m[2] - 1, +m[3], +(m[4] ?? 0), +(m[5] ?? 0)) } : null; };
        const a = when(g('DTSTART'));
        if (!a) continue;
        let b = when(g('DTEND'));
        const dur = /^P(?:(\d+)W)?(?:(\d+)D)?(?:T(?:(\d+)H)?(?:(\d+)M)?)?/.exec(g('DURATION')?.value ?? '');
        if (!b && dur) { const x = new Date(a.at + ((+(dur[1] ?? 0) * 7 + +(dur[2] ?? 0)) * 1440 + +(dur[3] ?? 0) * 60 + +(dur[4] ?? 0)) * 60000); b = { d: x.toISOString().slice(0, 10), t: a.t && x.toISOString().slice(11, 16), zone: a.zone, at: x.getTime() }; }
        // The end of a whole-day event is the day after it.
        if (b && !b.t && b.at > a.at) b = { ...b, d: new Date(b.at - 864e5).toISOString().slice(0, 10) };
        const rule = g('RRULE')?.value ?? '';
        if (rule) repeated++;
        const clean = (k: string) => unescape(g(k)?.value ?? '');
        rows.push([clean('SUMMARY'), a.d, a.t, (b ?? a).d, (b ?? a).t, a.zone, clean('LOCATION'), clean('DESCRIPTION'), rule]);
      }
      if (!rows.length) throw new Error('No events were found. Choose a file that ends in .ics.');
      rows.sort((x, y) => (x[1] + x[2] < y[1] + y[2] ? -1 : 1));
      const head = ['Title', 'Start date', 'Start time', 'End date', 'End time', 'Time zone', 'Place', 'Description', 'Repeats'];
      return { files: [file('calendar.csv', `\ufeff${writeCsv([head, ...rows])}`, 'text/csv')], rows: [['Events', rows.length], ['First', rows[0][1]], ['Last', rows[rows.length - 1][1]]], table: { caption: 'Events', head, rows: rows.slice(0, 200) }, note: repeated ? `${repeated} repeating events are listed once, with their rule in the last column.` : undefined };
    },
    about: {
      seo: 'ICS to CSV Converter: Calendar to Excel',
      intro: 'Turn calendar files (.ics) from Google, Apple or Outlook into a table for Excel, with title, dates, times, time zone, place and description.',
      notes: ['Times are given as they are in the file, with the time zone in its own column.', 'Whole-day events have no time, and their last day is the real last day.', 'Repeating events are not multiplied.'],
      faq: [['How do I export my Google calendar?', 'In the settings of Google Calendar choose “Import and export”. You get a ZIP with one .ics for each calendar.'], ['Can I make an .ics file?', 'Yes, with the calendar event tool.'], HERE],
    },
  },
  'jupyter-notebook-converter': {
    files: one('Notebook (.ipynb)', '.ipynb', async () => [textFile('analysis.ipynb', NOTEBOOK)]),
    fields: [select('f', 'To', [['md', 'Markdown'], ['py', 'Script']]), check('o', 'Include text output', true, { when: (r) => r.f === 'md' })],
    run: async ({ files: [f], s, b }) => {
      interface NbCell { cell_type?: string; source?: string | string[]; input?: string | string[]; outputs?: { text?: string | string[]; data?: Record<string, string | string[]>; ename?: string; evalue?: string }[] }
      let nb: { cells?: NbCell[]; worksheets?: { cells: NbCell[] }[]; metadata?: { kernelspec?: { language?: string }; language_info?: { name?: string; file_extension?: string } } };
      try { nb = JSON.parse(await readText(f)); } catch { throw new Error('This is not a notebook: the file is not valid JSON.'); }
      const cells = nb?.cells ?? nb?.worksheets?.flatMap((w) => w.cells);
      if (!Array.isArray(cells)) throw new Error('This is not a Jupyter notebook.');
      const j = (x?: string | string[]) => (Array.isArray(x) ? x.join('') : String(x ?? ''));
      const lang = nb.metadata?.language_info?.name ?? nb.metadata?.kernelspec?.language ?? 'python';
      const [slash, ext] = [/^(javascript|typescript|java|scala|rust|go|c\+\+|kotlin)$/i.test(lang) ? '//' : '#', nb.metadata?.language_info?.file_extension ?? '.py'];
      const out = cells.map((c) => {
        const src = j(c.source ?? c.input).trimEnd();
        if (s.f === 'py') return c.cell_type === 'code' ? src.replace(/^([%!].*)$/gm, `${slash} $1`) : src.split('\n').map((l) => `${slash} ${l}`.trimEnd()).join('\n');
        if (c.cell_type !== 'code') return src;
        const o = b.o ? (c.outputs ?? []).map((x) => (x.ename ? `${x.ename}: ${x.evalue ?? ''}` : j(x.text ?? x.data?.['text/plain']))).join('').trimEnd() : '';
        // A fence longer than any in the content, so that it cannot end early.
        const fence = (t: string) => '`'.repeat(Math.max(3, ...(t.match(/`+/g) ?? []).map((x) => x.length + 1)));
        return `${fence(src)}${lang}\n${src}\n${fence(src)}${o ? `\n\n${fence(o)}\n${o}\n${fence(o)}` : ''}`;
      }).filter(Boolean).join('\n\n') + '\n';
      return { text: out, textLabel: s.f === 'md' ? 'Markdown' : 'Script', file: `${stem(f.name)}${s.f === 'md' ? '.md' : ext}`, rows: [['Language', lang], ['Code cells', cells.filter((c) => c.cell_type === 'code').length], ['Text cells', cells.filter((c) => c.cell_type !== 'code').length]] };
    },
    about: {
      seo: 'Jupyter Notebook Converter: IPYNB to PY or MD',
      intro: 'Open an .ipynb notebook without Jupyter and turn it into a Python script or Markdown, with or without the text output of the cells.',
      notes: ['In the script, text cells become comments.', 'Lines that start with % or ! work only in Jupyter and are turned into comments.', 'Pictures and interactive output are left out.'],
      faq: [['Can I run the notebook here?', 'No, it is only converted.'], ['What does Jupyter offer itself?', 'jupyter nbconvert --to script file.ipynb does the same on a computer with Jupyter.'], HERE],
    },
  },
  'whatsapp-chat-analyzer': {
    files: one('Exported chat (.txt or .zip)', '.txt,.zip', async () => [textFile('chat.txt', CHAT)]),
    fields: [select('o', 'Dates are written', [['auto', 'Find out by itself'], ['dmy', 'Day first'], ['mdy', 'Month first']])],
    run: async ({ files: [f], s }) => {
      let t = '';
      if (/\.zip$/i.test(f.name)) { const z = await unzip(f, 'exported chat'); const k = Object.keys(z).find((n) => /\.txt$/i.test(n)); if (!k) throw new Error('There is no chat in this ZIP.'); t = decode(z[k]).text; } else t = await readText(f);
      const re = /^[\u200e\u200f\ufeff]*\[?(\d{1,4})[./-](\d{1,2})[./-](\d{2,4}),?\s+(\d{1,2})[:.](\d{2})(?:[:.]\d{2})?[\s\u202f]*([ap]\.?\s?m\.?)?\]?\s*(?:-\s)?([\s\S]*)$/i;
      const raw: { a: number; b: number; c: number; h: number; who: string; text: string }[] = [];
      for (const l of t.split(/\r?\n/)) {
        const m = re.exec(l);
        if (!m) { if (raw.length) raw[raw.length - 1].text += `\n${l}`; continue; }
        const h = m[6] ? (Number(m[4]) % 12) + (/p/i.test(m[6]) ? 12 : 0) : Number(m[4]);
        const x = /^[\u200e\u200f~\s]*([^:\n]{1,60}?): ([\s\S]*)$/.exec(m[7]);
        raw.push({ a: Number(m[1]), b: Number(m[2]), c: Number(m[3]), h, who: x ? x[1] : '', text: x ? x[2] : m[7] });
      }
      const msgs = raw.filter((x) => x.who);
      if (!msgs.length) throw new Error('No messages were found. Export the chat in WhatsApp without media and choose that file.');
      const iso = msgs[0].a > 31;
      const us = s.o === 'mdy' || (s.o === 'auto' && !iso && msgs.some((x) => x.b > 12));
      const days = new Map<string, number>();
      const [people, chars, media, hours, weekdays, emoji, vocab] = Array.from({ length: 7 }, () => new Map<string, number>());
      for (const x of msgs) {
        const y = iso ? x.a : x.c < 100 ? 2000 + x.c : x.c;
        const [mo, d] = iso ? [x.b, x.c] : us ? [x.a, x.b] : [x.b, x.a];
        const at = new Date(Date.UTC(y, mo - 1, d));
        if (Number.isNaN(at.getTime())) continue;
        add(days, at.toISOString().slice(0, 10));
        add(weekdays, String(at.getUTCDay()));
        add(hours, String(x.h));
        add(people, x.who);
        if (/^[\u200e]*(<[^>]+>|\S+ (omitted|weggelassen|omitido|omis)|.*\((file attached|Datei angehängt)\))\s*$/i.test(x.text)) { add(media, x.who); continue; }
        add(chars, x.who, (x.text.match(/[\p{L}\p{N}]+/gu) ?? []).length);
        for (const e of x.text.match(/\p{Regional_Indicator}{2}|\p{Extended_Pictographic}(?:\ufe0f|\p{Emoji_Modifier})?(?:\u200d\p{Extended_Pictographic}(?:\ufe0f|\p{Emoji_Modifier})?)*/gu) ?? []) add(emoji, e);
        for (const w of x.text.toLowerCase().replace(/https?:\S+/g, '').match(/\p{L}{4,}/gu) ?? []) add(vocab, w);
      }
      const total = msgs.length;
      const dates = [...days.keys()].sort();
      const names = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
      return {
        rows: [['Messages', total], ['People', people.size], ['From', dates[0]], ['To', dates[dates.length - 1]], ['Days with messages', days.size], ['Busiest day', `${top(days, 1)[0][0]} (${top(days, 1)[0][1]})`], ['Busiest weekday', names[Number(top(weekdays, 1)[0][0])]], ['Top emoji', top(emoji, 8).map(([e, n]) => `${e} ${n}`).join('  ') || 'none'], ['Top words', top(vocab, 12).map(([w]) => w).join(', ') || 'none']],
        table: { caption: 'People', head: ['Name', 'Messages', 'Share', 'Words for each', 'Media'], rows: top(people, 100).map(([w, n]) => [w, n, unit((n / total) * 100, '%', 1), fix((chars.get(w) ?? 0) / Math.max(1, n - (media.get(w) ?? 0)), 1), media.get(w) ?? 0]) },
        svg: bars(Array.from({ length: 24 }, (_, i) => [String(i), hours.get(String(i)) ?? 0]), 'Messages by hour of the day'),
      };
    },
    about: {
      seo: 'WhatsApp Chat Analyzer: Who Writes the Most?',
      intro: 'Analyse an exported WhatsApp chat: messages per person, busiest hours and days, favourite emoji and words. The chat never leaves your device.',
      notes: ['Export a chat in WhatsApp under “More” and “Export chat”, without media.', 'Android and iPhone files work, with 12- and 24-hour times.', 'Only the last 40,000 messages or so are exported by WhatsApp.'],
      faq: [['Can the others see that I do this?', 'No. The export and the analysis happen only on your side.'], ['Day and month are mixed up. What now?', 'Choose how dates are written at the top. It is guessed from days above 12.'], ['Is my chat uploaded?', 'No. It is read in this tab, which also works offline.']],
    },
  },
  'kindle-highlights-converter': {
    files: one('My Clippings.txt', '.txt', async () => [textFile('My Clippings.txt', CLIPS)]),
    fields: [select('f', 'As', [['md', 'Markdown'], ['csv', 'CSV'], ['txt', 'Plain text']]), text('b', 'Only books that contain', '', { optional: true }), check('d', 'Leave out repeated highlights', true)],
    run: async ({ files: [f], s, b }) => {
      const books = new Map<string, { kind: string; where: string; text: string; when: string }[]>();
      for (const c of (await readText(f)).replace(/\r\n?/g, '\n').split(/\n?={8,}\n?/)) {
        const [title, meta, , ...rest] = c.replace(/^[\ufeff\n]+/, '').split('\n');
        const t = rest.join('\n').trim();
        if (!title || !meta?.trimStart().startsWith('-') || !t) continue;
        const bits = meta.replace(/^\s*-\s*/, '').split('|').map((x) => x.trim());
        const kind = /note|notiz|nota/i.test(bits[0]) ? 'note' : 'highlight';
        const where = [/(?:page|seite|página)\s+([\divxlc-]+)/i.exec(meta)?.[1], /(?:location|position|posición|loc\.)\s+([\d-]+)/i.exec(meta)?.[1]];
        const name = title.trim();
        if (!books.has(name)) books.set(name, []);
        books.get(name)!.push({ kind, where: where[0] ? `page ${where[0]}` : where[1] ? `location ${where[1]}` : '', text: t, when: bits[bits.length - 1].replace(/^(Added on|Hinzugefügt am)\s*/i, '') });
      }
      if (!books.size) throw new Error('No highlights were found. Choose the file “My Clippings.txt” from your Kindle.');
      const list = [...books].filter(([n]) => n.toLowerCase().includes(s.b.trim().toLowerCase()));
      if (!list.length) throw new Error('No book has that in its title.');
      // Changing a highlight leaves the old one in the file, so keep only the one that contains it.
      const clean = list.map(([n, h]) => [n, b.d ? h.filter((x, i) => !h.some((y, j) => j !== i && y.kind === x.kind && y.text.includes(x.text) && (y.text !== x.text || j > i))) : h] as const);
      const out = s.f === 'csv' ? writeCsv([['book', 'kind', 'place', 'text', 'added'], ...clean.flatMap(([n, h]) => h.map((x) => [n, x.kind, x.where, x.text, x.when]))]) : clean.map(([n, h]) => (s.f === 'md' ? `## ${n}\n\n${h.map((x) => (x.kind === 'note' ? `**Note:** ${x.text}` : `> ${x.text.replace(/\n/g, '\n> ')}`) + (x.where ? ` (${x.where})` : '')).join('\n\n')}` : `${n}\n\n${h.map((x) => x.text).join('\n\n')}`)).join('\n\n\n') + '\n';
      const n = clean.reduce((a, [, h]) => a + h.length, 0);
      return { text: out, textLabel: 'Result', file: `highlights.${s.f}`, rows: [['Books', list.length], ['Highlights and notes', n], ['Left out as repeated', list.reduce((a, [, h]) => a + h.length, 0) - n]], table: { caption: 'Books', head: ['Book', 'Entries'], rows: clean.map(([a, h]) => [a, h.length]) } };
    },
    about: {
      seo: 'Kindle Highlights Export: My Clippings to Text',
      intro: 'Turn “My Clippings.txt” from a Kindle into tidy notes by book, as Markdown, CSV or text, without the doubles that changed highlights leave.',
      notes: ['Connect the Kindle by USB. The file is in the folder “documents”.', 'Bookmarks have no text and are left out.', 'Markdown suits Obsidian and Notion, and CSV suits Excel and Anki.'],
      faq: [['Some highlights are missing. Why?', 'Publishers limit how much of a book may be saved in the file.'], ['Does it work with the Kindle app?', 'No. The app has its own export in the notebook view.'], HERE],
    },
  },
  'har-file-analyzer': {
    files: one('HAR file', '.har,.json', async () => [textFile('page.har', HAR)]),
    fields: [select('o', 'Sort by', [['t', 'Slowest'], ['s', 'Largest'], ['a', 'Order of loading']]), text('q', 'Only addresses that contain', '', { optional: true })],
    run: async ({ files: [f], s }) => {
      interface Entry { startedDateTime?: string; time?: number; request?: { method?: string; url?: string }; response?: { status?: number; bodySize?: number; _transferSize?: number; content?: { size?: number; mimeType?: string } } }
      let list: Entry[];
      try { list = JSON.parse(await readText(f)).log.entries; } catch { throw new Error('This is not a HAR file.'); }
      if (!Array.isArray(list) || !list.length) throw new Error('There are no requests in this HAR file.');
      const r = list.map((e) => { const url = String(e.request?.url ?? ''); const z = e.response?._transferSize ?? -1; const n = z >= 0 ? z : Math.max(0, e.response?.bodySize ?? 0); let host = ''; try { host = new URL(url).host; } catch { host = '?'; } const mt = e.response?.content?.mimeType ?? ''; return { url, host, method: e.request?.method ?? '', status: e.response?.status ?? 0, n, time: Math.max(0, Number(e.time) || 0), at: Date.parse(e.startedDateTime ?? '') || 0, kind: /javascript|ecmascript/.test(mt) ? 'Script' : /css/.test(mt) ? 'Style' : /image/.test(mt) ? 'Image' : /font/.test(mt) ? 'Font' : /html/.test(mt) ? 'Page' : /json|xml/.test(mt) ? 'Data' : /video|audio/.test(mt) ? 'Media' : 'Other' }; });
      const start = Math.min(...r.map((x) => x.at));
      const kinds = [...new Set(r.map((x) => x.kind))].map((k) => { const l = r.filter((x) => x.kind === k); return `${k}: ${l.length} (${fix(l.reduce((a, x) => a + x.n, 0) / 1000, 0)} KB)`; });
      const q = s.q.trim().toLowerCase();
      const shown = r.filter((x) => x.url.toLowerCase().includes(q)).sort((a, b) => (s.o === 't' ? b.time - a.time : s.o === 's' ? b.n - a.n : a.at - b.at));
      const bad = r.filter((x) => x.status >= 400 || !x.status).length;
      return { rows: [['Requests', r.length], ['Transferred', size(r.reduce((a, x) => a + x.n, 0))], ['Time from first to last', unit((Math.max(...r.map((x) => x.at + x.time)) - start) / 1000, 's', 2)], ['Failed', bad], ['Hosts', new Set(r.map((x) => x.host)).size], ['By kind', kinds.join(', ')]], table: { caption: 'Requests', head: ['Address', 'Status', 'Kind', 'Size', 'Time (ms)', 'Start (ms)'], rows: shown.slice(0, 300).map((x) => [x.url.length > 120 ? `${x.url.slice(0, 117)}…` : x.url, x.status || 'none', x.kind, size(x.n), fix(x.time, 0), fix(x.at - start, 0)]) }, note: 'HAR files can hold cookies and passwords. Clean them before you send them to anybody.' };
    },
    about: {
      seo: 'HAR File Analyzer: See Slow and Large Requests',
      intro: 'Open a HAR file and see its requests by time, size or order, with errors, hosts and totals by kind, without uploading cookies or tokens.',
      notes: ['Save one in the network tab of the browser’s developer tools.', 'The size is what went over the network, if the file has it.', 'Reload the page with the tab open and the cache off to catch everything.'],
      faq: [['Is it risky to share a HAR file?', 'Yes. It can hold session cookies with which others can log in as you. Newer browsers remove them on export unless you ask for them.'], ['What does status “none” mean?', 'The request was blocked or broken off.'], HERE],
    },
  },
  'gpx-analyzer': {
    files: one('Track (.gpx or .tcx)', '.gpx,.tcx', async () => [textFile('lake.gpx', GPX)]),
    fields: [num('e', 'Ignore height changes below (m)', 3, { min: 0, max: 50 }), select('u', 'Units', [['k', 'Kilometres'], ['m', 'Miles']])],
    run: async ({ files: [f], n, s }) => {
      let d: Document;
      try { d = xml(await bytesOf(f)); } catch { throw new Error('This is not a GPX or TCX file.'); }
      const sub = (e: Element, k: string) => all(e, k)[0]?.textContent ?? '';
      const groups = [...all(d, 'trkseg'), ...all(d, 'rte'), ...all(d, 'Track')].map((g) => [...all(g, 'trkpt'), ...all(g, 'rtept')].map((p) => ({ lat: Number(p.getAttribute('lat')), lon: Number(p.getAttribute('lon')), ele: parseFloat(sub(p, 'ele')), t: Date.parse(sub(p, 'time')) })).concat(all(g, 'Trackpoint').filter((p) => all(p, 'LatitudeDegrees')[0]).map((p) => ({ lat: Number(sub(p, 'LatitudeDegrees')), lon: Number(sub(p, 'LongitudeDegrees')), ele: parseFloat(sub(p, 'AltitudeMeters')), t: Date.parse(sub(p, 'Time')) }))).filter((p) => Math.abs(p.lat) <= 90 && Math.abs(p.lon) <= 180)).filter((g) => g.length > 1);
      if (!groups.length) throw new Error('No track was found in this file.');
      const rad = Math.PI / 180;
      const far = (a: { lat: number; lon: number }, b: { lat: number; lon: number }) => { const h = Math.sin(((b.lat - a.lat) * rad) / 2) ** 2 + Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin(((b.lon - a.lon) * rad) / 2) ** 2; return 2 * 6371008.8 * Math.asin(Math.min(1, Math.sqrt(h))); };
      let [dist, up, down, moving, fast] = [0, 0, 0, 0, 0];
      const line: { d: number; ele: number }[] = [];
      for (const g of groups) {
        let ref = NaN;
        g.forEach((p, i) => {
          if (i) { const x = far(g[i - 1], p); dist += x; const dt = (p.t - g[i - 1].t) / 1000; if (dt > 0) { const v = x / dt; if (v > 0.3) moving += dt; if (dt >= 1 && v > fast && v < 350) fast = v; } }
          if (Number.isFinite(p.ele)) { line.push({ d: dist, ele: p.ele }); if (Number.isNaN(ref)) ref = p.ele; else if (Math.abs(p.ele - ref) >= Math.max(0.01, n.e)) { if (p.ele > ref) up += p.ele - ref; else down += ref - p.ele; ref = p.ele; } }
        });
      }
      const pts = groups.flat();
      const times = pts.map((p) => p.t).filter(Number.isFinite);
      const total = times.length > 1 ? (Math.max(...times.slice(0, 1), times[times.length - 1]) - times[0]) / 1000 : 0;
      const [k, name] = s.u === 'k' ? [1000, 'km'] : [1609.344, 'mi'];
      const hms = (x: number) => `${Math.floor(x / 3600)}:${String(Math.floor(x / 60) % 60).padStart(2, '0')}:${String(Math.floor(x % 60)).padStart(2, '0')}`;
      const rows: NonNullable<Out['rows']> = [['Distance', unit(dist / k, name, 2)]];
      if (line.length) { const el = line.map((p) => p.ele); const [lo, hi] = [el.reduce((a, b) => Math.min(a, b)), el.reduce((a, b) => Math.max(a, b))]; rows.push(['Climb', unit(up, 'm', 0)], ['Descent', unit(down, 'm', 0)], ['Lowest and highest', `${fix(lo, 0)} m and ${fix(hi, 0)} m`]); }
      if (total > 0) { const m = moving || total; const pace = m / (dist / k || 1); rows.push(['Total time', hms(total)], ['Time moving', hms(moving)], ['Average speed moving', unit((dist / k / m) * 3600, `${name}/h`, 1)], ['Pace', `${Math.floor(Math.round(pace) / 60)}:${String(Math.round(pace) % 60).padStart(2, '0')} per ${name}`]); }
      rows.push(['Points', pts.length]);
      // The map: longitudes shrink towards the poles.
      const [la, lo] = [pts.map((p) => p.lat), pts.map((p) => p.lon)];
      const ext = (x: number[]) => [x.reduce((a, b) => Math.min(a, b)), x.reduce((a, b) => Math.max(a, b))];
      const [[y0, y1], [x0, x1]] = [ext(la), ext(lo)];
      const cos = Math.cos(((y0 + y1) / 2) * rad);
      const z = Math.min(620 / ((x1 - x0) * cos || 1e-9), 300 / (y1 - y0 || 1e-9), 1e7);
      const [ox, oy] = [(680 - (x1 - x0) * cos * z) / 2, (340 - (y1 - y0) * z) / 2];
      const step = Math.max(1, Math.floor(pts.length / 3000));
      const at = (p: { lat: number; lon: number }) => `${fix(ox + (p.lon - x0) * cos * z, 1)} ${fix(oy + (y1 - p.lat) * z, 1)}`;
      const map = groups.map((g) => `<polyline points="${g.filter((_, i) => i % step === 0 || i === g.length - 1).map(at).join(' ')}" fill="none" stroke="#1f7a99" stroke-width="3" stroke-linejoin="round"/>`).join('');
      const ends = `<circle cx="${at(pts[0]).replace(' ', '" cy="')}" r="6" fill="#2a9d5b"/><circle cx="${at(pts[pts.length - 1]).replace(' ', '" cy="')}" r="4" fill="#c8283c"/>`;
      let profile = '';
      if (line.length > 1 && dist) { const [e0, e1] = ext(line.map((p) => p.ele)); const q = Math.max(1, Math.floor(line.length / 1000)); profile = `<path d="M30 460 ${line.filter((_, i) => i % q === 0 || i === line.length - 1).map((p) => `L${fix(30 + (p.d / dist) * 620, 1)} ${fix(455 - ((p.ele - e0) / (e1 - e0 || 1)) * 80, 1)}`).join(' ')} L650 460 Z" fill="#1f7a99" fill-opacity=".25" stroke="#1f7a99"/><text x="30" y="365">${fix(e1, 0)} m</text><text x="30" y="475">0</text><text x="650" y="475" text-anchor="end">${fix(dist / k, 1)} ${name}</text>`; }
      return { rows, svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 680 ${profile ? 485 : 340}" font-family="sans-serif" font-size="12" fill="#333"><title>Track and height profile</title><rect width="680" height="485" fill="#fff"/>${map}${ends}${profile}</svg>`, note: total > 0 ? undefined : 'The file has no times, so speed cannot be given.' };
    },
    about: {
      seo: 'GPX Analyzer: Distance, Climb, Pace, Profile',
      intro: 'Open a GPX or TCX track and see distance, climb, time moving, speed and pace, with the route and a height profile, without uploading where you were.',
      notes: ['Small height changes are noise from the GPS. Ignoring those below 3 m gives realistic climbs.', 'The green dot is the start and the red one the end.', 'Standing still, below 1 km/h, does not count as moving.'],
      faq: [['Why does another app show a different climb?', 'Each smooths the heights in its own way, and some take them from a map.'], ['Is there a map behind the track?', 'No. Loading one would tell a map service where you were.'], HERE],
    },
  },
  'access-log-analyzer': {
    files: one('Access log', '.log,.txt,.gz', async () => [textFile('access.log', LOG)], 300),
    fields: [text('q', 'Only lines that contain', '', { optional: true }), check('b', 'Leave out bots', false)],
    run: async ({ files: [f], s, b }) => {
      let bytes = await bytesOf(f);
      if (bytes[0] === 0x1f && bytes[1] === 0x8b) try { bytes = (await loadZip()).gunzipSync(bytes) as typeof bytes; } catch { throw new Error('The compressed file is damaged.'); }
      const re = /^(?:\S+:\d+ )?(\S+) \S+ .*?\[(\d\d)\/(\w{3})\/(\d{4}):(\d\d)[^\]]*\] "(?:([A-Z]+) )?((?:[^"\\]|\\.)*?)(?: HTTP\/[\d.]+)?" (\d{3}) (\d+|-)(?: "((?:[^"\\]|\\.)*)" "((?:[^"\\]|\\.)*)")?/;
      const [ips, paths, codes, refs, agents, missing, hours] = Array.from({ length: 7 }, () => new Map<string, number>());
      let [n, bytesOut, skipped, bots] = [0, 0, 0, 0];
      const [first, last] = [{ v: '' }, { v: '' }];
      const q = s.q.trim().toLowerCase();
      for (const l of new TextDecoder().decode(bytes).split('\n')) {
        if (!l.trim() || (q && !l.toLowerCase().includes(q))) continue;
        const m = re.exec(l);
        if (!m) { skipped++; continue; }
        const ua = m[11] ?? '';
        const bot = /bot|crawl|spider|slurp|curl|wget|python|scan|monitor/i.test(ua);
        if (bot) bots++;
        if (bot && b.b) continue;
        n++;
        add(ips, m[1]);
        add(hours, String(Number(m[5])));
        const path = m[7].replace(/\?.*$/, '').slice(0, 150) || '–';
        add(paths, path);
        add(codes, m[8]);
        if (m[8] === '404') add(missing, path);
        if (m[9] !== '-') bytesOut += Number(m[9]);
        if (m[10] && m[10] !== '-') add(refs, m[10].slice(0, 150));
        add(agents, bot ? /[\w-]*(?:bot|crawl|spider)[\w-]*|curl|wget|python/i.exec(ua)?.[0] ?? 'Bot' : /Edg/.test(ua) ? 'Edge' : /OPR/.test(ua) ? 'Opera' : /Firefox/.test(ua) ? 'Firefox' : /Chrome|CriOS/.test(ua) ? 'Chrome' : /Safari/.test(ua) ? 'Safari' : ua ? 'Other' : 'Not given');
        const day = `${m[2]} ${m[3]} ${m[4]}`;
        first.v ||= day;
        last.v = day;
      }
      if (!n) throw new Error(skipped ? 'No line has the common or combined log format of Apache and Nginx.' : 'No line matches.');
      const sect = (name: string, m: Map<string, number>, k: number) => top(m, k).map(([v, c]): Cell[] => [name, v, c, unit((c / n) * 100, '%', 1)]);
      return { rows: [['Requests', n], ['Addresses', ips.size], ['Sent', size(bytesOut)], ['Errors (4xx and 5xx)', [...codes].reduce((a, [c, k]) => a + (Number(c) >= 400 ? k : 0), 0)], ['From bots', bots], ['Days', first.v === last.v ? first.v : `${first.v} to ${last.v}`]], table: { caption: 'Most frequent', head: ['Kind', 'Value', 'Requests', 'Share'], rows: [...sect('Page', paths, 15), ...sect('Address', ips, 10), ...sect('Status', codes, 10), ...sect('Not found', missing, 10), ...sect('Came from', refs, 10), ...sect('Browser', agents, 10)] }, svg: bars(Array.from({ length: 24 }, (_, i) => [String(i), hours.get(String(i)) ?? 0]), 'Requests by hour'), note: skipped ? `${skipped} lines were not understood and are left out.` : undefined };
    },
    about: {
      seo: 'Access Log Analyzer for Apache and Nginx',
      intro: 'Read an Apache or Nginx access log in your browser: top pages, addresses, status codes, missing pages, referrers, bots and requests by hour.',
      notes: ['It reads the common and combined formats, also compressed as .gz.', 'IP addresses are personal data. Here they stay on your computer.', 'Bots are recognised by the name they give, which bad ones do not.'],
      faq: [['How large may the log be?', 'Up to 300 MB, if your computer has enough memory.'], ['How do I see why a page is slow?', 'Not from this log. It has no times unless the server is set up to write them.'], HERE],
    },
  },
};

export default specs;
