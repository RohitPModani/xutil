// Colour values were checked against the CSS Color 4 formulas in Python.
const near = (label, want, tol) => (o) => { const v = o.rows.find(([l]) => l === label)?.[1]; const got = parseFloat(String(v?.show ?? v).replace(/,/g, '')); return Math.abs(got - want) <= tol || `${label}: got ${got}`; };
const css = (k, re) => (o) => re.test(o.css[k]) || `${k}: ${o.css[k]}`;
export default {
  'color-converter': [[{}, { Hex: '#1F6F54', CMYK: 'cmyk(72%, 0%, 24%, 56%)' }], ...['#663399', 'rebecca purple', 'hsl(270 50% 40%)', 'hsv(270, 66.7%, 60%)', '102, 51, 153', 'cmyk(33.33% 66.67% 0% 40%)', 'oklch(44.03% 0.1603 303.37)'].map((c) => [{ c }, { Hex: '#663399' }]), [{ c: '#f00' }, { OKLCH: 'oklch(62.8% 0.258 29.2)' }], [{ c: 'nocolour' }, { error: /Enter a colour/ }]],
  'color-shades-generator': [[{}, { 'Your colour is step': 700, count: 11 }], [{ f: 'json', n: 'My Blue!' }, (o) => Object.keys(JSON.parse(o.text)['my-blue']).length === 11], [{ c: 'white' }, { 'Your colour is step': 50 }]],
  'color-mixer': [[{ a: '#000', b: '#fff' }, { 'Mixed colour': '#636363' }], [{ a: '#000', b: '#fff', m: 'srgb' }, { 'Mixed colour': '#808080' }], [{ a: '#000', b: '#fff', m: 'lin' }, { 'Mixed colour': '#BCBCBC' }], [{ p: 0 }, { 'Mixed colour': '#0055FF' }]],
  'color-harmony-generator': [[{ c: 'red', h: 't' }, { text: '--color-1: #FF0000;\n--color-2: #00FF00;\n--color-3: #0000FF;' }], [{ c: 'red' }, { 'Colour 2': '#00FFFF, 180°' }], [{ c: 'grey' }, { note: /nearly grey/ }], [{ h: 'm' }, { 'Colour 3': '#1F6F54' }]],
  'color-blindness-simulator': [[{}, { 'Hard to tell apart': '2 pairs' }], [{ c: '#fff,#000' }, { 'Hard to tell apart': 'None', table: { 0: [null, '#FFFFFF', '#000000'] } }], [{ c: 'rgb(255, 0, 0), blue' }, (o) => o.table.head[1] === '#FF0000']],
  'color-name-finder': [[{ c: '#ff6347' }, { 'Closest name': 'tomato', 'In words': 'Red' }], [{}, { 'Closest name': 'lightseagreen' }], [{ c: '#111' }, { 'In words': 'Dark grey' }]],
  'random-color-generator': [[{ n: 100, m: 'any' }, (o) => o.text.split('\n').every((x) => /^#[0-9A-F]{6}$/.test(x)) && o.text.split('\n').length === 100], [{ n: 1 }, { count: 1 }]],
  'color-temperature-converter': [[{}, { Mired: 370.4, Like: 'Warm white bulb' }], [{ k: 6500 }, (o) => o.swatches[0].hex.match(/../g) && ['R', 'G', 'B'].every((_, i) => parseInt(o.swatches[0].hex.slice(1 + i * 2, 3 + i * 2), 16) > 245)]],
  'clip-path-generator': [[{ s: 'poly' }, { text: 'clip-path: polygon(50% 0%, 93.3% 25%, 93.3% 75%, 50% 100%, 6.7% 75%, 6.7% 25%);' }], [{ s: 'star', n: 5 }, (o) => o.text.split(',').length === 10], [{}, css('clipPath', /^polygon/)]],
  'border-radius-generator': [[{ a: 16, b: 16, c: 16, d: 16, u: 'px' }, { text: 'border-radius: 16px;' }], [{ a: 10, b: 20, c: 10, d: 20, o: '' }, { text: 'border-radius: 10% 20%;' }], [{ a: 0, b: 0, c: 0, d: 5, u: 'px' }, { text: 'border-radius: 0 0 0 5px;' }], [{ a: 101 }, { error: /up to 100/ }]],
  'text-shadow-generator': [[{}, { text: /text-shadow: 3px 3px 4px #7FB8A4;/, cssText: 'Hello' }], [{ p: 'l', b: 3 }, { text: /1px 1px 0 #7FB8A4, 2px 2px 0 #7FB8A4, 3px 3px 0/ }]],
  'glassmorphism-generator': [[{}, { text: /-webkit-backdrop-filter: blur\(12px\) saturate\(160%\);\n {2}backdrop-filter/ }]],
  'neumorphism-generator': [[{}, { text: /box-shadow: 10px 10px 20px #BEC3C9, -10px -10px 20px/ }], [{ s: 'p', l: 'br' }, { text: /inset -10px -10px/ }], [{ c: '#ffffff' }, { note: /nearly white/ }]],
  'cubic-bezier-generator': [[{}, near('Halfway through the time', 80.24, 0.1)], [{ p: 'own', a: 0, b: 0, c: 1, d: 1 }, near('Halfway through the time', 50, 0.01)], [{ p: '.34,1.56,.64,1' }, (o) => parseFloat(o.rows[1][1].show ?? o.rows[1][1]) > 105]],
  'css-clamp-calculator': [[{}, { text: 'font-size: clamp(1rem, 0.7955rem + 0.9091vw, 1.5rem);', table: { 4: [768, 19.71] } }], [{ a: 24, b: 16 }, { text: 'font-size: clamp(1rem, 1.7045rem - 0.9091vw, 1.5rem);' }], [{ w: 300 }, { error: /wider/ }]],
  'type-scale-calculator': [[{}, { table: { 0: [6, 'h1', 61.04, 3.8147], 6: [0, 'body', 16, 1] } }]],
  'golden-ratio-calculator': [[{}, { 'Longer part': '618.033989', 'Shorter part': '381.966011' }], [{ v: 10, k: 'b' }, { 'Longer part': '16.18034' }]],
  'ppi-calculator': [[{}, { 'Pixels per inch': 91.79 }], [{ w: 2560, h: 1440, d: 27 }, { 'Pixels per inch': 108.79 }]],
  'css-triangle-generator': [[{}, { text: /border-bottom: 90px solid #1F6F54/ }], [{ d: 'tl' }, { text: /border-top: 90px solid #1F6F54;\n {2}border-right: 120px solid transparent/ }]],
  'css-pattern-generator': [[{}, { text: /radial-gradient\(#7FB8A4 2px, transparent 2.5px\)/ }], [{ p: 'zigzag' }, css('backgroundPosition', /^12px 0/)]],
  'svg-wave-generator': [[{ n: 20, l: 6 }, (o) => (o.svg.match(/<path/g).length === 6 && o.text === o.svg)]],
  'svg-blob-generator': [[{ n: 3, r: 0, g: '' }, (o) => (o.svg.match(/C/g).length === 3 && !o.svg.includes('gradient'))]],
  'placeholder-image-generator': [[{ t: `It's "me" <b> 👋` }, (o) => { const uri = o.text.match(/^<img src="([^"]*)" width="600"/)[1]; const s = decodeURIComponent(uri.slice(19)); return /<text/.test(s) && !/<b>/.test(s) && (s.match(/'/g).length % 2 === 0); }]],
  'css-loader-generator': ['ring', 'dots', 'bars', 'pulse', 'line'].map((k) => [{ k }, (o) => /@keyframes loader/.test(o.text) && /<animate/.test(o.svg)]),
};
