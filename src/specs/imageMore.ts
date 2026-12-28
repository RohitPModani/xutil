import { canvasBlob, newCanvas, type RasterFormat } from '../utils/canvas';
import { capSize, quantise } from '../utils/media';
import { toGif, type Px, type Rgb } from '../utils/pixels';
import { outputName } from '../utils/zip';
import { check, fix, num, pos, select, unit, type Cell, type Out, type Specs } from './engine';
import { PRIVATE } from './imageFiles';

/* ---- HEIC ---------------------------------------------------------------------- */

/** The part of libheif-js this file uses. The package has no types for its bundle. */
interface HeifImage {
  get_width(): number;
  get_height(): number;
  is_primary(): boolean;
  free(): void;
  /** Fills `data` with RGBA, turned as the file asks. Calls back with nothing when the picture cannot be decoded. */
  display(to: { data: Uint8ClampedArray; width: number; height: number }, done: (filled: unknown) => void): void;
}
interface Libheif { HeifDecoder: new () => { decode(bytes: Uint8Array): HeifImage[] } }

let heif: Promise<Libheif> | undefined;
/**
 * libheif (LGPL-3.0, unchanged), for browsers that cannot open HEIC themselves. Its WebAssembly
 * is inside the JavaScript, so this is one file of about 2 MB from this site and nothing else.
 * It is asked for with the first photo that needs it, never before.
 */
const libheif = () =>
  (heif ??= (
    // @ts-expect-error libheif-js declares no types for this file
    import('libheif-js/libheif-wasm/libheif-bundle.mjs') as Promise<{ default: () => Libheif }>
  ).then(
    (m) => m.default(),
    () => {
      heif = undefined;
      throw new Error('The HEIC decoder could not be loaded. Check your connection and try again.');
    },
  ));

/** The brands in the `ftyp` box that every HEIF file starts with. */
async function isHeif(f: File) {
  const b = new Uint8Array(await f.slice(0, 256).arrayBuffer());
  if (b.length < 12) return false;
  const box = String.fromCharCode(...b.subarray(4, Math.min(b.length, new DataView(b.buffer).getUint32(0))));
  return /^ftyp.*(hei[cxms]|hev[cxms]|mif1|msf1|avi[fs])/s.test(box);
}

/** A HEIC photo as a bitmap, the right way up, and how many more pictures the file holds. */
async function openHeic(f: File): Promise<{ bmp: ImageBitmap; extra: number }> {
  if (!(await isHeif(f))) throw new Error(`“${f.name}” is not a HEIC or HEIF photo. Remove it, and use the image converter for JPG, PNG or WebP files.`);
  try {
    // Safari opens HEIC by itself and turns it once, as the file asks.
    return { bmp: await createImageBitmap(f, { imageOrientation: 'from-image' }), extra: 0 };
  } catch { /* Every other browser needs the decoder. */ }
  const lib = await libheif();
  // ponytail: decoded on the page's own thread, so a 48 megapixel photo holds the page for a second or two; move this to a worker if that hurts.
  const bytes = new Uint8Array(await f.arrayBuffer());
  const all = new lib.HeifDecoder().decode(bytes);
  try {
    // A turned photo arrives turned: libheif applies the rotation, and nothing here reads EXIF, so it cannot happen twice.
    // An unreadable file gives an empty list, and then the next line throws into the catch below.
    const main = all.find((i) => i.is_primary()) ?? all[0];
    const [w, h] = [main.get_width(), main.get_height()];
    const data = new Uint8ClampedArray(w * h * 4);
    // The decoder answers within one task. The timer is for the case that it stops without answering.
    if (!(await Promise.race([new Promise((ok) => main.display({ data, width: w, height: h }, ok)), new Promise((ok) => setTimeout(ok, 10000))]))) throw new Error();
    // libheif hands the numbers over as the file stores them, and photos from an iPhone are in Display P3. Saying so lets the browser bring them to sRGB, as Safari does by itself.
    // ponytail: the profile is known by its name alone, so other wide profiles (Adobe RGB, Rec. 2020) are still read as sRGB and come out a little dull; read the ICC profile itself if such files turn up.
    const wide = new TextDecoder('latin1').decode(bytes.subarray(0, 65536)).replace(/\0/g, '').includes('Display P3');
    return { bmp: await createImageBitmap(new ImageData(data, w, h, wide ? { colorSpace: 'display-p3' } : undefined)), extra: all.length - 1 };
  } catch {
    throw new Error(`“${f.name}” could not be read. The file may be damaged or cut short, so copy it from the phone again.`);
  } finally {
    all.forEach((i) => i.free());
  }
}

const MOST_PHOTOS = 100;
/** 64 × 48 px in four plain quadrants (red, green, blue, yellow), written by macOS. Browsers cannot write HEIC, so the sample is stored. */
const file = (b64: string) => new File([Uint8Array.from(atob(b64), (c) => c.charCodeAt(0))], 'sample.heic', { type: 'image/heic' });

/* ---- Video --------------------------------------------------------------------- */

const GIF_SECONDS = 15;

const specs: Specs = {
  'heic-to-jpg': {
    files: {
      accept: '.heic,.heif,.hif,image/heic,image/heif', multiple: true, label: 'HEIC photos', hint: 'HEIC or HEIF',
      sample: async () => [file('AAAAJGZ0eXBoZWljAAAAAG1pZjFNaVBybWlhZk1pSEJoZWljAAABhm1ldGEAAAAAAAAAIWhkbHIAAAAAAAAAAHBpY3QAAAAAAAAAAAAAAAAAAAAAJGRpbmYAAAAcZHJlZgAAAAAAAAABAAAADHVybCAAAAABAAAADnBpdG0AAAAAAAEAAAAjaWluZgAAAAAAAQAAABVpbmZlAgAAAAABAABodmMxAAAAAOZpcHJwAAAAxWlwY28AAAATY29scm5jbHgAAgACAAaAAAAADGNsbGkAywBAAAAAFGlzcGUAAAAAAAAAQAAAADAAAAAJaXJvdAAAAAAQcGl4aQAAAAADCAgIAAAAcWh2Y0MBA3AAAACwAAAAAAAe8AD8/fj4AAALA6AAAQAXQAEMAf//A3AAAAMAsAAAAwAAAwAecCShAAEAI0IBAQNwAAADALAAAAMAAAMAHqAUIEHBjE4h7kWVTcCAgYAgogABAAlEAcBhcshEU2QAAAAZaXBtYQAAAAAAAAABAAEGgQIDBYaEAAAAHmlsb2MAAAAARAAAAQABAAAAAQAAAboAAABTAAAAAW1kYXQAAAAAAAAAYwAAAE8oAa+jwYAqodf93i//R+2XOnXlX3+pj/Rm/b8h/3eh/fzipvHKo9Rb+vtTnh+WSGA/FHrqUmHLRMoxvB8e/YAN+Ydw+307APJC0hJMODdg')],
    },
    fields: [select('f', 'Save as', [['image/jpeg', 'JPG'], ['image/png', 'PNG'], ['image/webp', 'WebP']]), num('q', 'Quality', 90, { min: 1, max: 100, when: (r) => r.f !== 'image/png', hint: '90 is hard to tell from the original. Lower makes smaller files.' })],
    run: async ({ files, s, n }) => {
      const fmt = s.f as RasterFormat;
      const out: NonNullable<Out['files']> = [];
      const rows: Cell[][] = [];
      let [before, after, bursts, shrunk] = [0, 0, 0, 0];
      for (const f of files.slice(0, MOST_PHOTOS)) {
        const { bmp, extra } = await openHeic(f);
        try {
          const encode = async (w: number, h: number) => {
            const { canvas, ctx } = newCanvas(w, h);
            // JPEG has no transparency; without this, see-through parts turn black.
            if (fmt === 'image/jpeg') { ctx.fillStyle = '#ffffff'; ctx.fillRect(0, 0, w, h); }
            ctx.drawImage(bmp, 0, 0, w, h);
            return canvasBlob(canvas, fmt, fmt === 'image/png' ? undefined : n.q / 100);
          };
          let [w, h] = [bmp.width, bmp.height];
          const fit = capSize(w, h);
          // In full size first. Phones refuse very large canvases, and a smaller photo is better than none.
          const blob = await encode(w, h).catch((e) => { if (!fit.capped) throw e; shrunk++; [w, h] = [fit.w, fit.h]; return encode(w, h); });
          out.push({ name: outputName(f.name, fmt), blob });
          rows.push([f.name, `${w} × ${h}`, unit(f.size / 1024, 'KB', 0), unit(blob.size / 1024, 'KB', 0)]);
          before += f.size;
          after += blob.size;
          if (extra) bursts++;
        } finally {
          bmp.close();
        }
      }
      return {
        files: out,
        rows: [['Photos', out.length], ['Before', unit(before / 1024, 'KB', 0)], ['After', unit(after / 1024, 'KB', 0)]],
        table: { caption: 'Converted photos', head: ['Photo', 'Size (px)', 'Before', 'After'], rows },
        note: [files.length > MOST_PHOTOS ? 'Only the first 100 photos were converted. Remove them from the list to convert the rest.' : '', bursts ? 'A file that holds several pictures, such as a burst, gives its main picture only.' : '', shrunk ? 'A photo was larger than this browser can draw, so it was made smaller.' : ''].filter(Boolean).join(' ') || undefined,
      };
    },
    about: {
      seo: 'HEIC to JPG Converter: iPhone Photos to JPG or PNG',
      intro: 'Convert HEIC and HEIF photos from an iPhone to JPG, PNG or WebP in your browser, several at once, without uploading them to a server.',
      notes: [
        'Safari opens HEIC by itself. In other browsers a decoder of about 2 MB (libheif) is loaded from this site with the first photo, and nothing is sent anywhere.',
        'Each photo keeps its size in pixels and is turned the way the phone held it. JPG fills see-through parts with white.',
        'Date, camera and place (EXIF) are not carried over, so the new files do not say where a photo was taken.',
        'A file that holds several pictures, such as a burst, gives its main picture only. The wide colours of an iPhone (Display P3) are brought to sRGB, which every screen and program shows alike.',
      ],
      faq: [['Which format should I choose?', 'JPG opens everywhere and is small. PNG keeps every pixel exactly and is several times larger. WebP is the smallest, but older programs do not open it.'], ['Why do iPhones save HEIC at all?', 'It needs about half the space of JPG for the same quality. To get JPG straight from the camera, choose Most Compatible under Settings, Camera, Formats.'], PRIVATE],
    },
  },
  'video-to-gif': {
    files: { accept: 'video/*,.mp4,.webm,.mov,.m4v,.mkv', label: 'Video', maxMB: 2000, sample: async () => (await import('./filesMore')).sampleVideo() },
    fields: [num('s', 'Start at (seconds)', 0, { min: 0 }), pos('l', 'Length (seconds)', 3, { hint: 'At most 15 seconds.' }), num('r', 'Frames a second', 10, { min: 5, max: 15, int: true }), num('w', 'Width (px)', 320, { min: 240, max: 640, int: true, hint: 'The height follows from the shape of the video.' }), check('o', 'Repeat for ever', true)],
    run: async ({ files: [f], n, b }) => {
      const url = URL.createObjectURL(f);
      const v = document.createElement('video');
      [v.muted, v.playsInline, v.preload] = [true, true, 'auto'];
      const cannot = () => new Error('Your browser cannot play this video format. Convert it to MP4 or WebM first.');
      const until = (event: 'loadeddata' | 'seeked', start: () => void) => new Promise<void>((ok, no) => { const timer = setTimeout(() => no(cannot()), 15000); v.addEventListener(event, () => { clearTimeout(timer); ok(); }, { once: true }); v.addEventListener('error', () => { clearTimeout(timer); no(cannot()); }, { once: true }); start(); });
      try {
        await until('loadeddata', () => { v.src = url; });
        if (!v.videoWidth || !v.videoHeight) throw new Error('This file has sound but no picture.');
        // A recording made in the browser does not say how long it is until its end has been visited.
        if (!Number.isFinite(v.duration)) await until('seeked', () => { v.currentTime = 1e7; });
        const length = Number.isFinite(v.duration) ? v.duration : v.currentTime;
        if (n.s >= length) throw new Error(`The video is ${fix(length, 1)} seconds long, so nothing starts at ${fix(n.s, 1)} seconds. Choose an earlier start.`);
        const asked = Math.min(n.l, GIF_SECONDS);
        const count = Math.max(1, Math.round(Math.min(asked, length - n.s) * n.r));
        // Never wider than the video: that would only make a larger file of the same picture.
        const w = Math.min(n.w, v.videoWidth);
        const h = Math.max(1, Math.round((w * v.videoHeight) / v.videoWidth));
        const c = document.createElement('canvas');
        [c.width, c.height] = [w, h];
        const g = c.getContext('2d', { willReadFrequently: true });
        if (!g) throw cannot();
        g.imageSmoothingQuality = 'high';
        const parts: BlobPart[] = [];
        let ms = 0;
        // Each picture is packed as soon as it is taken, so the tab never holds the whole clip unpacked. Every round waits for the video, which lets the page breathe.
        for (let i = 0; i < count; i++) {
          // The event says the place is found; the picture itself can come a moment later.
          const painted = new Promise<void>((ok) => { if ('requestVideoFrameCallback' in v) v.requestVideoFrameCallback(() => ok()); else ok(); });
          await until('seeked', () => { v.currentTime = Math.min(n.s + i / n.r, Math.max(0, length - 0.05)); });
          await Promise.race([painted, new Promise((ok) => setTimeout(ok, 300))]);
          g.drawImage(v, 0, 0, w, h);
          const px = g.getImageData(0, 0, w, h) as Px;
          // GIF counts time in hundredths of a second. Rounding the running total, not each picture, keeps the clip as long as the video.
          const delay = (Math.round(((i + 1) * 100) / n.r) - Math.round((i * 100) / n.r)) * 10;
          ms += delay;
          // ponytail: 256 colours of its own for each picture and no dithering, so soft gradients show bands; pixels.dither() tries every colour for every pixel and would take minutes here.
          const one = toGif([{ px, palette: quantise(px.data, 256).map((q): Rgb => [q.r, q.g, q.b]), delay }], i || !b.o ? -1 : 0);
          // A GIF is a head of 13 bytes (and the repeat count), then picture after picture, then one closing byte. Only the first keeps its head.
          parts.push(one.subarray(i ? 13 : 0, -1));
        }
        const blob = new Blob([...parts, Uint8Array.of(0x3b)], { type: 'image/gif' });
        return {
          files: [{ name: `${f.name.replace(/\.[^.]+$/, '') || 'video'}.gif`, blob }],
          rows: [['Frames', count], ['Size', `${w} × ${h} px`], ['Length', unit(ms / 1000, 's', 2)], ['File size', unit(blob.size / 1024, 'KB', 0)]],
          note: [n.l > GIF_SECONDS && count === GIF_SECONDS * n.r ? 'A GIF made here is at most 15 seconds long, so it stops 15 seconds after its start.' : count < Math.round(asked * n.r) ? `The video ends ${fix(length - n.s, 1)} seconds after this start, so the GIF is no longer than that.` : '', n.w > v.videoWidth ? `The video is ${v.videoWidth} px wide, so the GIF was not made wider than that.` : ''].filter(Boolean).join(' ') || undefined,
        };
      } finally {
        URL.revokeObjectURL(url);
        v.removeAttribute('src');
        v.load();
      }
    },
    about: {
      seo: 'Video to GIF Converter: MP4, WebM or MOV to GIF',
      intro: 'Turn a part of a video into an animated GIF in your browser: choose the start, the length, the frames a second and the width, with no watermark.',
      notes: [
        'A GIF made here is at most 15 seconds long and 640 px wide, with 5 to 15 frames a second, and never wider than the video itself. More than that makes files of many megabytes.',
        'Every frame gets the 256 colours that suit it best. GIF cannot hold more, so soft gradients may show bands.',
        'Which videos open depends on your browser: MP4 and WebM play almost everywhere, MOV in Safari and often in Chrome.',
        'Keep this tab in front while the GIF is made. In a tab in the background, browsers slow the work to about one frame a second.',
      ],
      faq: [['Why is the GIF so much larger than the video?', 'A GIF stores nearly every frame in full, while a video stores only what changes. A smaller width, fewer frames a second and a shorter length all help.'], ['How do I find the right start?', 'Play the video, note the second at which your part begins and enter it as the start. Fractions such as 12.5 work as well.'], ['Is my video uploaded?', 'No. It is opened and turned into a GIF in this tab, so it also works offline. Close the tab and nothing is left.']],
    },
  },
};

export default specs;
