import ts from 'typescript';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
const src = readFileSync('src/pages/Image-Tools/QRCodeGenerator.tsx', 'utf8');
const start = src.indexOf('type Kind =');
const end = src.indexOf('const EMPTY');
const js = ts.transpileModule(src.slice(start, end) + '\nexport { payloadFor };', { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2020 } }).outputText;
const { payloadFor } = await import('data:text/javascript,' + encodeURIComponent(js));
const cases = [
  ['url', { text: 'example.com/a?b=c' }, 'https://example.com/a?b=c'],
  ['url', { text: 'HTTP://example.com' }, 'HTTP://example.com'],
  ['url', { text: 'mailto:a@b.c' }, 'mailto:a@b.c'],
  ['sms', { phone: '+1 555', smsBody: 'Hi there' }, 'sms:+1 555?body=Hi%20there'],
  ['sms', { phone: '+1 555' }, 'sms:+1 555'],
  ['wifi', { wifiSsid: 'My;Net:"x"', wifiPassword: 'p,w\\d', wifiEncryption: 'WPA' }, 'WIFI:T:WPA;S:My\\;Net\\:\\"x\\";P:p\\,w\\\\d;;'],
  ['wifi', { wifiSsid: 'Open', wifiPassword: 'ignored', wifiEncryption: 'nopass', wifiHidden: '1' }, 'WIFI:T:nopass;S:Open;H:true;;'],
  ['whatsapp', { phone: '+44 (20) 7946-0000', whatsappMessage: 'a b' }, 'https://wa.me/442079460000?text=a%20b'],
  ['whatsapp', { phone: '+' }, ''],
  ['event', { eventTitle: 'Lunch; now', eventStart: 'garbage', eventEnd: '', eventDescription: 'line 1\nline 2, done' }, 'BEGIN:VEVENT\nSUMMARY:Lunch\\; now\nDESCRIPTION:line 1\\nline 2\\, done\nEND:VEVENT'],
  ['event', { eventTitle: 'T', eventStart: '2026-01-02T03:04', eventEnd: '' }, (s) => /^BEGIN:VEVENT\nSUMMARY:T\nDTSTART:\d{8}T\d{6}Z\nEND:VEVENT$/.test(s)],
  ['contact', { firstName: 'Ann', lastName: 'Lee, Jr', phone: '+1;2' }, 'BEGIN:VCARD\nVERSION:3.0\nN:Lee\\, Jr;Ann\nFN:Ann Lee\\, Jr\nTEL:+1\\;2\nEND:VCARD'],
  ['contact', { lastName: 'Solo' }, 'BEGIN:VCARD\nVERSION:3.0\nN:Solo;\nFN:Solo\nEND:VCARD'],
];
let bad = 0;
for (const [kind, f, want] of cases) {
  const got = payloadFor(kind, f);
  const ok = typeof want === 'function' ? want(got) : got === want;
  if (!ok) {
    bad++;
    console.log('FAIL', kind, JSON.stringify(f), '\n  got ', JSON.stringify(got), '\n  want', JSON.stringify(want));
  }
}
// The reader turns the picture by TILTS because ZXing cannot read every upright code: some of these 60 it misses at 0 degrees.
const require = createRequire(import.meta.url);
const { BinaryBitmap, DecodeHintType, HybridBinarizer, MultiFormatReader, RGBLuminanceSource } = require('@zxing/library');
const tilts = JSON.parse(readFileSync('src/pages/Image-Tools/BarcodeReader.tsx', 'utf8').match(/const TILTS = (\[.*?\]);/)[1]);
const read = (modules, degrees, px = 8, margin = 4) => {
  const a = (degrees * Math.PI) / 180;
  const side = (modules.size + 2 * margin) * px;
  const size = Math.ceil(side * (Math.cos(a) + Math.sin(a)));
  const grey = new Uint8ClampedArray(size * size).fill(255);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const dx = x + 0.5 - size / 2;
      const dy = y + 0.5 - size / 2;
      const col = Math.floor((dx * Math.cos(a) + dy * Math.sin(a) + side / 2) / px) - margin;
      const row = Math.floor((dy * Math.cos(a) - dx * Math.sin(a) + side / 2) / px) - margin;
      if (col >= 0 && row >= 0 && col < modules.size && row < modules.size && modules.get(row, col)) grey[y * size + x] = 17;
    }
  }
  try {
    return new MultiFormatReader().decode(new BinaryBitmap(new HybridBinarizer(new RGBLuminanceSource(grey, size, size))), new Map([[DecodeHintType.TRY_HARDER, true]])).getText();
  } catch {
    return '';
  }
};
let uprightMisses = 0;
for (let i = 0; i < 60; i++) {
  const text = `WIFI:T:WPA;S:Network ${i};P:${(i * 7919) ** 2};;`;
  const { modules } = require('qrcode').create(text, { errorCorrectionLevel: 'M' });
  const at = tilts.findIndex((t) => read(modules, t) === text);
  if (at > 0) uprightMisses++;
  if (at === -1) {
    bad++;
    console.log('FAIL the reader misses a clean code at every tilt:', text);
  }
}
console.log(`${uprightMisses} of 60 codes needed a tilt`);
console.log(bad ? `${bad} failures` : `all ${cases.length} cases pass`);
process.exit(bad ? 1 : 0);
