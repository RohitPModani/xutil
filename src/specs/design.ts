import { check, color, escapeXml, fix, num, percent, pos, randomInt, select, showNumber, text, unit, type Cell, type FieldDef, type Specs } from './engine';
import { BLIND } from '../utils/pixels';
import { hexToRgb, parseColor, rgbToCmyk, rgbToHex, rgbToHslExact, rgbToHsv, rgbToOklch } from '../utils/color';

type Rgb = [number, number, number];
const rgb = (hex: string): Rgb => { const { r, g, b } = hexToRgb(hex); return [r, g, b]; };
const hexOf = (c: Rgb) => rgbToHex(...c);
const lin = (v: number) => (v / 255 <= 0.04045 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4);
const gam = (v: number) => 255 * (v <= 0.0031308 ? 12.92 * v : 1.055 * v ** (1 / 2.4) - 0.055);
const lum = (hex: string) => { const [r, g, b] = rgb(hex).map(lin); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
export const contrast = (a: string, b: string) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };
const hsl = (h: number, s: number, l: number): string => {
  const a = (s / 100) * Math.min(l / 100, 1 - l / 100);
  const f = (n: number) => { const k = (n + (((h % 360) + 360) % 360) / 30) % 12; return 255 * (l / 100 - a * Math.max(-1, Math.min(k - 3, 9 - k, 1))); };
  return rgbToHex(f(0), f(8), f(4));
};
const oklab = (hex: string): [number, number, number] => {
  const [r, g, b] = rgb(hex).map(lin);
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  return [0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s, 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s, 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s];
};
const unlab = ([L, a, b]: [number, number, number]): Rgb => {
  const [l, m, s] = [L + 0.3963377774 * a + 0.2158037573 * b, L - 0.1055613458 * a - 0.0638541728 * b, L - 0.0894841775 * a - 1.291485548 * b].map((v) => v ** 3);
  return [4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s, -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s, -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s] as Rgb;
};
/** Lowers the chroma until the colour can be shown in sRGB. */
const fit = ([L, a, b]: [number, number, number]): string => {
  let [lo, hi] = [0, 1];
  const inside = (c: Rgb) => c.every((v) => v >= -0.0005 && v <= 1.0005);
  if (inside(unlab([L, a, b]))) lo = 1;
  else for (let i = 0; i < 20; i++) { const m = (lo + hi) / 2; if (inside(unlab([L, a * m, b * m]))) lo = m; else hi = m; }
  return hexOf(unlab([L, a * lo, b * lo]).map((v) => gam(Math.max(0, v))) as Rgb);
};
const NAMES = 'aliceblue:f0f8ff,antiquewhite:faebd7,aqua:00ffff,aquamarine:7fffd4,azure:f0ffff,beige:f5f5dc,bisque:ffe4c4,black:000000,blanchedalmond:ffebcd,blue:0000ff,blueviolet:8a2be2,brown:a52a2a,burlywood:deb887,cadetblue:5f9ea0,chartreuse:7fff00,chocolate:d2691e,coral:ff7f50,cornflowerblue:6495ed,cornsilk:fff8dc,crimson:dc143c,cyan:00ffff,darkblue:00008b,darkcyan:008b8b,darkgoldenrod:b8860b,darkgray:a9a9a9,darkgreen:006400,darkkhaki:bdb76b,darkmagenta:8b008b,darkolivegreen:556b2f,darkorange:ff8c00,darkorchid:9932cc,darkred:8b0000,darksalmon:e9967a,darkseagreen:8fbc8f,darkslateblue:483d8b,darkslategray:2f4f4f,darkturquoise:00ced1,darkviolet:9400d3,deeppink:ff1493,deepskyblue:00bfff,dimgray:696969,dodgerblue:1e90ff,firebrick:b22222,floralwhite:fffaf0,forestgreen:228b22,fuchsia:ff00ff,gainsboro:dcdcdc,ghostwhite:f8f8ff,gold:ffd700,goldenrod:daa520,gray:808080,green:008000,greenyellow:adff2f,honeydew:f0fff0,hotpink:ff69b4,indianred:cd5c5c,indigo:4b0082,ivory:fffff0,khaki:f0e68c,lavender:e6e6fa,lavenderblush:fff0f5,lawngreen:7cfc00,lemonchiffon:fffacd,lightblue:add8e6,lightcoral:f08080,lightcyan:e0ffff,lightgoldenrodyellow:fafad2,lightgray:d3d3d3,lightgreen:90ee90,lightpink:ffb6c1,lightsalmon:ffa07a,lightseagreen:20b2aa,lightskyblue:87cefa,lightslategray:778899,lightsteelblue:b0c4de,lightyellow:ffffe0,lime:00ff00,limegreen:32cd32,linen:faf0e6,magenta:ff00ff,maroon:800000,mediumaquamarine:66cdaa,mediumblue:0000cd,mediumorchid:ba55d3,mediumpurple:9370db,mediumseagreen:3cb371,mediumslateblue:7b68ee,mediumspringgreen:00fa9a,mediumturquoise:48d1cc,mediumvioletred:c71585,midnightblue:191970,mintcream:f5fffa,mistyrose:ffe4e1,moccasin:ffe4b5,navajowhite:ffdead,navy:000080,oldlace:fdf5e6,olive:808000,olivedrab:6b8e23,orange:ffa500,orangered:ff4500,orchid:da70d6,palegoldenrod:eee8aa,palegreen:98fb98,paleturquoise:afeeee,palevioletred:db7093,papayawhip:ffefd5,peachpuff:ffdab9,peru:cd853f,pink:ffc0cb,plum:dda0dd,powderblue:b0e0e6,purple:800080,rebeccapurple:663399,red:ff0000,rosybrown:bc8f8f,royalblue:4169e1,saddlebrown:8b4513,salmon:fa8072,sandybrown:f4a460,seagreen:2e8b57,seashell:fff5ee,sienna:a0522d,silver:c0c0c0,skyblue:87ceeb,slateblue:6a5acd,slategray:708090,snow:fffafa,springgreen:00ff7f,steelblue:4682b4,tan:d2b48c,teal:008080,thistle:d8bfd8,tomato:ff6347,turquoise:40e0d0,violet:ee82ee,wheat:f5deb3,white:ffffff,whitesmoke:f5f5f5,yellow:ffff00,yellowgreen:9acd32'.split(',').map((x): [string, string] => { const [n, h] = x.split(':'); return [n, `#${h.toUpperCase()}`]; });
export const anyColour = (s: string): string => {
  const t = s.trim();
  const named = NAMES.find(([n]) => n === t.toLowerCase().replace(/[\s-]/g, '').replace('grey', 'gray'));
  if (named) return named[1];
  const ok = /^oklch\(\s*([\d.]+)(%?)\s+([\d.]+)\s+(-?[\d.]+)(?:deg)?/i.exec(t);
  if (ok) {
    const h = (Number(ok[4]) * Math.PI) / 180;
    const L = Number(ok[1]) / (ok[2] ? 100 : 1);
    if (L > 1 || Number(ok[3]) > 1) throw new Error('Write oklch like this: oklch(62% 0.19 259).');
    return fit([L, Number(ok[3]) * Math.cos(h), Number(ok[3]) * Math.sin(h)]);
  }
  const hsv = /^hs[vb]\(\s*(-?[\d.]+)\s*[, ]\s*([\d.]+)%?\s*[, ]\s*([\d.]+)%?/i.exec(t);
  if (hsv) {
    const [s1, v] = [Math.min(100, +hsv[2]) / 100, Math.min(100, +hsv[3]) / 100];
    const l = v * (1 - s1 / 2);
    return hsl(+hsv[1], l === 0 || l === 1 ? 0 : ((v - l) / Math.min(l, 1 - l)) * 100, l * 100);
  }
  const cmyk = /^cmyk\(\s*([\d.]+)%?\s*[, ]\s*([\d.]+)%?\s*[, ]\s*([\d.]+)%?\s*[, ]\s*([\d.]+)%?/i.exec(t);
  if (cmyk) { const [c, m, y, k] = cmyk.slice(1).map((v) => Math.min(100, Number(v)) / 100); return rgbToHex(255 * (1 - c) * (1 - k), 255 * (1 - m) * (1 - k), 255 * (1 - y) * (1 - k)); }
  const plain = /^(\d{1,3})\s*[, ]\s*(\d{1,3})\s*[, ]\s*(\d{1,3})$/.exec(t);
  const hex = plain ? rgbToHex(+plain[1], +plain[2], +plain[3]) : parseColor(t);
  if (!hex) throw new Error('Enter a colour such as #1F6F54, rgb(31 111 84), hsl(160 56% 28%) or teal.');
  return hex;
};
const nearest = (hex: string) => {
  const a = oklab(hex);
  return NAMES.map(([n, h]): [string, string, number] => [n, h, Math.hypot(...oklab(h).map((v, i) => v - a[i]))]).sort((x, y) => x[2] - y[2]);
};
const hslOf = (hex: string) => rgbToHslExact(...rgb(hex));
const anyC = (k: string, label: string, v: string): FieldDef => text(k, label, v, { hint: 'Hex, rgb, hsl, hsv, cmyk, oklch or a CSS name.' });
/** Colour blindness matrices for linear RGB (Machado, Oliveira and Fernandes 2009, full severity). */
const blind = (hex: string, m: number[]) => { const c = rgb(hex).map(lin); return hexOf([0, 3, 6].map((r) => gam(Math.min(1, Math.max(0, m[r] * c[0] + m[r + 1] * c[1] + m[r + 2] * c[2])))) as Rgb); };
export const css = (o: Record<string, string>, sel = '') => { const b = Object.entries(o).map(([k, v]) => `${k.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`)}: ${v};`); return sel ? `${sel} {\n${b.map((l) => `  ${l}`).join('\n')}\n}` : b.join('\n'); };
const rgba = (hex: string, a: number) => `rgb(${rgb(hex).join(' ')} / ${fix(a, 2)})`;
const bezier = (x1: number, y1: number, x2: number, y2: number) => (x: number) => {
  let [lo, hi] = [0, 1];
  for (let i = 0; i < 40; i++) { const t = (lo + hi) / 2; if (3 * (1 - t) ** 2 * t * x1 + 3 * (1 - t) * t * t * x2 + t ** 3 < x) lo = t; else hi = t; }
  const t = (lo + hi) / 2;
  return 3 * (1 - t) ** 2 * t * y1 + 3 * (1 - t) * t * t * y2 + t ** 3;
};
const CLIPS: Record<string, [string, string]> = {
  triangle: ['Triangle', 'polygon(50% 0%, 0% 100%, 100% 100%)'], rhombus: ['Rhombus', 'polygon(50% 0%, 100% 50%, 50% 100%, 0% 50%)'], trapezoid: ['Trapezoid', 'polygon(20% 0%, 80% 0%, 100% 100%, 0% 100%)'], parallelogram: ['Parallelogram', 'polygon(25% 0%, 100% 0%, 75% 100%, 0% 100%)'], arrow: ['Arrow', 'polygon(0% 20%, 60% 20%, 60% 0%, 100% 50%, 60% 100%, 60% 80%, 0% 80%)'], chevron: ['Chevron', 'polygon(75% 0%, 100% 50%, 75% 100%, 0% 100%, 25% 50%, 0% 0%)'], cross: ['Cross', 'polygon(35% 0%, 65% 0%, 65% 35%, 100% 35%, 100% 65%, 65% 65%, 65% 100%, 35% 100%, 35% 65%, 0% 65%, 0% 35%, 35% 35%)'], message: ['Speech bubble', 'polygon(0% 0%, 100% 0%, 100% 75%, 75% 75%, 75% 100%, 50% 75%, 0% 75%)'], circle: ['Circle', 'circle(50% at 50% 50%)'], ellipse: ['Ellipse', 'ellipse(50% 35% at 50% 50%)'], inset: ['Rounded inset', 'inset(10% round 24px)'],
};
const px = (k: string, label: string, v: number, min = 0, max = 500) => num(k, label, v, { min, max });

const specs: Specs = {
  'color-converter': {
    fields: [anyC('c', 'Colour', 'rgb(31 111 84)')],
    run: ({ s }) => {
      const hex = anyColour(s.c);
      const [r, g, b] = rgb(hex);
      const { h, s: st, l } = hslOf(hex);
      const v = rgbToHsv(r, g, b);
      const k = rgbToCmyk(r, g, b);
      const o = rgbToOklch(r, g, b);
      const [n] = nearest(hex);
      return { swatches: [{ hex, label: hex }], rows: [['Hex', hex], ['RGB', `rgb(${r} ${g} ${b})`], ['HSL', `hsl(${fix(h, 1)} ${fix(st, 1)}% ${fix(l, 1)}%)`], ['HSV', `hsv(${v.h}, ${v.s}%, ${v.v}%)`], ['CMYK', `cmyk(${k.c}%, ${k.m}%, ${k.y}%, ${k.k}%)`], ['OKLCH', `oklch(${o.l}% ${o.c} ${o.h})`], ['Share of each', `${fix(r / 2.55, 1)}% red, ${fix(g / 2.55, 1)}% green, ${fix(b / 2.55, 1)}% blue`], ['As a number', parseInt(hex.slice(1), 16)], [n[2] < 1e-6 ? 'CSS name' : 'Nearest CSS name', n[0]]] };
    },
    about: {
      seo: 'Color Converter: HEX, RGB, HSL, CMYK, OKLCH',
      intro: 'A colour converter that turns HEX, RGB, HSL, HSV, CMYK, OKLCH or a CSS name into all the other formats at once, with the nearest named colour.',
      notes: ['Paste a colour in any of these formats. The kind is recognised.', 'CMYK is calculated without a printer profile, so it is only a starting point for print.', 'OKLCH values outside of sRGB are made less colourful until they fit.'],
      example: 'rgb(31 111 84)\n#1F6F54, hsl(159.8 56.3% 27.8%)',
      faq: [['Which format should I use in CSS?', 'Hex is short, HSL is easy to change by hand, and OKLCH gives even steps of lightness.'], ['Why does my print look duller?', 'Ink cannot show all colours of a screen, above all bright greens and blues.'], ['What do eight hex digits mean?', 'The last two are the opacity. They are left out here.']],
    },
  },
  'color-shades-generator': {
    fields: [anyC('c', 'Colour', '#1F6F54'), text('n', 'Name', 'brand'), select('f', 'Write as', [['css', 'CSS variables'], ['tw', 'Tailwind config'], ['scss', 'SCSS variables'], ['json', 'JSON']])],
    run: ({ s }) => {
      const hex = anyColour(s.c);
      const [L, a, b] = oklab(hex);
      const steps: [number, number][] = [[50, 0.975], [100, 0.945], [200, 0.89], [300, 0.815], [400, 0.72], [500, 0.63], [600, 0.54], [700, 0.46], [800, 0.38], [900, 0.31], [950, 0.23]];
      const at = steps.reduce((m, [, l], i) => (Math.abs(l - L) < Math.abs(steps[m][1] - L) ? i : m), 0);
      // The given colour takes the step closest to its own lightness.
      const list = steps.map(([k, l], i): [number, string] => {
        if (i === at) return [k, hex];
        const taper = 1 - Math.max(0, (Math.abs(l - 0.6) - 0.15) / 0.4) ** 1.2;
        return [k, fit([l, a * taper, b * taper])];
      });
      const n = s.n.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'colour';
      const out = { css: `:root {\n${list.map(([k, h]) => `  --${n}-${k}: ${h};`).join('\n')}\n}`, tw: `colors: {\n  '${n}': {\n${list.map(([k, h]) => `    ${k}: '${h}',`).join('\n')}\n  },\n},`, scss: list.map(([k, h]) => `$${n}-${k}: ${h};`).join('\n'), json: JSON.stringify({ [n]: Object.fromEntries(list) }, null, 2) }[s.f]!;
      return { swatches: list.map(([k, h]) => ({ hex: h, label: `${k} ${h}` })), rows: [['Your colour is step', steps[at][0]]], text: out, textLabel: 'Code', table: { caption: 'Contrast', head: ['Step', 'Hex', 'On white', 'On black'], rows: list.map(([k, h]) => [k, h, fix(contrast(h, '#FFFFFF'), 2), fix(contrast(h, '#000000'), 2)]) } };
    },
    about: {
      seo: 'Color Shades Generator: 50 to 950 Palette',
      intro: 'A colour shades generator that makes a scale from 50 to 950 out of one colour, for CSS variables, Tailwind, SCSS or JSON, with contrast for each step.',
      notes: ['Steps are spaced in OKLCH, where equal steps look equally far apart. That is not so in HSL.', 'Your exact colour is kept. It takes the step closest to its lightness.', 'For text a contrast of 4.5 is needed, for large text 3.'],
      example: '#1F6F54\n11 steps from 50 to 950, yours is 700',
      faq: [['Which step do I use for what?', '50 and 100 for backgrounds, 500 and 600 for buttons, 700 to 900 for text.'], ['Why are the lightest and darkest steps less colourful?', 'Screens cannot show very light or dark colours that are strong as well.'], ['Do I need all eleven?', 'No. Most sites get by with five or six.']],
    },
  },
  'color-mixer': {
    fields: [anyC('a', 'First colour', '#0055FF'), anyC('b', 'Second colour', '#FFD400'), num('p', 'Share of the second (%)', 50, { min: 0, max: 100 }), num('n', 'Steps between', 5, { min: 1, max: 20, int: true }), select('m', 'Mix in', [['ok', 'OKLab, even to the eye'], ['srgb', 'sRGB, like older CSS'], ['lin', 'Linear light']])],
    run: ({ n, s }) => {
      const [a, b] = [anyColour(s.a), anyColour(s.b)];
      const mix = (t: number): string => {
        const l = (x: number, y: number) => x + (y - x) * t;
        if (t === 0) return a;
        if (t === 1) return b;
        const [p, q] = [rgb(a), rgb(b)];
        if (s.m === 'srgb') return hexOf(p.map((x, i) => l(x, q[i])) as Rgb);
        if (s.m === 'lin') return hexOf(p.map((x, i) => gam(l(lin(x), lin(q[i])))) as Rgb);
        const [u, v] = [oklab(a), oklab(b)];
        return fit(u.map((x, i) => l(x, v[i])) as [number, number, number]);
      };
      const m = mix(n.p / 100);
      const steps = Array.from({ length: n.n + 2 }, (_, i) => mix(i / (n.n + 1)));
      return { swatches: steps.map((h) => ({ hex: h, label: h })), rows: [['Mixed colour', m], ['RGB', `rgb(${rgb(m).join(' ')})`], ['In CSS', `color-mix(in ${s.m === 'ok' ? 'oklab' : s.m === 'srgb' ? 'srgb' : 'srgb-linear'}, ${b} ${fix(n.p, 2)}%, ${a})`]], text: steps.join('\n'), textLabel: 'All steps' };
    },
    about: {
      seo: 'Color Mixer: Blend Two Colors in Steps',
      intro: 'A colour mixer that blends two colours in any proportion and gives the steps between them, in OKLab, sRGB or linear light, with the CSS to match.',
      notes: ['OKLab keeps the steps even in brightness and avoids muddy greys in the middle.', '`color-mix()` works in all current browsers since 2023.', 'Screens add light. Paint takes light away, so real paints mix differently: blue and yellow paint give green.'],
      example: 'Black and white, 50%\n#636363 in OKLab',
      faq: [['Why is the middle of black and white not #808080?', 'In OKLab the middle is what looks half as bright. In sRGB you get #808080.'], ['How do I lighten a colour?', 'Mix it with white. For whole scales use the colour shades generator.'], ['Can I use the steps for a chart?', 'Yes, five to seven steps work well for ordered values.']],
    },
  },
  'color-harmony-generator': {
    lead: false,
    fields: [anyC('c', 'Colour', '#1F6F54'), select('h', 'Harmony', [['c', 'Complementary'], ['a', 'Analogous'], ['t', 'Triadic'], ['s', 'Split complementary'], ['q', 'Square'], ['r', 'Rectangle'], ['m', 'One hue']])],
    run: ({ s }) => {
      const hex = anyColour(s.c);
      const { h, s: st, l } = hslOf(hex);
      const turns = { c: [0, 180], a: [-30, 0, 30], t: [0, 120, 240], s: [0, 150, 210], q: [0, 90, 180, 270], r: [0, 60, 180, 240], m: [] }[s.h]!;
      const list = s.h === 'm' ? [0.35, 0.6, 1, 1.3, 1.6].map((k) => (k === 1 ? hex : hsl(h, st, Math.min(94, Math.max(6, k < 1 ? l * k : l + (94 - l) * (k - 1))))) ) : turns.map((t) => (t === 0 ? hex : hsl(h + t, st, l)));
      return { swatches: list.map((x) => ({ hex: x, label: x })), rows: list.map((x, i): [string, Cell] => [`Colour ${i + 1}`, `${x}${s.h === 'm' ? '' : `, ${fix((((h + turns[i]) % 360) + 360) % 360, 0)}°`}`]), text: list.map((x, i) => `--color-${i + 1}: ${x};`).join('\n'), textLabel: 'CSS variables', note: st < 5 ? 'This colour is nearly grey, so other hues look the same. Choose a stronger one.' : undefined };
    },
    about: {
      seo: 'Color Harmony Generator: Complementary, Triadic',
      intro: 'A colour harmony generator that finds matching colours for one you have: complementary, analogous, triadic, split, square and more, as CSS variables.',
      notes: ['Harmonies turn the hue on the colour wheel and keep saturation and lightness.', 'The wheel is the one of light (HSL), where blue faces yellow. Painters use another, where blue faces orange.', 'Use one colour a lot, a second one less and the third for accents only.'],
      example: '#FF0000, triadic\n#FF0000, #00FF00, #0000FF',
      faq: [['Which harmony is the safest?', 'Analogous looks calm, complementary strong. For websites one hue plus one accent is enough.'], ['Why do some results clash?', 'Equal lightness in numbers does not look equal. Yellow seems far brighter than blue. Adjust by eye.'], ['What about readable text?', 'Check it with the contrast checker.']],
    },
  },
  'color-blindness-simulator': {
    fields: [text('c', 'Colours', '#D7263D, #2E8B57, #1B6CA8, #F4B400', { hint: 'Up to 12, apart by commas.' })],
    run: ({ s }) => {
      const list = s.c.split(/[,;\n]\s*(?![^(]*\))/).map((x) => x.trim()).filter(Boolean).map(anyColour);
      if (!list.length) throw new Error('Enter at least one colour.');
      if (list.length > 12) throw new Error('Enter at most 12 colours.');
      const rows = BLIND.map(([n, d, m]) => ({ n, d, c: list.map((x) => blind(x, m)) }));
      const close = rows.slice(0, 3).flatMap(({ n, c }) => c.flatMap((x, i) => c.slice(i + 1).map((y, j): [string, string, string, number] => [n, list[i], list[i + 1 + j], Math.hypot(...oklab(x).map((v, k) => v - oklab(y)[k]))]))).filter((x) => x[3] < 0.08);
      const W = 120 + list.length * 64;
      const all = [{ n: 'Normal sight', c: list }, ...rows];
      return { rows: [['Hard to tell apart', close.length ? `${close.length} ${close.length === 1 ? 'pair' : 'pairs'}` : 'None']], svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${all.length * 56 + 8}" width="${W}" height="${all.length * 56 + 8}" font-family="sans-serif" font-size="13" fill="#12242b"><rect width="${W}" height="${all.length * 56 + 8}" fill="#fff"/>${all.map(({ n, c }, r) => `<text x="8" y="${r * 56 + 36}">${n}</text>${c.map((x, i) => `<rect x="${116 + i * 64}" y="${r * 56 + 8}" width="60" height="48" rx="4" fill="${x}"/>`).join('')}`).join('')}</svg>`, table: { caption: 'As seen with', head: ['Kind', ...list], rows: rows.map(({ n, d, c }) => [`${n} (${d})`, ...c]) }, note: close.length ? close.slice(0, 5).map(([n, a, b]) => `${a} and ${b} look alike with ${n.toLowerCase()}.`).join(' ') : undefined };
    },
    about: {
      seo: 'Color Blindness Simulator for Palettes',
      intro: 'A colour blindness simulator that shows how your palette looks with protanopia, deuteranopia, tritanopia and no colour sight, and names risky pairs.',
      notes: ['About 1 in 12 men and 1 in 200 women see colours differently. Most have a weak form, and the full form is shown here.', 'The simulation follows Machado, Oliveira and Fernandes (2009).', 'Never use colour alone to say something. Add text, signs or patterns.'],
      example: '#D7263D and #2E8B57\nRed and green become two browns',
      faq: [['Which colours are safe for charts?', 'Blue with orange, and colours that differ clearly in lightness.'], ['Can I test a picture?', 'Yes, with the simulator for images on this site. It shows a whole photo, chart or screenshot.'], ['Is this a test of my own eyes?', 'No. An optician can do that properly.']],
    },
  },
  'color-name-finder': {
    fields: [anyC('c', 'Colour', '#3FA796'), num('n', 'Matches', 8, { min: 1, max: 50, int: true })],
    run: ({ n, s }) => {
      const hex = anyColour(s.c);
      const list = nearest(hex).slice(0, n.n);
      const { h, s: st, l } = hslOf(hex);
      const hue = st < 8 ? 'grey' : [[15, 'red'], [40, 'orange'], [68, 'yellow'], [160, 'green'], [200, 'turquoise'], [255, 'blue'], [290, 'purple'], [340, 'pink'], [361, 'red']].find(([a]) => h < (a as number))![1];
      const word = l < 4 ? 'Black' : l > 97 ? 'White' : `${l < 25 ? 'Dark ' : l > 75 ? 'Light ' : ''}${st >= 8 && st < 30 ? 'greyish ' : ''}${hue}`;
      return { swatches: [{ hex, label: 'Yours' }, ...list.map(([x, y]) => ({ hex: y, label: x }))], rows: [['Closest name', list[0][0]], ['In words', word[0].toUpperCase() + word.slice(1)], ['Difference', list[0][2] < 1e-6 ? 'None, it is exactly this colour' : `${fix(list[0][2] * 100, 1)} of 100`]], table: { caption: 'Closest CSS names', head: ['Name', 'Hex', 'Difference'], rows: list.map(([a, b, d]) => [a, b, fix(d * 100, 1)]) } };
    },
    about: {
      seo: 'Color Name Finder: Name of Any HEX Color',
      intro: 'A colour name finder that tells what a colour is called, by the closest of the 148 CSS names and in plain words, with other close matches.',
      notes: ['Colours are compared in OKLab, which follows the eye. A difference below 2 is hardly visible.', 'CSS knows 148 names, some of them twice: cyan is aqua, and magenta is fuchsia.', 'Names from paint makers and Pantone are protected and not included.'],
      example: '#3FA796\nClosest name lightseagreen, a turquoise',
      faq: [['Can I use these names in CSS?', 'Yes, all of them work in every browser.'], ['Why is darkgray lighter than gray?', 'The names come from two old lists that were merged. Nobody dared to change it.'], ['What is rebeccapurple?', 'A tribute to Rebecca, the daughter of CSS pioneer Eric Meyer. It was added in 2014.']],
    },
  },
  'random-color-generator': {
    fields: [num('n', 'Colours', 5, { min: 1, max: 100, int: true }), select('m', 'Kind', [['any', 'Anything'], ['pastel', 'Pastel'], ['vivid', 'Vivid'], ['dark', 'Dark'], ['match', 'Matching palette']], 'match')],
    action: 'New colours',
    run: ({ n: { n }, s }) => {
      const r = (a: number, b: number) => a + (randomInt(10001) / 10000) * (b - a);
      const base = r(0, 360);
      // Golden angle keeps the hues of a palette well apart.
      const list = Array.from({ length: n }, (_, i) => ({ any: () => rgbToHex(randomInt(256), randomInt(256), randomInt(256)), pastel: () => hsl(r(0, 360), r(55, 90), r(80, 90)), vivid: () => hsl(r(0, 360), r(85, 100), r(45, 58)), dark: () => hsl(r(0, 360), r(35, 80), r(12, 28)), match: () => hsl(base + i * 137.508, r(50, 70), r(42, 62)) })[s.m]!());
      return { swatches: list.map((h) => ({ hex: h, label: h })), text: list.join('\n'), textLabel: 'Hex', table: { caption: 'Other formats', head: ['Hex', 'RGB', 'HSL'], rows: list.map((h) => { const x = hslOf(h); return [h, `rgb(${rgb(h).join(' ')})`, `hsl(${fix(x.h, 0)} ${fix(x.s, 0)}% ${fix(x.l, 0)}%)`]; }) } };
    },
    about: {
      seo: 'Random Color Generator: Hex, RGB, Palettes',
      intro: 'A random colour generator for one colour or a hundred: anything at all, pastel, vivid, dark or a palette that fits together, as hex, RGB and HSL.',
      notes: ['“Anything” picks each of the 16,777,216 colours with the same chance.', 'Matching palettes turn the hue by 137.5° each time, the golden angle, so that colours stay well apart.', 'Copy a colour with a click on its swatch.'],
      example: '5 colours, matching\nFive hues with similar strength',
      faq: [['How many hex colours are there?', '256 × 256 × 256 = 16,777,216.'], ['Can I use them for a chart?', 'The matching palette works for up to about eight groups.'], ['How do I keep one colour and change the rest?', 'Use the colour harmony generator with the one you like.']],
    },
  },
  'color-temperature-converter': {
    fields: [num('k', 'Colour temperature (K)', 2700, { min: 1000, max: 40000 })],
    run: ({ n: { k } }) => {
      // Planckian locus: Kim et al. 2002 from 1,667 K, Tanner Helland's curve below it.
      const t = Math.max(1667, k);
      const x = t <= 4000 ? -0.2661239e9 / t ** 3 - 0.2343589e6 / t ** 2 + 0.8776956e3 / t + 0.17991 : t <= 25000 ? -3.0258469e9 / t ** 3 + 2.1070379e6 / t ** 2 + 0.2226347e3 / t + 0.24039 : 0.2524;
      const y = t <= 2222 ? -1.1063814 * x ** 3 - 1.3481102 * x ** 2 + 2.18555832 * x - 0.20219683 : t <= 4000 ? -0.9549476 * x ** 3 - 1.37418593 * x ** 2 + 2.09137015 * x - 0.16748867 : 3.081758 * x ** 3 - 5.8733867 * x ** 2 + 3.75112997 * x - 0.37001483;
      const [X, Z] = [x / y, (1 - x - y) / y];
      const c = [3.2406 * X - 1.5372 - 0.4986 * Z, -0.9689 * X + 1.8758 + 0.0415 * Z, 0.0557 * X - 0.204 + 1.057 * Z].map((v) => Math.max(0, v));
      const m = Math.max(...c);
      const hex = hexOf(c.map((v) => gam(v / m)) as Rgb);
      const L: [number, string][] = [[1900, 'Candle'], [2700, 'Warm white bulb'], [3000, 'Halogen lamp'], [4000, 'Neutral white'], [5000, 'Daylight lamp, print proofing'], [5500, 'Midday sun, flash'], [6500, 'Overcast sky, screens (D65)'], [9000, 'Open shade'], [12000, 'Clear blue sky']];
      const near = L.reduce((a, b) => (Math.abs(1e6 / b[0] - 1e6 / k) < Math.abs(1e6 / a[0] - 1e6 / k) ? b : a));
      return { swatches: [{ hex, label: `${k} K` }], rows: [['Colour on a screen', hex], ['RGB', `rgb(${rgb(hex).join(' ')})`], ['Like', near[1]], ['Impression', k < 3300 ? 'Warm' : k < 5300 ? 'Neutral' : 'Cool'], ['Mired', fix(1e6 / k, 1)]], table: { caption: 'Common light sources', head: ['Light', 'Kelvin', 'Mired'], rows: L.map(([a, b]) => [b, a, fix(1e6 / a, 0)]) } };
    },
    about: {
      seo: 'Color Temperature Converter: Kelvin to RGB',
      intro: 'A colour temperature converter that shows which colour a light of any kelvin value has on a screen, as hex and RGB, with mired and everyday examples.',
      notes: ['The colour is that of a glowing body, set to full brightness on an sRGB screen where 6,500 K looks white.', 'The lower the number, the warmer the light. Candles have about 1,900 K.', 'Mired is one million divided by kelvin. Camera filters are given in it.'],
      example: '2700 K\nA warm orange white',
      faq: [['Which light suits a living room?', '2,700 K, and 4,000 K for kitchens and desks.'], ['Why is hot light called cold?', 'We think of fire as warm and ice as blue, although a blue glow needs far more heat.'], ['Does it say how well colours look in this light?', 'No, that is the colour rendering index (CRI). Choose 90 or more.']],
    },
  },
  'clip-path-generator': {
    fields: [select('s', 'Shape', [...Object.entries(CLIPS).map(([k, [l]]): [string, string] => [k, l]), ['poly', 'Regular polygon'], ['star', 'Star']]), num('n', 'Corners or points', 6, { min: 3, max: 60, int: true, when: (r) => r.s === 'poly' || r.s === 'star' }), num('d', 'Depth of the points (%)', 50, { min: 1, max: 99, when: (r) => r.s === 'star' }), num('r', 'Turn (°)', 0, { min: -360, max: 360, when: (r) => r.s === 'poly' || r.s === 'star' }), color('c', 'Preview colour', '#1F6F54')],
    run: ({ n, s }) => {
      let v = CLIPS[s.s]?.[1];
      if (!v) {
        const k = s.s === 'star' ? n.n * 2 : n.n;
        v = `polygon(${Array.from({ length: k }, (_, i) => { const a = ((i / k) * 360 - 90 + n.r) * (Math.PI / 180); const q = s.s === 'star' && i % 2 ? 50 * (1 - n.d / 100) : 50; return `${fix(50 + q * Math.cos(a), 2)}% ${fix(50 + q * Math.sin(a), 2)}%`; }).join(', ')})`;
      }
      return { css: { background: s.c, clipPath: v }, text: `clip-path: ${v};`, textLabel: 'CSS' };
    },
    about: {
      seo: 'CSS Clip-Path Generator: Polygons, Stars, Arrows',
      intro: 'A clip-path generator for triangles, arrows, speech bubbles, stars and polygons with any number of corners, as a line of CSS ready to paste.',
      notes: ['Percentages follow the size of the element, so the shape grows with it.', 'Whatever is cut off takes no clicks, and shadows are cut off too. Use `filter: drop-shadow()` on the parent instead.', 'Shapes with the same number of points can be animated into each other.'],
      example: 'Regular polygon, 6 corners\npolygon(50% 0%, 93.3% 25%, …)',
      faq: [['Does clip-path work everywhere?', 'Yes, in all browsers since 2020.'], ['How do I give the shape a border?', 'Put a slightly smaller copy on top of a larger one in the border colour, or use an SVG.'], ['Can I use it on images?', 'Yes, on any element.']],
    },
  },
  'border-radius-generator': {
    fields: [px('a', 'Top left', 30, 0, 1000), px('b', 'Top right', 70, 0, 1000), px('c', 'Bottom right', 30, 0, 1000), px('d', 'Bottom left', 70, 0, 1000), select('u', 'Unit', [['%', '%'], ['px', 'px']]), check('o', 'Organic: uneven curves', true), color('col', 'Preview colour', '#1F6F54')],
    run: ({ n, s, b }) => {
      const v = [n.a, n.b, n.c, n.d];
      if (s.u === '%' && v.some((x) => x > 100)) throw new Error('Percentages go up to 100.');
      const line = (x: number[]) => (x.every((y) => y === x[0]) ? [x[0]] : x[0] === x[2] && x[1] === x[3] ? [x[0], x[1]] : x).map((y) => `${y}${y ? s.u : ''}`).join(' ');
      const h = s.u === '%' && b.o ? [v[0], 100 - v[0], 100 - v[2], v[2]] : v;
      const w = [v[3], v[1], 100 - v[1], 100 - v[3]];
      const css1 = s.u === '%' && b.o ? `${line(h)} / ${line(w)}` : line(v);
      return { css: { background: s.col, borderRadius: css1 }, text: `border-radius: ${css1};`, textLabel: 'CSS' };
    },
    about: {
      seo: 'CSS Border Radius Generator and Blob Shapes',
      intro: 'A border radius generator for single corners in pixels or percent, and for organic blob shapes with eight values, with a live preview and the CSS.',
      notes: ['One value rounds all corners. Four go clockwise from the top left.', 'With a slash, the numbers before it are the horizontal and those after it the vertical radii.', 'In organic mode each value sets where the curves of one side meet, so the shape has no straight edges.'],
      example: '16 px on all corners\nborder-radius: 16px;',
      faq: [['How do I make a circle?', 'Use 50% on a square element.'], ['How do I make a pill button?', 'Use a very large pixel value, such as 999px. It never gets too round.'], ['How do nested corners fit?', 'Inner radius = outer radius minus the gap between them.']],
    },
  },
  'text-shadow-generator': {
    fields: [text('t', 'Text', 'Hello'), select('p', 'Style', [['s', 'Simple'], ['l', 'Long shadow'], ['3', '3D'], ['n', 'Neon'], ['o', 'Outline']]), num('x', 'Right (px)', 3, { min: -50, max: 50, when: (r) => r.p === 's' }), num('y', 'Down (px)', 3, { min: -50, max: 50, when: (r) => r.p === 's' }), num('b', 'Blur or depth (px)', 4, { min: 0, max: 50, int: true }), color('c', 'Shadow', '#7FB8A4'), color('f', 'Text colour', '#12303A'), color('g', 'Background', '#FFFFFF')],
    run: ({ n, s }) => {
      const k = Math.max(1, n.b);
      const v = { s: `${n.x}px ${n.y}px ${n.b}px ${s.c}`, l: Array.from({ length: k }, (_, i) => `${i + 1}px ${i + 1}px 0 ${s.c}`).join(', '), 3: [...Array.from({ length: k }, (_, i) => `0 ${i + 1}px 0 ${s.c}`), `0 ${k + 2}px ${k + 2}px rgb(0 0 0 / 0.35)`].join(', '), n: [k, k * 2, k * 4].map((x) => `0 0 ${x}px ${s.c}`).join(', '), o: [[-1, -1], [1, -1], [-1, 1], [1, 1], [0, -1], [0, 1], [-1, 0], [1, 0]].map(([a, b]) => `${a}px ${b}px 0 ${s.c}`).join(', ') }[s.p]!;
      return { css: { fontSize: '56px', fontWeight: '700', color: s.f, background: s.g, padding: '24px 40px', borderRadius: '6px', textShadow: v }, cssText: s.t.slice(0, 60), text: `color: ${s.f};\ntext-shadow: ${v};`, textLabel: 'CSS' };
    },
    about: {
      seo: 'CSS Text Shadow Generator: 3D, Neon, Outline',
      intro: 'A text shadow generator with simple, long, 3D, neon and outline styles, live preview on your own words and colours, and the CSS to copy.',
      notes: ['A text shadow takes the distance right and down, the blur and the colour. Several are separated by commas.', 'The first shadow in the list lies on top.', 'Neon looks best with a light text on a dark background.'],
      example: 'Right 3, down 3, blur 4\ntext-shadow: 3px 3px 4px #7FB8A4;',
      faq: [['Is text with a shadow hard to read?', 'It can be. Keep strong effects for headlines and check the contrast without the shadow.'], ['How do I make a real outline?', '`-webkit-text-stroke` works in all browsers, but it also eats into thin letters.'], ['Do long shadows slow the page down?', 'A few headlines are fine. Avoid dozens of layers on text that moves.']],
    },
  },
  'glassmorphism-generator': {
    fields: [px('b', 'Blur (px)', 12, 0, 60), num('o', 'Opacity (%)', 25, { min: 0, max: 100 }), color('c', 'Glass colour', '#FFFFFF'), num('s', 'Saturation (%)', 160, { min: 0, max: 400 }), px('r', 'Rounded corners (px)', 16, 0, 200), check('l', 'Bright edge', true)],
    run: ({ n, s, b }) => {
      const f = `blur(${n.b}px) saturate(${n.s}%)`;
      const o: Record<string, string> = { background: rgba(s.c, n.o / 100), backdropFilter: f, ...(b.l ? { border: `1px solid ${rgba(s.c, Math.min(1, n.o / 100 + 0.2))}` } : {}), borderRadius: `${n.r}px`, boxShadow: '0 8px 32px rgb(0 0 0 / 0.15)' };
      return { css: { ...o, padding: '34px 48px', color: lum(s.c) > 0.4 ? '#12242b' : '#FFFFFF', outline: '200px solid transparent' }, cssText: 'Glass', text: css({ background: o.background, WebkitBackdropFilter: f, ...Object.fromEntries(Object.entries(o).slice(1)) }, '.glass').replace('  webkit', '  -webkit').replace('--webkit', '-webkit'), textLabel: 'CSS', note: 'The effect shows only over a picture or a colourful background.' };
    },
    about: {
      seo: 'Glassmorphism CSS Generator: Frosted Glass',
      intro: 'A glassmorphism generator for frosted glass cards, with blur, opacity, tint, saturation and a bright edge, as CSS that works in every browser.',
      notes: ['The glass blurs what lies behind it with `backdrop-filter`.', 'Safari before version 18 needs the line with -webkit-, so keep it.', 'Without support the card is only see-through. Choose enough opacity so that text stays readable.'],
      example: 'Blur 12 px, opacity 25%\nbackdrop-filter: blur(12px) saturate(160%);',
      faq: [['Why do I see no blur?', 'The background behind the card must have something to blur, and the parent must not be filtered as well.'], ['Does it slow down phones?', 'Large blurred areas do. Use it for a bar or a card, not for the whole page.'], ['Is the text readable?', 'Check the contrast against the brightest and the darkest spot of the picture behind.']],
    },
  },
  'neumorphism-generator': {
    fields: [color('c', 'Colour', '#E0E5EC'), px('d', 'Distance (px)', 10, 1, 50), px('b', 'Blur (px)', 20, 0, 100), num('i', 'Strength (%)', 15, { min: 1, max: 60 }), px('r', 'Rounded corners (px)', 30, 0, 200), select('s', 'Shape', [['f', 'Raised'], ['p', 'Pressed'], ['c', 'Curved in'], ['v', 'Curved out']]), select('l', 'Light from', [['tl', 'Top left'], ['tr', 'Top right'], ['bl', 'Bottom left'], ['br', 'Bottom right']])],
    run: ({ n, s }) => {
      const mix = (t: number) => hexOf(rgb(s.c).map((v) => (t < 0 ? v * (1 + t) : v + (255 - v) * t)) as Rgb);
      const [dark, light] = [mix(-n.i / 100), mix(Math.min(1, (n.i / 100) * 4))];
      const [x, y] = [s.l[1] === 'l' ? 1 : -1, s.l[0] === 't' ? 1 : -1].map((k) => k * n.d);
      const inset = s.s === 'p' ? 'inset ' : '';
      const angle = { tl: 135, tr: 225, bl: 45, br: 315 }[s.l]!;
      const bg = s.s === 'c' ? `linear-gradient(${angle}deg, ${mix(-0.08)}, ${mix(0.35)})` : s.s === 'v' ? `linear-gradient(${angle}deg, ${mix(0.35)}, ${mix(-0.08)})` : s.c;
      const o = { background: bg, borderRadius: `${n.r}px`, boxShadow: `${inset}${x}px ${y}px ${n.b}px ${dark}, ${inset}${-x}px ${-y}px ${n.b}px ${light}` };
      return { css: { ...o, width: '130px', height: '130px', outline: `60px solid ${s.c}`, outlineOffset: '0px' }, text: css(o), textLabel: 'CSS', note: lum(s.c) > 0.9 || lum(s.c) < 0.01 ? 'On a nearly white or black surface one of the two shadows cannot be seen. A middle tone works better.' : undefined };
    },
    about: {
      seo: 'Neumorphism CSS Generator: Soft UI Shadows',
      intro: 'A neumorphism generator for soft raised or pressed buttons and cards, with light from any corner, as the two shadows and background in CSS.',
      notes: ['The element has the same colour as the page, and only a light and a dark shadow make it stand out.', 'Swap raised for pressed when a button is held down.', 'The page behind needs exactly the same colour.'],
      example: '#E0E5EC, distance 10, blur 20\nTwo shadows, one light and one dark',
      faq: [['Is neumorphism accessible?', 'Hardly on its own, since the edges have little contrast. Add a border or an icon to anything that can be clicked.'], ['Which colours work?', 'Light greys and pastel tones. Pure white leaves no room for the light shadow.'], ['Does it work in dark mode?', 'Yes, with a dark grey such as #2A2D32 and little strength.']],
    },
  },
  'cubic-bezier-generator': {
    fields: [select('p', 'Start from', [['.25,.1,.25,1', 'ease'], ['.42,0,1,1', 'ease-in'], ['0,0,.58,1', 'ease-out'], ['.42,0,.58,1', 'ease-in-out'], ['.16,1,.3,1', 'Quick start, soft landing'], ['.34,1.56,.64,1', 'Overshoot'], ['.36,0,.66,-.56', 'Pull back first'], ['own', 'My own']]), num('a', 'x1', 0.25, { min: 0, max: 1, when: (r) => r.p === 'own' }), num('b', 'y1', 0.1, { min: -3, max: 4, when: (r) => r.p === 'own' }), num('c', 'x2', 0.25, { min: 0, max: 1, when: (r) => r.p === 'own' }), num('d', 'y2', 1, { min: -3, max: 4, when: (r) => r.p === 'own' }), num('t', 'Duration (ms)', 300, { min: 0, max: 100000, int: true })],
    run: ({ n, s }) => {
      const v = s.p === 'own' ? [n.a, n.b, n.c, n.d] : s.p.split(',').map(Number);
      const f = bezier(v[0], v[1], v[2], v[3]);
      const ys = Array.from({ length: 101 }, (_, i) => f(i / 100));
      const [lo, hi] = [Math.min(0, v[1], v[3]), Math.max(1, v[1], v[3])];
      const X = (x: number) => fix(30 + x * 240, 1);
      const Y = (y: number) => fix(20 + ((hi - y) / (hi - lo)) * 240, 1);
      const text1 = `cubic-bezier(${v.map((x) => fix(x, 3)).join(', ')})`;
      return { rows: [['Halfway through the time', percent(f(0.5) * 100, 1)], ['Highest point', percent(Math.max(...ys) * 100, 1)]], text: `transition: transform ${n.t}ms ${text1};\nanimation-timing-function: ${text1};`, textLabel: 'CSS', svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 300 300" width="300" height="300" font-family="sans-serif" font-size="11" fill="#4e5f67"><rect width="300" height="300" fill="#fff"/><path d="M${X(0)} ${Y(0)}H${X(1)}M${X(0)} ${Y(1)}H${X(1)}M${X(0)} ${Y(0)}V${Y(1)}M${X(1)} ${Y(0)}V${Y(1)}" stroke="#d9e3e7"/><path d="M${X(0)} ${Y(0)}L${X(v[0])} ${Y(v[1])}M${X(1)} ${Y(1)}L${X(v[2])} ${Y(v[3])}" stroke="#bd4c59" stroke-dasharray="3 3"/><path d="M${ys.map((y, i) => `${X(i / 100)} ${Y(y)}`).join('L')}" fill="none" stroke="#057da0" stroke-width="3"/><circle cx="${X(v[0])}" cy="${Y(v[1])}" r="5" fill="#bd4c59"/><circle cx="${X(v[2])}" cy="${Y(v[3])}" r="5" fill="#bd4c59"/><text x="150" y="290" text-anchor="middle">Time</text></svg>` };
    },
    about: {
      seo: 'Cubic Bezier Generator for CSS Easing',
      intro: 'A cubic bezier generator that draws the easing curve of a CSS transition, from the standard names to your own four numbers, with overshoot.',
      notes: ['The curve starts at 0, 0 and ends at 1, 1. The four numbers are the two handles between.', 'x must stay between 0 and 1, since time cannot run backwards. y may go beyond for an overshoot.', 'The steeper the curve, the faster the movement at that moment.'],
      example: 'ease-out\ncubic-bezier(0, 0, 0.58, 1)',
      faq: [['Which easing should I use?', 'Ease-out for things that appear, ease-in for things that leave, ease-in-out for things that move within the page.'], ['How long should a transition be?', '150 to 300 ms for most of them. Longer feels slow.'], ['How do I make a real bounce?', 'A bezier curve cannot. Use `linear()` with many points or keyframes.']],
    },
  },
  'css-clamp-calculator': {
    fields: [pos('a', 'Smallest size (px)', 16, { max: 10000 }), pos('b', 'Largest size (px)', 24, { max: 10000 }), pos('v', 'From a screen of (px)', 360, { max: 100000 }), pos('w', 'To a screen of (px)', 1240, { max: 100000 }), pos('r', 'Root font size (px)', 16, { min: 1, max: 100 }), text('p', 'Property', 'font-size')],
    run: ({ n, s }) => {
      if (n.w <= n.v) throw new Error('The second screen must be wider than the first.');
      const k = (n.b - n.a) / (n.w - n.v);
      const c = n.a - k * n.v;
      const rem = (x: number) => `${fix(x / n.r, 4)}rem`;
      const [lo, hi] = [Math.min(n.a, n.b), Math.max(n.a, n.b)];
      const mid = `${rem(c)} ${k < 0 ? '-' : '+'} ${fix(Math.abs(k) * 100, 4)}vw`;
      const at = (w: number) => Math.min(hi, Math.max(lo, c + k * w));
      const p = /^[a-z-]{2,40}$/.test(s.p.trim()) ? s.p.trim() : 'font-size';
      return { text: `${p}: clamp(${rem(lo)}, ${mid}, ${rem(hi)});`, textLabel: 'CSS', table: { caption: 'Size on different screens', head: ['Screen (px)', 'Size (px)'], rows: [320, 375, 414, 640, 768, 1024, 1280, 1440, 1920].map((w) => [w, fix(at(w), 2)]) }, note: p === 'font-size' && hi > lo * 2.5 ? 'If the largest size is more than 2.5 times the smallest, text may not reach 200% when people zoom in, which WCAG asks for.' : undefined };
    },
    about: {
      seo: 'CSS Clamp Calculator for Fluid Type and Space',
      intro: 'A CSS clamp calculator that makes font sizes and spaces grow smoothly between two screen widths, in rem and vw, with a table of the results.',
      notes: ['Below the first width the smallest size holds, above the second the largest, and in between it grows evenly.', 'The rem part keeps text growing when readers enlarge it. Never use vw alone for text.', 'It works for padding, gaps and widths as well.'],
      example: '16 to 24 px between 360 and 1240 px\nclamp(1rem, 0.7955rem + 0.9091vw, 1.5rem)',
      faq: [['Is clamp supported everywhere?', 'Yes, in all browsers since 2020.'], ['Do I still need media queries?', 'For layout changes yes, for sizes hardly any more.'], ['Can the size get smaller on larger screens?', 'Yes, enter the larger value first.']],
    },
  },
  'type-scale-calculator': {
    fields: [pos('b', 'Base size (px)', 16, { min: 1, max: 200 }), select('r', 'Ratio', [['1.067', 'Minor second 1.067'], ['1.125', 'Major second 1.125'], ['1.2', 'Minor third 1.2'], ['1.25', 'Major third 1.25'], ['1.333', 'Perfect fourth 1.333'], ['1.414', 'Augmented fourth 1.414'], ['1.5', 'Perfect fifth 1.5'], ['1.618', 'Golden ratio 1.618']], '1.25'), num('u', 'Steps up', 6, { min: 1, max: 12, int: true }), num('d', 'Steps down', 2, { min: 0, max: 6, int: true })],
    run: ({ n, s }) => {
      const r = Number(s.r);
      const list = Array.from({ length: n.u + n.d + 1 }, (_, i) => n.u - i).map((k) => ({ k, px: n.b * r ** k }));
      const name = (k: number) => (k > 0 && k <= 6 ? `h${Math.min(6, n.u) - k + 1}` : k === 0 ? 'body' : k < 0 ? (k === -1 ? 'small' : `small-${-k}`) : `display-${k - 6}`);
      return { table: { caption: 'Scale', head: ['Step', 'Use', 'px', 'rem', 'Line height'], rows: list.map(({ k, px }) => [k, name(k), fix(px, 2), fix(px / 16, 4), fix(Math.max(1.05, 1.6 - 0.0125 * Math.max(0, px - 14)), 2)]) }, text: `:root {\n${list.map(({ k, px }) => `  --step-${k < 0 ? `minus-${-k}` : k}: ${fix(px / 16, 4)}rem;`).join('\n')}\n}`, textLabel: 'CSS variables', svg: (() => { let y = 0; const g = list.filter((x) => x.px <= 120).map(({ px }) => { y += px * 1.25; return `<text x="8" y="${fix(y, 1)}" font-size="${fix(px, 1)}">The quick brown fox</text>`; }).join(''); return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 640 ${fix(y + 12, 0)}" width="640" height="${fix(y + 12, 0)}" font-family="sans-serif" fill="#12242b"><rect width="640" height="${fix(y + 12, 0)}" fill="#fff"/>${g}</svg>`; })() };
    },
    about: {
      seo: 'Type Scale Calculator: Font Sizes in rem',
      intro: 'A type scale calculator that builds matching font sizes from a base and a ratio, with rem values, line heights, a preview and CSS variables.',
      notes: ['Each step is the one below times the ratio.', 'Small ratios suit apps and tables, larger ones suit magazines and landing pages.', 'Large text needs tighter lines, so the suggested line height shrinks as size grows.'],
      example: '16 px, ratio 1.25\n16, 20, 25, 31.25, 39.06 px',
      faq: [['Which ratio should I start with?', '1.2 for phones and 1.25 for the desktop.'], ['Where do the names come from?', 'From musical intervals. A perfect fourth is 4 to 3.'], ['Should sizes change with the screen?', 'Headlines yes. Use the clamp calculator for a smooth change.']],
    },
  },
  'golden-ratio-calculator': {
    lead: 'Longer part',
    fields: [pos('v', 'Length', 1000, { max: 1e15 }), select('k', 'It is the', [['w', 'Whole'], ['a', 'Longer part'], ['b', 'Shorter part']])],
    run: ({ n, s }) => {
      const p = (1 + Math.sqrt(5)) / 2;
      const a = s.k === 'w' ? n.v / p : s.k === 'a' ? n.v : n.v * p;
      const b = a / p;
      const r: [number, number][] = [];
      let [x, y, w, h, d] = [0, 0, 420, 420 / p, ''];
      let path = '';
      for (let i = 0; i < 9; i++) {
        const t = Math.min(w, h);
        const k = i % 4;
        const sx = k === 2 ? x + w - t : x;
        const sy = k === 3 ? y + h - t : y;
        d += `M${fix(sx, 1)} ${fix(sy, 1)}h${fix(t, 1)}v${fix(t, 1)}h-${fix(t, 1)}z`;
        const [p0, p1] = [[sx, sy + t, sx + t, sy], [sx, sy, sx + t, sy + t], [sx + t, sy, sx, sy + t], [sx + t, sy + t, sx, sy]][k].reduce<[string, string]>((q, v, j) => (j < 2 ? [`${q[0]}${fix(v, 1)} `, q[1]] : [q[0], `${q[1]}${fix(v, 1)} `]), ['', '']);
        path += `M${p0}A${fix(t, 1)} ${fix(t, 1)} 0 0 1 ${p1}`;
        r.push([t, t]);
        if (k === 0) { x += t; w -= t; } else if (k === 1) { y += t; h -= t; } else if (k === 2) w -= t; else h -= t;
      }
      return { rows: [['Whole', showNumber(fix(a + b, 6))], ['Longer part', showNumber(fix(a, 6))], ['Shorter part', showNumber(fix(b, 6))], ['Golden ratio φ', fix(p, 9)]], table: { caption: 'Further steps', head: ['Down', 'Up'], rows: Array.from({ length: 6 }, (_, i) => [showNumber(fix((a + b) / p ** (i + 1), 4)), showNumber(fix((a + b) * p ** (i + 1), 4))]) }, svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="-4 -4 428 268" width="428" height="268"><rect x="-4" y="-4" width="428" height="268" fill="#fff"/><path d="M0 0h420v${fix(420 / p, 1)}h-420z${d}" fill="none" stroke="#8a979d"/><path d="${path}" fill="none" stroke="#1f6f54" stroke-width="2.5"/></svg>` };
    },
    about: {
      seo: 'Golden Ratio Calculator with Spiral',
      intro: 'A golden ratio calculator that divides any length into the golden section, from the whole or either part, and draws the rectangle with its spiral.',
      notes: ['Two parts are in golden ratio if the whole is to the longer part as the longer is to the shorter.', 'φ = (1 + √5) ÷ 2 = 1.618034.', 'The longer part is about 61.8% of the whole, the shorter 38.2%.'],
      example: '1,000 as the whole\n618.033989 and 381.966011',
      faq: [['Do people really find it more beautiful?', 'Studies are divided. It is a handy starting point, not a law.'], ['What does it have to do with Fibonacci?', 'Neighbouring Fibonacci numbers come ever closer to this ratio: 21 ÷ 13 = 1.615.'], ['Did the Greeks build the Parthenon by it?', 'There is no proof. Many such stories came up in the 19th century.']],
    },
  },
  'ppi-calculator': {
    fields: [num('w', 'Width (pixels)', 1920, { min: 1, max: 1e6, int: true }), num('h', 'Height (pixels)', 1080, { min: 1, max: 1e6, int: true }), pos('d', 'Diagonal (inches)', 24, { max: 10000 })],
    run: ({ n }) => {
      const diag = Math.hypot(n.w, n.h);
      const ppi = diag / n.d;
      const [w, h] = [n.w / ppi, n.h / ppi];
      return { rows: [['Pixels per inch', fix(ppi, 2)], ['Pixels per cm', fix(ppi / 2.54, 2)], ['Size of a pixel', unit(25.4 / ppi, 'mm', 4)], ['Screen size', `${fix(w * 2.54, 1)} × ${fix(h * 2.54, 1)} cm (${fix(w, 2)} × ${fix(h, 2)} in)`], ['Area', unit(w * h * 6.4516, 'cm²', 1)], ['Pixels in total', unit((n.w * n.h) / 1e6, 'megapixels', 2)], ['Looks sharp from', unit((2.54 / ppi) / Math.tan(Math.PI / 10800), 'cm', 0)]], note: ppi < 80 ? 'Single pixels are easy to see at a desk.' : undefined };
    },
    about: {
      seo: 'PPI Calculator: Pixel Density of a Screen',
      intro: 'A PPI calculator that finds the pixel density of any screen from resolution and diagonal, with its real width and height and the distance to look from.',
      notes: ['PPI = √(width² + height²) ÷ diagonal in inches.', 'From the distance given, normal eyes can no longer make out single pixels.', 'Curved screens are measured flat.'],
      example: '1920 × 1080, 24 inches\n91.79 PPI',
      faq: [['What is a good PPI?', 'About 90 to 110 for a desk without scaling, 140 and more for very sharp text, over 300 for phones.'], ['Is PPI the same as DPI?', 'PPI counts pixels on screens, DPI the dots of printers. Many people use them as one.'], ['Is 4K worth it at 27 inches?', 'It gives 163 PPI compared with 109 at 1440p, which you notice in text.']],
    },
  },
  'css-triangle-generator': {
    fields: [select('d', 'Points', [['up', 'Up'], ['right', 'Right'], ['down', 'Down'], ['left', 'Left'], ['tl', 'Top left corner'], ['tr', 'Top right corner'], ['bl', 'Bottom left corner'], ['br', 'Bottom right corner']]), px('w', 'Width (px)', 120, 1, 1000), px('h', 'Height (px)', 90, 1, 1000), color('c', 'Colour', '#1F6F54')],
    run: ({ n, s }) => {
      const p = { up: '50% 0, 100% 100%, 0 100%', right: '0 0, 100% 50%, 0 100%', down: '0 0, 100% 0, 50% 100%', left: '100% 0, 100% 100%, 0 50%', tl: '0 0, 100% 0, 0 100%', tr: '0 0, 100% 0, 100% 100%', bl: '0 0, 100% 100%, 0 100%', br: '100% 0, 100% 100%, 0 100%' }[s.d]!;
      const o = { width: `${n.w}px`, height: `${n.h}px`, background: s.c, clipPath: `polygon(${p})` };
      const half = (v: number) => `${fix(v / 2, 2)}px solid transparent`;
      const old = ({ up: { borderLeft: half(n.w), borderRight: half(n.w), borderBottom: `${n.h}px solid ${s.c}` }, down: { borderLeft: half(n.w), borderRight: half(n.w), borderTop: `${n.h}px solid ${s.c}` }, left: { borderTop: half(n.h), borderBottom: half(n.h), borderRight: `${n.w}px solid ${s.c}` }, right: { borderTop: half(n.h), borderBottom: half(n.h), borderLeft: `${n.w}px solid ${s.c}` }, tl: { borderTop: `${n.h}px solid ${s.c}`, borderRight: `${n.w}px solid transparent` }, tr: { borderTop: `${n.h}px solid ${s.c}`, borderLeft: `${n.w}px solid transparent` }, bl: { borderBottom: `${n.h}px solid ${s.c}`, borderRight: `${n.w}px solid transparent` }, br: { borderBottom: `${n.h}px solid ${s.c}`, borderLeft: `${n.w}px solid transparent` } } as Record<string, Record<string, string>>)[s.d];
      return { css: o, text: `${css(o, '.triangle')}\n\n/* The old way, with borders */\n${css({ width: '0', height: '0', ...old }, '.triangle-border')}`, textLabel: 'CSS' };
    },
    about: {
      seo: 'CSS Triangle Generator: Clip-Path or Borders',
      intro: 'A CSS triangle generator for arrows, tooltips and corners in eight directions and any size, with modern clip-path code and the border version.',
      notes: ['The clip-path version can hold gradients and pictures and is easy to resize.', 'The border version works in every browser ever made, but only in one colour.', 'For an even-sided triangle make the height 86.6% of the width.'],
      example: 'Up, 120 by 90 px\nclip-path: polygon(50% 0, 100% 100%, 0 100%);',
      faq: [['How do I add an arrow to a tooltip?', 'Put the code on `.tooltip::after` with `content: ""` and `position: absolute`.'], ['Can the triangle have a shadow?', 'Use `filter: drop-shadow()` on the parent element.'], ['How do I turn it freely?', 'Add `rotate: 30deg;` to it.']],
    },
  },
  'css-pattern-generator': {
    fields: [select('p', 'Pattern', [['dots', 'Dots'], ['grid', 'Grid'], ['stripes', 'Diagonal stripes'], ['lines', 'Horizontal lines'], ['check', 'Checkerboard'], ['zigzag', 'Zigzag'], ['cross', 'Crosshatch'], ['tri', 'Triangles']]), color('a', 'Pattern colour', '#7FB8A4'), color('b', 'Background', '#F4F8F6'), px('s', 'Size (px)', 24, 2, 300), px('t', 'Thickness (px)', 2, 0.5, 100)],
    run: ({ n, s }) => {
      const [a, b, z, t] = [s.a, s.b, n.s, Math.min(n.t, n.s / 2)];
      const P: Record<string, [string, string?, string?]> = {
        dots: [`radial-gradient(${a} ${t}px, transparent ${fix(t + 0.5, 2)}px)`, `${z}px ${z}px`],
        grid: [`linear-gradient(${a} ${t}px, transparent ${t}px), linear-gradient(90deg, ${a} ${t}px, transparent ${t}px)`, `${z}px ${z}px`],
        stripes: [`repeating-linear-gradient(45deg, ${a} 0 ${t}px, transparent ${t}px ${z}px)`],
        lines: [`repeating-linear-gradient(${a} 0 ${t}px, transparent ${t}px ${z}px)`],
        check: [`conic-gradient(${a} 25%, transparent 0 50%, ${a} 0 75%, transparent 0)`, `${z}px ${z}px`],
        zigzag: [`linear-gradient(135deg, ${a} 25%, transparent 25%), linear-gradient(225deg, ${a} 25%, transparent 25%), linear-gradient(45deg, ${a} 25%, transparent 25%), linear-gradient(315deg, ${a} 25%, transparent 25%)`, `${z}px ${z}px`, `${fix(z / 2, 2)}px 0, ${fix(z / 2, 2)}px 0, 0 0, 0 0`],
        cross: [`repeating-linear-gradient(45deg, ${a} 0 ${t}px, transparent ${t}px ${z}px), repeating-linear-gradient(-45deg, ${a} 0 ${t}px, transparent ${t}px ${z}px)`],
        tri: [`linear-gradient(45deg, ${a} 50%, transparent 50%)`, `${z}px ${z}px`],
      };
      const [img, size, at] = P[s.p];
      const o: Record<string, string> = { backgroundColor: b, backgroundImage: img, ...(size ? { backgroundSize: size } : {}), ...(at ? { backgroundPosition: at } : {}) };
      return { css: { ...o, width: '100%', height: '200px' }, text: css(o), textLabel: 'CSS' };
    },
    about: {
      seo: 'CSS Pattern Generator: Dots, Grid, Stripes',
      intro: 'A CSS pattern generator for dots, grids, stripes, checks, zigzags and more, made of gradients only, so there is no image to load.',
      notes: ['Patterns are drawn by the browser, stay sharp at any zoom and weigh a few bytes.', 'Size is the distance between repeats, and thickness that of lines and dots. Checks, zigzags and triangles have none.', 'Keep the contrast low behind text.'],
      example: 'Dots, 24 px\nradial-gradient(#7FB8A4 2px, transparent 2.5px)',
      faq: [['Can I combine two patterns?', 'Yes, list both gradients with a comma, and their sizes in the same order.'], ['How do I fade the pattern out?', 'Add `mask-image: linear-gradient(black, transparent);`.'], ['Will it print?', 'Browsers leave out backgrounds unless people tick “Background graphics”.']],
    },
  },
  'svg-wave-generator': {
    fields: [num('n', 'Waves', 3, { min: 1, max: 20, int: true }), num('l', 'Layers', 3, { min: 1, max: 6, int: true }), px('h', 'Height (px)', 200, 20, 1000), num('a', 'How wild (%)', 60, { min: 0, max: 100 }), color('c', 'Colour', '#1F6F54'), check('f', 'Upside down', false)],
    action: 'New wave',
    run: ({ n, s, b }) => {
      const W = 1440;
      const r = () => randomInt(1001) / 1000;
      const layer = (k: number) => {
        const base = n.h * (0.25 + (0.5 * (k + 1)) / (n.l + 1));
        const amp = n.h * 0.24 * (n.a / 100);
        const pts = Array.from({ length: n.n * 2 + 1 }, (_, i) => [(i / (n.n * 2)) * W, base + (i % 2 ? 1 : -1) * amp * (0.4 + 0.6 * r())]);
        let d = `M0 ${fix(pts[0][1], 1)}`;
        for (let i = 1; i < pts.length; i++) { const m = (pts[i - 1][0] + pts[i][0]) / 2; d += `C${fix(m, 1)} ${fix(pts[i - 1][1], 1)} ${fix(m, 1)} ${fix(pts[i][1], 1)} ${fix(pts[i][0], 1)} ${fix(pts[i][1], 1)}`; }
        return `<path d="${d}V${n.h}H0Z" fill="${s.c}" fill-opacity="${fix(n.l === 1 ? 1 : 0.35 + (0.65 * k) / (n.l - 1), 2)}"/>`;
      };
      const body = Array.from({ length: n.l }, (_, k) => layer(k)).join('');
      const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${n.h}" width="${W}" height="${n.h}" preserveAspectRatio="none">${b.f ? `<g transform="rotate(180 ${W / 2} ${n.h / 2})">${body}</g>` : body}</svg>`;
      return { svg, text: svg, textLabel: 'SVG code' };
    },
    about: {
      seo: 'SVG Wave Generator for Section Dividers',
      intro: 'An SVG wave generator that makes smooth random waves in up to six layers as dividers between sections, small enough to paste right into HTML.',
      notes: ['Each click makes a new wave. Copy one you like before you go on.', 'The picture stretches to any width. Set `width: 100%` and a height in CSS.', 'Give the last layer the colour of the next section, so that they flow into each other.'],
      example: '3 waves, 3 layers\nAn SVG of under 1 kB',
      faq: [['How do I put it between two sections?', 'Paste the SVG at the end of the first one with `display: block; width: 100%;`.'], ['Why do I see a thin line below it?', 'Inline pictures leave room for letters. `display: block` removes it.'], ['Can I use it as a background?', 'Yes, turn it into a data URL with the data URL generator.']],
    },
  },
  'svg-blob-generator': {
    fields: [num('n', 'Points', 6, { min: 3, max: 30, int: true }), num('r', 'How irregular (%)', 40, { min: 0, max: 100 }), color('a', 'Colour', '#1F6F54'), color('b', 'Second colour', '#7FD1B0'), check('g', 'Gradient', true), num('z', 'Size (px)', 400, { min: 16, max: 4000, int: true })],
    action: 'New blob',
    run: ({ n, s, b }) => {
      const p = Array.from({ length: n.n }, (_, i): [number, number] => { const a = (i / n.n) * 2 * Math.PI; const q = 90 * (1 - (n.r / 100) * 0.7 * (randomInt(1001) / 1000)); return [100 + q * Math.cos(a), 100 + q * Math.sin(a)]; });
      // Closed Catmull–Rom spline, written as cubic curves.
      const at = (i: number) => p[((i % n.n) + n.n) % n.n];
      const k = n.n < 5 ? 0.25 : 1 / 6;
      const f = (v: number) => fix(v, 1);
      const d = `M${f(p[0][0])} ${f(p[0][1])}${p.map((_, i) => { const [a, c, e, g] = [at(i - 1), at(i), at(i + 1), at(i + 2)]; return `C${f(c[0] + (e[0] - a[0]) * k)} ${f(c[1] + (e[1] - a[1]) * k)} ${f(e[0] - (g[0] - c[0]) * k)} ${f(e[1] - (g[1] - c[1]) * k)} ${f(e[0])} ${f(e[1])}`; }).join('')}Z`;
      const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 200" width="${n.z}" height="${n.z}">${b.g ? `<defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop stop-color="${s.a}"/><stop offset="1" stop-color="${s.b}"/></linearGradient></defs>` : ''}<path d="${d}" fill="${b.g ? 'url(#g)' : s.a}"/></svg>`;
      return { svg, text: svg, textLabel: 'SVG code' };
    },
    about: {
      seo: 'SVG Blob Generator: Organic Shapes',
      intro: 'An SVG blob generator for soft organic shapes behind photos and headlines, with gradient, any number of points and a download in one click.',
      notes: ['More points make more bumps, and more irregularity makes deeper ones.', 'The curve is smooth all the way round, without a visible start.', 'If you place several gradients on one page, give each its own id instead of `g`.'],
      example: '6 points, 40%\nA soft round shape',
      faq: [['How do I cut a photo into this shape?', 'Use the path in a `clipPath` element, or as a mask in your design program.'], ['Can I animate it?', 'Make two blobs with the same number of points and change the `d` property in CSS.'], ['May I use the shapes in my work?', 'Yes, freely. They are made at random for you.']],
    },
  },
  'placeholder-image-generator': {
    fields: [num('w', 'Width (px)', 600, { min: 1, max: 10000, int: true }), num('h', 'Height (px)', 400, { min: 1, max: 10000, int: true }), text('t', 'Text', '', { optional: true, hint: 'Blank for the size.' }), color('b', 'Background', '#D9E3E0'), color('f', 'Text colour', '#4E5F5A')],
    run: ({ n, s }) => {
      const t = s.t.trim() || `${n.w} × ${n.h}`;
      const size = Math.max(4, Math.min(n.h * 0.4, (n.w * 0.85) / Math.max(4, [...t].length * 0.58), 160));
      const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${n.w}" height="${n.h}" viewBox="0 0 ${n.w} ${n.h}"><rect width="100%" height="100%" fill="${s.b}"/><text x="50%" y="50%" dy=".35em" text-anchor="middle" font-family="sans-serif" font-size="${fix(size, 1)}" fill="${s.f}">${escapeXml(t.slice(0, 200))}</text></svg>`;
      const uri = `data:image/svg+xml,${encodeURIComponent(svg.replace(/[\ud800-\udfff]/gu, '')).replace(/%20/g, ' ').replace(/%3D/g, '=').replace(/%2F/g, '/').replace(/%3A/g, ':').replace(/%22/g, "'")}`;
      return { svg, text: `<img src="${uri}" width="${n.w}" height="${n.h}" alt="">`, textLabel: 'HTML, without any request' };
    },
    about: {
      seo: 'Placeholder Image Generator (SVG, No Service)',
      intro: 'A placeholder image generator for mock-ups in any size, colour and text, as an SVG file or as an img tag that needs no outside service.',
      notes: ['The img tag carries the whole picture inside itself, so it works offline and never breaks.', 'The text shrinks to fit the width.', 'Width and height are set, so the page does not jump while loading.'],
      example: '600 by 400\nA grey picture with “600 × 400”',
      faq: [['Can I get a PNG?', 'Download the SVG and turn it into a PNG with the SVG to PNG converter.'], ['Why not use a placeholder website?', 'Such services slow pages down and sometimes vanish, and with them all your pictures.'], ['Which sizes are common?', '1200 × 630 for shared links, 1080 × 1080 for square posts and 1920 × 1080 for headers.']],
    },
  },
  'css-loader-generator': {
    fields: [select('k', 'Kind', [['ring', 'Ring'], ['dots', 'Three dots'], ['bars', 'Bars'], ['pulse', 'Pulse'], ['line', 'Sliding line']]), color('c', 'Colour', '#1F6F54'), px('s', 'Size (px)', 48, 8, 400), num('t', 'One round (s)', 1, { min: 0.1, max: 20 })],
    run: ({ n, s }) => {
      const [c, z, t] = [s.c, n.s, n.t];
      const w = Math.max(2, Math.round(z / 10));
      const f = (v: number) => fix(v, 2);
      const A: Record<string, [string, string]> = {
        ring: [`  width: ${z}px;\n  height: ${z}px;\n  border: ${w}px solid ${rgba(c, 0.2)};\n  border-top-color: ${c};\n  border-radius: 50%;\n  animation: loader ${t}s linear infinite;`, '  to { rotate: 1turn; }'],
        dots: [`  width: ${z}px;\n  aspect-ratio: 3;\n  background: radial-gradient(closest-side, ${c} 90%, transparent) 0 / 33.34% 100% repeat-x;\n  clip-path: inset(0 100% 0 0);\n  animation: loader ${t}s steps(4) infinite;`, '  to { clip-path: inset(0 -34% 0 0); }'],
        bars: [`  width: ${z}px;\n  aspect-ratio: 1;\n  --b: no-repeat linear-gradient(${c} 0 0);\n  background: var(--b) 0 50%, var(--b) 50% 50%, var(--b) 100% 50%;\n  background-size: 20% 50%;\n  animation: loader ${t}s linear infinite;`, '  20% { background-size: 20% 100%, 20% 50%, 20% 50%; }\n  40% { background-size: 20% 50%, 20% 100%, 20% 50%; }\n  60% { background-size: 20% 50%, 20% 50%, 20% 100%; }'],
        pulse: [`  width: ${z}px;\n  height: ${z}px;\n  border-radius: 50%;\n  background: ${c};\n  animation: loader ${t}s ease-out infinite;`, '  from { scale: 0; opacity: 1; }\n  to { scale: 1; opacity: 0; }'],
        line: [`  width: ${z * 3}px;\n  height: ${w}px;\n  border-radius: ${w}px;\n  background: linear-gradient(${c} 0 0) no-repeat 0 / 30% 100% ${rgba(c, 0.2)};\n  animation: loader ${t}s ease-in-out infinite alternate;`, '  to { background-position: 100%; }'],
      };
      const [a, k] = A[s.k];
      const anim = (at: string, v: string) => `<animate attributeName="${at}" values="${v}" dur="${t}s" repeatCount="indefinite"/>`;
      const h = z / 2;
      const S: Record<string, [number, number, string]> = {
        ring: [z, z, `<circle cx="${h}" cy="${h}" r="${f(h - w / 2)}" fill="none" stroke="${c}" stroke-opacity=".2" stroke-width="${w}"/><path d="M${f(h - (h - w / 2) * 0.7071)} ${f(h - (h - w / 2) * 0.7071)}A${f(h - w / 2)} ${f(h - w / 2)} 0 0 1 ${f(h + (h - w / 2) * 0.7071)} ${f(h - (h - w / 2) * 0.7071)}" fill="none" stroke="${c}" stroke-width="${w}"><animateTransform attributeName="transform" type="rotate" from="0 ${h} ${h}" to="360 ${h} ${h}" dur="${t}s" repeatCount="indefinite"/></path>`],
        dots: [z, z / 3, [0, 1, 2].map((i) => `<circle cx="${f((z / 3) * (i + 0.5))}" cy="${f(z / 6)}" r="${f(z / 6.6)}" fill="${c}"><animate attributeName="opacity" values="${[0, 1, 2, 3].map((j) => (j > i ? 1 : 0)).join(';')}" calcMode="discrete" dur="${t}s" repeatCount="indefinite"/></circle>`).join('')],
        bars: [z, z, [0, 1, 2].map((i) => `<rect x="${f(z * 0.4 * i)}" y="${f(z * 0.25)}" width="${f(z * 0.2)}" height="${f(z * 0.5)}" fill="${c}">${anim('height', [0, 1, 2, 3, 4, 5].map((j) => f(j === i + 1 ? z : z * 0.5)).join(';'))}${anim('y', [0, 1, 2, 3, 4, 5].map((j) => f(j === i + 1 ? 0 : z * 0.25)).join(';'))}</rect>`).join('')],
        pulse: [z, z, `<circle cx="${h}" cy="${h}" fill="${c}">${anim('r', `0;${h}`)}${anim('opacity', '1;0')}</circle>`],
        line: [z * 3, w, `<rect width="${z * 3}" height="${w}" rx="${w / 2}" fill="${c}" fill-opacity=".2"/><rect width="${f(z * 0.9)}" height="${w}" rx="${w / 2}" fill="${c}">${`<animate attributeName="x" values="0;${f(z * 2.1)};0" dur="${t * 2}s" repeatCount="indefinite"/>`}</rect>`],
      };
      const [W, H, body] = S[s.k];
      return { svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${f(W)} ${f(H)}" width="${f(W)}" height="${f(H)}">${body}</svg>`, text: `<div class="loader" role="status" aria-label="Loading"></div>\n\n.loader {\n${a}\n}\n@keyframes loader {\n${k}\n}\n@media (prefers-reduced-motion: reduce) {\n  .loader { animation-duration: ${f(t * 4)}s; }\n}`, textLabel: 'HTML and CSS' };
    },
    about: {
      seo: 'CSS Loader Generator: Spinners in One Div',
      intro: 'A CSS loader generator for spinners, dots, bars and progress lines made of a single element, with your colour, size and speed, or as animated SVG.',
      notes: ['The CSS needs one empty div and no pictures or scripts.', 'The preview is an SVG with the same look. Download it if you need a file.', 'People who asked their system for less motion get a slower version.'],
      example: 'Ring, 48 px\nA spinner in 12 lines of CSS',
      faq: [['When should I show a loader?', 'Only if something takes longer than about half a second. Shorter ones just flicker.'], ['What do screen readers say?', '“Loading”, thanks to the role and label in the code.'], ['Is a skeleton better?', 'For whole pages often yes. For a button a small ring is enough.']],
    },
  },
};

export default specs;
