import { PDFArray, PDFDict, PDFDocument, PDFName, PDFNumber, PDFRawStream, PDFRef, decodePDFRawStream } from 'pdf-lib';
import { canvasBlob, newCanvas } from '../utils/canvas';
import { stripJpegMetadata } from '../utils/media';
import { LEFTOVER, loadPdf, withoutLeftovers } from '../utils/pdf';
import { check, percent, select, text, type Specs } from './engine';
import { bytesOf, size } from './files';
import { sampleReport } from './pdfConvert';
import { PRIVATE, unfilter } from './pdfFiles';

const PDF = 'application/pdf';
const pdfIn = { accept: `.pdf,${PDF}`, label: 'PDF', maxMB: 200 };
const short = (f: File) => `“${f.name.slice(0, 60)}”`;
const renamed = (f: File, suffix: string) => `${f.name.replace(/\.pdf$/i, '')}${suffix}.pdf`;
const pdfFile = (name: string, bytes: Uint8Array) => ({ name, blob: new Blob([bytes as BlobPart], { type: PDF }) });
/** Lets the page draw and take clicks in the middle of long work. */
const breathe = () => {
  const s = (globalThis as { scheduler?: { yield?: () => Promise<void> } }).scheduler;
  return s?.yield ? s.yield() : new Promise<void>((r) => setTimeout(r, 0));
};

/* ---- Smaller pictures ---- */

const N = (k: string) => PDFName.of(k);
const numberAt = (d: PDFDict, k: string) => Number(d.lookup(N(k))?.toString());
/** Largest side in pixels and JPEG quality, by strength. */
const STRENGTH: Record<string, [side: number, quality: number]> = { l: [2400, 0.82], m: [1600, 0.68], s: [1100, 0.5] };
// ponytail: a picture is judged by its pixels, not by how large it is drawn on the page. Read the drawing commands for its size on paper if a fixed DPI is wanted.
// ponytail: pictures above 64 megapixels are left alone, since decoding one can use up a phone's memory. Decode in strips if posters matter.
const MAX_PICTURE = 64e6;

/** Colour channels a browser's JPEG can stand in for: 3 for RGB, 1 for plain grey, 0 for the rest (CMYK, colour tables, spot colours). */
function channels(cs: unknown): number {
  if (cs === N('DeviceRGB')) return 3;
  if (cs === N('DeviceGray')) return 1;
  if (!(cs instanceof PDFArray)) return 0;
  const kind = cs.lookup(0);
  if (kind === N('CalRGB')) return 3;
  const profile = kind === N('ICCBased') ? cs.lookup(1) : undefined;
  return profile instanceof PDFRawStream && numberAt(profile.dict, 'N') === 3 ? 3 : 0;
}
/** A mask that hides nothing is as good as none. */
const solid = (m: PDFRawStream) => { try { return !m.dict.has(N('DecodeParms')) && decodePDFRawStream(m).decode().every((v) => v === 255); } catch { return false; } };

/** The picture as a JPEG of at most `side` pixels, or null when it is of a kind that is better left alone. */
async function asJpeg(o: PDFRawStream, side: number, quality: number): Promise<{ bytes: Uint8Array; w: number; h: number; grey: boolean; unmask: boolean } | null> {
  const d = o.dict;
  const [w, h, c] = [numberAt(d, 'Width'), numberAt(d, 'Height'), channels(d.lookup(N('ColorSpace')))];
  if (!c || !(w > 0 && h > 0) || w * h > MAX_PICTURE || ['Mask', 'ImageMask', 'Alternates'].some((k) => d.has(N(k)))) return null;
  // Reversed or stretched sample values would be lost.
  const range = d.lookup(N('Decode'));
  if (range && !(range instanceof PDFArray && range.asArray().every((v, i) => Number(v.toString()) === i % 2))) return null;
  const f = d.lookup(N('Filter'));
  const filters = f instanceof PDFArray ? f.asArray().map(String) : f ? [String(f)] : [];
  const mask = d.lookup(N('SMask'));
  let source: Blob | ImageData;
  let unmask = false;
  if (filters.join() === '/DCTDecode') {
    // A mask blended into the picture beforehand needs the picture at its own size.
    if (d.has(N('DecodeParms')) || (mask instanceof PDFRawStream && mask.dict.has(N('Matte')))) return null;
    // Without its EXIF block the browser does not turn the picture, which a PDF reader never does.
    source = new Blob([stripJpegMetadata(o.contents) as BlobPart], { type: 'image/jpeg' });
  } else {
    // JPEG blurs the hard edges of see-through pictures, so those stay as they are.
    unmask = mask instanceof PDFRawStream && solid(mask);
    if ((mask && !unmask) || numberAt(d, 'BitsPerComponent') !== 8) return null;
    const parms = d.lookup(N('DecodeParms'));
    const predictor = parms instanceof PDFDict ? Number(parms.lookup(N('Predictor'))?.toString() ?? 1) : parms ? 0 : 1;
    let raw = decodePDFRawStream(o).decode();
    if (predictor >= 10 && raw.length >= (w * c + 1) * h) raw = unfilter(raw, w, h, c);
    else if (predictor !== 1) return null;
    if (raw.length < w * h * c) return null;
    const rgba = new Uint8ClampedArray(w * h * 4).fill(255);
    for (let i = 0, j = 0; i < w * h * 4; i += 4, j += c) {
      rgba[i] = raw[j];
      rgba[i + 1] = raw[c === 3 ? j + 1 : j];
      rgba[i + 2] = raw[c === 3 ? j + 2 : j];
    }
    source = new ImageData(rgba, w, h);
  }
  const k = Math.min(1, side / Math.max(w, h));
  // The numbers are kept as they are stored: the PDF says which colours they mean.
  const bmp = await createImageBitmap(source, { colorSpaceConversion: 'none', ...(k < 1 ? { resizeWidth: Math.max(1, Math.round(w * k)), resizeHeight: Math.max(1, Math.round(h * k)), resizeQuality: 'high' as const } : {}) });
  const { canvas, ctx } = newCanvas(bmp.width, bmp.height);
  ctx.drawImage(bmp, 0, 0);
  bmp.close();
  const out = { bytes: await bytesOf(await canvasBlob(canvas, 'image/jpeg', quality)), w: canvas.width, h: canvas.height, grey: c === 1, unmask };
  canvas.width = canvas.height = 0;
  return out;
}

/** A report with a large, grainy picture on its first page, as a camera or scanner would leave it. */
async function samplePictures(): Promise<File> {
  const doc = await PDFDocument.load(await bytesOf(await sampleReport()), { updateMetadata: false });
  const [W, H] = [2400, 1600];
  const { canvas, ctx } = newCanvas(W, H);
  const px = ctx.createImageData(W, H);
  let seed = 7;
  for (let i = 0, x = 0, y = 0; i < px.data.length; i += 4) {
    seed = (seed * 16807) % 2147483647;
    const grain = (seed & 63) - 32;
    px.data[i] = 40 + x / 12 + grain;
    px.data[i + 1] = 90 + y / 16 + grain;
    px.data[i + 2] = 200 - x / 16 + grain;
    px.data[i + 3] = 255;
    if (++x === W) { x = 0; y++; }
  }
  ctx.putImageData(px, 0, 0);
  ctx.fillStyle = '#c8283c';
  ctx.fillRect(1000, 600, 400, 400);
  const picture = await doc.embedJpg(await bytesOf(await canvasBlob(canvas, 'image/jpeg', 0.92)));
  doc.getPage(0).drawImage(picture, { x: 72, y: 180, width: 450, height: 300 });
  return new File([(await doc.save()) as BlobPart], 'report-with-photo.pdf', { type: PDF });
}

/* ---- Passwords. The library is fetched from this site when one of these tools first runs, and not before. ---- */

const secure = () => import('@cantoo/pdf-lib');
/** A PDF opened with the password library, which unpacks the dead object streams Preview leaves in a file just as pdf-lib does (see `withoutLeftovers`). */
async function load(bytes: Uint8Array, options: Parameters<Awaited<ReturnType<typeof secure>>['PDFDocument']['load']>[1]) {
  const { PDFDocument: Doc, PDFName: Name, PDFStream: Stream } = await secure();
  const safe = withoutLeftovers(bytes);
  const doc = await Doc.load(safe, options);
  if (safe !== bytes) for (const [ref, o] of doc.context.enumerateIndirectObjects()) if (o instanceof Stream && o.dict.has(Name.of(LEFTOVER.decodeText()))) doc.context.delete(ref);
  return doc;
}

type Lock = Parameters<Awaited<ReturnType<typeof secure>>['PDFDocument']['prototype']['encrypt']>[0];

/** The PDF encrypted with AES-256. `null` when it is encrypted already. `archive` says that it claimed to be PDF/A, which a locked file cannot be. */
export async function lock(bytes: Uint8Array, options: Lock): Promise<{ bytes: Uint8Array; pages: number; archive: boolean } | null> {
  const { PDFSecurity } = await secure();
  const doc = await load(bytes, { ignoreEncryption: true, updateMetadata: false });
  if (doc.isEncrypted) return null;
  const pages = doc.getPageCount();
  let archive = false;
  try {
    doc.encrypt(options);
  } catch {
    // The library refuses archive copies. The reader asked for a password, so the file gets one and the note says what that costs.
    archive = true;
    doc.context.security = PDFSecurity.create(doc.context, options).encrypt();
  }
  return { bytes: await doc.save(), pages, archive };
}
const unreadable = (f: File) => new Error(`${short(f)} could not be read as a PDF. It may be damaged.`);
const KEY = text('p', 'Password', 'sample', { optional: true, hint: 'The one that opens the file. Leave it empty for a file that opens freely but will not print or copy.' });

const specs: Specs = {
  'compress-pdf': {
    files: { ...pdfIn, sample: async () => [await samplePictures()] },
    fields: [select('s', 'Strength', [['l', 'Light: pictures stay crisp'], ['m', 'Medium'], ['s', 'Strong: smallest file']], 'm')],
    run: async ({ files: [f], s }) => {
      const before = await bytesOf(f);
      const doc = await loadPdf(before, true).catch((e: Error) => { throw new Error(`${short(f)} ${e.message}`); });
      const [side, quality] = STRENGTH[s.s];
      const objects = doc.context.enumerateIndirectObjects();
      // Masks are pictures too, but their values are not colours.
      const masks = new Set<PDFRef>();
      for (const [, o] of objects) if (o instanceof PDFRawStream) for (const k of ['SMask', 'Mask']) { const r = o.dict.get(N(k)); if (r instanceof PDFRef) masks.add(r); }
      let [found, done] = [0, 0];
      let rest = performance.now() + 50;
      for (const [ref, o] of objects) {
        if (!(o instanceof PDFRawStream) || o.dict.lookup(N('Subtype')) !== N('Image') || masks.has(ref)) continue;
        found++;
        if (performance.now() > rest) { await breathe(); rest = performance.now() + 50; }
        // A picture that cannot be read is no reason to refuse the file: it stays as it is.
        const jpg = await asJpeg(o, side, quality).catch(() => null);
        // A gain of a few per cent is not worth a second round of JPEG.
        if (!jpg || jpg.bytes.length > o.contents.length * 0.9) continue;
        const d = o.dict;
        d.set(N('Filter'), N('DCTDecode'));
        d.delete(N('DecodeParms'));
        d.set(N('Width'), PDFNumber.of(jpg.w));
        d.set(N('Height'), PDFNumber.of(jpg.h));
        d.set(N('BitsPerComponent'), PDFNumber.of(8));
        // The browser writes grey as three equal colours.
        if (jpg.grey) d.set(N('ColorSpace'), N('DeviceRGB'));
        if (jpg.unmask) d.delete(N('SMask'));
        doc.context.assign(ref, PDFRawStream.of(d, jpg.bytes));
        done++;
      }
      const packed = await doc.save();
      // Under one per cent the original is the better file to keep.
      const gain = packed.length <= before.length * 0.99;
      const after = gain ? packed : before;
      return {
        files: [gain ? pdfFile(renamed(f, '-compressed'), packed) : { name: f.name, blob: f }],
        rows: [['Size before', size(before.length)], ['Size after', size(after.length)], ['Saved', percent((1 - after.length / before.length) * 100, 1)], ['Pictures', found], ['Pictures made smaller', gain ? done : 0]],
        note: gain
          ? done ? 'Text, fonts and drawings are untouched. The pictures were saved again as JPEG, so look at the result before you delete the original.' : 'No picture was made smaller. The saving comes from storing the file more tightly.'
          : !found ? 'This PDF has no pictures to shrink, so it is returned as it was. Text and fonts are already stored compactly.'
          : s.s === 's' ? 'The pictures in this PDF could not be made smaller, so it is returned as it was.' : 'The pictures in this PDF could not be made smaller, so it is returned as it was. Try a stronger setting.',
        tone: gain ? 'success' : 'info',
      };
    },
    about: {
      seo: 'Compress PDF: Smaller File, Text Stays Text',
      intro: 'Make a PDF smaller in your browser by shrinking the pictures inside it, while the text stays sharp and selectable and nothing is uploaded.',
      notes: [
        'Pictures are scaled down to a largest side of 2,400, 1,600 or 1,100 pixels and saved again as JPEG. A picture is replaced only when that makes it clearly smaller.',
        'Text, fonts and line drawings are not touched, so they stay sharp and can still be selected and searched.',
        'Pictures with see-through parts, print colours (CMYK), a colour table, and one-bit fax scans are left as they are.',
        'A PDF made of text alone has little to give. It comes back unchanged unless storing it more tightly saves something.',
      ],
      faq: [
        ['Will the quality drop?', 'Only in the pictures. Light is hard to tell from the original on a screen. Strong shows in photos and scans. Keep the original until you have looked at the result.'],
        ['Why did my PDF not get smaller?', 'It holds no pictures, or they are already small, or they are stored in a form this tool leaves alone. Text and fonts cannot be squeezed much further.'],
        PRIVATE,
      ],
    },
  },
  'unlock-pdf': {
    files: { ...pdfIn, sample: async () => [new File([(await lock(await bytesOf(await sampleReport()), { userPassword: KEY.value, ownerPassword: `${KEY.value}-0`, permissions: {} }))!.bytes as BlobPart], 'confidential.pdf', { type: PDF })] },
    fields: [KEY],
    run: async ({ files: [f], s }) => {
      const { PDFDict: Dict, PDFInvalidObject: Broken, PDFName: Name, PDFRawStream: Raw, PDFRef: Ref, PDFStream: Stream } = await secure();
      const bytes = await bytesOf(f);
      // ponytail: the file is read up to three times (is it locked, then each password). Check the password against the encryption entry alone if large locked files turn out slow.
      const probe = await load(bytes, { ignoreEncryption: true, updateMetadata: false }).catch(() => { throw unreadable(f); });
      if (!probe.isEncrypted) throw new Error('This PDF has no password and no restrictions, so there is nothing to remove.');
      let doc: typeof probe | undefined;
      let used = '';
      // The empty password opens a file that is only restricted.
      for (const password of new Set([s.p, ''])) {
        try {
          doc = await load(bytes, { password, updateMetadata: false });
          used = password;
          break;
        } catch (e) {
          // The library's own two words for a password that does not fit.
          if (!/^(NEEDS PASSWORD|Password incorrect)$/.test((e as Error).message)) throw new Error('This PDF is locked in a way this tool cannot read, such as with a certificate. Open it in a PDF reader and save a copy without protection.');
        }
      }
      if (!doc) throw new Error(s.p ? 'That password does not open this PDF. Check capital letters and spaces, then try again.' : 'This PDF needs a password to open. Type it into Password.');
      const was = probe.context.trailerInfo;
      // The library reads a file from top to bottom and takes in every packed group of objects it meets, also one the file no longer uses.
      // Encryption changes words and bytes, never what an object is made of. So where an object now has another make-up than before, a leftover has taken its place, and the copy would be damaged.
      // `load` takes the leftovers out of a file indexed by plain tables, as Preview writes it. This is the guard for any other file that carries one.
      // ponytail: such files are refused. Reading the index entries of a file indexed by a stream would tell the live objects from the leftovers.
      const make = (o: unknown) => (o instanceof Stream ? o.dict : o instanceof Dict ? o : undefined)?.keys().map(String).sort().join();
      const mixed = was.Root !== doc.context.trailerInfo.Root || probe.context.enumerateIndirectObjects().some(([ref, o]) => {
        const now = doc.context.lookup(ref);
        return !(o instanceof Broken) && now && !(now instanceof Broken) && (o.constructor !== now.constructor || make(o) !== make(now));
      });
      if (mixed) throw new Error('This PDF is stored in a way this tool cannot unlock without damaging it. Open it in a PDF reader with the password and print it to a new PDF.');
      // The library drops the lock from the file's index but leaves its parts behind: the encryption entry, and the old index that still points at it.
      if (was.Encrypt instanceof Ref) doc.context.delete(was.Encrypt);
      for (const [ref, o] of probe.context.enumerateIndirectObjects()) if (o instanceof Raw && o.dict.lookup(Name.of('Type')) === Name.of('XRef')) doc.context.delete(ref);
      // Title and author hang on the old index too.
      doc.context.trailerInfo.Info ??= was.Info;
      let pages = 0;
      try { pages = doc.getPageCount(); } catch { /* handled below */ }
      if (!pages) throw unreadable(f);
      const out = await doc.save();
      return {
        files: [pdfFile(renamed(f, '-unlocked'), out)],
        rows: [['Pages', pages], ['Size', size(out.length)]],
        note: used ? 'The password is removed. Anyone can open, print and copy this copy.' : 'This PDF opened without a password. Its limits on printing, copying and editing are removed.',
        tone: 'success',
      };
    },
    about: {
      seo: 'Unlock PDF: Remove a Password You Know',
      intro: 'Remove the password from a PDF that you can open, and the limits on printing, copying and editing with it, in your browser with nothing uploaded.',
      notes: [
        'You must know the password. This tool does not guess or crack passwords.',
        'A PDF that opens freely but will not print or copy is unlocked with Password left empty.',
        'The unlocked copy holds the same pages, text, bookmarks and form fields. Only the encryption is taken away.',
        'It reads the standard password protection of PDF: RC4, AES-128 and AES-256. A file locked with a certificate cannot be opened here.',
      ],
      faq: [
        ['I forgot the password. Can this tool open the file?', 'No. It removes a password that you type in. Without the password the contents cannot be read.'],
        ['Which password do I need?', 'The one that opens the file. The owner password, which sets what readers may do, works as well.'],
        PRIVATE,
      ],
    },
  },
  'protect-pdf': {
    files: { ...pdfIn, sample: async () => [await sampleReport()] },
    fields: [text('p', 'Password', 'correct horse battery staple', { hint: 'Use a long one of your own. It cannot be recovered.' }), check('pr', 'Allow printing', true), check('cp', 'Allow copying text and pictures', true), check('ed', 'Allow editing, notes and form filling', true)],
    run: async ({ files: [f], s, b }) => {
      // AES-256 reads at most 127 bytes of a password; a longer one would be cut short without a word.
      if (new TextEncoder().encode(s.p).length > 127) throw new Error('This password is too long for a PDF. Use at most 127 characters (accented letters count as 2, emoji as 4).');
      const free = b.pr && b.cp && b.ed;
      // Limits only hold while the owner password differs from the one that opens the file, so it is a random one that nobody keeps.
      const owner = free ? s.p : Array.from(crypto.getRandomValues(new Uint8Array(24)), (v) => v.toString(16).padStart(2, '0')).join('');
      const out = await lock(await bytesOf(f), { userPassword: s.p, ownerPassword: owner, permissions: { printing: b.pr ? 'highResolution' : false, copying: b.cp, contentAccessibility: true, modifying: b.ed, annotating: b.ed, fillingForms: b.ed, documentAssembly: b.ed } }).catch(() => { throw unreadable(f); });
      if (!out) throw new Error('This PDF is already protected. Remove its password with Unlock PDF first, then protect it again.');
      const plain = /^[\x20-\x7e]*$/.test(s.p);
      return {
        files: [pdfFile(renamed(f, '-protected'), out.bytes)],
        rows: [['Pages', out.pages], ['Size', size(out.bytes.length)], ['Encryption', 'AES-256']],
        note: out.archive ? 'This file was marked as an archive copy (PDF/A). With a password it no longer meets that standard, and cannot be opened without the password.'
          : !plain ? 'Some PDF readers, Apple’s among them, do not accept accented letters or emoji in a password. Check that the file opens in yours, or use plain letters, digits and signs.'
          : free ? 'The file cannot be opened without the password.' : 'The file cannot be opened without the password. The limits are a request that most PDF readers respect and some ignore.',
        tone: 'success',
      };
    },
    about: {
      seo: 'Protect PDF: Add a Password, AES-256, No Upload',
      intro: 'Put a password on a PDF in your browser with AES-256 encryption, and choose whether readers may print, copy or edit it, with nothing uploaded.',
      notes: [
        'The file is encrypted with AES-256, the strongest protection PDF has. Without the password it cannot be opened, and a long password is what makes that hold.',
        'The limits on printing, copying and editing are a request. Adobe Reader and most others respect it, some programs ignore it, and anyone with the password can take the limits off again.',
        'A forgotten password cannot be recovered, so keep it somewhere safe.',
        'Plain letters, digits and signs are the safe choice for the password. Some PDF readers, Apple’s among them, refuse accented letters and emoji, and readers from before about 2010 cannot open these files at all.',
      ],
      faq: [
        ['Can the password be recovered if I forget it?', 'No. The file never leaves your device and the password is stored nowhere, so nobody can open the file without it.'],
        ['Do the limits on printing and copying really hold?', 'Only in readers that respect them. They stop casual use, not someone determined. The password is what protects the contents.'],
        PRIVATE,
      ],
    },
  },
};

export default specs;
