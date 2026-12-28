import { parseDelimited } from '../utils/csvTable';
import { crc32 } from '../utils/pixels';
import { loadZip, uniqueNames, zipFiles } from '../utils/zip';
import { area, check, fix, num, pos, select, text, unit, type Cell, type Out, type Specs } from './engine';

export const bytesOf = async (f: Blob) => new Uint8Array(await f.arrayBuffer());
export const size = (n: number): Cell => { const [u, d] = n >= 1e9 ? ['GB', 1e9] : n >= 1e6 ? ['MB', 1e6] : n >= 1e3 ? ['KB', 1e3] : ['bytes', 1]; return { show: `${fix(n / (d as number), d === 1 ? 0 : 2)} ${u}`, copy: String(n) }; };
export const file = (name: string, body: BlobPart, type = 'application/octet-stream') => ({ name, blob: new Blob([body], { type }) });
export const textFile = (name: string, s: string, type = 'text/plain') => new File([s], name, { type });
export const ANY = { accept: '*', label: 'File', maxMB: 500 };
export const HERE: [string, string] = ['Are my files uploaded?', 'No. They are read in this tab and never leave your device, so it also works offline.'];
const hex = (b: Uint8Array) => Array.from(b, (x) => x.toString(16).padStart(2, '0')).join('');
const stem = (name: string) => name.replace(/(?!^)\.[^.]*$/, '');
const ending = (name: string) => /(?!^)\.([^.]*)$/.exec(name)?.[1].toLowerCase() ?? '';

/** Text from bytes: by its byte order mark, else UTF-8 when valid, else Windows-1252. */
export function decode(b: Uint8Array, wanted = 'auto'): { text: string; encoding: string; bom: boolean } {
  const mark = b[0] === 0xef && b[1] === 0xbb && b[2] === 0xbf ? 'utf-8' : b[0] === 0xff && b[1] === 0xfe ? 'utf-16le' : b[0] === 0xfe && b[1] === 0xff ? 'utf-16be' : '';
  let encoding = wanted;
  if (wanted === 'auto') {
    encoding = mark;
    if (!encoding) try { return { text: new TextDecoder('utf-8', { fatal: true }).decode(b), encoding: 'utf-8', bom: false }; } catch { encoding = 'windows-1252'; }
  }
  return { text: new TextDecoder(encoding).decode(b), encoding, bom: Boolean(mark) };
}
export const readText = async (f: File) => decode(await bytesOf(f)).text;
const MIME: Record<string, string> = { txt: 'text/plain', csv: 'text/csv', json: 'application/json', html: 'text/plain', svg: 'image/svg+xml', png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', gif: 'image/gif', webp: 'image/webp', pdf: 'application/pdf', mp3: 'audio/mpeg', wav: 'audio/wav', mp4: 'video/mp4', zip: 'application/zip' };
const typed = (name: string, b: Uint8Array) => file(name, b as BlobPart, MIME[ending(name)] ?? 'application/octet-stream');
const flat = (p: string) => p.split('/').filter((x) => x && x !== '..' && x !== '.').join('_');

/** What a file really is, from its first bytes. */
async function identify(b: Uint8Array): Promise<{ ends: string; kind: string; /** Any ending will do. */ any?: boolean }> {
  const { SIG } = await import('./reference');
  const hits = SIG.filter((r) => String(r[1]).split(' ').every((h, i) => h === '??' || b[Number(r[2]) + i] === parseInt(h, 16))).sort((x, y) => String(y[1]).length - String(x[1]).length);
  if (hits[0]) {
    const [ends, , , kind] = hits[0].map(String);
    if (ends.startsWith('zip,')) {
      const head = new TextDecoder('latin1').decode(b.subarray(0, 4000)) + new TextDecoder('latin1').decode(b.subarray(-4000));
      for (const [has, e, k] of [['word/', 'docx', 'Word document'], ['xl/', 'xlsx', 'Excel workbook'], ['ppt/', 'pptx', 'PowerPoint presentation'], ['application/epub+zip', 'epub', 'EPUB book'], ['opendocument.text', 'odt', 'OpenDocument text'], ['opendocument.spreadsheet', 'ods', 'OpenDocument spreadsheet'], ['AndroidManifest.xml', 'apk', 'Android app'], ['META-INF/MANIFEST.MF', 'jar', 'Java archive']]) if (head.includes(has)) return { ends: e, kind: k };
      return { ends: 'zip', kind: 'ZIP archive' };
    }
    return { ends, kind };
  }
  if (!b.length) return { ends: '', kind: 'Empty file' };
  const head = b.subarray(0, 65536);
  if (head.includes(0) && !(b[0] === 0xff && b[1] === 0xfe) && !(b[0] === 0xfe && b[1] === 0xff)) return { ends: '', kind: 'Unknown binary data' };
  const { text: t, encoding } = decode(b.length > 2e6 ? head : b);
  const s = t.trimStart();
  for (const [re, e, k] of [[/^<!doctype html|^<html/i, 'html', 'HTML page'], [/^(<\?xml[^>]*>\s*)?(<!--[\s\S]*?-->\s*)?<svg/i, 'svg', 'SVG image'], [/^<\?xml/i, 'xml', 'XML document'], [/^\{\\rtf/, 'rtf', 'Rich text'], [/^#!/, 'sh', 'Script'], [/^BEGIN:VCARD/i, 'vcf', 'Contacts (vCard)'], [/^BEGIN:VCALENDAR/i, 'ics', 'Calendar'], [/^-----BEGIN/, 'pem', 'Key or certificate'], [/^WEBVTT/, 'vtt', 'WebVTT subtitles'], [/^\d+\r?\n\d\d:\d\d:\d\d,\d{3} -->/, 'srt', 'SubRip subtitles']] as [RegExp, string, string][]) if (re.test(s)) return { ends: e, kind: k, any: e === 'sh' };
  if (/^[[{]/.test(s)) try { JSON.parse(t); return { ends: 'json', kind: 'JSON data' }; } catch { /* plain text then */ }
  return { ends: 'txt', kind: `Plain text (${encoding.toUpperCase()})`, any: true };
}

const CUE = /(\d{1,3}:)?(\d{1,2}):(\d{2})[.,](\d{1,3})\s*-->\s*(\d{1,3}:)?(\d{1,2}):(\d{2})[.,](\d{1,3})([^\n]*)/;
interface Cue { from: number; to: number; text: string }
function readCues(t: string): Cue[] {
  const cues: Cue[] = [];
  for (const block of t.replace(/\r\n?/g, '\n').split(/\n[ \t]*\n+/)) {
    const m = CUE.exec(block);
    if (!m) continue;
    const ms = (h: string | undefined, a: string, s: string, f: string) => (parseInt(h ?? '0', 10) * 3600 + Number(a) * 60 + Number(s)) * 1000 + Number(f.padEnd(3, '0'));
    cues.push({ from: ms(m[1], m[2], m[3], m[4]), to: ms(m[5], m[6], m[7], m[8]), text: block.slice(m.index + m[0].length).replace(/^\n/, '').trimEnd() });
  }
  if (!cues.length) throw new Error('No subtitles were found. Choose an SRT or VTT file.');
  return cues;
}
const stamp = (ms: number, dot: string) => { const t = Math.max(0, Math.round(ms)); const p = (n: number, k = 2) => String(n).padStart(k, '0'); return `${p(Math.floor(t / 3600000))}:${p(Math.floor(t / 60000) % 60)}:${p(Math.floor(t / 1000) % 60)}${dot}${p(t % 1000, 3)}`; };
const writeSrt = (c: Cue[]) => `${c.map((x, i) => `${i + 1}\n${stamp(x.from, ',')} --> ${stamp(x.to, ',')}\n${x.text}`).join('\n\n')}\n`;
const writeVtt = (c: Cue[]) => `WEBVTT\n\n${c.map((x) => `${stamp(x.from, '.')} --> ${stamp(x.to, '.')}\n${x.text}`).join('\n\n')}\n`;
const plain = (t: string) => t.replace(/<[^>]+>|\{\\[^}]*\}/g, '');
const SRT = '1\n00:00:01,000 --> 00:00:03,500\nHello and welcome.\n\n2\n00:00:04,000 --> 00:00:07,250\n<i>This is a sample</i>\nwith two lines.\n';
const subs = { accept: '.srt,.vtt,text/vtt', label: 'Subtitles', maxMB: 20, sample: async () => [textFile('sample.srt', SRT)] };

const quoteCsv = (v: string, d = ',') => (v.includes(d) || /["\n\r]|^\s|\s$/.test(v) ? `"${v.replace(/"/g, '""')}"` : v);
export const writeCsv = (rows: string[][], d = ',') => rows.map((r) => r.map((c) => quoteCsv(c, d)).join(d)).join('\n') + '\n';
const csvs = { accept: '.csv,.tsv,.txt,text/csv', label: 'CSV', maxMB: 200 };

/** ustar, with the long names of GNU and pax archives. */
function readTar(b: Uint8Array): { name: string; data: Uint8Array; folder: boolean }[] {
  const out = [];
  const str = (at: number, n: number) => { const s = b.subarray(at, at + n); const z = s.indexOf(0); return new TextDecoder().decode(z < 0 ? s : s.subarray(0, z)); };
  let long = '';
  for (let at = 0; at + 512 <= b.length && b[at]; ) {
    let sum = 0;
    for (let i = 0; i < 512; i++) sum += i >= 148 && i < 156 ? 32 : b[at + i];
    if (parseInt(str(at + 148, 8).trim(), 8) !== sum) throw new Error('This is not a TAR archive, or it is damaged.');
    const n = b[at + 124] & 0x80 ? b.subarray(at + 128, at + 136).reduce((a, x) => a * 256 + x, 0) : parseInt(str(at + 124, 12).trim() || '0', 8);
    const type = String.fromCharCode(b[at + 156] || 48);
    const data = b.subarray(at + 512, at + 512 + n);
    if (data.length < n) throw new Error('The archive ends too early. It may be incomplete.');
    if (type === 'L') long = str(at + 512, n);
    else if (type === 'x') long = /\d+ path=([^\n]*)\n/.exec(new TextDecoder().decode(data))?.[1] ?? long;
    else {
      const prefix = str(at + 257, 5) === 'ustar' ? str(at + 345, 155) : '';
      if (/[057]/.test(type)) out.push({ name: long || (prefix ? `${prefix}/` : '') + str(at, 100), data, folder: type === '5' });
      long = '';
    }
    at += 512 + Math.ceil(n / 512) * 512;
  }
  return out;
}
function writeTar(files: { name: string; data: Uint8Array; time: number }[]): Uint8Array {
  const parts: Uint8Array[] = [];
  const header = (name: string, n: number, type: string, time: number) => {
    const h = new Uint8Array(512);
    const put = (at: number, s: string | Uint8Array) => h.set(typeof s === 'string' ? new TextEncoder().encode(s) : s, at);
    put(0, new TextEncoder().encode(name).subarray(0, 100));
    put(100, '0000644\0');
    put(108, '0000000\0');
    put(116, '0000000\0');
    put(124, `${n.toString(8).padStart(11, '0')}\0`);
    put(136, `${Math.max(0, Math.floor(time / 1000)).toString(8).padStart(11, '0')}\0`);
    put(148, '        ');
    put(156, type);
    put(257, 'ustar\x0000');
    put(148, `${h.reduce((a, x) => a + x, 0).toString(8).padStart(6, '0')}\0 `);
    return h;
  };
  const add = (d: Uint8Array) => parts.push(d, new Uint8Array((512 - (d.length % 512)) % 512));
  for (const f of files) {
    const long = new TextEncoder().encode(f.name);
    if (long.length > 100) {
      // pax: the record starts with its own length, which counts its own digits.
      const body = ` path=${f.name}\n`;
      const k = new TextEncoder().encode(body).length;
      let n = k + String(k).length;
      if (String(n).length !== String(k).length) n = k + String(n).length;
      const rec = new TextEncoder().encode(`${n}${body}`);
      parts.push(header('PaxHeader', rec.length, 'x', f.time));
      add(rec);
    }
    parts.push(header(f.name, f.data.length, '0', f.time));
    add(f.data);
  }
  parts.push(new Uint8Array(1024));
  const out = new Uint8Array(parts.reduce((a, p) => a + p.length, 0));
  let at = 0;
  for (const p of parts) { out.set(p, at); at += p.length; }
  return out;
}
const listing = (list: { name: string; n: number }[], caption = 'Files'): Out['table'] => ({ caption, head: ['Name', 'Size'], rows: list.map((f) => [f.name, size(f.n)]) });
const unpacked = (list: { name: string; data: Uint8Array }[], find: string): Out => {
  const f = find.trim().toLowerCase();
  const hit = list.filter((x) => x.name.toLowerCase().includes(f));
  if (!list.length) throw new Error('The archive is empty.');
  if (!hit.length) throw new Error(`No file name contains “${find.trim().slice(0, 40)}”.`);
  const names = uniqueNames(hit.map((x) => flat(x.name) || 'file'));
  return { files: hit.slice(0, 500).map((x, i) => typed(names[i], x.data)), rows: [['Files', list.length], ['Unpacked size', size(list.reduce((a, x) => a + x.data.length, 0))]], table: listing(hit.map((x) => ({ name: x.name, n: x.data.length }))), note: hit.length > 500 ? 'The first 500 files are offered. Filter by name to get the others.' : undefined };
};
const LIMIT = 1e9;

/** XU1, then 16 bytes of salt, 12 of IV, and AES-256-GCM over the name's length, the name and the content. */
const MAGIC = [0x58, 0x55, 0x31, 0x0a];
const ROUNDS = 600000;
async function keyFrom(password: string, salt: Uint8Array, use: KeyUsage) {
  const raw = await crypto.subtle.importKey('raw', new TextEncoder().encode(password), 'PBKDF2', false, ['deriveKey']);
  return crypto.subtle.deriveKey({ name: 'PBKDF2', hash: 'SHA-256', salt: salt as BufferSource, iterations: ROUNDS }, raw, { name: 'AES-GCM', length: 256 }, false, [use]);
}

const specs: Specs = {
  'zip-file-creator': {
    files: { ...ANY, multiple: true, label: 'Files', sample: async () => [textFile('one.txt', 'First file\n'), textFile('two.txt', 'Second file\n')] },
    fields: [text('n', 'Name of the archive', 'archive'), select('l', 'Compression', [['6', 'Normal'], ['9', 'Smallest'], ['1', 'Fast'], ['0', 'None']]), text('d', 'Put into a folder', '', { optional: true })],
    run: async ({ files, s }) => {
      const { zip } = await loadZip();
      const dir = s.d.split(/[\\/]/).map((x) => x.trim()).filter((x) => x && x !== '..' && x !== '.').join('/');
      const names = uniqueNames(files.map((f) => f.name));
      const tree: Record<string, [Uint8Array, { mtime: Date }]> = Object.create(null);
      for (const [i, f] of files.entries()) { const t = new Date(f.lastModified); tree[`${dir ? `${dir}/` : ''}${names[i]}`] = [await bytesOf(f), { mtime: t.getFullYear() < 1980 || t.getFullYear() > 2099 ? new Date(1980, 0, 2) : t }]; }
      const out = await new Promise<Uint8Array>((ok, no) => zip(tree, { level: Number(s.l) as 6 }, (e, d) => (e ? no(new Error('The archive could not be made.')) : ok(d))));
      const before = files.reduce((a, f) => a + f.size, 0);
      return { files: [file(`${s.n.trim().replace(/[\\/:*?"<>|]/g, '-').replace(/\.zip$/i, '').slice(0, 100) || 'archive'}.zip`, out as BlobPart, 'application/zip')], rows: [['Files', files.length], ['Before', size(before)], ['ZIP', size(out.length)], ['Saved', before > out.length ? unit((1 - out.length / before) * 100, '%', 1) : 'nothing']] };
    },
    about: {
      seo: 'ZIP File Creator: Compress Files in the Browser',
      intro: 'Put files into a ZIP archive in your browser, with the compression level and folder you choose, and see how much space you save, without uploading.',
      notes: ['Photos, videos, MP3 and Office files are compressed already and hardly shrink.', 'Text, CSV, code and logs often shrink to a fifth.', 'Files with the same name get a number so that none is lost.'],
      faq: [['Can I set a password?', 'Not here. To protect a file, use the file encryption tool before or after zipping.'], ['Does it open everywhere?', 'Yes. Windows, macOS, phones and Linux open ZIP files without extra software.'], HERE],
    },
  },
  'zip-extractor': {
    files: { accept: '.zip,.jar,.apk,.epub,.docx,.xlsx,.pptx,.odt,.cbz,application/zip', label: 'ZIP archive', maxMB: 500, sample: async () => [new File([(await zipFiles([{ name: 'notes/hello.txt', bytes: new TextEncoder().encode('Hello from a ZIP file.\n') }, { name: 'table.csv', bytes: new TextEncoder().encode('a,b\n1,2\n') }])) as BlobPart], 'sample.zip', { type: 'application/zip' })] },
    fields: [text('f', 'Only names that contain', '', { optional: true, placeholder: '.jpg' })],
    run: async ({ files, s }) => {
      const b = await bytesOf(files[0]);
      const { unzip } = await loadZip();
      if (b[0] !== 0x50 || b[1] !== 0x4b) throw new Error('This is not a ZIP archive.');
      if (b[6] & 1) throw new Error('This archive is protected by a password, which this tool cannot open.');
      let total = 0;
      const all = await new Promise<Record<string, Uint8Array>>((ok, no) => unzip(b, { filter: (f) => { total += f.originalSize; if (total > LIMIT) no(new Error('The unpacked files would take more than 1 GB, which is too much for a browser tab.')); return total <= LIMIT; } }, (e, d) => (e ? no(new Error('The archive is damaged, or packed with a method browsers do not know.')) : ok(d))));
      return unpacked(Object.entries(all).filter(([n]) => !n.endsWith('/')).map(([name, data]) => ({ name, data })), s.f);
    },
    about: {
      seo: 'ZIP Extractor: Open ZIP Files Online, Privately',
      intro: 'Open a ZIP file in your browser, see what is in it and save single files or all of them, on any computer or phone, without installing a program.',
      notes: ['Word, Excel, PowerPoint, EPUB, APK and JAR files are ZIP archives too, so you can look inside them.', 'Folder names become part of the file name.', 'RAR and 7z are other formats and do not open here.'],
      faq: [['Can it open a ZIP with a password?', 'No. Use the program on your computer for that.'], ['Is it safe to open an unknown archive?', 'Looking at the list is. Do not start programs from it.'], HERE],
    },
  },
  'gz-file-opener': {
    files: { ...ANY, sample: async () => [textFile('log.txt', 'The same line again and again.\n'.repeat(200))] },
    fields: [select('m', 'Do', [['a', 'Find out by itself'], ['c', 'Compress'], ['d', 'Decompress']]), select('l', 'Compression', [['6', 'Normal'], ['9', 'Smallest'], ['1', 'Fast']], '6', { when: (r) => r.m !== 'd' })],
    run: async ({ files: [f], s }) => {
      const b = await bytesOf(f);
      const { gzipSync, gunzip } = await loadZip();
      const open = s.m === 'd' || (s.m === 'a' && b[0] === 0x1f && b[1] === 0x8b);
      if (!open) { const o = gzipSync(b, { level: Number(s.l) as 6, filename: f.name.replace(/[^\x20-\x7e]/g, '_'), mtime: f.lastModified }); return { files: [file(`${f.name}.gz`, o as BlobPart, 'application/gzip')], rows: [['Before', size(b.length)], ['After', size(o.length)], ['Smaller by', b.length > o.length ? unit((1 - o.length / b.length) * 100, '%', 1) : 'nothing']] }; }
      if (b[0] !== 0x1f || b[1] !== 0x8b) throw new Error('This is not a gzip file.');
      // The last four bytes give the size of the content, but anyone can write anything there.
      const o = await new Promise<Uint8Array>((ok, no) => gunzip(b, (e, d) => (e ? no(new Error('The file is damaged or incomplete.')) : ok(d))));
      return { files: [typed(/\.tgz$/i.test(f.name) ? f.name.replace(/\.tgz$/i, '.tar') : f.name.replace(/\.gz$/i, '') || 'file', o)], rows: [['Before', size(b.length)], ['After', size(o.length)]] };
    },
    about: {
      seo: 'GZ File Opener: Open and Make .gz Files',
      intro: 'Compress any file to .gz or open one, in your browser, with the level you choose. Useful for logs, dumps and web files, without a command line.',
      notes: ['The tool looks at the first bytes to see whether the file is compressed.', 'gzip holds one file. For several, make a TAR first.', 'Web servers send HTML, CSS and JavaScript as gzip, so “After” shows what visitors download.'],
      faq: [['What is a .tar.gz?', 'A TAR archive in gzip. The TAR extractor opens it in one step.'], ['Is Brotli better?', 'It makes web files about 15 per cent smaller, but fewer programs open it.'], HERE],
    },
  },
  'tar-extractor': {
    files: { accept: '.tar,.tgz,.gz,application/x-tar,application/gzip', label: 'TAR or TAR.GZ', maxMB: 500, sample: async () => [new File([writeTar([{ name: 'docs/readme.txt', data: new TextEncoder().encode('Hello from a TAR file.\n'), time: 1.7e12 }, { name: 'data.csv', data: new TextEncoder().encode('a,b\n1,2\n'), time: 1.7e12 }]) as BlobPart], 'sample.tar')] },
    fields: [text('f', 'Only names that contain', '', { optional: true })],
    run: async ({ files, s }) => {
      let b = await bytesOf(files[0]);
      if (b[0] === 0x1f && b[1] === 0x8b) { const { gunzip } = await loadZip(); b = (await new Promise<Uint8Array>((ok, no) => gunzip(b, (e, d) => (e ? no(new Error('The file is damaged or incomplete.')) : ok(d))))) as typeof b; }
      return unpacked(readTar(b).filter((x) => !x.folder), s.f);
    },
    about: {
      seo: 'TAR Extractor: Open .tar, .tar.gz and .tgz Files',
      intro: 'Open TAR, TAR.GZ and TGZ archives in your browser, see the list of files and save the ones you need, without the command line or an upload.',
      notes: ['Long file names of GNU and pax archives are read correctly.', 'Links between files are left out.', '.tar.bz2, .tar.xz and .tar.zst use other methods and do not open here.'],
      faq: [['What is the command for this?', 'tar -xzf file.tar.gz on Linux, macOS and Windows 10 or later.'], HERE, ['Can I make a TAR here?', 'Yes, with the TAR creator.']],
    },
  },
  'tar-creator': {
    files: { ...ANY, multiple: true, label: 'Files', sample: async () => [textFile('one.txt', 'First file\n'), textFile('two.txt', 'Second file\n')] },
    fields: [check('z', 'Compress with gzip (.tar.gz)', true)],
    run: async ({ files, b }) => {
      const names = uniqueNames(files.map((f) => f.name));
      let out = writeTar(await Promise.all(files.map(async (f, i) => ({ name: names[i], data: await bytesOf(f), time: f.lastModified }))));
      const raw = out.length;
      if (b.z) out = (await loadZip()).gzipSync(out);
      return { files: [file(b.z ? 'archive.tar.gz' : 'archive.tar', out as BlobPart, b.z ? 'application/gzip' : 'application/x-tar')], rows: [['Files', files.length], ['TAR', size(raw)], ...((b.z ? [['Compressed', size(out.length)]] : []) as [string, Cell][])] };
    },
    about: {
      seo: 'TAR Creator: Make .tar and .tar.gz Archives',
      intro: 'Pack several files into a TAR or TAR.GZ archive in your browser, as Linux servers and Docker expect them, without the command line.',
      notes: ['Files get the rights 644 and belong to user 0, like files from the system.', 'Names of any length and in any script are kept.', 'For Windows users a ZIP is easier to open.'],
      faq: [['Why does a small TAR take 10 KB?', 'TAR rounds every file up to blocks of 512 bytes and adds a header. gzip removes that again.'], HERE, ['Can I add folders?', 'No, browsers give single files here. Use a ZIP with a folder instead.']],
    },
  },
  'file-splitter': {
    files: { ...ANY, sample: async () => [textFile('long.txt', Array.from({ length: 4000 }, (_, i) => `Line ${i + 1}\n`).join(''))] },
    fields: [select('m', 'Split into', [['n', 'A number of parts'], ['s', 'Parts of a size']]), num('n', 'Parts', 3, { min: 2, max: 500, int: true, when: (r) => r.m === 'n' }), pos('s', 'Size of a part (MB)', 10, { min: 0.001, when: (r) => r.m === 's' })],
    run: async ({ files: [f], n, s }) => {
      const part = s.m === 'n' ? Math.ceil(f.size / n.n) : Math.round(n.s * 1e6);
      const k = Math.ceil(f.size / part);
      if (!f.size) throw new Error('The file is empty.');
      if (k < 2) throw new Error('The file is smaller than one part. Choose a smaller size.');
      if (k > 500) throw new Error('That would give more than 500 parts. Choose a larger size.');
      const w = Math.max(3, String(k).length);
      const sum = hex(new Uint8Array(await crypto.subtle.digest('SHA-256', await f.arrayBuffer())));
      return { files: Array.from({ length: k }, (_, i) => ({ name: `${f.name}.${String(i + 1).padStart(w, '0')}`, blob: f.slice(i * part, (i + 1) * part) })), rows: [['Parts', k], ['Each', size(part)], ['SHA-256 of the whole', sum]], note: `Put it together again with the file joiner, or with cat "${f.name.replace(/["$`\\]/g, '')}".* > file on Linux and macOS.` };
    },
    about: {
      seo: 'File Splitter: Cut a Large File into Parts',
      intro: 'Split a large file into parts by number or size, for email limits, old memory cards and upload forms, and join them again without any loss.',
      notes: ['Parts are plain pieces of the file, named .001, .002 and so on, as 7-Zip does.', 'A single part of a video or ZIP cannot be opened on its own.', 'The SHA-256 lets the receiver check that the joined file is the same.'],
      faq: [['How do I join the parts?', 'With the file joiner here, with 7-Zip, or with “copy /b” on Windows and “cat” on Linux and macOS.'], HERE, ['Can I split a CSV so that each part works?', 'Yes, with the CSV splitter, which keeps whole lines and repeats the header.']],
    },
  },
  'file-joiner': {
    files: { ...ANY, multiple: true, min: 2, label: 'All parts', sample: async () => [new File(['Hello '], 'hello.txt.001'), new File(['world\n'], 'hello.txt.002')] },
    fields: [check('o', 'Sort by the numbers in the names', true), text('h', 'Expected SHA-256', '', { optional: true })],
    run: async ({ files, s, b }) => {
      const list = b.o ? [...files].sort((x, y) => x.name.localeCompare(y.name, 'en', { numeric: true })) : files;
      const blob = new Blob(list);
      const sum = hex(new Uint8Array(await crypto.subtle.digest('SHA-256', await blob.arrayBuffer())));
      const want = s.h.replace(/\s/g, '').toLowerCase();
      if (want && !/^[0-9a-f]{64}$/.test(want)) throw new Error('A SHA-256 has 64 characters from 0 to 9 and a to f.');
      const nums = list.map((f) => /\.(\d+)$/.exec(f.name)?.[1]).map(Number);
      const gap = nums.every(Number.isFinite) ? nums.findIndex((x, i) => i > 0 && x !== nums[i - 1] + 1) : -1;
      const good = want === sum;
      return { files: [{ name: list[0].name.replace(/\.(\d+|part\d*)$/i, '') || 'joined', blob }], rows: [['Size', size(blob.size)], ['SHA-256', sum], ['Order', list.map((f) => f.name).slice(0, 12).join(', ') + (list.length > 12 ? ' …' : '')]], note: want ? (good ? 'The checksum matches, so the file is complete.' : 'The checksum does not match. A part is missing, damaged or in the wrong place.') : gap > 0 ? `Part ${nums[gap - 1] + 1} seems to be missing.` : undefined, tone: want ? (good ? 'success' : 'error') : gap > 0 ? 'error' : undefined };
    },
    about: {
      seo: 'File Joiner: Merge .001 .002 Parts into One File',
      intro: 'Join the parts of a split file (.001, .002 and so on) back into the original in your browser, with a check for missing parts and a SHA-256.',
      notes: ['The parts are put one after the other, byte by byte.', 'Untick sorting to use your own order, with the arrows in the list.', 'It also joins MPEG-TS video pieces and log files.'],
      faq: [['Can it join two MP4 videos or PDFs?', 'No, those formats need more than being put together. For PDFs use the merge tool.'], ['Does it open .part1.rar?', 'No. RAR volumes have their own format.'], HERE],
    },
  },
  'file-type-identifier': {
    files: { ...ANY, multiple: true, label: 'Files', sample: async () => [new File([Uint8Array.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13])], 'holiday.jpg'), textFile('data.bin', '{"a": 1}')] },
    fields: [],
    run: async ({ files }) => {
      const rows: Cell[][] = [];
      let wrong = 0;
      for (const f of files) {
        const b = await bytesOf(f);
        const { ends, kind, any } = await identify(b);
        const e = ending(f.name);
        const list = ends.split(', ').filter(Boolean);
        const known = !list.length || any || list.includes(e);
        if (!known) wrong++;
        rows.push([f.name, kind, list[0] ? `.${list[0]}` : '–', known ? 'Yes' : 'No', hex(b.subarray(0, 8)).replace(/..(?=.)/g, '$& ')]);
      }
      return { table: { caption: 'Files', head: ['File', 'Really is', 'Usual ending', 'Name fits', 'First bytes'], rows }, rows: [['Files', files.length], ['Wrong ending', wrong]], note: wrong ? 'A wrong ending is often a mistake, but it is also a trick to hide programs. Do not open files you did not expect.' : undefined, tone: wrong ? 'error' : undefined };
    },
    about: {
      seo: 'File Type Identifier: What Kind of File Is This?',
      intro: 'Find out what a file really is from its first bytes, even if the ending is missing or wrong: images, video, archives, Office files, text and more.',
      notes: ['Programs recognise files by a signature at the start, and so does this tool.', 'Word, Excel and EPUB files are told apart by looking into the archive.', 'Text has no signature. It is recognised by its content.'],
      faq: [['A file will not open. What helps?', 'See what it is here and change the ending to the usual one.'], ['Does it find viruses?', 'No. It only shows the type, which can reveal a program that pretends to be a picture.'], HERE],
    },
  },
  'text-encoding-converter': {
    files: { accept: '.txt,.csv,.srt,.html,.xml,.json,.log,.ini,text/*,*', multiple: true, label: 'Text files', maxMB: 100, sample: async () => [new File([Uint8Array.from([67, 97, 102, 233, 32, 128, 53, 10])], 'old-windows.txt')] },
    fields: [select('f', 'From', [['auto', 'Find out by itself'], ['utf-8', 'UTF-8'], ['windows-1252', 'Western European (Windows-1252, Latin-1)'], ['windows-1250', 'Central European (Windows-1250)'], ['iso-8859-2', 'Central European (ISO-8859-2)'], ['windows-1251', 'Cyrillic (Windows-1251)'], ['koi8-r', 'Cyrillic (KOI8-R)'], ['windows-1253', 'Greek (Windows-1253)'], ['windows-1254', 'Turkish (Windows-1254)'], ['windows-1255', 'Hebrew (Windows-1255)'], ['windows-1256', 'Arabic (Windows-1256)'], ['shift_jis', 'Japanese (Shift JIS)'], ['euc-jp', 'Japanese (EUC-JP)'], ['gb18030', 'Chinese (GBK, GB18030)'], ['big5', 'Chinese (Big5)'], ['euc-kr', 'Korean (EUC-KR)'], ['macintosh', 'Mac Roman'], ['utf-16le', 'UTF-16 LE'], ['utf-16be', 'UTF-16 BE']]), select('t', 'To', [['u', 'UTF-8'], ['b', 'UTF-8 with BOM (for Excel)'], ['w', 'UTF-16 LE with BOM']])],
    run: async ({ files, s }) => {
      const out = [];
      const rows: Cell[][] = [];
      let show = '';
      for (const f of files) {
        const d = decode(await bytesOf(f), s.f);
        const body = s.t === 'w' ? Uint8Array.from([0xff, 0xfe, ...new Uint8Array(Uint16Array.from({ length: d.text.length }, (_, i) => d.text.charCodeAt(i)).buffer)]) : (s.t === 'b' ? '\ufeff' : '') + d.text;
        out.push(file(f.name, body, 'text/plain'));
        const bad = (d.text.match(/\ufffd/g) ?? []).length;
        rows.push([f.name, `${d.encoding.toUpperCase()}${d.bom ? ' with BOM' : ''}`, bad]);
        show ||= d.text.slice(0, 2000);
      }
      const bad = rows.some((r) => r[2]);
      return { files: out, text: show, textLabel: 'First characters', table: { caption: 'Files', head: ['File', 'Was', 'Unreadable characters'], rows }, note: bad ? 'Some characters could not be read, so the chosen “From” is probably wrong.' : 'If letters with accents look wrong below, choose another “From”.', tone: bad ? 'error' : undefined };
    },
    about: {
      seo: 'Text Encoding Converter: ANSI to UTF-8 and More',
      intro: 'Convert text and CSV files from Windows-1252, Cyrillic, Greek, Japanese, Chinese and other encodings to UTF-8, with a preview, in your browser.',
      notes: ['UTF-8 and files with a byte order mark are recognised for certain. Others are taken as Western European unless you choose.', 'Excel shows accents in a CSV correctly when the file has a BOM.', 'Windows calls Windows-1252 “ANSI”.'],
      example: 'Bytes 43 61 66 E9 in Windows-1252\nCafé',
      faq: [['My text shows “CafÃ©”. What happened?', 'UTF-8 was read as Windows-1252. The garbled text fixer repairs text that was already saved like that.'], ['How do I find the right encoding?', 'Choose those of the language one by one until the preview reads well.'], HERE],
    },
  },
  'line-ending-converter': {
    files: { accept: 'text/*,.txt,.csv,.sh,.bat,.json,.md,.log,.ini,*', multiple: true, label: 'Text files', maxMB: 100, sample: async () => [textFile('script.sh', '#!/bin/sh\r\necho one  \r\necho two\n')] },
    fields: [select('t', 'Line endings', [['\\n', 'LF (Linux, macOS, web)'], ['\\r\\n', 'CRLF (Windows)'], ['\\r', 'CR (old Mac)']]), check('s', 'Remove spaces at line ends', false), check('e', 'End the file with one line break', false), check('b', 'Remove the byte order mark', true)],
    run: async ({ files, s, b }) => {
      const end = s.t.replace('\\r', '\r').replace('\\n', '\n');
      const out = [];
      const rows: Cell[][] = [];
      for (const f of files) {
        const raw = await bytesOf(f);
        // Latin-1 keeps every byte as it is, whatever the encoding, but UTF-16 has two bytes for each sign.
        if ((raw[0] === 0xff && raw[1] === 0xfe) || (raw[0] === 0xfe && raw[1] === 0xff) || raw.subarray(0, 8000).includes(0)) throw new Error(`“${f.name.slice(0, 60)}” is not plain text in one byte per sign. Convert it to UTF-8 first.`);
        let t = '';
        for (let i = 0; i < raw.length; i += 32768) t += String.fromCharCode(...raw.subarray(i, i + 32768));
        const [crlf, lf, cr] = [(t.match(/\r\n/g) ?? []).length, (t.match(/(?<!\r)\n/g) ?? []).length, (t.match(/\r(?!\n)/g) ?? []).length];
        if (b.b) t = t.replace(/^\xef\xbb\xbf/, '');
        t = t.replace(/\r\n?/g, '\n');
        if (b.s) t = t.replace(/[ \t]+$/gm, '');
        if (b.e) t = t.replace(/\n*$/, '\n');
        t = t.replace(/\n/g, end);
        out.push(file(f.name, Uint8Array.from(t, (c) => c.charCodeAt(0)), 'text/plain'));
        rows.push([f.name, crlf, lf, cr]);
      }
      return { files: out, table: { caption: 'Found before', head: ['File', 'CRLF', 'LF', 'CR'], rows } };
    },
    about: {
      seo: 'Line Ending Converter: CRLF to LF and Back',
      intro: 'Convert line endings between Windows (CRLF), Linux and macOS (LF) for one or many files, count what is in them, and strip trailing spaces.',
      notes: ['Only line ends change. All other bytes stay as they are, whatever the encoding.', 'A shell script with CRLF fails with “bad interpreter” or “\\r: command not found”.', 'Mixed counts show that a file was edited on different systems.'],
      faq: [['How do I stop Git from changing them?', 'Put “* text=auto eol=lf” into a .gitattributes file.'], ['What does the byte order mark do?', 'It marks UTF-8 for some Windows programs and breaks scripts and JSON elsewhere.'], HERE],
    },
  },
  'subtitle-converter': {
    files: subs,
    fields: [select('t', 'To', [['auto', 'The other one (SRT ↔ VTT)'], ['srt', 'SRT'], ['vtt', 'VTT'], ['txt', 'Plain text (transcript)'], ['csv', 'CSV']]), check('p', 'Remove formatting such as <i>', false)],
    run: async ({ files: [f], s, b }) => {
      const t = await readText(f);
      let cues = readCues(t);
      const to = s.t === 'auto' ? (/^\ufeff?WEBVTT/.test(t) ? 'srt' : 'vtt') : s.t;
      if (b.p || to === 'txt') cues = cues.map((c) => ({ ...c, text: plain(c.text) }));
      const out = to === 'srt' ? writeSrt(cues) : to === 'vtt' ? writeVtt(cues) : to === 'txt' ? `${cues.map((c) => c.text.replace(/\n/g, ' ')).join('\n')}\n` : writeCsv([['start', 'end', 'text'], ...cues.map((c) => [stamp(c.from, '.'), stamp(c.to, '.'), c.text])]);
      return { text: out, textLabel: to.toUpperCase(), file: `${stem(f.name)}.${to}`, rows: [['Subtitles', cues.length], ['Last one ends at', stamp(Math.max(...cues.map((c) => c.to)), '.')]] };
    },
    about: {
      seo: 'Subtitle Converter: SRT to VTT, Text and CSV',
      intro: 'Convert subtitles between SRT and WebVTT, or turn them into a plain transcript or a CSV table, in your browser and in any language.',
      notes: ['Web video players need VTT. TVs and most programs want SRT.', 'Numbers are written anew, so gaps in the numbering disappear.', 'Position settings of VTT are dropped, since SRT has none.'],
      faq: [['The accents look wrong. Why?', 'Old files are not in UTF-8. Run them through the text encoding converter first.'], ['Can it translate?', 'No.'], HERE],
    },
  },
  'subtitle-time-shifter': {
    files: subs,
    fields: [num('d', 'Move by (seconds)', 1.5, { min: -360000, max: 360000, hint: 'Negative makes them appear earlier.' }), select('r', 'Speed', [['1', 'Leave'], ['25/23.976', 'Made for 23.976 fps, video has 25'], ['23.976/25', 'Made for 25 fps, video has 23.976'], ['25/24', 'Made for 24 fps, video has 25'], ['24/25', 'Made for 25 fps, video has 24']]), num('f', 'Only from subtitle number', 1, { min: 1, int: true })],
    run: async ({ files: [f], n, s }) => {
      const t = await readText(f);
      const [a, b] = s.r.split('/').map(Number);
      // The same frame comes earlier in a video that runs faster.
      const k = b ? b / a : 1;
      const cues = readCues(t);
      if (n.f > cues.length) throw new Error(`There are only ${cues.length} subtitles.`);
      const moved = cues.map((c, i) => (i + 1 < n.f ? c : { ...c, from: c.from * k + n.d * 1000, to: c.to * k + n.d * 1000 }));
      const kept = moved.filter((c) => c.to > 0);
      if (!kept.length) throw new Error('All subtitles would lie before the start. Move them less.');
      const vtt = /^\ufeff?WEBVTT/.test(t);
      return { text: (vtt ? writeVtt : writeSrt)(kept), textLabel: vtt ? 'VTT' : 'SRT', file: `${stem(f.name)}-shifted.${vtt ? 'vtt' : 'srt'}`, rows: [['Subtitles', kept.length], ['First now at', stamp(kept[0].from, '.')], ['Last ends at', stamp(kept[kept.length - 1].to, '.')]], note: kept.length < cues.length ? `${cues.length - kept.length} subtitles would lie before the start and were removed.` : undefined };
    },
    about: {
      seo: 'Subtitle Shifter: Fix SRT Timing and Sync',
      intro: 'Fix subtitles that come too early or too late: move all of them by seconds, or change the speed between 23.976, 24 and 25 frames per second.',
      notes: ['If the gap stays the same through the film, moving is enough. If it grows, the frame rate differs.', 'To move only a part, set the number of the first subtitle.', 'Most players can also shift subtitles while playing, with G and H in VLC.'],
      example: '00:00:04,000 moved by 1.5\n00:00:05,500',
      faq: [['How do I measure the shift?', 'Note when a line is spoken and when it appears. The difference is the number to enter.'], ['Does it work with VTT?', 'Yes, SRT and VTT both.'], HERE],
    },
  },
  'file-to-base64': {
    files: { ...ANY, maxMB: 30, sample: async () => [textFile('hello.txt', 'Hello')] },
    fields: [select('f', 'As', [['raw', 'Base64'], ['url', 'Data URL'], ['mime', 'Base64, 76 signs per line'], ['js', 'Uint8Array for JavaScript']])],
    run: async ({ files: [f], s }) => {
      const b = await bytesOf(f);
      let bin = '';
      for (let i = 0; i < b.length; i += 32768) bin += String.fromCharCode(...b.subarray(i, i + 32768));
      const b64 = btoa(bin);
      const out = s.f === 'raw' ? b64 : s.f === 'url' ? `data:${f.type || 'application/octet-stream'};base64,${b64}` : s.f === 'mime' ? b64.replace(/.{76}(?=.)/g, '$&\r\n') : `Uint8Array.from(atob('${b64}'), (c) => c.charCodeAt(0))`;
      return { text: out, textLabel: 'Result', file: `${f.name}.${s.f === 'js' ? 'js' : 'txt'}`, rows: [['File', size(b.length)], ['Text', size(out.length)], ['Kind', f.type || 'unknown']] };
    },
    about: {
      seo: 'File to Base64 Converter: Data URL and Text',
      intro: 'Turn any file up to 30 MB into Base64, a data URL or a JavaScript array in your browser, for APIs, config files, emails and tests.',
      notes: ['Base64 takes a third more space than the file.', 'The data URL carries the type, so a browser can show it at once.', 'MIME lines of 76 signs are what email and PEM-like files expect.'],
      faq: [['How do I get the file back?', 'With the Base64 to file converter.'], ['Is Base64 encryption?', 'No, anyone can turn it back.'], HERE],
    },
  },
  'base64-to-file': {
    fields: [area('t', 'Base64 or data URL', 'JVBERi0xLjQKJSBzYW1wbGUK', { rows: 8 }), text('n', 'File name', '', { optional: true, placeholder: 'By the content' })],
    run: async ({ s }) => {
      const m = /^\s*data:([^;,]*)(?:;[^,;]*)*;base64,/i.exec(s.t);
      const body = s.t.slice(m?.[0].length ?? 0).replace(/\s+/g, '').replace(/-/g, '+').replace(/_/g, '/').replace(/=+$/, '');
      if (!/^[A-Za-z0-9+/]+$/.test(body) || body.length % 4 === 1) throw new Error('This is not valid Base64.');
      const b = Uint8Array.from(atob(body), (c) => c.charCodeAt(0));
      const { ends, kind } = await identify(b);
      const e = ends.split(', ')[0] || 'bin';
      const name = s.n.trim().replace(/[\\/:*?"<>|]/g, '-').slice(0, 120);
      return { files: [{ name: name || `file.${e}`, blob: new Blob([b], { type: MIME[e] ?? 'application/octet-stream' }) }], rows: [['Kind', kind], ['Size', size(b.length)], ...((m?.[1] ? [['Type it claims', m[1]]] : []) as [string, Cell][])] };
    },
    about: {
      seo: 'Base64 to File Converter: PDF, Image, ZIP',
      intro: 'Turn Base64 or a data URL back into a file. The type is recognised from the content, so a PDF, picture or ZIP gets the right ending by itself.',
      notes: ['Line breaks and spaces are ignored, and the URL-safe form with - and _ works too.', 'APIs often send PDFs and labels as Base64. Paste the value without the quotes.', 'Pictures and sound are shown below the button.'],
      faq: [['The file is broken. Why?', 'The text was probably cut off while copying. Compare the size with what you expect.'], ['Is the text sent to a server?', 'No, it is decoded in this tab.'], ['Is it safe to open the file?', 'Only if you trust where the text came from. Look at “Kind” first.']],
    },
  },
  'bulk-file-renamer': {
    files: { ...ANY, multiple: true, label: 'Files', sample: async () => ['IMG_0012.JPG', 'IMG_0013.JPG', 'notes (copy).TXT'].map((n) => textFile(n, n)) },
    fields: [text('p', 'New name', '{name}', { hint: '{name}, {n}, {n:3}, {date}, {ext}' }), text('f', 'Find in the name', '', { optional: true }), text('r', 'Replace with', '', { optional: true }), check('x', 'Find is a regular expression', false), select('c', 'Letters', [['k', 'Leave'], ['l', 'lower case'], ['u', 'UPPER CASE'], ['s', 'web-friendly-name']]), num('a', 'Count from', 1, { min: 0, max: 1e6, int: true })],
    run: async ({ files, s, n, b }) => {
      let re: RegExp | null = null;
      if (s.f) try { re = new RegExp(b.x ? s.f : s.f.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'g'); } catch { throw new Error('The regular expression is not valid.'); }
      const names = files.map((f, i) => {
        let e = /(?!^)\.([^.]*)$/.exec(f.name)?.[1] ?? '';
        let base = e ? f.name.slice(0, -e.length - 1) : f.name;
        if (re) base = (b.x ? base.replace(re, s.r) : base.replace(re, () => s.r));
        const d = new Date(f.lastModified);
        const date = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
        base = s.p.replace(/\{(name|date|ext|n(?::(\d))?)\}/g, (_, k: string, w?: string) => (k === 'name' ? base : k === 'date' ? date : k === 'ext' ? e : String(n.a + i).padStart(Number(w ?? 1), '0')));
        if (s.c === 'l') [base, e] = [base.toLowerCase(), e.toLowerCase()];
        if (s.c === 'u') [base, e] = [base.toUpperCase(), e.toUpperCase()];
        if (s.c === 's') [base, e] = [base.normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-|-$/g, ''), e.toLowerCase()];
        base = base.replace(/[\\/:*?"<>|]|\p{Cc}/gu, '-').trim().slice(0, 200);
        if (!base) throw new Error(`“${f.name.slice(0, 60)}” would have no name left. Change the pattern.`);
        return e ? `${base}.${e}` : base;
      });
      const out = uniqueNames(names);
      return { files: [file('renamed.zip', (await zipFiles(await Promise.all(files.map(async (f, i) => ({ name: out[i], bytes: await bytesOf(f) }))))) as BlobPart, 'application/zip')], table: { caption: 'Names', head: ['Before', 'After'], rows: files.map((f, i) => [f.name, out[i]]) }, note: new Set(names).size < names.length ? 'Some names came out the same, so a number was added.' : undefined };
    },
    about: {
      seo: 'Bulk File Renamer: Rename Many Files at Once',
      intro: 'Rename many files at once with numbers, dates, find and replace or web-friendly names, see the list first, and download them as one ZIP.',
      notes: ['{n:3} counts 001, 002, 003 in the order of the list.', '{date} is the day the file was last changed.', 'Browsers may not rename files on your disk, so you get copies in a ZIP. The originals stay.'],
      example: 'IMG_0012.JPG with paris-{n:2}, lower case\nparis-01.jpg',
      faq: [['How do I number photos by date?', 'Sort them by date in the file dialogue before you choose them, or use {date} in the name.'], ['Can I use groups in a regular expression?', 'Yes, $1 and $2 work in “Replace with”.'], HERE],
    },
  },
  'duplicate-file-finder': {
    files: { ...ANY, multiple: true, min: 2, label: 'Files', sample: async () => [textFile('a.txt', 'same'), textFile('b.txt', 'other'), textFile('copy of a.txt', 'same')] },
    fields: [],
    run: async ({ files }) => {
      const groups = new Map<string, File[]>();
      const sizes = new Map<number, number>();
      for (const f of files) sizes.set(f.size, (sizes.get(f.size) ?? 0) + 1);
      for (const f of files) {
        if (sizes.get(f.size)! < 2) continue;
        const h = hex(new Uint8Array(await crypto.subtle.digest('SHA-256', await f.arrayBuffer())));
        groups.set(h, [...(groups.get(h) ?? []), f]);
      }
      const same = [...groups.values()].filter((g) => g.length > 1).sort((a, b) => b[0].size * (b.length - 1) - a[0].size * (a.length - 1));
      return { rows: [['Files', files.length], ['Groups of copies', same.length], ['Space to win', size(same.reduce((a, g) => a + g[0].size * (g.length - 1), 0))]], table: same.length ? { caption: 'Copies', head: ['Group', 'File', 'Size'], rows: same.flatMap((g, i) => g.map((f) => [i + 1, f.name, size(f.size)])) } : undefined, note: same.length ? 'Files in one group are the same byte by byte.' : 'No two files are the same.', tone: same.length ? undefined : 'success' };
    },
    about: {
      seo: 'Duplicate File Finder in Your Browser',
      intro: 'Find files with the same content, whatever their names, among photos, documents or downloads, and see how much space the copies take.',
      notes: ['Files of the same size are compared by their SHA-256, so a match is certain.', 'A photo that was saved again or resized is another file and is not found.', 'Nothing is deleted. The list tells you what you can remove.'],
      faq: [['How do I choose a whole folder?', 'Open the folder in the file dialogue and select everything with Ctrl+A or Cmd+A.'], HERE, ['Can empty files be copies?', 'Yes, all empty files are the same.']],
    },
  },
  'file-comparer': {
    files: { ...ANY, multiple: true, min: 2, label: 'Two files', sample: async () => [textFile('first.txt', 'The quick brown fox'), textFile('second.txt', 'The quick green fox')] },
    fields: [],
    run: async ({ files }) => {
      const [a, b] = await Promise.all(files.slice(0, 2).map(bytesOf));
      const n = Math.min(a.length, b.length);
      const rows: Cell[][] = [];
      let diff = 0;
      const show = (x: number | undefined) => (x === undefined ? '–' : `${x.toString(16).padStart(2, '0')}${x > 32 && x < 127 ? `  ${String.fromCharCode(x)}` : ''}`);
      for (let i = 0; i < n; i++) if (a[i] !== b[i]) { if (diff++ < 200) rows.push([i, `0x${i.toString(16)}`, show(a[i]), show(b[i])]); }
      const same = !diff && a.length === b.length;
      return { rows: [['Same', same ? 'Yes' : 'No'], ['First file', size(a.length)], ['Second file', size(b.length)], ['Different bytes', diff], ['First difference at byte', diff ? Number(rows[0][0]) : same ? 'none' : n]], table: rows.length ? { caption: diff > 200 ? 'First 200 differences' : 'Differences', head: ['Byte', 'Hex', 'First', 'Second'], rows } : undefined, note: same ? 'The files are the same byte by byte.' : a.length !== b.length ? `The ${a.length > b.length ? 'first' : 'second'} file is ${Math.abs(a.length - b.length)} bytes longer.` : undefined, tone: same ? 'success' : undefined };
    },
    about: {
      seo: 'File Compare: Are Two Files Identical?',
      intro: 'Compare two files of any kind byte by byte in your browser, see whether they are the same, where the first difference is and which bytes differ.',
      notes: ['Bytes are counted from 0, as in hex editors.', 'If something was inserted, everything after it differs. For text, use the text diff tool.', 'Two pictures that look the same are often different files.'],
      faq: [['How do I compare two versions of a text?', 'With the text compare tool, which shows changed lines.'], HERE, ['What about more than two files?', 'Use the duplicate finder.']],
    },
  },
  'text-file-merger': {
    files: { accept: 'text/*,.txt,.md,.log,.csv,.sql,.json,.srt,*', multiple: true, min: 2, label: 'Text files', maxMB: 100, sample: async () => [textFile('chapter1.txt', 'It was a dark night.\n'), textFile('chapter2.txt', 'Then came the morning.')] },
    fields: [select('s', 'Between the files', [['n', 'Nothing'], ['b', 'An empty line'], ['h', 'The file name'], ['l', 'A line of dashes']]), check('u', 'Remove lines that came before', false)],
    run: async ({ files, s, b }) => {
      const parts = [];
      for (const f of files) parts.push((await readText(f)).replace(/^\ufeff/, '').replace(/\r\n?/g, '\n').replace(/([^\n])$/, '$1\n'));
      let out = parts.map((p, i) => (s.s === 'h' ? `${i ? '\n' : ''}=== ${files[i].name} ===\n` : i && s.s === 'b' ? '\n' : i && s.s === 'l' ? '\n----------\n\n' : '') + p).join('');
      if (b.u) { const seen = new Set<string>(); out = out.split('\n').filter((l) => !l || !seen.has(l) && seen.add(l)).join('\n'); }
      return { files: [file('merged.txt', out, 'text/plain')], text: out.length > 200000 ? `${out.slice(0, 200000)}\n…` : out, textLabel: 'Merged', rows: [['Files', files.length], ['Lines', out ? out.split('\n').length - 1 : 0]] };
    },
    about: {
      seo: 'Merge Text Files Online: TXT, Markdown, Logs',
      intro: 'Merge several text files into one in the order you choose, with file names, empty lines or dashes between them, and without repeated lines.',
      notes: ['Each file ends with a line break, so the last line of one never runs into the next.', 'Old encodings are recognised, and the result is UTF-8.', 'For CSV files with a header use the CSV merger.'],
      faq: [['How do I change the order?', 'With the arrows in the list of files.'], HERE, ['Can I merge Word files?', 'Turn them into text first with the DOCX to text converter.']],
    },
  },
  'csv-splitter': {
    files: { ...csvs, sample: async () => [textFile('people.csv', `id,name,city\n${Array.from({ length: 25 }, (_, i) => `${i + 1},"Person, ${i + 1}",${['Oslo', 'Rome', 'Lima'][i % 3]}`).join('\n')}\n`)] },
    fields: [select('m', 'Split by', [['r', 'Number of rows'], ['c', 'Values in a column']]), num('r', 'Rows in each file', 10, { min: 1, max: 1e7, int: true, when: (x) => x.m === 'r' }), text('c', 'Column', 'city', { when: (x) => x.m === 'c', hint: 'Its name, or its number from 1.' }), check('h', 'The first row is a header', true)],
    run: async ({ files: [f], n, s, b }) => {
      const { rows, delimiter } = parseDelimited((await readText(f)).replace(/^\ufeff/, ''));
      const head = b.h ? rows.slice(0, 1) : [];
      const body = rows.slice(head.length);
      if (!body.length) throw new Error('There are no rows to split.');
      const parts: [string, string[][]][] = [];
      if (s.m === 'r') { if (body.length / n.r > 1000) throw new Error('That would give more than 1,000 files. Choose more rows for each.'); for (let i = 0; i < body.length; i += n.r) parts.push([String(parts.length + 1).padStart(3, '0'), body.slice(i, i + n.r)]); }
      else {
        const want = s.c.trim();
        const at = head[0]?.findIndex((h) => h.trim().toLowerCase() === want.toLowerCase()) ?? -1;
        const col = at >= 0 ? at : /^\d+$/.test(want) ? Number(want) - 1 : -1;
        if (col < 0 || col >= rows[0].length) throw new Error(`There is no column “${want.slice(0, 40)}”.${head[0] ? ` There are ${head[0].slice(0, 8).join(', ').slice(0, 160)}.` : ' Enter its number.'}`);
        const by = new Map<string, string[][]>();
        for (const r of body) { const v = r[col] ?? ''; if (!by.has(v)) by.set(v, []); by.get(v)!.push(r); }
        if (by.size > 1000) throw new Error('The column has more than 1,000 different values.');
        for (const [v, r] of by) parts.push([v.replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-|-$/g, '').slice(0, 60) || 'empty', r]);
      }
      const names = uniqueNames(parts.map(([p]) => `${stem(f.name)}-${p}.csv`));
      return { files: parts.map(([, r], i) => file(names[i], writeCsv([...head, ...r], delimiter), 'text/csv')), rows: [['Rows', body.length], ['Files', parts.length]], table: { caption: 'Files', head: ['Name', 'Rows'], rows: parts.map(([, r], i) => [names[i], r.length]) } };
    },
    about: {
      seo: 'CSV Splitter: By Rows or by Column Value',
      intro: 'Split a large CSV into smaller files by number of rows or by the values in a column. Each file keeps the header row and opens on its own.',
      notes: ['Commas and line breaks inside quotes are respected, so no row is cut.', 'Excel shows at most 1,048,576 rows. Split larger files at 1,000,000.', 'The delimiter of the file is kept.'],
      example: '25 rows, 10 in each\n3 files of 10, 10 and 5 rows',
      faq: [['Can I split by city or customer?', 'Yes. Choose “Values in a column” and enter its name.'], HERE, ['How do I put them together again?', 'With the CSV merger.']],
    },
  },
  'csv-merger': {
    files: { ...csvs, multiple: true, min: 2, label: 'CSV files', sample: async () => [textFile('jan.csv', 'name,amount\nAnna,10\nBen,20\n'), textFile('feb.csv', 'amount,name,note\n30,Cleo,new\n')] },
    fields: [check('h', 'The first rows are headers', true), check('s', 'Add a column with the file name', false), check('d', 'Remove rows that are the same', false)],
    run: async ({ files, b }) => {
      const cols: string[] = [];
      const out: string[][] = [];
      let sep = '';
      for (const f of files) {
        const { rows, delimiter } = parseDelimited((await readText(f)).replace(/^\ufeff/, ''));
        sep ||= delimiter;
        if (!rows.length) continue;
        if (!b.h) { for (const r of rows) out.push(b.s ? [f.name, ...r] : r); continue; }
        // The second “name” in a file goes with the second “name” in others.
        const seen = new Map<string, number>();
        const at = rows[0].map((h) => { const k = h.trim(); const n = (seen.get(k) ?? 0) + 1; seen.set(k, n); let i = -1; for (let j = 0, c = 0; j < cols.length; j++) if (cols[j] === k && ++c === n) i = j; return i >= 0 ? i : cols.push(k) - 1; });
        for (const r of rows.slice(1)) { const line: string[] = []; r.forEach((v, i) => { if (at[i] !== undefined) line[at[i]] = v; }); out.push(b.s ? [f.name, ...line] : line); }
      }
      const width = b.h ? cols.length + (b.s ? 1 : 0) : Math.max(0, ...out.map((r) => r.length));
      let full = out.map((r) => Array.from({ length: width }, (_, i) => r[i] ?? ''));
      if (!full.length) throw new Error('The files hold no rows.');
      const before = full.length;
      if (b.d) full = [...new Map(full.map((r) => [JSON.stringify(r), r])).values()];
      const head = b.h ? [[...(b.s ? ['file'] : []), ...cols]] : [];
      return { files: [file('merged.csv', writeCsv([...head, ...full], sep || ','), 'text/csv')], rows: [['Rows', full.length], ['Columns', width], ...((b.d ? [['Removed as the same', before - full.length]] : []) as [string, Cell][])], table: { caption: 'First rows', head: head[0] ?? Array.from({ length: width }, (_, i) => `Column ${i + 1}`), rows: full.slice(0, 50) } };
    },
    about: {
      seo: 'CSV Merger: Combine CSV Files into One',
      intro: 'Combine many CSV files into one. Columns are matched by their names, even in another order, and the header appears once, in your browser.',
      notes: ['Columns that a file does not have stay empty for its rows.', 'The separator of the first file is used for the result.', 'A column with the file name shows where each row came from.'],
      example: 'name,amount + amount,name,note\nname,amount,note',
      faq: [['Can it join tables by a key, like VLOOKUP?', 'No, it puts rows below each other.'], HERE, ['How do I open the result in Excel?', 'If accents look wrong, convert it to UTF-8 with BOM first.']],
    },
  },
  'file-checksum-verifier': {
    files: { ...ANY, sample: async () => [textFile('abc.txt', 'abc')] },
    fields: [text('h', 'Expected checksum', '', { optional: true, hint: 'SHA-1, SHA-256, SHA-384, SHA-512 or CRC-32. Leave blank to see all.' })],
    run: async ({ files: [f], s }) => {
      const b = await bytesOf(f);
      const all: [string, string][] = [['SHA-256', ''], ['SHA-1', ''], ['SHA-384', ''], ['SHA-512', '']];
      for (const a of all) a[1] = hex(new Uint8Array(await crypto.subtle.digest(a[0], b)));
      all.push(['CRC-32', (crc32(b) >>> 0).toString(16).padStart(8, '0')]);
      // People paste whole lines from checksum files: "<hash>  name" or "SHA256 (name) = <hash>".
      const want = s.h.toLowerCase().match(/\b[0-9a-f]{8,128}\b/g)?.sort((x, y) => y.length - x.length)[0] ?? '';
      if (s.h.trim() && !all.some((a) => a[1].length === want.length)) throw new Error(want.length === 32 ? 'This looks like an MD5. Use the hash generator for it.' : 'This is not a checksum. It must be 8, 40, 64, 96 or 128 characters from 0 to 9 and a to f.');
      const hit = all.find((a) => a[1] === want);
      return { rows: [['Size', size(b.length)], ...all], note: !want ? undefined : hit ? `The ${hit[0]} matches. The file is complete and unchanged.` : 'The checksum does not match. The file is damaged, incomplete or another version.', tone: !want ? undefined : hit ? 'success' : 'error' };
    },
    about: {
      seo: 'File Checksum Verifier: SHA-256, SHA-1, CRC-32',
      intro: 'Check a download against its published checksum: choose the file, paste the SHA-256, SHA-1, SHA-512 or CRC-32, and see at once if it matches.',
      notes: ['You can paste a whole line from a SHA256SUMS file.', 'The kind of checksum is recognised by its length.', 'SHA-1 and CRC-32 find accidents, but not manipulation. Prefer SHA-256.'],
      faq: [['Where do I find the right checksum?', 'On the page of the maker, not on the site you downloaded from.'], HERE, ['How large may the file be?', 'Up to 500 MB, since the browser holds it in memory.']],
    },
  },
  'file-encryption': {
    files: { ...ANY, maxMB: 200, sample: async () => [textFile('secret.txt', 'My secret\n')] },
    fields: [text('p', 'Password', 'correct horse battery staple', { hint: 'Use a long one of your own. It cannot be recovered.' }), select('m', 'Do', [['a', 'Find out by itself'], ['e', 'Encrypt'], ['d', 'Decrypt']])],
    action: 'Start',
    run: async ({ files: [f], s }) => {
      const b = await bytesOf(f);
      const ours = MAGIC.every((x, i) => b[i] === x) && b.length > 48;
      if (s.m === 'd' || (s.m === 'a' && ours)) {
        if (!ours) throw new Error('This file was not encrypted with this tool.');
        let d: Uint8Array;
        try { d = new Uint8Array(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: b.subarray(20, 32) }, await keyFrom(s.p, b.subarray(4, 20), 'decrypt'), b.subarray(32))); } catch { throw new Error('The password is wrong, or the file was changed.'); }
        const n = d[0] * 256 + d[1];
        return { files: [typed(new TextDecoder().decode(d.subarray(2, 2 + n)) || 'file', d.subarray(2 + n))], rows: [['Done', 'Decrypted'], ['Size', size(d.length - 2 - n)]], tone: 'success', note: 'The file is complete and was not changed since it was encrypted.' };
      }
      const [salt, iv] = [crypto.getRandomValues(new Uint8Array(16)), crypto.getRandomValues(new Uint8Array(12))];
      const name = new TextEncoder().encode(f.name).subarray(0, 60000);
      const body = new Uint8Array(2 + name.length + b.length);
      body.set([name.length >> 8, name.length & 255]);
      body.set(name, 2);
      body.set(b, 2 + name.length);
      const c = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, await keyFrom(s.p, salt, 'encrypt'), body));
      return { files: [{ name: `${stem(f.name)}.locked`, blob: new Blob([Uint8Array.from(MAGIC), salt, iv, c]) }], rows: [['Done', 'Encrypted'], ['Method', 'AES-256-GCM, PBKDF2 with 600,000 rounds'], ['Size', size(c.length + 32)]], note: 'Test it before you delete the original: choose the new file here and decrypt it.' };
    },
    about: {
      seo: 'File Encryption: Protect a File with a Password',
      intro: 'Encrypt a file with a password in your browser using AES-256, and decrypt it here again, for email attachments, USB sticks and cloud storage.',
      notes: ['The key is made from the password with PBKDF2-SHA-256 and 600,000 rounds, which slows down guessing.', 'The name of the file is encrypted as well. Give the new file a harmless name if needed.', 'Send the password another way than the file, such as by phone.'],
      faq: [['What if I forget the password?', 'Then the file is lost. There is no back door.'], ['Can I open it without this site?', 'Yes, with a few lines of code: 4 bytes “XU1” and a line break, 16 bytes salt, 12 bytes IV, then AES-256-GCM. Inside are two bytes for the length of the name, the name and the content.'], HERE],
    },
  },
  'garbled-text-fixer': {
    fields: [area('t', 'Garbled text', 'CafÃ© MÃ¼nchen â€“ â€œHelloâ€\u009d â‚¬5', { rows: 6 }), select('c', 'It was read as', [['windows-1252', 'Western European (Windows-1252)'], ['windows-1251', 'Cyrillic (Windows-1251)'], ['windows-1250', 'Central European (Windows-1250)'], ['macintosh', 'Mac Roman'], ['koi8-r', 'KOI8-R']])],
    run: ({ s }) => {
      const back = new Map(Array.from(new TextDecoder(s.c).decode(Uint8Array.from({ length: 256 }, (_, i) => i)), (c, i) => [c, i]));
      if (s.c === 'windows-1252') for (const i of [0x81, 0x8d, 0x8f, 0x90, 0x9d]) back.set(String.fromCharCode(i), i);
      let t = s.t;
      let times = 0;
      let fixed = 0;
      for (; times < 4; times++) {
        // Only runs that are whole UTF-8 signs are turned back, so text that is right stays.
        let out = '';
        let n = 0;
        for (let i = 0; i < t.length; ) {
          const b = back.get(t[i]) ?? 0;
          const k = b >= 0xf0 && b < 0xf5 ? 4 : b >= 0xe0 && b < 0xf0 ? 3 : b >= 0xc2 && b < 0xe0 ? 2 : 0;
          // A hard space is often turned into a normal one on the way.
          const run = Array.from({ length: k }, (_, j) => { const c = t[i + j]; return j && c === ' ' && k === 2 && b === 0xc3 ? 0xa0 : back.get(c) ?? -1; });
          let hit = '';
          if (k && run.every((x, j) => (j ? x >= 0x80 && x < 0xc0 : true))) try { hit = new TextDecoder('utf-8', { fatal: true }).decode(Uint8Array.from(run)); } catch { hit = ''; }
          if (hit) { out += hit; i += k; n++; } else out += t[i++];
        }
        if (!n) break;
        t = out;
        fixed += n;
      }
      const lost = (t.match(/\ufffd/g) ?? []).length;
      return { text: t, textLabel: 'Repaired', rows: [['Signs repaired', fixed], ['Times it was garbled', times]], note: lost ? `${lost} signs are lost: � means that the original was already gone.` : fixed ? undefined : 'Nothing to repair was found. Try another choice above.' };
    },
    about: {
      seo: 'Garbled Text Fixer: Repair Ã©, â€™ and Mojibake',
      intro: 'Repair garbled text such as CafÃ© or donâ€™t that comes from a wrong encoding, even if it was garbled twice. Words that are right stay as they are.',
      notes: ['It happens when UTF-8 is read as an older encoding and saved again.', 'Only groups that form a whole sign in UTF-8 are changed.', 'Russian that looks like РџСЂРёРІРµС‚ was read as Windows-1251.'],
      example: 'CafÃ© â‚¬5\nCafé €5',
      faq: [['How do I stop it from happening?', 'Save and open files as UTF-8 everywhere. In a database, set the connection to utf8mb4 too.'], ['Can � and ? be repaired?', 'No. Those stand where the original sign was thrown away.'], ['How do I repair a whole file?', 'Use the text encoding converter if the file itself is fine, or paste its text here if it was saved garbled.']],
    },
  },
  'dummy-file-generator': {
    fields: [pos('n', 'Size', 1, { max: 1e6 }), select('u', 'Unit', [['1000000', 'MB'], ['1048576', 'MiB'], ['1000', 'KB'], ['1024', 'KiB'], ['1', 'bytes']]), select('k', 'Content', [['r', 'Random bytes'], ['z', 'Zeros'], ['t', 'Readable text']]), text('f', 'File name', 'test.bin')],
    run: ({ n, s }) => {
      const k = Math.round(n.n * Number(s.u));
      if (k < 1) throw new Error('The file must have at least 1 byte.');
      if (k > 5e8) throw new Error('At most 500 MB are possible.');
      const parts: Uint8Array[] = [];
      const line = new TextEncoder().encode('The quick brown fox jumps over the lazy dog. 0123456789\n'.repeat(1170));
      for (let left = k; left > 0; left -= 65536) { const b = new Uint8Array(Math.min(65536, left)); if (s.k === 'r') crypto.getRandomValues(b); if (s.k === 't') for (let i = 0; i < b.length; i++) b[i] = line[(k - left + i) % 56]; parts.push(b); }
      return { files: [{ name: s.f.trim().replace(/[\\/:*?"<>|]/g, '-').slice(0, 120) || 'test.bin', blob: new Blob(parts as BlobPart[]) }], rows: [['Size', size(k)], ['Bytes', k]] };
    },
    about: {
      seo: 'Dummy File Generator: Test Files of Any Size',
      intro: 'Make a test file of an exact size, from 1 byte to 500 MB, filled with random bytes, zeros or text, to test uploads, limits and connections.',
      notes: ['Random bytes cannot be compressed, so they show the true speed of a connection.', 'Zeros shrink to almost nothing in a ZIP.', 'An ending such as .pdf does not make it a real PDF, which is good for testing checks.'],
      faq: [['How large is 10 MB exactly?', '10,000,000 bytes. 10 MiB are 10,485,760 bytes. Many programs say MB and mean MiB.'], ['Is the file downloaded from a server?', 'No, it is made on your device.'], ['What is it good for?', 'To see whether an upload form accepts a file just below its limit and refuses one just above.']],
    },
  },
};

/** For tests. */
export const tar = { readTar, writeTar };
export default specs;
