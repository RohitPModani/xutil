// Checks for the image and PDF tools: the pure helpers in src/utils/media.ts
// and src/utils/pdf.ts against answers worked out by hand, the metadata
// strippers against byte fixtures (verified with exifr, an independent
// parser), and real pdf-lib merges, splits and image embeds.
import ts from 'typescript';
import zlib from 'node:zlib';
import { readFileSync } from 'node:fs';
import exifr from 'exifr';
import { PDFDocument } from 'pdf-lib';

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
const near = (name, got, want, tolerance = 0.01) => eq(name, Math.abs(got - want) <= tolerance ? want : got, want);
const throws = async (name, fn, pattern) => {
  let message = 'did not throw';
  try {
    await fn();
  } catch (e) {
    message = e.message;
  }
  eq(name, pattern.test(message) ? 'ok' : message, 'ok');
};

const M = await load('src/utils/media.ts');
const P = await load('src/utils/pdf.ts');

/* ---- Geometry ---------------------------------------------------------- */

eq('aspectRect free is the whole image', M.aspectRect(0, 4000, 3000), { x: 0, y: 0, w: 4000, h: 3000 });
eq('aspectRect 1:1 on 4000x3000', M.aspectRect(1, 4000, 3000), { x: 500, y: 0, w: 3000, h: 3000 });
eq('aspectRect 16:9 on 4000x3000', M.aspectRect(16 / 9, 4000, 3000), { x: 0, y: 375, w: 4000, h: 2250 });
eq('aspectRect 9:16 on 4000x3000', M.aspectRect(9 / 16, 4000, 3000), { x: 1156, y: 0, w: 1688, h: 3000 });
eq('clampRect pulls an overhanging rectangle back in', M.clampRect({ x: 90, y: -5, w: 30, h: 500 }, 100, 80), { x: 70, y: 0, w: 30, h: 80 });
eq('clampRect survives NaN', M.clampRect({ x: NaN, y: NaN, w: NaN, h: NaN }, 100, 80), { x: 0, y: 0, w: 1, h: 1 });

const start = { x: 100, y: 100, w: 200, h: 100 };
eq('drag move', M.dragRect(start, 'move', 30, -20, 1000, 500), { x: 130, y: 80, w: 200, h: 100 });
eq('drag move stops at the edge', M.dragRect(start, 'move', 5000, 5000, 1000, 500), { x: 800, y: 400, w: 200, h: 100 });
eq('drag se, free', M.dragRect(start, 'se', 50, 25, 1000, 500), { x: 100, y: 100, w: 250, h: 125 });
eq('drag nw, free', M.dragRect(start, 'nw', -50, -25, 1000, 500), { x: 50, y: 75, w: 250, h: 125 });
eq('drag e past the image edge', M.dragRect(start, 'e', 5000, 0, 1000, 500), { x: 100, y: 100, w: 900, h: 100 });
eq('drag w past the opposite edge leaves 1 px', M.dragRect(start, 'w', 5000, 0, 1000, 500), { x: 299, y: 100, w: 1, h: 100 });
eq('drag se, 2:1 locked, follows the larger move', M.dragRect(start, 'se', 100, 10, 1000, 500, 2), { x: 100, y: 100, w: 300, h: 150 });
eq('drag se, 2:1 locked, limited by the bottom edge', M.dragRect(start, 'se', 5000, 5000, 1000, 500, 2), { x: 100, y: 100, w: 800, h: 400 });
eq('drag nw, 2:1 locked, anchored bottom-right', M.dragRect(start, 'nw', -100, 0, 1000, 500, 2), { x: 0, y: 50, w: 300, h: 150 });
eq('drag e, 2:1 locked, grows about the vertical middle', M.dragRect(start, 'e', 100, 0, 1000, 500, 2), { x: 100, y: 75, w: 300, h: 150 });
eq('drag s, 1:1 locked, grows about the horizontal middle', M.dragRect({ x: 100, y: 100, w: 100, h: 100 }, 's', 0, 100, 1000, 500, 1), { x: 50, y: 100, w: 200, h: 200 });

eq('editRect width, free', M.editRect(start, 'w', 5000, 1000, 500), { x: 0, y: 100, w: 1000, h: 100 });
eq('editRect width, 2:1 locked', M.editRect(start, 'w', 400, 1000, 500, 2), { x: 100, y: 100, w: 400, h: 200 });
eq('editRect height, 2:1 locked, limited by the image', M.editRect(start, 'h', 5000, 1000, 500, 2), { x: 0, y: 0, w: 1000, h: 500 });


eq('capSize leaves a small canvas alone', M.capSize(1920, 1080), { w: 1920, h: 1080, capped: false });
eq('capSize by side', M.capSize(16384, 100), { w: 8192, h: 50, capped: true });
const capped = M.capSize(8000, 6000);
eq('capSize by area keeps 4:3 and fits 16,777,216 px', [capped.capped, capped.w * capped.h <= 16777216, capped.w * capped.h > 16700000, Math.abs(capped.w / capped.h - 4 / 3) < 0.001], [true, true, true, true]);

const choice = { mode: 'pct', pct: 50, w: '', h: '', lock: true, driver: 'w' };
eq('outputSize 50%', M.outputSize(4000, 3000, choice), { w: 2000, h: 1500 });
eq('outputSize 1% of a tiny image is at least 1 px', M.outputSize(30, 20, { ...choice, pct: 1 }), { w: 1, h: 1 });
eq('outputSize px, locked, width typed', M.outputSize(4000, 3000, { ...choice, mode: 'px', w: '1000', h: '9' }), { w: 1000, h: 750 });
eq('outputSize px, locked, height typed', M.outputSize(4000, 3000, { ...choice, mode: 'px', w: '9', h: '600', driver: 'h' }), { w: 800, h: 600 });
eq('outputSize px, unlocked', M.outputSize(4000, 3000, { ...choice, mode: 'px', w: '640', h: '640', lock: false }), { w: 640, h: 640 });
eq('outputSize px, blank falls back to the source', M.outputSize(4000, 3000, { ...choice, mode: 'px', w: '', h: 'abc', lock: false }), { w: 4000, h: 3000 });

/* ---- SVG sizing -------------------------------------------------------- */

eq('svg width and height', M.svgSize({ width: '120', height: '80px', viewBox: '0 0 24 24' }), { w: 120, h: 80 });
eq('svg viewBox only', M.svgSize({ viewBox: '0 0 24 16' }), { w: 24, h: 16 });
eq('svg viewBox with commas and an offset', M.svgSize({ viewBox: '-10,-10, 200 , 100' }), { w: 200, h: 100 });
eq('svg width plus viewBox', M.svgSize({ width: '48', viewBox: '0 0 24 12' }), { w: 48, h: 24 });
eq('svg percentage width falls back to the viewBox', M.svgSize({ width: '100%', height: '100%', viewBox: '0 0 512 256' }), { w: 512, h: 256 });
eq('svg with nothing is 300 by 150', M.svgSize({}), { w: 300, h: 150 });
eq('svg absolute units', [M.svgLength('1in'), M.svgLength('72pt'), M.svgLength('25.4mm'), M.svgLength('2.54cm'), M.svgLength('1pc')].map((n) => Math.round(n * 1000) / 1000), [96, 96, 96, 96, 16]);
eq('svg lengths that cannot be resolved', [M.svgLength('2em'), M.svgLength('50%'), M.svgLength('-5'), M.svgLength('0'), M.svgLength('wide'), M.svgLength(null)], [null, null, null, null, null, null]);

/* ---- EXIF formatting --------------------------------------------------- */

eq('exposure 1/250', M.formatExposure(0.004), '1/250 s');
eq('exposure 2.5 s', M.formatExposure(2.5), '2.5 s');
eq('coordinates north-east', M.formatCoordinates(48.85837, 2.294481), '48.858370° N, 2.294481° E');
eq('coordinates south-west', M.formatCoordinates(-33.8568, -151.2153), '33.856800° S, 151.215300° W');
eq('date is shown as stored wall-clock time', M.formatTagValue(new Date(2024, 4, 1, 9, 5, 7)), '2024-05-01 09:05:07');
eq('long byte values are summarised', M.formatTagValue(new Uint8Array(40)), '40 bytes');
eq(
  'summary rows',
  M.summariseTags({ Make: 'Canon', Model: 'Canon EOS R6', LensModel: 'RF24-105mm F4 L IS USM', ExposureTime: 0.004, FNumber: 4, ISO: 400, FocalLength: 35, Orientation: 'Rotate 90 CW', latitude: 48.85837, longitude: 2.294481 }, { w: 3000, h: 4000 }),
  [
    { label: 'Camera', value: 'Canon EOS R6' },
    { label: 'Lens', value: 'RF24-105mm F4 L IS USM' },
    { label: 'Exposure', value: '1/250 s' },
    { label: 'Aperture', value: 'f/4' },
    { label: 'ISO', value: '400' },
    { label: 'Focal length', value: '35 mm' },
    { label: 'Dimensions', value: '3000 × 4000 px' },
    { label: 'Orientation', value: 'Rotate 90 CW' },
    { label: 'GPS position', value: '48.858370° N, 2.294481° E' },
  ]
);
eq('summary of nothing', M.summariseTags({}), []);
eq('hasGps', [M.hasGps({ latitude: 1, longitude: 2 }), M.hasGps({ latitude: 1 }), M.hasGps({})], [true, false, false]);

/* ---- Fixtures ---------------------------------------------------------- */

const bytes = (...parts) => new Uint8Array(Buffer.concat(parts.map((p) => (typeof p === 'string' ? Buffer.from(p, 'latin1') : Buffer.from(p)))));
const includes = (haystack, needle) => Buffer.from(haystack).includes(Buffer.from(needle, 'latin1'));

/** A TIFF block: Make "TESTCAM", Orientation 6, GPS 48°51'30" N, 2°17'40" E. */
function tiff() {
  const b = Buffer.alloc(160);
  b.write('MM', 0, 'latin1');
  b.writeUInt16BE(42, 2);
  b.writeUInt32BE(8, 4);
  const entry = (at, tag, type, count, write) => {
    b.writeUInt16BE(tag, at);
    b.writeUInt16BE(type, at + 2);
    b.writeUInt32BE(count, at + 4);
    write(at + 8);
  };
  const rationals = (at, values) => values.forEach((v, i) => (b.writeUInt32BE(v, at + i * 8), b.writeUInt32BE(1, at + i * 8 + 4)));
  b.writeUInt16BE(3, 8);
  entry(10, 0x010f, 2, 8, (at) => b.writeUInt32BE(50, at));
  entry(22, 0x0112, 3, 1, (at) => b.writeUInt16BE(6, at));
  entry(34, 0x8825, 4, 1, (at) => b.writeUInt32BE(58, at));
  b.write('TESTCAM\0', 50, 'latin1');
  b.writeUInt16BE(4, 58);
  entry(60, 1, 2, 2, (at) => b.write('N\0', at, 'latin1'));
  entry(72, 2, 5, 3, (at) => b.writeUInt32BE(112, at));
  entry(84, 3, 2, 2, (at) => b.write('E\0', at, 'latin1'));
  entry(96, 4, 5, 3, (at) => b.writeUInt32BE(136, at));
  rationals(112, [48, 51, 30]);
  rationals(136, [2, 17, 40]);
  return b;
}

/* ---- JPEG stripper ----------------------------------------------------- */

// 24 x 16, progressive, with restart markers: `cjpeg -quality 60 -progressive -restart 1B`.
// It holds only JFIF, tables and scans, so it is what a stripped file must equal.
const cleanJpeg = new Uint8Array(
  Buffer.from(
    '/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAA0JCgsKCA0LCgsODg0PEyAVExISEyccHhcgLikxMC4pLSwzOko+MzZGNywtQFdBRkxOUlNSMj5aYVpQYEpRUk//2wBDAQ4ODhMREyYVFSZPNS01T09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT0//wgARCAAQABgDASIAAhEBAxEB/8QAGAAAAwEBAAAAAAAAAAAAAAAAAAQGAwX/xAAVAQEBAAAAAAAAAAAAAAAAAAAEAv/dAAQAAf/aAAwDAQACEAMQAAABTXpsRo//0OGUBYf/xAAXEAEBAQEAAAAAAAAAAAAAAAAAAxEx/9oACAEBAAEFAn//0Kv/0cf/0n//06v/1OP/xAAaEQACAgMAAAAAAAAAAAAAAAAAAQQUISNR/9oACAEDAQE/AZUnU8H/0LL4f//EABsRAAIBBQAAAAAAAAAAAAAAAAABEgIDBCEx/9oACAECAQE/AceqT4f/0JWlpn//xAAVEAEBAAAAAAAAAAAAAAAAAAAAAf/aAAgBAQAGPwJ//9CP/9F//9J//9OP/9R//8QAFxABAQEBAAAAAAAAAAAAAAAAAAGxcf/aAAgBAQABPyF//9Cdv//RP//Sj//Tjb//1LZ0/9oADAMBAAIAAwAAABD/AP/QC//EABoRAAICAwAAAAAAAAAAAAAAAAARYeEBQXH/2gAIAQMBAT8QTwbnEH//0HXo/8QAGhEBAAEFAAAAAAAAAAAAAAAAAQARQYGxwf/aAAgBAgEBPxCh9T//0FN3Lon/xAAZEAACAwEAAAAAAAAAAAAAAAAAARFx8FH/2gAIAQEAAT8QSP/Q0Uf/0UP/0lP/09FH/9RhETwf/9k=',
    'base64'
  )
);
const segment = (marker, ...payload) => {
  const body = bytes(...payload);
  return bytes([0xff, marker, (body.length + 2) >> 8, (body.length + 2) & 0xff], body);
};
const icc = segment(0xe2, 'ICC_PROFILE\0', [1, 1], 'not-a-real-profile');
const adobe = segment(0xee, 'Adobe', [0, 100, 0, 0, 0, 0, 1]);
// SOI + JFIF is the first 20 bytes; everything private goes in after it.
const dirtyJpeg = bytes(
  cleanJpeg.subarray(0, 20),
  segment(0xe1, 'Exif\0\0', tiff()),
  segment(0xe1, 'http://ns.adobe.com/xap/1.0/\0', '<x:xmpmeta><dc:creator>SECRETXMP</dc:creator></x:xmpmeta>'),
  icc,
  segment(0xe2, 'MPF\0', 'SECRETMPF'),
  segment(0xe0, 'JFXX\0', [0x10], 'SECRETTHUMBNAIL'),
  segment(0xeb, 'JP\0\0', 'SECRETCREDENTIALS'),
  segment(0xe5, 'SECRETMAKERSEGMENT'),
  segment(0xed, 'Photoshop 3.0\0', '8BIM', 'SECRETIPTC'),
  adobe,
  segment(0xfe, 'SECRETCOMMENT'),
  cleanJpeg.subarray(20),
  'SECRETTRAILER',
  [0xff, 0xd8, 0xff, 0xe1]
);

eq('fixture: clean JPEG starts SOI + JFIF', [cleanJpeg[0], cleanJpeg[1], cleanJpeg[2], cleanJpeg[3], cleanJpeg[20], cleanJpeg[21]], [0xff, 0xd8, 0xff, 0xe0, 0xff, 0xdb]);
const before = await exifr.parse(dirtyJpeg, { xmp: true, iptc: true });
eq('fixture: exifr reads the camera from the dirty JPEG', before?.Make, 'TESTCAM');
near('fixture: exifr reads the latitude', before?.latitude, 48.858333, 0.00001);
near('fixture: exifr reads the longitude', before?.longitude, 2.294444, 0.00001);
eq('fixture: exifr reads orientation 6', await exifr.orientation(dirtyJpeg), 6);

const strippedJpeg = M.stripJpegMetadata(dirtyJpeg);
eq('jpeg: still starts with SOI', [strippedJpeg[0], strippedJpeg[1]], [0xff, 0xd8]);
eq('jpeg: ends with EOI', [strippedJpeg[strippedJpeg.length - 2], strippedJpeg[strippedJpeg.length - 1]], [0xff, 0xd9]);
eq('jpeg: nothing private is left', ['TESTCAM', 'SECRET', 'Exif', 'xmpmeta', 'Photoshop', 'MPF', 'JFXX'].filter((s) => includes(strippedJpeg, s)), []);
eq('jpeg: exifr finds no metadata', (await exifr.parse(strippedJpeg, { xmp: true, iptc: true })) ?? null, null);
eq('jpeg: exifr finds no orientation', (await exifr.orientation(strippedJpeg)) ?? null, null);
eq('jpeg: ICC profile and Adobe segment are kept', [includes(strippedJpeg, 'ICC_PROFILE'), includes(strippedJpeg, 'Adobe')], [true, true]);
// Take the two kept segments back out and the file must be the cjpeg original, scans and all.
eq(
  'jpeg: image data is byte-identical to the clean original',
  Buffer.from(bytes(strippedJpeg.subarray(0, 20), strippedJpeg.subarray(20 + icc.length + adobe.length))).equals(Buffer.from(cleanJpeg)),
  true
);
eq('jpeg: kept segments sit where they were', Buffer.from(strippedJpeg.subarray(20, 20 + icc.length + adobe.length)).equals(Buffer.from(bytes(icc, adobe))), true);
eq('jpeg: a clean file comes back unchanged', Buffer.from(M.stripJpegMetadata(cleanJpeg)).equals(Buffer.from(cleanJpeg)), true);

const oriented = M.stripJpegMetadata(dirtyJpeg, 6);
eq('jpeg keep orientation: 36 bytes longer', oriented.length - strippedJpeg.length, 36);
eq('jpeg keep orientation: exifr reads 6', await exifr.orientation(oriented), 6);
eq('jpeg keep orientation: the only tag left', Object.keys((await exifr.parse(oriented, { xmp: true, iptc: true, translateValues: false })) ?? {}), ['Orientation']);
eq('jpeg keep orientation: goes after JFIF', [oriented[20], oriented[21], oriented[22], oriented[23]], [0xff, 0xe1, 0x00, 0x22]);
eq('jpeg keep orientation: nothing private is left', ['TESTCAM', 'SECRET'].filter((s) => includes(oriented, s)), []);
eq('jpeg keep orientation 1 writes nothing', M.stripJpegMetadata(dirtyJpeg, 1).length, strippedJpeg.length);

// A file written by macOS `sips`, which adds its own EXIF and Photoshop segments.
const sipsJpeg = new Uint8Array(
  Buffer.from(
    '/9j/4AAQSkZJRgABAQAASABIAAD/4QBMRXhpZgAATU0AKgAAAAgAAYdpAAQAAAABAAAAGgAAAAAAA6ABAAMAAAABAAEAAKACAAQAAAABAAAADKADAAQAAAABAAAACAAAAAD/7QA4UGhvdG9zaG9wIDMuMAA4QklNBAQAAAAAAAA4QklNBCUAAAAAABDUHYzZjwCyBOmACZjs+EJ+/8AAEQgACAAMAwEiAAIRAQMRAf/EAB8AAAEFAQEBAQEBAAAAAAAAAAABAgMEBQYHCAkKC//EALUQAAIBAwMCBAMFBQQEAAABfQECAwAEEQUSITFBBhNRYQcicRQygZGhCCNCscEVUtHwJDNicoIJChYXGBkaJSYnKCkqNDU2Nzg5OkNERUZHSElKU1RVVldYWVpjZGVmZ2hpanN0dXZ3eHl6g4SFhoeIiYqSk5SVlpeYmZqio6Slpqeoqaqys7S1tre4ubrCw8TFxsfIycrS09TV1tfY2drh4uPk5ebn6Onq8fLz9PX29/j5+v/EAB8BAAMBAQEBAQEBAQEAAAAAAAABAgMEBQYHCAkKC//EALURAAIBAgQEAwQHBQQEAAECdwABAgMRBAUhMQYSQVEHYXETIjKBCBRCkaGxwQkjM1LwFWJy0QoWJDThJfEXGBkaJicoKSo1Njc4OTpDREVGR0hJSlNUVVZXWFlaY2RlZmdoaWpzdHV2d3h5eoKDhIWGh4iJipKTlJWWl5iZmqKjpKWmp6ipqrKztLW2t7i5usLDxMXGx8jJytLT1NXW19jZ2uLj5OXm5+jp6vLz9PX29/j5+v/bAEMABAQEBAQEBgQEBgkGBgYJDAkJCQkMDwwMDAwMDxIPDw8PDw8SEhISEhISEhUVFRUVFRkZGRkZHBwcHBwcHBwcHP/bAEMBBAUFBwcHDAcHDB0UEBQdHR0dHR0dHR0dHR0dHR0dHR0dHR0dHR0dHR0dHR0dHR0dHR0dHR0dHR0dHR0dHR0dHf/dAAQAAf/aAAwDAQACEQMRAD8An8TfCr/iSXP/ABNP7n/LD/bX/ppXk3/Cqv8AqKf+QP8A7ZX1v4m/5Alz/wAA/wDQ1ryavj8pzvHexf7zr2XZeR8V4h8RZl/adP8Ae/YXSP8ANLyP/9k=',
    'base64'
  )
);
eq('sips jpeg: exifr reads its EXIF first', (await exifr.parse(sipsJpeg))?.ExifImageWidth, 12);
const sipsStripped = M.stripJpegMetadata(sipsJpeg);
// APP1 is 2 + 0x4c bytes and APP13 is 2 + 0x38 bytes.
eq('sips jpeg: exactly the EXIF and Photoshop segments go', sipsJpeg.length - sipsStripped.length, 78 + 58);
eq('sips jpeg: no metadata afterwards', [(await exifr.parse(sipsStripped)) ?? null, includes(sipsStripped, 'Exif'), includes(sipsStripped, 'Photoshop')], [null, false, false]);
eq('sips jpeg: the rest is untouched', Buffer.from(sipsStripped).equals(Buffer.from(bytes(sipsJpeg.subarray(0, 20), sipsJpeg.subarray(20 + 78 + 58)))), true);

await throws('jpeg: a PNG is refused', () => M.stripJpegMetadata(bytes([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0])), /not a JPEG/);
await throws('jpeg: a segment running past the end is reported', () => M.stripJpegMetadata(bytes([0xff, 0xd8, 0xff, 0xe1, 0x40, 0x00, 1, 2, 3])), /damaged/);
eq('jpeg: a file cut off mid-scan is copied as far as it goes', M.stripJpegMetadata(cleanJpeg.subarray(0, 400)).length, 400);

/* ---- PNG stripper ------------------------------------------------------ */

const crcTable = Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});
const crc32 = (data) => {
  let c = ~0;
  for (const x of data) c = crcTable[(c ^ x) & 255] ^ (c >>> 8);
  return ~c >>> 0;
};
const chunk = (type, ...payload) => {
  const data = bytes(...payload);
  const out = Buffer.alloc(12 + data.length);
  out.writeUInt32BE(data.length, 0);
  out.write(type, 4, 'latin1');
  out.set(data, 8);
  out.writeUInt32BE(crc32(out.subarray(4, 8 + data.length)), 8 + data.length);
  return out;
};
const pngSignature = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
// 4 x 2, 8-bit RGB: a red row above a blue row.
const pixels = bytes([0], [255, 0, 0, 255, 0, 0, 255, 0, 0, 255, 0, 0], [0], [0, 0, 255, 0, 0, 255, 0, 0, 255, 0, 0, 255]);
const ihdr = chunk('IHDR', [0, 0, 0, 4, 0, 0, 0, 2, 8, 2, 0, 0, 0]);
const gama = chunk('gAMA', [0, 0, 0xb1, 0x8f]);
const idat = chunk('IDAT', zlib.deflateSync(pixels));
const iend = chunk('IEND');
const cleanPng = bytes(pngSignature, ihdr, gama, idat, iend);
const dirtyPng = bytes(
  pngSignature,
  ihdr,
  chunk('tEXt', 'Comment\0SECRETTEXT'),
  gama,
  chunk('zTXt', 'Description\0\0', zlib.deflateSync(Buffer.from('SECRETZTXT'))),
  chunk('iTXt', 'XML:com.adobe.xmp\0\0\0\0\0', '<x:xmpmeta>SECRETITXT</x:xmpmeta>'),
  chunk('tIME', [0x07, 0xe8, 5, 1, 9, 5, 7]),
  chunk('eXIf', tiff()),
  idat,
  iend,
  'SECRETTRAILER'
);

eq('fixture: exifr reads the camera from the dirty PNG', (await exifr.parse(dirtyPng))?.Make, 'TESTCAM');
const strippedPng = M.stripPngMetadata(dirtyPng);
eq('png: still starts with the PNG signature', Array.from(strippedPng.subarray(0, 8)), pngSignature);
eq('png: equals the clean file byte for byte', Buffer.from(strippedPng).equals(Buffer.from(cleanPng)), true);
eq('png: nothing private is left', ['TESTCAM', 'SECRET', 'eXIf', 'tEXt', 'zTXt', 'iTXt', 'tIME'].filter((s) => includes(strippedPng, s)), []);
eq('png: gAMA, IDAT and IEND are kept', ['gAMA', 'IDAT', 'IEND'].filter((s) => includes(strippedPng, s)), ['gAMA', 'IDAT', 'IEND']);
const idatAt = Buffer.from(strippedPng).indexOf('IDAT');
const idatLength = Buffer.from(strippedPng).readUInt32BE(idatAt - 4);
eq('png: the pixels still inflate to the same bytes', Buffer.from(zlib.inflateSync(strippedPng.subarray(idatAt + 4, idatAt + 4 + idatLength))).equals(Buffer.from(pixels)), true);
eq('png: exifr finds no camera afterwards', (await exifr.parse(strippedPng))?.Make ?? null, null);
eq('png: a clean file comes back unchanged', Buffer.from(M.stripPngMetadata(cleanPng)).equals(Buffer.from(cleanPng)), true);
await throws('png: a JPEG is refused', () => M.stripPngMetadata(cleanJpeg), /not a PNG/);
await throws('png: a chunk running past the end is reported', () => M.stripPngMetadata(dirtyPng.subarray(0, 60)), /damaged/);
eq('sniffImage', [M.sniffImage(cleanJpeg), M.sniffImage(cleanPng), M.sniffImage(bytes('GIF89a....'))], ['jpeg', 'png', null]);

/* ---- Palette quantiser ------------------------------------------------- */

const rgba = (groups) => groups.flatMap(([n, ...colour]) => Array.from({ length: n }, () => colour).flat());
const hex = (s) => '#' + [s.r, s.g, s.b].map((n) => n.toString(16).padStart(2, '0')).join('');
// 60% red, 30% blue, 10% white, and some fully transparent green that must not count.
const flat = rgba([[600, 220, 20, 60, 255], [300, 0, 0, 255, 255], [100, 255, 255, 255, 255], [500, 0, 255, 0, 0]]);
eq('quantise: three flat colours, most common first', M.quantise(flat, 3).map((s) => [hex(s), s.share]), [['#dc143c', 0.6], ['#0000ff', 0.3], ['#ffffff', 0.1]]);
eq('quantise: asking for 8 of 3 colours returns 3', M.quantise(flat, 8).map(hex), ['#dc143c', '#0000ff', '#ffffff']);
eq('quantise: asking for 1 averages everything', M.quantise(rgba([[1, 0, 0, 0, 255], [1, 255, 255, 255, 255]]), 1).map(hex), ['#808080']);
eq('quantise: an image at 50% opacity still has its colour', M.quantise(rgba([[10, 255, 0, 0, 127]]), 5).map((s) => [hex(s), s.share]), [['#ff0000', 1]]);
eq('quantise: soft edges of an opaque image do not count', M.quantise(rgba([[9, 255, 0, 0, 255], [1, 0, 0, 255, 127]]), 5).map(hex), ['#ff0000']);
eq('quantise: only transparent pixels gives nothing', M.quantise(rgba([[10, 9, 9, 9, 0]]), 5), []);
// Two noisy clusters, dark blue (75%) and orange (25%): each must come back as one colour near its centre.
let seed = 7;
const noise = () => ((seed = (seed * 1103515245 + 12345) & 0x7fffffff) % 21) - 10;
const noisy = [];
for (let i = 0; i < 4000; i++) {
  const [r, g, b] = i % 4 ? [30, 60, 120] : [240, 150, 30];
  noisy.push(r + noise(), g + noise(), b + noise(), 255);
}
const two = M.quantise(noisy, 2);
eq('quantise: noisy clusters keep their shares', two.map((s) => s.share), [0.75, 0.25]);
eq('quantise: noisy clusters land near their centres', two.map((s) => [Math.abs(s.r - (s.share > 0.5 ? 30 : 240)) <= 3, Math.abs(s.g - (s.share > 0.5 ? 60 : 150)) <= 3, Math.abs(s.b - (s.share > 0.5 ? 120 : 30)) <= 3]).flat(), [true, true, true, true, true, true]);
eq('quantise: shares add up to 1', Math.round(M.quantise(noisy, 12).reduce((n, s) => n + s.share, 0) * 1e9) / 1e9, 1);
eq('quantise: 12 asked, 12 returned from a noisy image', M.quantise(noisy, 12).length, 12);

/* ---- Page ranges ------------------------------------------------------- */

const range = (expression, count = 10) => {
  const r = P.parsePageRanges(expression, count);
  return r.pages ?? r.error;
};
eq('range: the example', range('1-3, 5, 8-'), [1, 2, 3, 5, 8, 9, 10]);
eq('range: single page', range('4'), [4]);
eq('range: open start', range('-3'), [1, 2, 3]);
eq('range: open end on the last page', range('10-'), [10]);
eq('range: reversed counts down', range('5-3'), [5, 4, 3]);
eq('range: order is kept', range('9, 1-2'), [9, 1, 2]);
eq('range: duplicates are kept', range('2, 2, 1-3'), [2, 2, 1, 2, 3]);
eq('range: spaces and a trailing comma', range('  1 - 2 ,  4 , '), [1, 2, 4]);
eq('range: whole document', range('1-'), [1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
eq('range: past the end', range('8-12'), 'Page 12 is out of range: this PDF has 10 pages.');
eq('range: open range starting past the end', range('11-'), 'Page 11 is out of range: this PDF has 10 pages.');
eq('range: page zero', range('0'), 'Page 0 is out of range: this PDF has 10 pages.');
eq('range: one-page document wording', range('2', 1), 'Page 2 is out of range: this PDF has 1 page.');
eq('range: empty', range('  '), 'Enter the pages to extract, such as 1-3, 5, 8-');
eq('range: only commas', range(',,'), 'Enter the pages to extract, such as 1-3, 5, 8-');
for (const garbage of ['abc', '-', '1--3', '1.5', '2 3', '1-2-3', '3-x', '１']) {
  eq(`range: garbage ${JSON.stringify(garbage)}`, range(garbage), `"${garbage}" is not a page or a range. Use numbers such as 4, 2-6 or 8-`);
}
eq('range: a good part does not hide a bad one', range('1-3, oops'), '"oops" is not a page or a range. Use numbers such as 4, 2-6 or 8-');

eq('chunkPages 5 by 2', P.chunkPages(5, 2), [[1, 2], [3, 4], [5]]);
eq('chunkPages 3 by 1', P.chunkPages(3, 1), [[1], [2], [3]]);
eq('chunkPages larger than the document', P.chunkPages(3, 10), [[1, 2, 3]]);
eq('chunkPages treats 0 and NaN as 1', [P.chunkPages(2, 0), P.chunkPages(2, NaN)], [[[1], [2]], [[1], [2]]]);
eq('pageSpan', [P.pageSpan([4]), P.pageSpan([1, 2, 3])], ['4', '1-3']);
eq('moveItem up', P.moveItem(['a', 'b', 'c'], 2, 1), ['a', 'c', 'b']);
eq('moveItem down', P.moveItem(['a', 'b', 'c'], 0, 1), ['b', 'a', 'c']);
eq('moveItem out of range changes nothing', P.moveItem(['a', 'b'], 0, 2), ['a', 'b']);

/* ---- Page layout ------------------------------------------------------- */

const round = (o) => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, Math.round(v * 100) / 100]));
// 1000 x 500 on A4 landscape (841.89 x 595.28) with a 36 pt margin: scale is 769.89 / 1000.
eq('layout: A4 auto turns landscape for a wide image', round(P.layoutImagePage(1000, 500, 'a4', 'auto', 36)), { pageW: 841.89, pageH: 595.28, x: 36, y: 105.17, w: 769.89, h: 384.95 });
// 500 x 1000 on A4 portrait, no margin: height-limited, scale 0.84189.
eq('layout: A4 auto stays portrait for a tall image', round(P.layoutImagePage(500, 1000, 'a4', 'auto', 0)), { pageW: 595.28, pageH: 841.89, x: 87.17, y: 0, w: 420.95, h: 841.89 });
// 1000 x 500 forced onto Letter portrait (612 x 792), 72 pt margin: scale 468 / 1000.
eq('layout: Letter portrait with a wide image', round(P.layoutImagePage(1000, 500, 'letter', 'portrait', 72)), { pageW: 612, pageH: 792, x: 72, y: 279, w: 468, h: 234 });
eq('layout: Letter landscape', round(P.layoutImagePage(100, 100, 'letter', 'landscape', 0)), { pageW: 792, pageH: 612, x: 90, y: 0, w: 612, h: 612 });
eq('layout: fit to image adds the margin', P.layoutImagePage(640, 480, 'fit', 'landscape', 10), { pageW: 660, pageH: 500, x: 10, y: 10, w: 640, h: 480 });
const huge = P.layoutImagePage(100, 100, 'a4', 'portrait', 5000);
eq('layout: an impossible margin still leaves a positive box', [huge.w > 0, huge.h > 0, huge.x >= 0, huge.y >= 0], [true, true, true, true]);
near('mmToPt: 25.4 mm is an inch', P.mmToPt(25.4), 72, 1e-9);

const box = { x: 10, y: 20, w: 300, h: 400 };
eq('place: orientation 1', P.placeImage(box, 1), { x: 10, y: 20, width: 300, height: 400, rotate: 0 });
eq('place: orientation 6 starts top-left and turns clockwise', P.placeImage(box, 6), { x: 10, y: 420, width: 400, height: 300, rotate: -90 });
eq('place: orientation 8 starts bottom-right and turns anticlockwise', P.placeImage(box, 8), { x: 310, y: 20, width: 400, height: 300, rotate: 90 });
eq('place: orientation 3 starts top-right, upside down', P.placeImage(box, 3), { x: 310, y: 420, width: 300, height: 400, rotate: 180 });
// Independent check of the rotation maths: push the image's four corners through the rotation and see that they cover the box.
for (const o of [1, 3, 6, 8]) {
  const p = P.placeImage(box, o);
  const t = (p.rotate * Math.PI) / 180;
  const corners = [[0, 0], [p.width, 0], [0, p.height], [p.width, p.height]].map(([u, v]) => [p.x + u * Math.cos(t) - v * Math.sin(t), p.y + u * Math.sin(t) + v * Math.cos(t)]);
  const xs = corners.map((c) => Math.round(c[0]));
  const ys = corners.map((c) => Math.round(c[1]));
  eq(`place: orientation ${o} covers the box exactly`, [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)], [10, 20, 310, 420]);
}
eq('orientation helpers', [[1, 3, 6, 8].every(P.isPlainRotation), [2, 4, 5, 7].some(P.isPlainRotation), [5, 6, 7, 8].every(P.swapsSides), [1, 2, 3, 4].some(P.swapsSides)], [true, false, true, false]);

/* ---- pdf-lib, for real ------------------------------------------------- */

const makePdf = async (sizes) => {
  const doc = await PDFDocument.create();
  for (const size of sizes) doc.addPage(size);
  return doc.save();
};
const pageSizes = async (pdfBytes) => (await PDFDocument.load(pdfBytes)).getPages().map((p) => [Math.round(p.getWidth() * 100) / 100, Math.round(p.getHeight() * 100) / 100]);

const a = await P.loadPdf(await makePdf([[200, 300], [210, 310]]));
const b = await P.loadPdf(await makePdf([[400, 500], [410, 510], [420, 520]]));
eq('loadPdf: page counts', [a.getPageCount(), b.getPageCount()], [2, 3]);

const merged = await P.mergePdfs([b, a]);
eq('merge: starts with %PDF-', Buffer.from(merged.subarray(0, 5)).toString('latin1'), '%PDF-');
eq('merge: 5 pages in the order given', await pageSizes(merged), [[400, 500], [410, 510], [420, 520], [200, 300], [210, 310]]);
eq('merge: chosen pages', (await pageSizes(await P.mergePdfs([a, a], [[1], [1, 1]]))).length, 3);
eq('merge: the same file twice', (await pageSizes(await P.mergePdfs([a, a]))).length, 4);
eq('merge: the sources are not changed', [a.getPageCount(), b.getPageCount()], [2, 3]);

const mergedDoc = await P.loadPdf(merged);
eq('extract: 1-2, 5 of the merged file', await pageSizes(await P.extractPages(mergedDoc, P.parsePageRanges('1-2, 5', 5).pages)), [[400, 500], [410, 510], [210, 310]]);
eq('extract: reversed and repeated', await pageSizes(await P.extractPages(mergedDoc, P.parsePageRanges('3-2, 2', 5).pages)), [[420, 520], [410, 510], [410, 510]]);
const parts = [];
for (const pages of P.chunkPages(5, 2)) parts.push(await pageSizes(await P.extractPages(mergedDoc, pages)));
eq('split: every 2 pages gives 2 + 2 + 1', parts, [[[400, 500], [410, 510]], [[420, 520], [200, 300]], [[210, 310]]]);

await throws('loadPdf: garbage is reported, not thrown raw', () => P.loadPdf(bytes('this is not a pdf at all')), /^could not be read as a PDF/);
await throws('loadPdf: an empty file is reported', () => P.loadPdf(new Uint8Array(0)), /^could not be read as a PDF/);
const encrypted = bytes(
  '%PDF-1.4\n1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n3 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 200 200] >>\nendobj\n4 0 obj\n<< /Filter /Standard /V 1 /R 2 /O (0123456789abcdef0123456789abcdef) /U (0123456789abcdef0123456789abcdef) /P -44 >>\nendobj\ntrailer\n<< /Size 5 /Root 1 0 R /Encrypt 4 0 R >>\n%%EOF\n'
);
await throws('loadPdf: an encrypted file is named as password-protected', () => P.loadPdf(encrypted), /^is password-protected/);

const jpegImage = { bytes: cleanJpeg, kind: 'jpeg' };
const pngImage = { bytes: cleanPng, kind: 'png' };
// The JPEG is 24 x 16 and the PNG 4 x 2: both wide, so A4 auto is landscape.
eq('images: A4 auto, one page each', await pageSizes(await P.imagesToPdf([jpegImage, pngImage], 'a4', 'auto', 20)), [[841.89, 595.28], [841.89, 595.28]]);
eq('images: orientation 6 makes the JPEG tall, so A4 auto is portrait', await pageSizes(await P.imagesToPdf([{ ...jpegImage, orientation: 6 }], 'a4', 'auto', 20)), [[595.28, 841.89]]);
eq('images: Letter portrait regardless of shape', await pageSizes(await P.imagesToPdf([jpegImage], 'letter', 'portrait', 0)), [[612, 792]]);
eq('images: fit to image plus a 10 pt margin', await pageSizes(await P.imagesToPdf([jpegImage, pngImage, { ...jpegImage, orientation: 8 }], 'fit', 'auto', 10)), [[44, 36], [24, 22], [36, 44]]);
const embedded = await P.imagesToPdf([jpegImage], 'fit', 'auto', 0);
eq('images: the JPEG is embedded as it is, not re-encoded', includes(embedded, Buffer.from(cleanJpeg.subarray(20, 200)).toString('latin1')), true);
await throws('images: a file that cannot be embedded is named', () => P.imagesToPdf([jpegImage, { bytes: cleanPng, kind: 'jpeg', name: 'holiday.jpg' }], 'a4', 'auto', 0), /^holiday\.jpg could not be added/);
await throws('images: or numbered when it has no name', () => P.imagesToPdf([jpegImage, { bytes: bytes('nonsense'), kind: 'png' }], 'a4', 'auto', 0), /^Image 2 could not be added/);

console.log(bad ? `${bad} of ${total} checks failed` : `all ${total} checks pass`);
process.exit(bad ? 1 : 0);
