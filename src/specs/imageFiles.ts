import { canvasBlob, decodeImage, newCanvas, RASTER_FORMATS, type RasterFormat } from '../utils/canvas';
import { hexToRgb } from '../utils/color';
import { capSize, quantise } from '../utils/media';
import { adjust, blank, blur, difference, dither, findBytes, gifTimes, hideBytes, hideCapacity, keyOut, luma, mapPixels, normalMap, pixelate, readDpi, setDpi, sharpen, simulateSight, toBmp, toGif, type Px, type Rgb } from '../utils/pixels';
import { outputName } from '../utils/zip';
import { area, check, color, fix, num, percent, pos, select, text, unit, type About, type FieldDef, type Out, type Specs, type Vals } from './engine';

const rgb = (hex: string): Rgb => { const { r, g, b } = hexToRgb(hex); return [r, g, b]; };

/* ---- Between files and pixels ------------------------------------------------- */

/** Draws an image, made smaller when the browser could not hold it. */
async function draw(file: File, max?: number) {
  const bmp = await decodeImage(file);
  const c = capSize(bmp.width, bmp.height, max);
  const { canvas, ctx } = newCanvas(c.w, c.h);
  ctx.drawImage(bmp, 0, 0, c.w, c.h);
  bmp.close();
  return { canvas, ctx, w: c.w, h: c.h, capped: c.capped };
}
const pixelsOf = (ctx: CanvasRenderingContext2D): Px => {
  const { data, width, height } = ctx.getImageData(0, 0, ctx.canvas.width, ctx.canvas.height) as Px;
  return { data, width, height }; // ImageData's own fields are getters, which a spread would lose.
};
function paint(p: Px) {
  const { canvas, ctx } = newCanvas(p.width, p.height);
  ctx.putImageData(new ImageData(p.data, p.width, p.height), 0, 0);
  return canvas;
}
const format = select('fmt', 'Save as', RASTER_FORMATS.map((f): [string, string] => [f.value, f.label]));
const save = async (canvas: HTMLCanvasElement, name: string, suffix: string, fmt = 'image/png') => {
  let c = canvas;
  if (fmt === 'image/jpeg') {
    // JPEG has no transparency; without this, see-through parts turn black.
    const flat = newCanvas(canvas.width, canvas.height);
    flat.ctx.fillStyle = '#ffffff';
    flat.ctx.fillRect(0, 0, canvas.width, canvas.height);
    flat.ctx.drawImage(canvas, 0, 0);
    c = flat.canvas;
  }
  return { name: outputName(name, fmt, suffix), blob: await canvasBlob(c, fmt as RasterFormat, 0.92) };
};
const size = (c: HTMLCanvasElement): [string, string] => ['Size', `${c.width} × ${c.height} px`];

/** A small landscape with sky, sun, hills and a face, drawn in the browser, for “Try a sample”. */
async function sampleImage(hue = 0, name = 'sample.png'): Promise<File> {
  const { canvas, ctx } = newCanvas(640, 420);
  const sky = ctx.createLinearGradient(0, 0, 0, 420);
  sky.addColorStop(0, `hsl(${205 + hue} 80% 55%)`);
  sky.addColorStop(1, `hsl(${40 + hue} 90% 80%)`);
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, 640, 420);
  ctx.fillStyle = `hsl(${45 + hue} 95% 60%)`;
  ctx.beginPath();
  ctx.arc(480, 110, 52, 0, 7);
  ctx.fill();
  for (const [h, y, k] of [[150, 260, 34], [130, 310, 24], [110, 360, 16]]) {
    ctx.fillStyle = `hsl(${h + hue} 45% ${k}%)`;
    ctx.beginPath();
    ctx.moveTo(0, 420);
    for (let x = 0; x <= 640; x += 8) ctx.lineTo(x, y + Math.sin((x + y * 3) / 70) * 24 + Math.sin(x / 23) * 6);
    ctx.lineTo(640, 420);
    ctx.fill();
  }
  ctx.fillStyle = '#c0392b';
  ctx.fillRect(110, 250, 90, 70);
  ctx.fillStyle = '#5d2a1f';
  ctx.beginPath();
  ctx.moveTo(95, 252);
  ctx.lineTo(155, 200);
  ctx.lineTo(215, 252);
  ctx.fill();
  ctx.fillStyle = '#fff3c4';
  ctx.fillRect(125, 270, 20, 20);
  ctx.fillRect(165, 270, 20, 20);
  return new File([await canvasBlob(canvas, 'image/png')], name, { type: 'image/png' });
}
const IMG = 'image/*';
const one = { accept: IMG, label: 'Image', sample: async () => [await sampleImage()] };
const many = (min: number, count: number) => ({ accept: IMG, multiple: true, min, label: 'Images', sample: () => Promise.all(Array.from({ length: count }, (_, i) => sampleImage(i * 70, `sample-${i + 1}.png`))) });

/** One image in, one image out, by a function on its pixels. */
const effect = (suffix: string, fields: FieldDef[], f: (p: Px, v: Vals) => Px, about: About, rows?: (p: Px, v: Vals) => Out['rows']) => ({
  files: one,
  fields: [...fields, format],
  run: async (v: Vals): Promise<Out> => {
    const { ctx, canvas, capped } = await draw(v.files[0]);
    const p = f(pixelsOf(ctx), v);
    return { files: [await save(paint(p), v.files[0].name, suffix, v.s.fmt)], rows: [size(canvas), ...(rows?.(p, v) ?? [])], note: capped ? 'The image was larger than browsers can edit, so it was made smaller.' : undefined };
  },
  about,
});
const PRIVATE: [string, string] = ['Is my picture uploaded?', 'No. It is opened and changed in this tab, so it also works offline. Close the tab and nothing is left.'];

/** Wraps text to a width in the current font. */
function wrap(ctx: CanvasRenderingContext2D, s: string, width: number) {
  return s.split('\n').flatMap((line) => {
    const out: string[] = [];
    let cur = '';
    for (const w of line.split(' ')) {
      if (cur && ctx.measureText(`${cur} ${w}`).width > width) { out.push(cur); cur = w; }
      else cur = cur ? `${cur} ${w}` : w;
    }
    return [...out, cur];
  });
}
const FONTS: [string, string][] = [['Impact, "Arial Black", sans-serif', 'Impact'], ['Arial, Helvetica, sans-serif', 'Arial'], ['Georgia, serif', 'Georgia'], ['"Courier New", monospace', 'Courier'], ['"Comic Sans MS", "Comic Neue", cursive', 'Comic Sans']];
const PLACES: [string, string][] = [['br', 'Bottom right'], ['bl', 'Bottom left'], ['tr', 'Top right'], ['tl', 'Top left'], ['c', 'Middle'], ['bc', 'Bottom middle'], ['tc', 'Top middle']];

const specs: Specs = {
  'rotate-flip-image': {
    files: one,
    fields: [num('a', 'Turn clockwise (degrees)', 90, { min: -360, max: 360 }), check('h', 'Mirror left to right', false), check('v', 'Turn upside down (flip)', false), select('bg', 'Corners', [['t', 'See-through'], ['c', 'Colour'], ['x', 'Cut off']]), color('col', 'Corner colour', '#ffffff', { when: (r) => r.bg === 'c' }), format],
    run: async ({ files, n, s, b }) => {
      const src = await draw(files[0]);
      const a = (n.a * Math.PI) / 180;
      const [c, z] = [Math.abs(Math.cos(a)), Math.abs(Math.sin(a))];
      let [w, h] = [Math.round(src.w * c + src.h * z), Math.round(src.w * z + src.h * c)];
      if (s.bg === 'x') {
        // Largest upright rectangle inside the turned one.
        const [long, short] = [Math.max(src.w, src.h), Math.min(src.w, src.h)];
        const half = short <= 2 * z * c * long || Math.abs(z - c) < 1e-10;
        const x = 0.5 * short;
        const [cw, ch] = half ? (src.w >= src.h ? [x / z, x / c] : [x / c, x / z]) : [(src.w * c - src.h * z) / (c * c - z * z), (src.h * c - src.w * z) / (c * c - z * z)];
        [w, h] = [Math.max(1, Math.floor(cw + 1e-6)), Math.max(1, Math.floor(ch + 1e-6))];
      }
      const k = capSize(w, h);
      const { canvas, ctx } = newCanvas(k.w, k.h);
      if (s.bg === 'c') { ctx.fillStyle = s.col; ctx.fillRect(0, 0, k.w, k.h); }
      ctx.scale(k.w / w, k.h / h);
      ctx.translate(w / 2, h / 2);
      ctx.rotate(a);
      ctx.scale(b.h ? -1 : 1, b.v ? -1 : 1);
      ctx.drawImage(src.canvas, -src.w / 2, -src.h / 2);
      return { files: [await save(canvas, files[0].name, '-rotated', s.fmt)], rows: [size(canvas)] };
    },
    about: {
      seo: 'Rotate and Flip Image: Any Angle, Mirror',
      intro: 'Rotate an image by 90 degrees or any other angle, mirror it or turn it upside down, and save it as PNG, JPEG or WebP, all inside your browser.',
      notes: ['Turning by 90, 180 or 270 degrees loses nothing when saved as PNG.', 'At other angles the corners are see-through, filled with a colour, or cut off.', 'Mirroring happens before turning.'],
      example: '640 × 420 px turned by 90°\n420 × 640 px',
      faq: [['How do I straighten a horizon?', 'Turn by a small angle such as 1.5 or -2, and choose “Cut off” for the corners.'], ['How do I mirror a selfie?', 'Set the angle to 0 and tick “Mirror left to right”.'], PRIVATE],
    },
  },
  'image-filter-editor': effect('-edited', [num('br', 'Brightness (%)', 105, { min: 0, max: 400 }), num('co', 'Contrast (%)', 115, { min: 0, max: 400 }), num('sa', 'Colour (%)', 125, { min: 0, max: 400 }), num('w', 'Warmth (-100 to 100)', 10, { min: -100, max: 100 }), num('hu', 'Turn the hue (degrees)', 0, { min: -360, max: 360 }), num('se', 'Sepia (%)', 0, { min: 0, max: 100 }), num('vi', 'Dark edges (%)', 0, { min: 0, max: 100 })], (p, { n }) => {
    const q = adjust(p, { brightness: n.br, contrast: n.co, saturation: n.sa, hue: n.hu, sepia: n.se, warmth: n.w });
    if (n.vi) for (let y = 0, i = 0; y < p.height; y++) for (let x = 0; x < p.width; x++, i += 4) { const d = Math.hypot((x + 0.5) / p.width - 0.5, (y + 0.5) / p.height - 0.5) / 0.7072; const k = 1 - (n.vi / 100) * d * d; for (let c = 0; c < 3; c++) q.data[i + c] *= k; }
    return q;
  }, {
    seo: 'Image Filter Editor: Brightness, Contrast',
    intro: 'Edit a photo in your browser: brightness, contrast, colour, warmth, hue, sepia and dark edges, with a preview, saved as PNG, JPEG or WebP.',
    notes: ['100 per cent leaves brightness, contrast and colour as they are.', 'The formulas are those of the CSS filters, so values can be used in a style sheet.', 'For an old photo try colour 70, sepia 40 and dark edges 50.'],
    faq: [['Why do bright parts go white?', 'They are above the brightest value already. Lower the brightness or the contrast.'], ['Which order are the filters used in?', 'Brightness, contrast, colour, hue, sepia, and then warmth and edges.'], PRIVATE],
  }),
  'grayscale-image': effect('-gray', [select('m', 'Weights', [['l', 'As the eye sees'], ['a', 'Plain average'], ['r', 'Red channel'], ['g', 'Green channel'], ['b', 'Blue channel']]), num('c', 'Contrast (%)', 100, { min: 0, max: 400 })], (p, { s, n }) => mapPixels(p, (r, g, b) => { const v = (({ l: luma(r, g, b), a: (r + g + b) / 3, r, g, b } as Record<string, number>)[s.m] - 127.5) * (n.c / 100) + 127.5; return [v, v, v]; }), {
    seo: 'Grayscale Image: Make a Photo Black and White',
    intro: 'Turn a photo black and white in your browser, with weights as the eye sees them, a plain average or a single colour channel, and more or less contrast.',
    notes: ['The eye finds green brighter than blue, so the usual weights are 21% red, 72% green and 7% blue.', 'The red channel darkens skies and makes skin smooth, like a red filter on film.', 'For pure black and white without greys, use the dithering tool.'],
    faq: [['Which setting suits portraits?', 'The red channel hides spots, and the eye’s weights look most natural.'], ['Will the file be smaller?', 'As JPEG a little, since there is no colour to store.'], PRIVATE],
  }),
  'invert-image-colors': effect('-inverted', [select('m', 'Invert', [['a', 'Colours'], ['l', 'Only light and dark']])], (p, { s }) => mapPixels(p, (r, g, b) => { if (s.m === 'a') return [255 - r, 255 - g, 255 - b]; const k = 255 - Math.max(r, g, b) - Math.min(r, g, b); return [r + k, g + k, b + k]; }), {
    seo: 'Invert Image Colors: Make a Negative',
    intro: 'Invert the colours of an image to make or undo a negative, or swap only light and dark so that hues stay, for screenshots and diagrams in dark mode.',
    notes: ['Each value becomes 255 minus itself: white turns black and blue turns yellow.', '“Only light and dark” keeps red red, which suits charts and screenshots.', 'Transparency stays as it is.'],
    faq: [['Can I turn film negatives into photos?', 'Black and white film, yes. Colour film has an orange base, so add warmth and contrast afterwards.'], ['Can I undo it?', 'Yes. Invert the result again. As PNG it is then exactly the original.'], PRIVATE],
  }),
  'blur-image': effect('-blurred', [pos('r', 'Strength (px)', 8, { max: 200 }), select('a', 'Where', [['a', 'Whole image'], ['c', 'Everything but the middle']])], (p, { n, s }) => {
    const q = blur(p, n.r);
    if (s.a === 'c') for (let y = 0, i = 0; y < p.height; y++) for (let x = 0; x < p.width; x++, i += 4) { const d = Math.hypot((x + 0.5) / p.width - 0.5, (y + 0.5) / p.height - 0.5) * 2; const k = Math.min(1, Math.max(0, (d - 0.45) / 0.3)); for (let c = 0; c < 4; c++) q.data[i + c] = p.data[i + c] * (1 - k) + q.data[i + c] * k; }
    return q;
  }, {
    seo: 'Blur Image: Soften a Photo or Its Edges',
    intro: 'Blur an image as a whole or keep the middle sharp and soften the rest, with the strength you want, for backgrounds, privacy or a camera look.',
    notes: ['The strength is the sigma of a Gaussian blur, as in CSS blur().', 'To hide faces or text for good, use the pixelate tool with large blocks or a filled box. A light blur can sometimes be undone.', 'Large values make a calm background for text.'],
    faq: [['Is a blurred number plate safe?', 'Only with a strong blur. Letters behind a weak one can be guessed. A solid box is safer.'], ['Why do the edges look fine?', 'The colour at the edge is carried on outwards, so no dark border appears.'], PRIVATE],
  }),
  'sharpen-image': effect('-sharp', [pos('a', 'Amount (%)', 80, { max: 1000 }), pos('r', 'Radius (px)', 1.5, { max: 50 })], (p, { n }) => sharpen(p, n.a / 100, n.r), {
    seo: 'Sharpen Image Online with Unsharp Mask',
    intro: 'Sharpen a soft or slightly blurred photo with an unsharp mask, with control over amount and radius, and save it as PNG, JPEG or WebP.',
    notes: ['Sharpening raises the contrast at edges. It cannot bring back detail that is not there.', 'Start with a radius of 1 to 2 px and 50 to 100 per cent.', 'Sharpen last, after you have changed the size.'],
    faq: [['Why do bright lines appear along edges?', 'The amount or the radius is too large. Lower one of them.'], ['Can it fix a shaken photo?', 'Hardly. It helps with slightly soft pictures.'], PRIVATE],
  }),
  'pixelate-image': effect('-pixelated', [num('s', 'Block size (px)', 12, { min: 2, max: 500, int: true }), num('c', 'Colours (0 for all)', 0, { min: 0, max: 64, int: true }), select('w', 'Where', [['a', 'Whole image'], ['b', 'A part of it']]), ...(['x', 'y', 'bw', 'bh'] as const).map((k, i) => num(k, ['Left (%)', 'Top (%)', 'Width (%)', 'Height (%)'][i], [30, 30, 40, 40][i], { min: 0, max: 100, when: (r) => r.w === 'b' }))], (p, { n, s }) => {
    const q = pixelate(p, n.s, s.w === 'b' ? { x: Math.round((n.x * p.width) / 100), y: Math.round((n.y * p.height) / 100), w: Math.round((n.bw * p.width) / 100), h: Math.round((n.bh * p.height) / 100) } : undefined);
    return n.c >= 2 && s.w === 'a' ? dither(q, quantise(q.data, n.c).map((c): Rgb => [c.r, c.g, c.b]), 'none') : q;
  }, {
    seo: 'Pixelate Image: Censor or Make Pixel Art',
    intro: 'Pixelate an image or just one part of it, to hide faces, names and number plates, or cut it down to few colours for a pixel art look.',
    notes: ['Each block takes the average colour of the pixels under it.', 'To hide something, choose blocks so large that only a few cover it.', 'For pixel art try blocks of 8 to 16 px and 8 to 16 colours.'],
    faq: [['Can pixelated text be read again?', 'With small blocks, sometimes. Use blocks larger than the letters, or cover the text with a solid box.'], ['How do I find the right place?', 'Left and top say in per cent where the box starts. The preview shows it at once.'], PRIVATE],
  }),
  'image-dithering': effect('-dithered', [select('p', 'Colours', [['bw', 'Black and white'], ['g4', '4 greys'], ['gb', 'Handheld console green'], ['cga', 'CGA: cyan, magenta, white'], ['web', '8 pure colours'], ['own', 'Best ones from the image']]), num('k', 'How many', 8, { min: 2, max: 64, int: true, when: (r) => r.p === 'own' }), select('m', 'Method', [['floyd', 'Floyd–Steinberg'], ['atkinson', 'Atkinson'], ['bayer', 'Pattern (Bayer)'], ['none', 'None']]), select('z', 'Dot size', [['1', '1 px'], ['2', '2 px'], ['3', '3 px'], ['4', '4 px']], '2')], (p, { s, n }) => {
    const P: Record<string, Rgb[]> = { bw: [[0, 0, 0], [255, 255, 255]], g4: [0, 85, 170, 255].map((v): Rgb => [v, v, v]), gb: [[15, 56, 15], [48, 98, 48], [139, 172, 15], [155, 188, 15]], cga: [[0, 0, 0], [85, 255, 255], [255, 85, 255], [255, 255, 255]], web: [0, 1, 2, 3, 4, 5, 6, 7].map((i): Rgb => [i & 1 ? 255 : 0, i & 2 ? 255 : 0, i & 4 ? 255 : 0]) };
    const z = Number(s.z);
    const small = blank(Math.max(1, Math.floor(p.width / z)), Math.max(1, Math.floor(p.height / z)));
    const src = z > 1 ? pixelate(p, z) : p;
    for (let y = 0; y < small.height; y++) for (let x = 0; x < small.width; x++) { const i = (y * z * p.width + x * z) * 4; small.data.set(src.data.subarray(i, i + 4), (y * small.width + x) * 4); }
    const pal = s.p === 'own' ? quantise(small.data, n.k).map((c): Rgb => [c.r, c.g, c.b]) : P[s.p];
    const d = dither(small, pal.length ? pal : P.bw, s.m as 'floyd');
    const out = blank(small.width * z, small.height * z);
    for (let y = 0; y < out.height; y++) for (let x = 0; x < out.width; x++) { const i = (Math.floor(y / z) * d.width + Math.floor(x / z)) * 4; out.data.set(d.data.subarray(i, i + 4), (y * out.width + x) * 4); }
    return out;
  }, {
    seo: 'Image Dithering Tool: Floyd–Steinberg, Bayer',
    intro: 'Dither an image to black and white, four greys, retro game colours or its own best colours, with Floyd–Steinberg, Atkinson or a Bayer pattern.',
    notes: ['Dithering mixes dots of few colours so that the eye sees tones in between.', 'Floyd–Steinberg is smooth, Atkinson has more contrast, and Bayer gives the crosshatch of old computers.', 'Save it as PNG. JPEG smears the dots.'],
    faq: [['What is it good for?', 'E-paper displays, thermal printers, laser engraving, and a retro look.'], ['Why does it look grey when small?', 'The browser blends the dots. Look at it in full size.'], PRIVATE],
  }),
  'halftone-generator': {
    files: one,
    fields: [num('g', 'Grid (px)', 8, { min: 3, max: 200, int: true }), num('a', 'Angle (degrees)', 45, { min: -90, max: 90 }), color('f', 'Dots', '#111111'), color('b', 'Paper', '#ffffff'), format],
    run: async ({ files, n, s }) => {
      const { ctx, w, h } = await draw(files[0], 4096);
      const p = blur(pixelsOf(ctx), n.g / 3);
      const o = newCanvas(w, h);
      o.ctx.fillStyle = s.b;
      o.ctx.fillRect(0, 0, w, h);
      o.ctx.fillStyle = s.f;
      const t = (n.a * Math.PI) / 180;
      const [c, z] = [Math.cos(t), Math.sin(t)];
      const R = Math.ceil(Math.hypot(w, h) / 2 / n.g) + 1;
      o.ctx.beginPath();
      for (let j = -R; j <= R; j++) for (let i = -R; i <= R; i++) {
        const [x, y] = [w / 2 + (i * c - j * z) * n.g, h / 2 + (i * z + j * c) * n.g];
        const [X, Y] = [Math.min(w - 1, Math.max(0, Math.round(x))), Math.min(h - 1, Math.max(0, Math.round(y)))];
        if (Math.abs(x - X) > n.g || Math.abs(y - Y) > n.g) continue;
        const k = (Y * w + X) * 4;
        const dark = 1 - (luma(p.data[k], p.data[k + 1], p.data[k + 2]) / 255) * (p.data[k + 3] / 255) - (1 - p.data[k + 3] / 255);
        const r = Math.sqrt(Math.max(0, dark) / Math.PI) * n.g * 1.1;
        if (r > 0.2) { o.ctx.moveTo(x + r, y); o.ctx.arc(x, y, r, 0, 7); }
      }
      o.ctx.fill();
      return { files: [await save(o.canvas, files[0].name, '-halftone', s.fmt)], rows: [size(o.canvas)] };
    },
    about: {
      seo: 'Halftone Generator: Turn a Photo into Dots',
      intro: 'A halftone generator that turns a photo into dots of different sizes as in newspapers and comics, with grid, angle and two colours of your choice.',
      notes: ['The area of each dot follows the darkness of the picture beneath it.', '45 degrees is the classic angle for one ink, since the eye sees that pattern least.', 'For screen printing, choose a grid of at least three times your finest line.'],
      faq: [['Can I print it large?', 'Enlarge the photo first with the resizer, and make the grid larger in step.'], ['How do I get coloured dots?', 'Choose a dark and a light tone of any colour, such as blue on cream.'], PRIVATE],
    },
  },
  'duotone-image': effect('-duotone', [color('d', 'Shadows', '#1b1464'), color('l', 'Lights', '#ffd166'), num('c', 'Contrast (%)', 120, { min: 0, max: 400 })], (p, { s, n }) => { const [a, b] = [rgb(s.d), rgb(s.l)]; return mapPixels(p, (r, g, z) => { const t = Math.min(1, Math.max(0, (luma(r, g, z) / 255 - 0.5) * (n.c / 100) + 0.5)); return [0, 1, 2].map((i) => a[i] + (b[i] - a[i]) * t) as Rgb; }); }, {
    seo: 'Duotone Image Generator: Two-Colour Photos',
    intro: 'A duotone generator that maps the shadows of a photo to one colour and the lights to another, for covers, banners and a calm look across pictures.',
    notes: ['Choose a dark colour for the shadows and a light one for the lights, or the picture looks like a negative.', 'More contrast makes the effect clearer.', 'With the same two colours, photos from different sources look like one set.'],
    faq: [['Which pairs work well?', 'Navy and yellow, purple and pink, dark green and cream.'], ['Can text go on top?', 'Yes, on the darker side. Check it with the contrast checker.'], PRIVATE],
  }),
  'color-blind-image-simulator': effect('-simulated', [select('k', 'Kind of sight', [['Deuteranopia', 'Deuteranopia (no green cones)'], ['Protanopia', 'Protanopia (no red cones)'], ['Tritanopia', 'Tritanopia (no blue cones)'], ['Achromatopsia', 'No colour at all']])], (p, { s }) => simulateSight(p, s.k), {
    seo: 'Color Blind Simulator for Images and Charts',
    intro: 'See a chart, map or screenshot as people with colour blindness see it: deuteranopia, protanopia, tritanopia or no colour sight, without uploading it.',
    notes: ['About 1 in 12 men and 1 in 200 women see colours differently, mostly red and green.', 'The simulation shows full loss. Most people have a weaker form.', 'If two lines of a chart look the same here, add labels, patterns or a lighter tone.'],
    faq: [['Which one do I check first?', 'Deuteranopia, the most frequent.'], ['Is it exact?', 'It is a good model, but nobody can show precisely what another person sees.'], PRIVATE],
  }),
  'remove-image-background-color': effect('-cutout', [select('m', 'Colour to remove', [['corner', 'The one in the top left corner'], ['own', 'A colour I choose']]), color('c', 'Colour', '#ffffff', { when: (r) => r.m === 'own' }), num('t', 'Tolerance (0 to 100)', 10, { min: 0, max: 100 }), num('f', 'Soft edge (0 to 50)', 5, { min: 0, max: 50 }), check('o', 'Only from the edge inwards', true)], (p, { s, n, b }) => keyOut(p, s.m === 'own' ? rgb(s.c) : [p.data[0], p.data[1], p.data[2]], n.t, n.f, b.o), {
    seo: 'Remove Background Color: Make It Transparent',
    intro: 'Make a plain background transparent: pick the colour or take it from the corner, set the tolerance, and save logos and signatures as a PNG cut-out.',
    notes: ['It removes one colour. For people in front of a busy scene, a tool with a trained model is needed.', '“Only from the edge inwards” keeps the same colour inside the picture, such as the white of an eye.', 'Save as PNG or WebP. JPEG cannot be see-through and fills with white.'],
    faq: [['A thin line of the old colour stays. What helps?', 'Raise the tolerance or the soft edge a little.'], ['Holes inside letters stay filled. Why?', 'They are not joined to the edge. Untick “Only from the edge inwards”.'], PRIVATE],
  }),
  'image-color-replacer': effect('-recolored', [color('a', 'Replace', '#c0392b'), color('b', 'With', '#2980b9'), num('t', 'Tolerance (0 to 100)', 18, { min: 0, max: 100 }), check('k', 'Keep light and dark', true)], (p, { s, n, b }) => { const [a, z] = [rgb(s.a), rgb(s.b)]; const la = luma(...a); return mapPixels(p, (r, g, q) => { const e = Math.sqrt(((r - a[0]) ** 2 + (g - a[1]) ** 2 + (q - a[2]) ** 2) / 195075) * 100; if (e > n.t) return [r, g, q]; const k = b.k ? luma(r, g, q) - la : 0; const m = n.t ? Math.min(1, ((n.t - e) / n.t) * 3) : 1; return [0, 1, 2].map((i) => (z[i] + k) * m + [r, g, q][i] * (1 - m)) as Rgb; }); }, {
    seo: 'Replace a Color in an Image Online',
    intro: 'Replace one colour in an image with another, with a tolerance for similar tones, and keep the light and shade, for logos, icons and product photos.',
    notes: ['Tolerance 0 changes only the exact colour, and larger values take similar ones too.', 'With “Keep light and dark” shadows stay, so a red shirt becomes a blue shirt and not a flat patch.', 'The colour box of most browsers has a dropper to pick the colour from the preview.'],
    faq: [['Other parts change as well. What can I do?', 'Lower the tolerance. Parts of the same colour cannot be told apart.'], ['Can I change several colours?', 'One after another: save the result and open it again.'], PRIVATE],
  }),
  'round-image-corners': {
    files: one,
    fields: [select('m', 'Shape', [['r', 'Round corners'], ['c', 'Circle'], ['q', 'Squircle']]), num('r', 'Radius (% of the shorter side)', 12, { min: 0, max: 50, when: (x) => x.m === 'r' || !x.m }), num('w', 'Border (px)', 0, { min: 0, max: 1000 }), color('c', 'Border colour', '#ffffff'), select('fmt', 'Save as', [['image/png', 'PNG'], ['image/webp', 'WebP']])],
    run: async ({ files, n, s }) => {
      const src = await draw(files[0]);
      const m = Math.min(src.w, src.h);
      const [w, h] = s.m === 'r' ? [src.w, src.h] : [m, m];
      const { canvas, ctx } = newCanvas(w, h);
      const shape = (i: number) => {
        ctx.beginPath();
        const [a, b] = [w - 2 * i, h - 2 * i];
        if (a <= 0 || b <= 0) return;
        if (s.m === 'c') ctx.arc(w / 2, h / 2, a / 2, 0, 7);
        else if (s.m === 'q') for (let t = 0; t <= 360; t++) { const [c, z] = [Math.cos((t * Math.PI) / 180), Math.sin((t * Math.PI) / 180)]; ctx.lineTo(w / 2 + (Math.sign(c) * Math.abs(c) ** 0.5 * a) / 2, h / 2 + (Math.sign(z) * Math.abs(z) ** 0.5 * b) / 2); }
        else ctx.roundRect(i, i, a, b, Math.max(0, (m * n.r) / 100 - i));
      };
      if (n.w) { shape(0); ctx.fillStyle = s.c; ctx.fill(); }
      ctx.save();
      shape(n.w);
      ctx.clip();
      if (n.w * 2 < m) ctx.drawImage(src.canvas, (w - src.w) / 2, (h - src.h) / 2);
      ctx.restore();
      return { files: [await save(canvas, files[0].name, '-round', s.fmt)], rows: [size(canvas)] };
    },
    about: {
      seo: 'Round Image Corners or Crop to a Circle',
      intro: 'Round the corners of an image, cut it to a circle or a squircle for a profile picture, add a border, and save it with a transparent background.',
      notes: ['Circle and squircle take a square from the middle of the picture.', 'The corners are transparent, so the file is saved as PNG or WebP.', 'On a website, the CSS property border-radius does the same without a new file.'],
      faq: [['Why are there white corners in my document?', 'The app does not show transparency, or the file was turned into a JPEG.'], ['What is a squircle?', 'A shape between square and circle, as many phones use for app icons.'], PRIVATE],
    },
  },
  'add-border-to-image': {
    files: one,
    fields: [num('t', 'Border (px)', 24, { min: 0, max: 2000 }), color('c', 'Colour', '#ffffff'), num('b', 'Extra at the bottom (px)', 0, { min: 0, max: 4000, hint: '120 gives the look of an instant photo.' }), num('i', 'Inner line (px)', 0, { min: 0, max: 200 }), color('l', 'Line colour', '#111111'), num('s', 'Shadow (px)', 0, { min: 0, max: 200 }), format],
    run: async ({ files, n, s }) => {
      const src = await draw(files[0]);
      const sh = n.s * 2;
      const [w, h] = [src.w + 2 * (n.t + n.i + sh), src.h + 2 * (n.t + n.i + sh) + n.b];
      if (capSize(w, h).capped) throw new Error('With this border the image is too large for the browser. Make the border thinner.');
      const { canvas, ctx } = newCanvas(Math.round(w), Math.round(h));
      ctx.save();
      if (n.s) { ctx.shadowColor = 'rgb(0 0 0 / 0.45)'; ctx.shadowBlur = n.s; ctx.shadowOffsetY = n.s / 3; }
      ctx.fillStyle = s.c;
      ctx.fillRect(sh, sh, w - 2 * sh, h - 2 * sh);
      ctx.restore();
      const at = sh + n.t;
      ctx.fillStyle = s.l;
      if (n.i) ctx.fillRect(at, at, src.w + 2 * n.i, src.h + 2 * n.i);
      ctx.drawImage(src.canvas, at + n.i, at + n.i);
      return { files: [await save(canvas, files[0].name, '-border', s.fmt)], rows: [size(canvas)] };
    },
    about: {
      seo: 'Add a Border to an Image: Frame, Shadow',
      intro: 'Add a border to an image in any width and colour, with an inner line, a wide bottom as on an instant photo, and a soft shadow around it.',
      notes: ['The picture keeps its size. The border is added outside it.', 'For an instant photo take a border of 40 px and 120 px more at the bottom.', 'The shadow needs PNG or WebP to be see-through.'],
      faq: [['How do I make my picture square instead?', 'Use the tool that fits an image to a given shape.'], ['How wide should a border be?', '3 to 5 per cent of the width looks calm. For 1,000 px that is 30 to 50 px.'], PRIVATE],
    },
  },
  'fit-image-to-size': {
    files: one,
    fields: [select('p', 'Shape', [['1080x1080', 'Square, 1080 × 1080'], ['1080x1350', 'Portrait post, 1080 × 1350'], ['1080x1920', 'Story, 1080 × 1920'], ['1920x1080', 'Video, 1920 × 1080'], ['1200x630', 'Link preview, 1200 × 630'], ['1584x396', 'Wide banner, 1584 × 396'], ['own', 'My own size']]), num('w', 'Width (px)', 1000, { min: 1, max: 8192, int: true, when: (r) => r.p === 'own' }), num('h', 'Height (px)', 1000, { min: 1, max: 8192, int: true, when: (r) => r.p === 'own' }), select('m', 'Empty space', [['b', 'Blurred picture'], ['c', 'Colour'], ['x', 'None: cut the picture']]), color('c', 'Colour', '#ffffff', { when: (r) => r.m === 'c' }), format],
    run: async ({ files, n, s }) => {
      const [w, h] = s.p === 'own' ? [n.w, n.h] : s.p.split('x').map(Number);
      if (capSize(w, h).capped) throw new Error('That is more than a browser can draw. Use fewer than 16.7 million pixels in all.');
      const src = await draw(files[0]);
      const { canvas, ctx } = newCanvas(w, h);
      const put = (c: CanvasRenderingContext2D, img: HTMLCanvasElement, W: number, H: number, k: number) => c.drawImage(img, (W - src.w * k) / 2, (H - src.h * k) / 2, src.w * k, src.h * k);
      const [fill, fit] = [Math.max(w / src.w, h / src.h), Math.min(w / src.w, h / src.h)];
      if (s.m === 'c') { ctx.fillStyle = s.c; ctx.fillRect(0, 0, w, h); }
      if (s.m === 'b') {
        // Blurring a small copy looks the same and takes a fraction of the time.
        const z = Math.min(1, 240 / Math.max(w, h));
        const small = newCanvas(Math.max(1, Math.round(w * z)), Math.max(1, Math.round(h * z)));
        put(small.ctx, src.canvas, small.canvas.width, small.canvas.height, fill * z);
        ctx.drawImage(paint(adjust(blur(pixelsOf(small.ctx), 7), { brightness: 85, contrast: 100, saturation: 110, hue: 0, sepia: 0, warmth: 0 })), 0, 0, w, h);
      }
      put(ctx, src.canvas, w, h, s.m === 'x' ? fill : fit);
      return { files: [await save(canvas, files[0].name, `-${w}x${h}`, s.fmt)], rows: [size(canvas), ...(s.m === 'x' ? [['Cut away', percent((1 - (w * h) / (src.w * src.h * fill * fill)) * 100, 1)] as [string, ReturnType<typeof percent>]] : [])] };
    },
    about: {
      seo: 'Fit Image to Size: Square, Story, Banner',
      intro: 'Fit an image to a square, portrait, story or banner size without cutting it: fill the empty space with a blurred copy or a colour, or crop to fill.',
      notes: ['The picture is made as large as the shape allows and placed in the middle.', 'The blurred background is the same picture, enlarged and a little darker.', 'Small pictures are enlarged and then look soft.'],
      faq: [['Which size do posts need?', '1080 px wide is usual: 1080 high for a square, 1350 for portrait and 1920 for stories.'], ['How do I choose what is cut off?', 'The image resizer has a crop frame that you can move.'], PRIVATE],
    },
  },
  'image-splitter': {
    files: one,
    fields: [num('c', 'Columns', 3, { min: 1, max: 50, int: true }), num('r', 'Rows', 3, { min: 1, max: 50, int: true }), check('q', 'Make every part square', false), format],
    run: async ({ files, n, s, b }) => {
      const src = await draw(files[0]);
      let [w, h] = [src.w / n.c, src.h / n.r];
      if (b.q) w = h = Math.min(w, h);
      if (w < 1 || h < 1) throw new Error('The image has fewer pixels than parts. Use fewer columns or rows.');
      const [x0, y0] = [(src.w - w * n.c) / 2, (src.h - h * n.r) / 2];
      const out = [];
      for (let y = 0; y < n.r; y++) for (let x = 0; x < n.c; x++) {
        const [l, t, r, d] = [x0 + x * w, y0 + y * h, x0 + (x + 1) * w, y0 + (y + 1) * h].map(Math.round);
        const { canvas, ctx } = newCanvas(Math.max(1, r - l), Math.max(1, d - t));
        ctx.drawImage(src.canvas, -l, -t);
        out.push(await save(canvas, files[0].name, `-${y + 1}-${x + 1}`, s.fmt));
      }
      return { files: out, rows: [['Parts', out.length], ['Each about', `${Math.round(w)} × ${Math.round(h)} px`]] };
    },
    about: {
      seo: 'Image Splitter: Cut a Picture into a Grid',
      intro: 'Split an image into a grid of equal parts, for a profile grid of nine posts, for posters over several pages or for puzzles, and get them all as a ZIP.',
      notes: ['Files are named by row and column: photo-1-3.png is the first row, third part.', '“Make every part square” cuts a little off the sides so that the parts fit a square feed.', 'Together the parts give the picture again without gaps.'],
      example: '640 × 420 px in 3 × 3\n9 parts of about 213 × 140 px',
      faq: [['In which order do I post nine parts?', 'The last one first: bottom right, then to the left and upwards.'], ['Can I print a poster this way?', 'Yes. Split it into 2 × 2 or 3 × 3 and print each part on one sheet.'], PRIVATE],
    },
  },
  'image-collage-maker': {
    files: many(2, 4),
    fields: [select('m', 'Layout', [['g', 'Grid'], ['r', 'Side by side'], ['c', 'One below the other']]), num('k', 'Columns', 2, { min: 1, max: 20, int: true, when: (r) => r.m === 'g' || !r.m }), num('w', 'Width of the result (px)', 1600, { min: 50, max: 8192, int: true }), num('g', 'Gap (px)', 12, { min: 0, max: 500 }), color('c', 'Background', '#ffffff'), format],
    run: async ({ files, n, s }) => {
      const src = await Promise.all(files.slice(0, 100).map((f) => draw(f, 4096)));
      const place: [number, number, number, number][] = [];
      let H: number;
      const g = n.g;
      if (s.m === 'r') {
        // One height for all, so that the widths add up.
        const h = (n.w - g * (src.length + 1)) / src.reduce((a, i) => a + i.w / i.h, 0);
        let x = g;
        for (const i of src) { place.push([x, g, (h * i.w) / i.h, h]); x += (h * i.w) / i.h + g; }
        H = h + 2 * g;
      } else if (s.m === 'c') {
        const w = n.w - 2 * g;
        let y = g;
        for (const i of src) { place.push([g, y, w, (w * i.h) / i.w]); y += (w * i.h) / i.w + g; }
        H = y;
      } else {
        const w = (n.w - g * (n.k + 1)) / n.k;
        const h = w * (src.reduce((a, i) => a + i.h / i.w, 0) / src.length);
        src.forEach((_, i) => place.push([g + (i % n.k) * (w + g), g + Math.floor(i / n.k) * (h + g), w, h]));
        H = g + Math.ceil(src.length / n.k) * (h + g);
      }
      if (place.some((p) => p[2] < 1 || p[3] < 1)) throw new Error('The gaps leave no room for the images. Make them smaller or the result wider.');
      if (capSize(n.w, Math.round(H)).capped) throw new Error('The collage is too large for the browser. Make it narrower.');
      const { canvas, ctx } = newCanvas(n.w, Math.max(1, Math.round(H)));
      ctx.fillStyle = s.c;
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      src.forEach((i, j) => {
        const [x, y, w, h] = place[j];
        const k = Math.max(w / i.w, h / i.h);
        ctx.drawImage(i.canvas, (i.w - w / k) / 2, (i.h - h / k) / 2, w / k, h / k, x, y, w, h);
      });
      return { files: [await save(canvas, 'collage.png', '', s.fmt)], rows: [size(canvas), ['Images', src.length]], note: files.length > 100 ? 'Only the first 100 images are used.' : undefined };
    },
    about: {
      seo: 'Image Collage Maker: Join Pictures Together',
      intro: 'Join images side by side, one below the other or in a grid, with a gap and background colour, and save the collage as one picture in your browser.',
      notes: ['Side by side, all pictures get the same height. One below the other, they get the same width.', 'In a grid all fields are the same size, so pictures may lose a little at the edge.', 'Change the order with the arrows in the list.'],
      faq: [['How do I make a before and after picture?', 'Choose “Side by side” with two images and a small gap.'], ['Can I join long screenshots?', 'Yes. Choose “One below the other” and set the gap to 0.'], PRIVATE],
    },
  },
  'sprite-sheet-generator': {
    files: many(1, 5),
    fields: [num('k', 'Columns', 4, { min: 1, max: 100, int: true }), num('g', 'Gap (px)', 2, { min: 0, max: 200, int: true }), num('z', 'Largest icon side (px)', 128, { min: 1, max: 2048, int: true }), text('p', 'Class prefix', 'icon')],
    run: async ({ files, n, s }) => {
      if (!/^[a-z_][\w-]*$/i.test(s.p)) throw new Error('The prefix may hold letters, digits, - and _, and must start with a letter.');
      const src = await Promise.all(files.slice(0, 1000).map((f) => draw(f, n.z)));
      const [cw, ch] = [Math.max(...src.map((i) => i.w)), Math.max(...src.map((i) => i.h))];
      const cols = Math.min(n.k, src.length);
      const [W, H] = [cols * (cw + n.g) - n.g, Math.ceil(src.length / cols) * (ch + n.g) - n.g];
      if (capSize(W, H).capped) throw new Error('The sheet is too large for the browser. Use smaller icons or fewer of them.');
      const { canvas, ctx } = newCanvas(W, H);
      const seen = new Map<string, number>();
      const css = src.map((i, j) => {
        const [x, y] = [(j % cols) * (cw + n.g), Math.floor(j / cols) * (ch + n.g)];
        ctx.drawImage(i.canvas, x, y);
        const base = files[j].name.replace(/\.[^.]+$/, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'image';
        const c = (seen.get(base) ?? 0) + 1;
        seen.set(base, c);
        return `.${s.p}-${base}${c > 1 ? `-${c}` : ''} { width: ${i.w}px; height: ${i.h}px; background-position: ${x ? `-${x}px` : '0'} ${y ? `-${y}px` : '0'}; }`;
      });
      return { files: [await save(canvas, 'sprites.png', '')], rows: [size(canvas), ['Images', src.length]], text: `[class^="${s.p}-"], [class*=" ${s.p}-"] { display: inline-block; background: url("sprites.png") no-repeat; }\n${css.join('\n')}\n`, textLabel: 'CSS', file: 'sprites.css' };
    },
    about: {
      seo: 'Sprite Sheet Generator with CSS Classes',
      intro: 'A sprite sheet generator that packs icons or animation frames into one PNG with a gap between them and writes the CSS class for each picture.',
      notes: ['All cells are as large as the largest picture, which suits games and animations.', 'A gap of 1 to 2 px stops neighbours from showing at the edges when the sheet is scaled.', 'Class names come from the file names.'],
      faq: [['Do sprites still help websites?', 'With HTTP/2 less than before. For icons an SVG is mostly better. For games they remain usual.'], ['Can I use it in a game engine?', 'Yes. Use the cell size shown, plus the gap, when you cut the sheet.'], PRIVATE],
    },
  },
  'image-watermark': {
    files: { ...many(1, 1), label: 'Images' },
    fields: [text('t', 'Text', '© My name'), select('m', 'Place', [...PLACES, ['tile', 'Repeated all over']]), num('z', 'Size (% of the width)', 5, { min: 0.5, max: 50 }), num('o', 'Strength (%)', 60, { min: 1, max: 100 }), color('c', 'Colour', '#ffffff'), num('a', 'Angle (degrees)', 0, { min: -90, max: 90 }), select('f', 'Font', FONTS, FONTS[1][0]), format],
    run: async ({ files, n, s }) => {
      const out = [];
      for (const f of files.slice(0, 100)) {
        const { canvas, ctx, w, h } = await draw(f);
        const px = Math.max(4, (w * n.z) / 100);
        ctx.font = `600 ${px}px ${s.f}`;
        ctx.globalAlpha = n.o / 100;
        ctx.fillStyle = s.c;
        ctx.strokeStyle = 'rgb(0 0 0 / 0.35)';
        ctx.lineWidth = px / 20;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        const tw = ctx.measureText(s.t).width;
        const at = (x: number, y: number) => { ctx.save(); ctx.translate(x, y); ctx.rotate((n.a * Math.PI) / 180); ctx.strokeText(s.t, 0, 0); ctx.fillText(s.t, 0, 0); ctx.restore(); };
        const m = px * 0.8;
        if (s.m === 'tile') { const [dx, dy] = [tw + px * 2, px * 4]; let row = 0; for (let y = 0; y < h + dy; y += dy, row++) for (let x = row % 2 ? -dx / 2 : 0; x < w + dx; x += dx) at(x, y); }
        else at(/l$/.test(s.m) ? m + tw / 2 : /r$/.test(s.m) ? w - m - tw / 2 : w / 2, s.m.startsWith('t') ? m + px / 2 : s.m.startsWith('b') ? h - m - px / 2 : h / 2);
        out.push(await save(canvas, f.name, '-watermarked', s.fmt));
      }
      return { files: out, note: files.length > 100 ? 'Only the first 100 images are used.' : undefined };
    },
    about: {
      seo: 'Watermark Images: Add Text to Many Photos',
      intro: 'Add a text watermark to one or many images at once, in a corner or repeated all over, with size, strength, colour and angle, without uploading them.',
      notes: ['The size follows the width, so photos of different sizes look alike.', 'Repeated all over, a watermark is much harder to cut off or retouch.', 'A thin dark outline keeps light text readable on bright photos.'],
      faq: [['How many photos at once?', 'Up to 100. They come back as a ZIP.'], ['Does a watermark protect my photo?', 'It shows who made it and puts off casual copying. It cannot stop a determined person.'], ['Are my photos uploaded?', 'No. They stay in this tab.']],
    },
  },
  'meme-generator': {
    files: one,
    fields: [area('t', 'Text at the top', 'When you find a tool', { optional: true, rows: 2 }), area('b', 'Text at the bottom', 'that does not upload your files', { optional: true, rows: 2 }), num('z', 'Size (% of the width)', 9, { min: 1, max: 40 }), color('c', 'Colour', '#ffffff'), color('o', 'Outline', '#000000'), select('f', 'Font', FONTS), check('u', 'Capital letters', true), format],
    run: async ({ files, n, s, b }) => {
      const { canvas, ctx, w, h } = await draw(files[0]);
      const px = (w * n.z) / 100;
      ctx.font = `${/Impact/.test(s.f) ? 400 : 700} ${px}px ${s.f}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'alphabetic';
      ctx.lineJoin = 'round';
      ctx.lineWidth = px / 7;
      ctx.strokeStyle = s.o;
      ctx.fillStyle = s.c;
      const put = (t: string, y: (lines: number) => number) => {
        if (!t.trim()) return;
        const l = wrap(ctx, b.u ? t.toUpperCase() : t, w * 0.94);
        l.forEach((x, i) => { const Y = y(l.length) + i * px * 1.1; ctx.strokeText(x, w / 2, Y); ctx.fillText(x, w / 2, Y); });
      };
      put(s.t, () => px * 1.05);
      put(s.b, (k) => h - px * 0.3 - (k - 1) * px * 1.1);
      return { files: [await save(canvas, files[0].name, '-meme', s.fmt)], rows: [size(canvas)], note: s.t.trim() || s.b.trim() ? undefined : 'Type a text for the top or the bottom.' };
    },
    about: {
      seo: 'Meme Generator: Add Text to Your Own Image',
      intro: 'A meme generator for your own pictures: text at the top and bottom in the classic outlined font, wrapped to fit, without an account or a watermark.',
      notes: ['Long lines wrap by themselves, and a line break starts a new line.', 'Impact is on most computers. Phones without it use a similar bold font.', 'Nothing is added to your picture except your text.'],
      faq: [['Does it add a logo?', 'No.'], ['Can I use emoji?', 'Yes. They look as on your device.'], PRIVATE],
    },
  },
  'image-to-ascii-art': {
    files: one,
    fields: [num('w', 'Width (characters)', 90, { min: 5, max: 400, int: true }), select('r', 'Characters', [['@%#*+=-:. ', 'Classic'], ['█▓▒░ ', 'Blocks'], ['#. ', 'Three only'], ['$@B%8&WM#*oahkbdpqwmZO0QLCJUYXzcvunxrjft/|()1{}[]?-_+~<>i!lI;:,"^`\'. ', 'Seventy'], ['braille', 'Braille dots']]), check('i', 'For light text on dark', false), num('c', 'Contrast (%)', 120, { min: 0, max: 500 })],
    run: async ({ files, n, s, b }) => {
      const bmp = await decodeImage(files[0]);
      const dots = s.r === 'braille';
      const [cw, ch] = dots ? [2, 4] : [1, 1];
      const rows = Math.max(1, Math.round((bmp.height / bmp.width) * n.w * 0.5));
      if (rows > 2000) throw new Error('The image is too tall for this width. Use fewer characters.');
      const { ctx } = newCanvas(n.w * cw, rows * ch);
      ctx.fillStyle = b.i ? '#000' : '#fff';
      ctx.fillRect(0, 0, n.w * cw, rows * ch);
      ctx.drawImage(bmp, 0, 0, n.w * cw, rows * ch);
      bmp.close();
      const p = adjust(pixelsOf(ctx), { brightness: 100, contrast: n.c, saturation: 100, hue: 0, sepia: 0, warmth: 0 });
      const lines: string[] = [];
      if (dots) {
        const d = dither(p, [[0, 0, 0], [255, 255, 255]], 'floyd');
        for (let y = 0; y < rows; y++) { let l = ''; for (let x = 0; x < n.w; x++) { let v = 0; [[0, 0], [0, 1], [0, 2], [1, 0], [1, 1], [1, 2], [0, 3], [1, 3]].forEach(([dx, dy], k) => { if ((d.data[((y * 4 + dy) * n.w * 2 + x * 2 + dx) * 4] > 127) === Boolean(b.i)) v |= 1 << k; }); l += String.fromCharCode(0x2800 + v); } lines.push(l); }
      } else {
        const set = b.i ? [...s.r].reverse() : [...s.r];
        for (let y = 0; y < rows; y++) { let l = ''; for (let x = 0; x < n.w; x++) { const i = (y * n.w + x) * 4; l += set[Math.min(set.length - 1, Math.floor((luma(p.data[i], p.data[i + 1], p.data[i + 2]) / 256) * set.length))]; } lines.push(l.trimEnd()); }
      }
      return { text: lines.join('\n'), textLabel: 'ASCII art', file: 'ascii-art.txt', rows: [['Size', `${n.w} × ${rows} characters`]] };
    },
    about: {
      seo: 'Image to ASCII Art Converter with Braille',
      intro: 'Turn a photo into ASCII art made of letters, block characters or fine Braille dots, with width and contrast you can set, ready to copy as text.',
      notes: ['Characters are about twice as high as wide, which is taken into account.', 'Show the result in a font with equal widths, such as Courier or a code block.', 'Braille has 2 × 4 dots per character and shows the most detail.'],
      faq: [['It looks inverted. Why?', 'On a dark background tick “For light text on dark”.'], ['Which pictures work best?', 'A clear subject with strong contrast, such as a face in front of a plain wall.'], PRIVATE],
    },
  },
  'image-dpi-changer': {
    files: { ...many(1, 1), accept: '.png,.jpg,.jpeg,image/png,image/jpeg', label: 'PNG or JPEG images' },
    fields: [pos('d', 'New resolution (DPI)', 300, { max: 65535 })],
    run: async ({ files, n }) => {
      const rows: NonNullable<Out['table']>['rows'] = [];
      const out = await Promise.all(files.map(async (f) => {
        const b = new Uint8Array(await f.arrayBuffer());
        const was = readDpi(b);
        const bmp = await decodeImage(f);
        rows.push([f.name, was ? Number(fix(was, 1)) : 'none', `${bmp.width} × ${bmp.height}`, `${fix((bmp.width / n.d) * 2.54, 1)} × ${fix((bmp.height / n.d) * 2.54, 1)} cm`]);
        bmp.close();
        return { name: f.name, blob: new Blob([setDpi(b, n.d)], { type: f.type }) };
      }));
      return { files: out, table: { caption: 'Print size', head: ['File', 'DPI before', 'Pixels', `At ${fix(n.d, 1)} DPI`], rows } };
    },
    about: {
      seo: 'Change Image DPI to 300 without Quality Loss',
      intro: 'Change the DPI stored in a PNG or JPEG to 300 or any other value, without recompressing the picture, and see how large it then prints.',
      notes: ['DPI is only a note in the file on how large to print. Pixels and quality stay the same.', 'Many shops and journals ask for 300 DPI and check this note.', 'JPEG stores whole numbers, and PNG stores dots per metre, so 300 reads as 299.999.'],
      example: '3,000 × 2,000 px at 300 DPI\n25.4 × 16.9 cm',
      faq: [['Does 300 DPI make my photo sharper?', 'No. Only more pixels would. For 10 × 15 cm in good quality you need about 1,200 × 1,800.'], ['Why does the file size hardly change?', 'Only a few bytes in its head are written anew.'], PRIVATE],
    },
  },
  'image-to-bmp-converter': {
    files: many(1, 1),
    fields: [color('c', 'Behind see-through parts', '#ffffff')],
    run: async ({ files, s }) => ({ files: await Promise.all(files.map(async (f) => ({ name: `${f.name.replace(/\.[^.]+$/, '')}.bmp`, blob: new Blob([toBmp(pixelsOf((await draw(f)).ctx), rgb(s.c))], { type: 'image/bmp' }) }))) }),
    about: {
      seo: 'PNG and JPG to BMP Converter Online',
      intro: 'Convert PNG, JPEG, WebP or SVG images to uncompressed 24-bit BMP files for old software, displays and engravers, several at once, in your browser.',
      notes: ['BMP stores every pixel in full: 3 bytes each, so 1,000 × 1,000 px take 3 MB.', 'It has no transparency here. See-through parts get the colour you choose.', 'To turn BMP into PNG or JPEG, use the image converter.'],
      faq: [['Which BMP is written?', 'Windows format, 24 bit, without compression, stored from the bottom up. Nearly every program reads it.'], ['Why is the file so large?', 'That is the point of the format: simple, not small.'], PRIVATE],
    },
  },
  'gif-maker': {
    files: many(2, 4),
    fields: [num('d', 'Each picture shows for (ms)', 400, { min: 20, max: 60000, int: true }), num('w', 'Width (px)', 480, { min: 10, max: 1200, int: true }), num('c', 'Colours', 128, { min: 2, max: 256, int: true }), check('l', 'Repeat for ever', true), check('b', 'Play forwards, then backwards', false), check('t', 'Smooth with dots (dithering)', true)],
    run: async ({ files, n, b }) => {
      const use = files.slice(0, 200);
      const first = await decodeImage(use[0]);
      const h = Math.max(1, Math.round((n.w * first.height) / first.width));
      if (h * n.w * use.length > 80_000_000) throw new Error('These are too many pixels in all. Make the GIF narrower or use fewer pictures.');
      const frames = [];
      for (const f of use) {
        const bmp = f === use[0] ? first : await decodeImage(f);
        const { ctx } = newCanvas(n.w, h);
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, n.w, h);
        const k = Math.max(n.w / bmp.width, h / bmp.height);
        ctx.drawImage(bmp, (n.w - bmp.width * k) / 2, (h - bmp.height * k) / 2, bmp.width * k, bmp.height * k);
        bmp.close();
        const p = pixelsOf(ctx);
        const palette = quantise(p.data, n.c).map((c): Rgb => [c.r, c.g, c.b]);
        frames.push({ px: b.t ? dither(p, palette, 'floyd') : p, palette, delay: n.d });
        // Lets the page breathe between frames.
        await new Promise((r) => setTimeout(r));
      }
      const all = b.b ? [...frames, ...frames.slice(1, -1).reverse()] : frames;
      return { files: [{ name: 'animation.gif', blob: new Blob([toGif(all, b.l ? 0 : -1)], { type: 'image/gif' }) }], rows: [['Pictures', all.length], ['Length', unit((all.length * n.d) / 1000, 's', 2)], ['Size', `${n.w} × ${h} px`]] };
    },
    about: {
      seo: 'GIF Maker: Turn Images into an Animated GIF',
      intro: 'A GIF maker that turns photos or drawings into an animated GIF in your browser, with timing, size, colours and looping, and without a watermark.',
      notes: ['A GIF can show 256 colours per picture. Dots hide the steps between them.', 'Fewer colours and a smaller width make the file much smaller.', 'All pictures are cut to the shape of the first one.'],
      faq: [['How do I change the order?', 'With the arrows in the list of files.'], ['What is a good speed?', '100 ms for smooth motion, and 1,000 to 3,000 ms for a slide show.'], PRIVATE],
    },
  },
  'gif-speed-changer': {
    files: { accept: '.gif,image/gif', label: 'GIF', sample: async () => { const f = await many(1, 4).sample(); const s = await specs['gif-maker'].run({ files: f, n: { d: 400, w: 240, c: 64 }, s: {}, b: { l: true } }); return [new File([s.files![0].blob], 'sample.gif', { type: 'image/gif' })]; } },
    fields: [select('m', 'Set', [['x', 'Speed'], ['ms', 'Time per picture']]), pos('x', 'Speed (2 is twice as fast)', 2, { max: 100, when: (r) => r.m !== 'ms' }), num('t', 'Time per picture (ms)', 100, { min: 20, max: 60000, when: (r) => r.m === 'ms' }), select('l', 'Repeat', [['k', 'As it is'], ['0', 'For ever'], ['1', 'Twice'], ['4', 'Five times']])],
    run: async ({ files, n, s }) => {
      const b = new Uint8Array(await files[0].arrayBuffer());
      const g = gifTimes(b);
      if (g.delays.length < 2) throw new Error('This GIF does not move, so there is no speed to change.');
      let total = 0;
      let capped = false;
      const was = g.delays.reduce((a, d) => a + (d.ms || 100), 0);
      for (const d of g.delays) {
        const want = s.m === 'ms' ? n.t : (d.ms || 100) / n.x;
        const cs = Math.min(65535, Math.max(2, Math.round(want / 10)));
        if (want < 15) capped = true;
        b[d.at] = cs & 255;
        b[d.at + 1] = cs >> 8;
        total += cs * 10;
      }
      if (s.l !== 'k' && g.loop > 0) { b[g.loop] = Number(s.l); b[g.loop + 1] = 0; }
      return { files: [{ name: outputName(files[0].name, 'image/png', '-speed').replace(/png$/, 'gif'), blob: new Blob([b], { type: 'image/gif' }) }], rows: [['Pictures', g.delays.length], ['Length before', unit(was / 1000, 's', 2)], ['Length now', unit(total / 1000, 's', 2)], ['Size', `${g.width} × ${g.height} px`]], note: capped ? 'Browsers show at most 50 pictures a second, so the time per picture stays at 20 ms.' : s.l !== 'k' && g.loop < 0 ? 'This GIF plays once and has no place to store a repeat. Make it anew with the GIF maker.' : undefined };
    },
    about: {
      seo: 'GIF Speed Changer: Faster or Slower GIFs',
      intro: 'Make an animated GIF faster or slower, or set the time per picture, without re-encoding it, so quality and size stay exactly as they were.',
      notes: ['Only the times in the file are changed, not the pictures.', 'Most browsers slow down anything below 20 ms per picture, so that is the limit.', 'You can also change how often it repeats.'],
      faq: [['Why does it not get faster any more?', 'At 20 ms per picture browsers reach their limit. Beyond that, leave out every second picture.'], ['Does the quality suffer?', 'No, not a single pixel changes.'], ['Is my GIF uploaded?', 'No. It is changed in this tab.']],
    },
  },
  'image-difference-checker': {
    files: { ...many(2, 2), label: 'Two images', sample: async () => { const a = await sampleImage(0, 'before.png'); const { canvas, ctx } = await draw(a); ctx.fillStyle = '#ffffff'; ctx.fillRect(300, 60, 40, 30); return [a, new File([await canvasBlob(canvas, 'image/png')], 'after.png', { type: 'image/png' })]; } },
    fields: [num('t', 'Ignore differences below (%)', 2, { min: 0, max: 100 })],
    run: async ({ files, n }) => {
      const [a, b] = await Promise.all(files.slice(0, 2).map((f) => draw(f)));
      if (a.w !== b.w || a.h !== b.h) throw new Error(`The images have different sizes: ${a.w} × ${a.h} and ${b.w} × ${b.h}. Bring them to one size first.`);
      const d = difference(pixelsOf(a.ctx), pixelsOf(b.ctx), n.t);
      return { files: [await save(paint(d.px), files[0].name, '-difference')], rows: [['Different', percent(d.share * 100, 3)], ['Where', d.box ? `${d.box.w} × ${d.box.h} px at ${d.box.x}, ${d.box.y}` : 'Nowhere']], note: d.share ? undefined : 'The two images look the same.', tone: d.share ? undefined : 'success' };
    },
    about: {
      seo: 'Image Difference Checker: Compare Two Images',
      intro: 'Compare two images pixel by pixel: every difference is marked in red, with the share of changed pixels and where they are, for screenshots and scans.',
      notes: ['Both images must have the same size in pixels.', 'A small threshold hides noise from JPEG and from font smoothing.', 'The first image shows through in pale grey, so you can find your way.'],
      faq: [['Can it find changes between two photos?', 'Only if the camera did not move. One pixel of shift marks nearly everything.'], ['Why do equal pictures differ slightly?', 'One of them was saved as JPEG. Raise the threshold to 5 or 10 per cent.'], PRIVATE],
    },
  },
  'normal-map-generator': effect('-normal', [pos('k', 'Strength', 2, { max: 50 }), check('i', 'Dark is high', false), select('y', 'Green channel', [['gl', 'Up (OpenGL, Blender, Unity)'], ['dx', 'Down (DirectX, Unreal)']]), num('b', 'Smooth first (px)', 0.7, { min: 0, max: 50 })], (p, { n, s, b }) => normalMap(blur(b.i ? mapPixels(p, (r, g, z) => [255 - r, 255 - g, 255 - z]) : p, n.b), n.k, s.y === 'dx'), {
    seo: 'Normal Map Generator from a Photo or Height Map',
    intro: 'A normal map generator that turns a height map or a photo of a surface into a tangent-space normal map for OpenGL or DirectX, in your browser.',
    notes: ['Brightness counts as height, and the slope comes from the Sobel operator.', 'Flat areas become the typical light blue, #8080ff.', 'Photos hold light and shade too, so a real height map gives a better result.'],
    faq: [['Bumps look like dents. What is wrong?', 'The green channel points the wrong way for your engine, or dark should be high.'], ['How should I import it?', 'As linear data without colour correction, marked as a normal map.'], PRIVATE],
  }),
  'hide-text-in-image': {
    files: one,
    fields: [area('t', 'Text to hide', 'Meet me at the old bridge at noon.')],
    run: async ({ files, s }) => {
      const p = pixelsOf((await draw(files[0])).ctx);
      const bytes = new TextEncoder().encode(s.t);
      return { files: [await save(paint(hideBytes(p, bytes)), files[0].name, '-hidden')], rows: [['Hidden', unit(bytes.length, 'bytes')], ['Room in this image', unit(hideCapacity(p), 'bytes')]], note: 'Send the PNG as a file. Chat apps and social networks shrink pictures, and the text is then gone.' };
    },
    about: {
      seo: 'Hide Text in an Image: Steganography Tool',
      intro: 'Hide a text in an image without any visible change: each bit goes into the lowest bit of a colour, and the finder on this site reads it out again.',
      notes: ['Each colour changes by at most 1 of 255, which nobody can see.', 'One pixel holds three bits, so a photo of 1,000 × 1,000 px has room for 375 KB.', 'The text is hidden but not encrypted. Anyone with this kind of tool can read it. Encrypt it first if it is secret.'],
      faq: [['Why only PNG?', 'JPEG and WebP change colours slightly when saving, which destroys the text.'], ['How do I read it?', 'Open the picture in the tool that finds hidden text.'], PRIVATE],
    },
  },
  'find-hidden-text-in-image': {
    files: { ...one, sample: async () => { const r = await specs['hide-text-in-image'].run({ files: await one.sample(), n: {}, b: {}, s: { t: 'Meet me at the old bridge at noon.' } }); return [new File([r.files![0].blob], 'sample-hidden.png', { type: 'image/png' })]; } },
    fields: [],
    run: async ({ files }) => {
      const p = pixelsOf((await draw(files[0])).ctx);
      const got = findBytes(p);
      const plane = mapPixels(p, (r, g, b) => [(r & 1) * 255, (g & 1) * 255, (b & 1) * 255]);
      return { ...(got ? { text: new TextDecoder().decode(got), textLabel: 'Hidden text' } : {}), files: [await save(paint(plane), files[0].name, '-lowest-bits')], note: got ? undefined : 'No text from this site’s tool was found. The picture shows the lowest bits: even areas or patterns in the noise can point to other hidden data.' };
    },
    about: {
      seo: 'Find Hidden Text in an Image (Steganography)',
      intro: 'Read a text hidden in a PNG by the hiding tool on this site, and look at the lowest bits of any image, where hidden data shows up as odd patterns.',
      notes: ['It reads the lowest bit of red, green and blue, pixel by pixel.', 'In a normal photo the lowest bits look like noise. A block with a sharp edge is suspicious.', 'The picture must be the original file, not a screenshot or a copy from a chat.'],
      faq: [['Can it find text from other tools?', 'Not read it, since each tool has its own order, but the bit picture often shows that something is there.'], ['Nothing is found in my picture. Why?', 'It was probably saved again as JPEG or made smaller.'], PRIVATE],
    },
  },
  'passport-photo-maker': {
    files: one,
    fields: [select('p', 'Photo size', [['35x45', '35 × 45 mm (EU, UK, India and many others)'], ['51x51', '2 × 2 inches (USA, India visa)'], ['50x70', '50 × 70 mm (Canada)'], ['33x48', '33 × 48 mm (China)'], ['30x40', '30 × 40 mm']]), select('q', 'Paper', [['152x102', '10 × 15 cm (4 × 6 in)'], ['178x127', '13 × 18 cm (5 × 7 in)'], ['297x210', 'A4'], ['one', 'Only one photo']]), num('z', 'Zoom (%)', 100, { min: 100, max: 500 }), num('x', 'Move right (%)', 0, { min: -100, max: 100 }), num('y', 'Move down (%)', 0, { min: -100, max: 100 }), check('g', 'Lines for cutting', true)],
    run: async ({ files, n, s, b }) => {
      const dpi = 300;
      const mm = (v: number) => Math.round((v / 25.4) * dpi);
      const [pw, ph] = s.p.split('x').map((v) => mm(Number(v)));
      const src = await draw(files[0]);
      const k = Math.max(pw / src.w, ph / src.h) * (n.z / 100);
      const single = newCanvas(pw, ph);
      const [ox, oy] = [(src.w * k - pw) / 2, (src.h * k - ph) / 2];
      single.ctx.drawImage(src.canvas, -ox + (ox * n.x) / 100, -oy + (oy * n.y) / 100, src.w * k, src.h * k);
      let sheet = single.canvas;
      let count = 1;
      if (s.q !== 'one') {
        const [W, H] = s.q.split('x').map((v) => mm(Number(v)));
        const gap = mm(2);
        const fit = (w: number, h: number) => { const [c, r] = [Math.floor((w - gap) / (pw + gap)), Math.floor((h - gap) / (ph + gap))]; return { w, h, c, r }; };
        const best = [fit(W, H), fit(H, W)].sort((a, z) => z.c * z.r - a.c * a.r)[0];
        count = best.c * best.r;
        const o = newCanvas(best.w, best.h);
        o.ctx.fillStyle = '#ffffff';
        o.ctx.fillRect(0, 0, best.w, best.h);
        const [x0, y0] = [(best.w - best.c * (pw + gap) + gap) / 2, (best.h - best.r * (ph + gap) + gap) / 2].map(Math.round);
        for (let r = 0; r < best.r; r++) for (let c = 0; c < best.c; c++) {
          const [x, y] = [x0 + c * (pw + gap), y0 + r * (ph + gap)];
          o.ctx.drawImage(single.canvas, x, y);
          if (b.g) { o.ctx.strokeStyle = '#bbbbbb'; o.ctx.strokeRect(x - 0.5, y - 0.5, pw + 1, ph + 1); }
        }
        sheet = o.canvas;
      }
      const f = await save(sheet, files[0].name, '-passport', 'image/jpeg');
      return { files: [{ name: f.name, blob: new Blob([setDpi(new Uint8Array(await f.blob.arrayBuffer()), dpi)], { type: 'image/jpeg' }) }], rows: [['Photos', count], ['Each', `${pw} × ${ph} px at 300 DPI`]], note: Math.max(pw / src.w, ph / src.h) * (n.z / 100) > 1.2 ? 'The photo has too few pixels for this size and will look soft. Use a larger one.' : 'Print it at 100 per cent, without “fit to page”. The rules for head size, background and expression differ by country, so check them first.' };
    },
    about: {
      seo: 'Passport Photo Maker: Print Sheet at 300 DPI',
      intro: 'A passport photo maker that cuts your picture to 35 × 45 mm, 2 × 2 inches and other sizes and fills a 10 × 15 cm or A4 sheet to print at 300 DPI.',
      notes: ['Zoom and move the picture until the head has the size your office asks for.', 'Print it as a normal photo in a shop or at home at 100 per cent, and cut along the lines.', 'Background and light must be right in the photo itself. This tool does not change them.'],
      example: '35 × 45 mm on 10 × 15 cm\n8 photos',
      faq: [['How large must the face be?', 'In the EU 32 to 36 mm from chin to crown on a photo of 45 mm. In the USA 25 to 35 mm.'], ['Will the office accept it?', 'If size, light, background and expression follow the rules. Some countries accept only photos taken on the spot.'], PRIVATE],
    },
  },
};

export default specs;
