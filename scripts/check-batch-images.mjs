// Checks for batch mode in the Image Compressor, Converter and Resizer: the
// output names, the de-duplication of names inside the ZIP, the ZIP itself
// (read back with fflate's own reader and by looking at the raw bytes), and
// the sizing rules a batch applies to each image. Expected values are worked
// out by hand. Canvas work needs a browser and is not covered here.
import ts from 'typescript';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { unzipSync } from 'fflate';

const transpile = (src) => ts.transpileModule(src, { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2020 } }).outputText;

/** A whole src/utils module, transpiled; the lazy fflate import is pointed at node_modules. */
async function load(file) {
  const src = readFileSync(file, 'utf8').replace(/import\('(fflate)'\)/g, (_, name) => `import(${JSON.stringify(import.meta.resolve(name))})`);
  return import('data:text/javascript,' + encodeURIComponent(transpile(src)));
}

/** Pure helpers from a page: the code between `from` and `to`, transpiled and imported. */
async function loadSlice(file, from, to, names) {
  const src = readFileSync(file, 'utf8');
  return import('data:text/javascript,' + encodeURIComponent(transpile(src.slice(src.indexOf(from), src.indexOf(to)) + `\nexport { ${names.join(', ')} };`)));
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

const Z = await load('src/utils/zip.ts');
const M = await load('src/utils/media.ts');

/* ---- Output names: the same pattern each tool uses for a single image --- */

eq('converter: PNG target', Z.outputName('logo.jpg', 'image/png'), 'logo.png');
eq('converter: JPEG target uses .jpg', Z.outputName('logo.png', 'image/jpeg'), 'logo.jpg');
eq('converter: WebP target', Z.outputName('logo.png', 'image/webp'), 'logo.webp');
eq('compressor: JPEG', Z.outputName('photo.png', 'image/jpeg', '-compressed'), 'photo-compressed.jpg');
eq('compressor: PNG', Z.outputName('photo.png', 'image/png', '-compressed'), 'photo-compressed.png');
eq('compressor: WebP', Z.outputName('photo.jpeg', 'image/webp', '-compressed'), 'photo-compressed.webp');
eq('resizer: JPEG with the size', Z.outputName('IMG_0042.HEIC', 'image/jpeg', '-2000x1125'), 'IMG_0042-2000x1125.jpg');
eq('resizer: PNG with the size', Z.outputName('icon.svg', 'image/png', '-512x512'), 'icon-512x512.png');
eq('resizer: WebP with the size', Z.outputName('banner.gif', 'image/webp', '-800x200'), 'banner-800x200.webp');
eq('only the last extension is replaced', Z.outputName('report.final.v2.png', 'image/webp'), 'report.final.v2.webp');
eq('a name without an extension keeps all of it', Z.outputName('scan', 'image/png'), 'scan.png');
eq('spaces and non-ASCII letters are kept', Z.outputName('Été à Paris 01.JPG', 'image/webp'), 'Été à Paris 01.webp');
eq('a name that is only an extension falls back to "image"', Z.outputName('.png', 'image/jpeg'), 'image.jpg');

/* ---- Names inside the ZIP ---------------------------------------------- */

eq('distinct names are left alone, in order', Z.uniqueNames(['b.jpg', 'a.jpg', 'c.png']), ['b.jpg', 'a.jpg', 'c.png']);
eq('a repeat gets -2', Z.uniqueNames(['photo.jpg', 'photo.jpg']), ['photo.jpg', 'photo-2.jpg']);
eq('further repeats count up', Z.uniqueNames(['photo.jpg', 'photo.jpg', 'photo.jpg', 'photo.jpg']), ['photo.jpg', 'photo-2.jpg', 'photo-3.jpg', 'photo-4.jpg']);
eq('the number skips a name that is already there', Z.uniqueNames(['photo.jpg', 'photo-2.jpg', 'photo.jpg']), ['photo.jpg', 'photo-2.jpg', 'photo-3.jpg']);
eq('a made-up name is not handed out twice', Z.uniqueNames(['photo.jpg', 'photo.jpg', 'photo-2.jpg']), ['photo.jpg', 'photo-2.jpg', 'photo-2-2.jpg']);
eq('same base, different extension is not a clash', Z.uniqueNames(['photo.jpg', 'photo.png']), ['photo.jpg', 'photo.png']);
eq('case is ignored, as macOS and Windows do', Z.uniqueNames(['Photo.JPG', 'photo.jpg']), ['Photo.JPG', 'photo-2.jpg']);
eq('the number goes before the last extension only', Z.uniqueNames(['a.b.webp', 'a.b.webp']), ['a.b.webp', 'a.b-2.webp']);
eq('no extension', Z.uniqueNames(['scan', 'scan']), ['scan', 'scan-2']);
eq('a leading dot is not an extension', Z.uniqueNames(['.hidden', '.hidden']), ['.hidden', '.hidden-2']);
eq('empty list', Z.uniqueNames([]), []);
const hundred = Z.uniqueNames(Array(100).fill('x.png'));
eq('a hundred copies are all distinct and end at -100', [new Set(hundred).size, hundred[99]], [100, 'x-100.png']);

/* ---- The ZIP ----------------------------------------------------------- */

const text = (s) => new TextEncoder().encode(s);
const every = Uint8Array.from({ length: 256 }, (_, i) => i);
// Noise, so a stored copy and a deflated one could not be the same length by accident.
const noise = Uint8Array.from({ length: 5000 }, (_, i) => (i * 7919 + (i >> 3) * 104729) & 255);
const entries = [
  { name: 'photo.jpg', bytes: noise },
  { name: 'photo.jpg', bytes: every },
  { name: 'Été 01.webp', bytes: text('not really a WebP') },
  { name: 'empty.png', bytes: new Uint8Array(0) },
  { name: 'photo.jpg', bytes: text('third') },
];
const zip = await Z.zipFiles(entries);
const back = unzipSync(zip);
eq('zip: names come back de-duplicated and in order', Object.keys(back), ['photo.jpg', 'photo-2.jpg', 'Été 01.webp', 'empty.png', 'photo-3.jpg']);
eq(
  'zip: every file comes back byte for byte',
  Object.values(back).map((b) => Buffer.from(b).toString('hex')),
  entries.map((e) => Buffer.from(e.bytes).toString('hex'))
);
eq('zip: the result is a Uint8Array', zip instanceof Uint8Array, true);

// Independent of fflate's reader: the bytes of the archive itself.
const view = new DataView(zip.buffer, zip.byteOffset, zip.byteLength);
eq('zip: starts with a local file header (PK\\x03\\x04)', view.getUint32(0, true), 0x04034b50);
eq('zip: the first file is stored, not deflated (method 0)', view.getUint16(8, true), 0);
eq('zip: its compressed and real sizes are both 5000', [view.getUint32(18, true), view.getUint32(22, true)], [5000, 5000]);
const nameLength = view.getUint16(26, true);
const dataAt = 30 + nameLength + view.getUint16(28, true);
eq('zip: its name is in the header', Buffer.from(zip.subarray(30, 30 + nameLength)).toString('utf8'), 'photo.jpg');
eq('zip: its data follows the header unchanged', Buffer.from(zip.subarray(dataAt, dataAt + 5000)).equals(Buffer.from(noise)), true);
// End of central directory: 22 bytes with no comment; the entry count is at offset 10.
const end = zip.length - 22;
eq('zip: ends with the end-of-central-directory record', view.getUint32(end, true), 0x06054b50);
eq('zip: which counts five entries', view.getUint16(end + 10, true), 5);
const payload = entries.reduce((n, e) => n + e.bytes.length, 0);
eq('zip: nothing was compressed away', zip.length > payload, true);

eq('zip: an empty batch is still a readable archive', Object.keys(unzipSync(await Z.zipFiles([]))), []);
const one = unzipSync(await Z.zipFiles([{ name: 'only.png', bytes: every }]));
eq('zip: a single file', [Object.keys(one), Buffer.from(one['only.png']).equals(Buffer.from(every))], [['only.png'], true]);
const megabyte = Uint8Array.from({ length: 1 << 20 }, (_, i) => (i * 31) & 255);
const big = unzipSync(await Z.zipFiles([{ name: 'big.jpg', bytes: megabyte }]));
eq('zip: a megabyte survives', Buffer.from(big['big.jpg']).equals(Buffer.from(megabyte)), true);

/* ---- Sizes in a batch: each image keeps its own shape ------------------- */

const size = (sw, sh, w, h, lock) => M.outputSize(sw, sh, M.batchChoice(w, h, lock));
eq('batchChoice: width typed, locked', M.batchChoice('800', '', true), { mode: 'px', pct: 100, w: '800', h: '', lock: true, driver: 'w' });
eq('batchChoice: only the height typed, locked', M.batchChoice('', '600', true).driver, 'h');
eq('batchChoice: both typed, the width drives', M.batchChoice('800', '600', true).driver, 'w');
eq('batchChoice: spaces count as blank', M.batchChoice('  ', '600', true).driver, 'h');
eq('batch px: 800 wide, landscape 4:3', size(4000, 3000, '800', '', true), { w: 800, h: 600 });
eq('batch px: 800 wide, portrait 3:4', size(3000, 4000, '800', '', true), { w: 800, h: 1067 });
eq('batch px: 800 wide, square', size(1200, 1200, '800', '', true), { w: 800, h: 800 });
eq('batch px: 600 high, landscape 16:9', size(1920, 1080, '', '600', true), { w: 1067, h: 600 });
eq('batch px: 600 high, portrait 9:16', size(1080, 1920, '', '600', true), { w: 338, h: 600 });
eq('batch px: both typed and locked, the height follows the image', size(1920, 1080, '800', '600', true), { w: 800, h: 450 });
eq('batch px: nothing typed keeps each image as it is', [size(4000, 3000, '', '', true), size(640, 480, '', '', false)], [{ w: 4000, h: 3000 }, { w: 640, h: 480 }]);
eq('batch px: unlocked stretches to both', size(4000, 3000, '500', '500', false), { w: 500, h: 500 });
eq('batch px: unlocked, a blank side keeps the image\'s own', size(4000, 3000, '500', '', false), { w: 500, h: 3000 });
const half = { mode: 'pct', pct: 50, w: '', h: '', lock: true, driver: 'w' };
eq('batch %: 50% of each image', [M.outputSize(4000, 3000, half), M.outputSize(1080, 1920, half), M.outputSize(101, 51, half)], [{ w: 2000, h: 1500 }, { w: 540, h: 960 }, { w: 51, h: 26 }]);
eq('batch: an oversized request is capped in proportion', M.capSize(...Object.values(M.outputSize(4000, 2000, { ...half, pct: 400 }))), { w: 5792, h: 2896, capped: true });

/* ---- The Converter's presets, applied per image in a batch -------------- */

const { presetSize } = await loadSlice('src/pages/Image-Tools/ImageConverter.tsx', 'type Preset =', 'const clamp =', ['presetSize']);
eq('preset: original', presetSize('original', 2400, 1200), [2400, 1200]);
eq('preset: 50%', [presetSize('50', 4000, 3000), presetSize('50', 3000, 4000)], [[2000, 1500], [1500, 2000]]);
eq('preset: 25%', presetSize('25', 4000, 3000), [1000, 750]);
eq('preset: 1280 wide (the explainer\'s example)', presetSize('w1280', 2400, 1200), [1280, 640]);
eq('preset: 1920 wide, portrait', presetSize('w1920', 3000, 4000), [1920, 2560]);
eq('preset: 800 wide', presetSize('w800', 1600, 900), [800, 450]);
eq('preset: fit in 512, landscape and portrait', [presetSize('s512', 2000, 1000), presetSize('s512', 1000, 2000)], [[512, 256], [256, 512]]);
eq('preset: fit in 256', presetSize('s256', 1024, 768), [256, 192]);
eq('preset: custom leaves the size to the typed fields', presetSize('custom', 2400, 1200), null);

/* ---- fflate stays out of every other page ------------------------------- */

const files = (dir) => readdirSync(dir, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? files(join(dir, e.name)) : /\.tsx?$/.test(e.name) ? [join(dir, e.name)] : []));
// The files in src/specs are themselves fetched only with their own tools.
eq('outside src/specs, fflate is named in src/utils/zip.ts and nowhere else', files('src').filter((f) => !f.startsWith(join('src', 'specs')) && readFileSync(f, 'utf8').includes('fflate')), ['src/utils/zip.ts']);
const zipSource = readFileSync('src/utils/zip.ts', 'utf8');
eq('and only as a lazy import, so a single-image visit never fetches it', [/from\s+['"]fflate['"]/.test(zipSource), /import\('fflate'\)/.test(zipSource)], [false, true]);
const pages = ['ImageCompressor', 'ImageConverter', 'ImageResizer'].map((n) => readFileSync(`src/pages/Image-Tools/${n}.tsx`, 'utf8'));
eq('the three pages share the batch list and the name helper', pages.map((p) => [p.includes('ImageBatchList'), p.includes('useImageBatch'), p.includes('outputName(file.name')]), Array(3).fill([true, true, true]));
eq('and still register under their own ids', pages.map((p) => p.match(/<ToolPage id="(\w+)"/)?.[1]), ['image_compressor', 'image_converter', 'image_resizer']);

console.log(bad ? `${bad} of ${total} checks failed` : `all ${total} checks pass`);
process.exit(bad ? 1 : 0);
