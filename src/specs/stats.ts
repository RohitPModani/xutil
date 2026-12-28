import { calc } from './engineering';
import { area, check, escapeXml, fix, linesOf, money, num, numberList, percent, pos, select, showNumber, text, unit, type Cell, type FieldDef, type Specs } from './engine';
import { betaInc, frame, HUES, lnFact, normalCdf, normalInv, plot } from './math';
import { compile } from '../utils/expression';
import { tidy } from '../utils/numberInput';

const COLOURS = ['#2459b5', '#d2542f', '#2e8b57', '#a05fb8', '#c28a00', '#1b8f9e', '#b83b6b', '#5b7a1f', '#6b6f76', '#8c5a3c'];
const sum = (a: number[]) => a.reduce((x, y) => x + y, 0);
const mean = (a: number[]) => sum(a) / a.length;
const lnChoose = (n: number, k: number) => (k < 0 || k > n ? -Infinity : lnFact(n) - lnFact(k) - lnFact(n - k));
/** A chance that never leaves 0 to 1 by rounding. */
const p01 = (x: number) => Math.min(1, Math.max(0, x));
const chance = (x: number): Cell => { const p = p01(x); return p > 0 && p < 1e-4 ? { show: p.toExponential(3), copy: String(p) } : { show: String(fix(p, 6)), copy: String(tidy(p)) }; };
const verdict = (p: number) => (p < 0.05 ? 'Yes, at the 5% level' : 'No, chance alone can explain it');

/** "Apples 12" or "Apples, 12" on each line. */
const pairs = (source: string, { max = 60, negative = false } = {}): [string, number][] => {
  const list = linesOf(source).filter((l) => l.trim()).map((l, i): [string, number] => {
    const m = /^(.*?)[\s,;:=\t]*([-−]?\d[\d,]*(?:\.\d+)?|[-−]?\.\d+)\s*%?\s*$/.exec(l);
    if (!m) throw new Error(`Line ${i + 1} has no number at the end. Write a name and a number, such as Apples 12.`);
    const v = Number(m[2].replace(/,/g, '').replace('−', '-'));
    if (!negative && v < 0) throw new Error(`Line ${i + 1} is negative. This chart needs values of zero or more.`);
    if (Math.abs(v) > 1e15) throw new Error(`The number on line ${i + 1} is too large.`);
    return [m[1].trim().slice(0, 60) || String(i + 1), v];
  });
  if (!list.length) throw new Error('Enter at least one line with a name and a number.');
  if (list.length > max) throw new Error(`Enter at most ${max} lines.`);
  return list;
};
const cut = (s: string, n: number) => escapeXml([...s].length > n ? `${[...s].slice(0, n - 1).join('')}…` : s);
const chart = (w: number, h: number, title: string, inner: string) =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}" font-family="sans-serif" font-size="13" fill="#33434b"><rect width="${w}" height="${h}" fill="#fff"/>${title ? `<text x="${w / 2}" y="26" text-anchor="middle" font-size="17" font-weight="600">${cut(title, 60)}</text>` : ''}${inner}</svg>`;
const titleField = (v = ''): FieldDef => text('t', 'Title', v, { optional: true });
const groupsOf = (source: string) => {
  const g = linesOf(source).filter((l) => l.trim()).map((l, i) => { const m = /^\s*([^\d:.,;-][^:]*):(.*)$/.exec(l); return { name: (m ? m[1].trim() : `Group ${i + 1}`).slice(0, 40), v: numberList(m ? m[2] : l, { max: 5000, what: 'values' }) }; });
  if (g.length < 2) throw new Error('Enter at least two groups, each on its own line.');
  if (g.length > 20) throw new Error('Enter at most 20 groups.');
  return g;
};
const quantile = (s: number[], q: number) => { const i = (s.length - 1) * q; const k = Math.floor(i); return s[k] + (i - k) * ((s[k + 1] ?? s[k]) - s[k]); };
const asc = (a: number[]) => [...a].sort((x, y) => x - y);

const specs: Specs = {
  /* ---- Charts ---- */
  'bar-chart-maker': {
    fields: [area('d', 'Names and values', 'Mon 12\nTue 19\nWed 8\nThu 15\nFri 22', { rows: 7, hint: 'One on each line.' }), titleField('Visitors'), select('s', 'Order', [['n', 'As entered'], ['d', 'Largest first'], ['a', 'Smallest first']]), select('c', 'Colours', [['1', 'One'], ['m', 'A different one for each']])],
    run: ({ s }) => {
      const d = pairs(s.d, { max: 40, negative: true });
      if (s.s !== 'n') d.sort((a, b) => (s.s === 'd' ? b[1] - a[1] : a[1] - b[1]));
      const [lo, hi] = [Math.min(0, ...d.map((x) => x[1])), Math.max(0, ...d.map((x) => x[1]))];
      const span = hi - lo || 1;
      const [L, W, row, top] = [150, 640, 30, s.t.trim() ? 44 : 14];
      const X = (v: number) => L + 60 * (lo < 0 ? 1 : 0) + ((v - lo) / span) * (W - L - 80 - (lo < 0 ? 60 : 0));
      const svg = chart(W, top + d.length * row + 12, s.t.trim(), d.map(([l, v], i) => {
        const y = top + i * row;
        const [a, b] = [X(Math.min(0, v)), X(Math.max(0, v))];
        return `<text x="${L - 10}" y="${y + 19}" text-anchor="end">${cut(l, 20)}</text><rect x="${fix(a)}" y="${y + 4}" width="${fix(Math.max(b - a, 0.5))}" height="${row - 8}" rx="3" fill="${COLOURS[s.c === 'm' ? i % 10 : 0]}"/><text x="${fix(v < 0 ? a - 6 : b + 6)}" y="${y + 19}"${v < 0 ? ' text-anchor="end"' : ''}>${showNumber(v)}</text>`;
      }).join(''));
      const total = sum(d.map((x) => x[1]));
      return { svg, rows: [['Total', tidy(total)], ['Average', tidy(total / d.length)], ['Largest', d.reduce((a, b) => (b[1] > a[1] ? b : a))[0]]] };
    },
    about: {
      seo: 'Bar Chart Maker: Free, Online, Download SVG',
      intro: 'Make a bar chart from a list of names and numbers, sort it, add a title and download it as a picture for a report, slide or homework.',
      notes: ['Paste two columns from a spreadsheet. The last number on each line is the value.', 'The bars always start at zero, so their lengths compare honestly.', 'Up to 40 bars, negative values included.'],
      example: 'Mon 12, Tue 19, Wed 8\nthree bars',
      faq: [['Bar chart or pie chart?', 'Bars, nearly always. Lengths are easier to compare than angles.'], ['Is my data uploaded?', 'No. The chart is drawn in your browser.'], ['Can I edit it later?', 'Yes. SVG opens in Inkscape, Illustrator and Figma.']],
    },
  },
  'pie-chart-maker': {
    fields: [area('d', 'Names and values', 'Rent 900\nFood 450\nTravel 200\nFun 150\nSavings 300', { rows: 7, hint: 'One on each line.' }), titleField('Monthly spending'), check('r', 'Ring (doughnut)')],
    run: ({ s, b }) => {
      const d = pairs(s.d, { max: 20 }).filter((x) => x[1] > 0);
      const total = sum(d.map((x) => x[1]));
      if (!(total > 0)) throw new Error('At least one value must be above zero.');
      const top = s.t.trim() ? 44 : 14;
      const [cx, cy, R] = [160, top + 140, 135];
      const at = (f: number, r: number) => `${fix(cx + r * Math.sin(2 * Math.PI * f))} ${fix(cy - r * Math.cos(2 * Math.PI * f))}`;
      let from = 0;
      const inner = d.map(([l, v], i) => {
        const f = v / total;
        const to = from + f;
        const fill = COLOURS[i % 10];
        const slice = d.length === 1 ? `<circle cx="${cx}" cy="${cy}" r="${R}" fill="${fill}"/>` : `<path d="M${cx} ${cy}L${at(from, R)}A${R} ${R} 0 ${f > 0.5 ? 1 : 0} 1 ${at(to, R)}Z" fill="${fill}" stroke="#fff" stroke-width="2"/>`;
        const y = top + 16 + i * 24;
        const inside = f >= 0.05 ? `<text x="${at((from + to) / 2, b.r ? R * 0.78 : R * 0.68).replace(' ', '" y="')}" dy="5" text-anchor="middle" fill="#fff" font-weight="600">${fix(f * 100, 0)}%</text>` : '';
        from = to;
        return [slice, `${inside}<rect x="330" y="${y - 11}" width="14" height="14" rx="3" fill="${fill}"/><text x="352" y="${y + 1}">${cut(l, 22)} · ${showNumber(v)} (${fix(f * 100, 1)}%)</text>`];
      });
      const svg = chart(640, Math.max(top + 290, top + 24 * d.length + 20), s.t.trim(), `${inner.map((x) => x[0]).join('')}${b.r ? `<circle cx="${cx}" cy="${cy}" r="${R * 0.55}" fill="#fff"/>` : ''}${inner.map((x) => x[1]).join('')}`);
      return { svg, table: { caption: 'Shares', head: ['Name', 'Value', 'Share', 'Angle'], rows: d.map(([l, v]): Cell[] => [l, v, percent((v / total) * 100, 2), unit((v / total) * 360, '°', 1)]) } };
    },
    about: {
      seo: 'Pie Chart Maker: Free, Online, Download SVG',
      intro: 'Make a pie or doughnut chart from names and numbers, with percentages worked out for you, and download it as a picture for reports or slides.',
      notes: ['The values need not add up to 100. Shares are worked out from the total.', 'The table gives the angle of each slice, for drawing by hand.', 'With more than six slices, a bar chart is easier to read.'],
      example: 'Rent 900, Food 450, ...\n45%, 22.5%, ...',
      faq: [['Can values be negative?', 'No. A slice cannot be less than nothing.'], ['How do I group small slices?', 'Add them up and call the line Other.'], ['Is my data uploaded?', 'No. The chart is drawn in your browser.']],
    },
  },
  'line-chart-maker': {
    fields: [area('d', 'Table', 'Month,2024,2025\nJan,12,15\nFeb,14,18\nMar,13,21\nApr,17,24\nMay,21,26', { rows: 8, hint: 'Labels in the first column, a line in each further one.' }), titleField('Sales'), check('z', 'Start at zero', true)],
    run: ({ s, b }) => {
      const rows = linesOf(s.d).filter((l) => l.trim()).map((l) => l.split(/[,;\t]/).map((c) => c.trim()));
      if (rows.length < 3) throw new Error('Enter a heading and at least two more lines.');
      if (rows.length > 501) throw new Error('Enter at most 500 lines.');
      const [head, ...body] = rows;
      const k = head.length - 1;
      if (k < 1 || k > 8) throw new Error('Enter one to eight columns of numbers beside the labels, separated by commas.');
      const col = Array.from({ length: k }, (_, j) => body.map((r, i) => { const c = r[j + 1] ?? ''; const v = c === '' ? NaN : Number(c); if (c !== '' && !Number.isFinite(v)) throw new Error(`“${c.slice(0, 20)}” on line ${i + 2} is not a number.`); return v; }));
      const all = col.flat().filter(Number.isFinite);
      if (!all.length) throw new Error('There are no numbers in the table.');
      let [lo, hi] = [Math.min(...all), Math.max(...all)];
      if (b.z) [lo, hi] = [Math.min(0, lo), Math.max(0, hi)];
      if (lo === hi) hi = lo + 1;
      const step = 10 ** Math.floor(Math.log10((hi - lo) / 5));
      const nice = [1, 2, 5, 10].map((m) => m * step).find((m) => (hi - lo) / m <= 6)!;
      [lo, hi] = [Math.floor(lo / nice + 1e-9) * nice, Math.ceil(hi / nice - 1e-9) * nice];
      const [W, H, L, T, B] = [640, 380, 70, s.t.trim() ? 44 : 16, 56];
      const X = (i: number) => fix(L + (i / (body.length - 1)) * (W - L - 24));
      const Y = (v: number) => fix(H - B - ((v - lo) / (hi - lo)) * (H - T - B));
      const every = Math.ceil(body.length / 10);
      const grid = Array.from({ length: Math.round((hi - lo) / nice) + 1 }, (_, i) => lo + i * nice).map((v) => `<path d="M${L} ${Y(v)}H${W - 24}" stroke="#d9e3e7"/><text x="${L - 8}" y="${Y(v) + 4}" text-anchor="end">${showNumber(tidy(v))}</text>`).join('');
      const labels = body.map((r, i) => (i % every ? '' : `<text x="${X(i)}" y="${H - B + 20}" text-anchor="middle">${cut(r[0], 8)}</text>`)).join('');
      const lines = col.map((c, j) => {
        let pen = false;
        const d = c.map((v, i) => { if (!Number.isFinite(v)) { pen = false; return ''; } const m = `${pen ? 'L' : 'M'}${X(i)} ${Y(v)}`; pen = true; return m; }).join('');
        return `<path d="${d}" fill="none" stroke="${COLOURS[j]}" stroke-width="2.5" stroke-linejoin="round"/>${body.length <= 40 ? c.map((v, i) => (Number.isFinite(v) ? `<circle cx="${X(i)}" cy="${Y(v)}" r="3.5" fill="${COLOURS[j]}"/>` : '')).join('') : ''}<rect x="${L + (j % 4) * 140}" y="${H - 26 + Math.floor(j / 4) * 14 - (k > 4 ? 6 : 0)}" width="12" height="4" fill="${COLOURS[j]}"/><text x="${L + 18 + (j % 4) * 140}" y="${H - 20 + Math.floor(j / 4) * 14 - (k > 4 ? 6 : 0)}">${cut(head[j + 1] || `Line ${j + 1}`, 14)}</text>`;
      }).join('');
      return { svg: chart(W, H, s.t.trim(), grid + labels + lines), table: { caption: 'Summary', head: ['Line', 'Smallest', 'Average', 'Largest', 'Change'], rows: col.map((c, j): Cell[] => { const v = c.filter(Number.isFinite); return v.length ? [head[j + 1] || `Line ${j + 1}`, Math.min(...v), tidy(mean(v)), Math.max(...v), v[0] > 0 ? percent((v[v.length - 1] / v[0] - 1) * 100, 1) : '–'] : [head[j + 1] || `Line ${j + 1}`, '–', '–', '–', '–']; }) } };
    },
    about: {
      seo: 'Line Chart Maker: Free Line Graph, Download SVG',
      intro: 'Make a line graph from a small table with up to eight lines, a legend and a neat scale, and download it as a picture for a report or lesson.',
      notes: ['Copy the cells from a spreadsheet. Commas, semicolons and tabs all separate columns.', 'Leave a cell blank for a gap in the line.', 'Starting at zero shows real proportions. Turn it off to see small changes.'],
      example: 'Month,Sales\nJan,12\nFeb,14',
      faq: [['Are the points spaced by date?', 'No, evenly in the order of the lines. Use the scatter plot for uneven steps.'], ['How many points can I use?', '500 on each of eight lines.'], ['Is my data uploaded?', 'No. The chart is drawn in your browser.']],
    },
  },
  'scatter-plot-maker': {
    fields: [area('d', 'Points: x and y', '1 2.1\n2 3.9\n3 6.2\n4 7.8\n5 10.1\n6 11.7', { rows: 7, hint: 'One point on each line.' }), check('l', 'Draw the line of best fit', true)],
    run: ({ s, b }) => {
      const pts = linesOf(s.d).filter((l) => l.trim()).map((l, i) => { const v = numberList(l, { max: 1000 }); if (v.length !== 2) throw new Error(`Line ${i + 1} needs two numbers, x and y.`); return v; });
      if (pts.length < 2) throw new Error('Enter at least two points.');
      if (pts.length > 5000) throw new Error('Enter at most 5,000 points.');
      const [x, y] = [pts.map((p) => p[0]), pts.map((p) => p[1])];
      if ([...x, ...y].some((v) => Math.abs(v) > 1e12)) throw new Error('The numbers are too large to draw.');
      const pad = (v: number[]): [number, number] => { const [l, h] = [Math.min(...v), Math.max(...v)]; const e = (h - l) * 0.07 || 1; return [l - e, h + e]; };
      const [[x1, x2], [y1, y2]] = [pad(x), pad(y)];
      const [mx, my] = [mean(x), mean(y)];
      const sxx = sum(x.map((v) => (v - mx) ** 2));
      const syy = sum(y.map((v) => (v - my) ** 2));
      const sxy = sum(x.map((v, i) => (v - mx) * (y[i] - my)));
      const m = sxy / sxx;
      const c = my - m * mx;
      const line = b.l && sxx > 0;
      const svg = frame(x1, x2, y1, y2, (X, Y) => `${line ? `<path d="M${X(x1)} ${Y(m * x1 + c)}L${X(x2)} ${Y(m * x2 + c)}" stroke="${HUES[1]}" stroke-width="2"/>` : ''}${pts.map((p) => `<circle cx="${X(p[0])}" cy="${Y(p[1])}" r="${pts.length > 500 ? 2 : 4}" fill="${HUES[0]}" fill-opacity=".75"/>`).join('')}`);
      return { svg, rows: [['Points', pts.length], ...(sxx > 0 ? [['Line of best fit', `y = ${showNumber(Number(m.toPrecision(6)))}x ${c < 0 ? '−' : '+'} ${showNumber(Number(Math.abs(c).toPrecision(6)))}`] as [string, Cell]] : []), ['Correlation r', sxx > 0 && syy > 0 ? fix(sxy / Math.sqrt(sxx * syy), 6) : 'Cannot be worked out']] };
    },
    about: {
      seo: 'Scatter Plot Maker with Line of Best Fit',
      intro: 'Draw a scatter plot from pairs of numbers, with the line of best fit, its equation and the correlation, and download the picture as an SVG file.',
      notes: ['Paste two columns from a spreadsheet, x first.', 'The line keeps the squared distances upwards and downwards as small as possible.', 'Up to 5,000 points.'],
      example: '(1, 2.1) to (6, 11.7)\ny = 1.94857x + 0.146667',
      faq: [['What does r tell?', 'How close the points lie to a line: 1 or -1 is perfect, 0 is no straight relation.'], ['Does a high r prove a cause?', 'No. A third thing may drive both.'], ['Can I get confidence bands?', 'The linear regression calculator gives the errors of slope and intercept.']],
    },
  },
  'histogram-maker': {
    fields: [area('d', 'Numbers', '12 15 11 18 22 19 14 16 17 21 13 18 20 16 15 17 19 24 16 18', { rows: 4 }), num('k', 'Number of bars', '', { optional: true, int: true, min: 1, max: 100, hint: 'Leave blank for a good guess.' }), titleField()],
    run: ({ n, s }) => {
      const v = asc(numberList(s.d, { min: 2 }));
      const [lo, hi] = [v[0], v[v.length - 1]];
      if (hi - lo > 1e300) throw new Error('The numbers are too far apart.');
      const iqr = quantile(v, 0.75) - quantile(v, 0.25);
      const fd = iqr > 0 ? Math.ceil((hi - lo) / ((2 * iqr) / Math.cbrt(v.length))) : Math.ceil(Math.log2(v.length)) + 1;
      const k = Number.isNaN(n.k) ? (hi === lo ? 1 : Math.max(1, Math.min(60, fd))) : n.k;
      const w = (hi - lo || 1) / k;
      const from = hi === lo ? lo - 0.5 : lo;
      const bins = new Array<number>(k).fill(0);
      v.forEach((x) => bins[Math.min(k - 1, Math.max(0, Math.floor((x - from) / w + 1e-12)))]++);
      const top = Math.max(...bins);
      const [W, H, L, T] = [640, 340, 50, s.t.trim() ? 44 : 16];
      const X = (i: number) => L + (i / k) * (W - L - 20);
      const Y = (c: number) => H - 40 - (c / top) * (H - 40 - T);
      const every = Math.ceil((k + 1) / 9);
      const step = Math.max(1, Math.ceil(top / 5));
      const svg = chart(W, H, s.t.trim(), `${Array.from({ length: Math.floor(top / step) + 1 }, (_, i) => i * step).map((c) => `<path d="M${L} ${fix(Y(c))}H${W - 20}" stroke="#d9e3e7"/><text x="${L - 8}" y="${fix(Y(c) + 4)}" text-anchor="end">${c}</text>`).join('')}${bins.map((c, i) => `<rect x="${fix(X(i) + 0.5)}" y="${fix(Y(c))}" width="${fix(Math.max(0.5, X(1) - X(0) - 1))}" height="${fix(H - 40 - Y(c))}" fill="${COLOURS[0]}"/>`).join('')}${Array.from({ length: k + 1 }, (_, i) => (i % every ? '' : `<text x="${fix(X(i))}" y="${H - 20}" text-anchor="middle">${showNumber(Number((from + i * w).toPrecision(4)))}</text>`)).join('')}`);
      const m = mean(v);
      return { svg, rows: [['Values', v.length], ['Bars', k], ['Width of a bar', Number(w.toPrecision(8))], ['Mean', tidy(m)], ['Median', tidy(quantile(v, 0.5))]], table: { caption: 'Bars', head: ['From', 'To', 'Count', 'Share'], rows: bins.map((c, i): Cell[] => [Number((from + i * w).toPrecision(8)), Number((from + (i + 1) * w).toPrecision(8)), c, percent((c / v.length) * 100, 1)]) } };
    },
    about: {
      seo: 'Histogram Maker: Free, Online, from a List',
      intro: 'Make a histogram from a list of numbers. The number of bars is chosen for you or set by hand, with a table of counts and an SVG picture to save.',
      notes: ['The guess follows the rule of Freedman and Diaconis: width = 2 × IQR ÷ ∛n.', 'Each bar holds values from its left edge up to, but without, the right one. The last bar includes both.', 'Try a few widths. Too many bars show noise and too few hide the shape.'],
      example: '20 numbers from 11 to 24\nmost between 15 and 18',
      faq: [['How is it different from a bar chart?', 'A histogram counts numbers in ranges, so its bars touch and have a fixed order.'], ['How many values do I need?', 'At least 30 for a shape you can trust.'], ['What does a tail on the right mean?', 'A few large values, as with incomes. The mean then lies above the median.']],
    },
  },
  'box-plot-maker': {
    fields: [area('d', 'Groups', 'Class A: 62 71 74 78 80 81 85 88 97\nClass B: 40 65 68 70 72 75 77 79 83', { rows: 5, hint: 'One on each line: a name, a colon and the numbers.' })],
    run: ({ s }) => {
      const g = linesOf(s.d).filter((l) => l.trim()).map((l, i) => { const m = /^\s*([^:]*[^\d\s.:,;-][^:]*):(.*)$/.exec(l); return { name: (m ? m[1].trim() : `Group ${i + 1}`).slice(0, 40), v: asc(numberList(m ? m[2] : l, { max: 20000 })) }; });
      if (!g.length) throw new Error('Enter at least one group of numbers.');
      if (g.length > 20) throw new Error('Enter at most 20 groups.');
      if (g.some((x) => Math.abs(x.v[0]) > 1e12 || Math.abs(x.v[x.v.length - 1]) > 1e12)) throw new Error('The numbers are too large to draw.');
      const f = g.map(({ name, v }) => { const [q1, m, q3] = [0.25, 0.5, 0.75].map((q) => quantile(v, q)); const r = 1.5 * (q3 - q1); const ok = v.filter((x) => x >= q1 - r && x <= q3 + r); return { name, v, q1, m, q3, a: ok[0], b: ok[ok.length - 1], out: v.filter((x) => x < q1 - r || x > q3 + r) }; });
      const lo = Math.min(...g.map((x) => x.v[0]));
      const hi = Math.max(...g.map((x) => x.v[x.v.length - 1]));
      const pad = (hi - lo) * 0.06 || 1;
      const [W, L, row] = [640, 130, 56];
      const H = f.length * row + 50;
      const X = (v: number) => fix(L + ((v - lo + pad) / (hi - lo + 2 * pad)) * (W - L - 20));
      const marks = Array.from({ length: 6 }, (_, i) => lo + ((hi - lo) * i) / 5).filter((v, i, a) => a.indexOf(v) === i);
      const svg = chart(W, H, '', `${marks.map((v) => `<path d="M${X(v)} 10V${H - 34}" stroke="#d9e3e7"/><text x="${X(v)}" y="${H - 14}" text-anchor="middle">${showNumber(Number(v.toPrecision(4)))}</text>`).join('')}${f.map((x, i) => { const y = 14 + i * row; const c = COLOURS[i % 10]; return `<text x="${L - 10}" y="${y + 25}" text-anchor="end">${cut(x.name, 16)}</text><path d="M${X(x.a)} ${y + 20}H${X(x.b)}M${X(x.a)} ${y + 10}V${y + 30}M${X(x.b)} ${y + 10}V${y + 30}" stroke="${c}" stroke-width="2"/><rect x="${X(x.q1)}" y="${y + 4}" width="${fix(Math.max(1, X(x.q3) - X(x.q1)))}" height="32" rx="3" fill="#fff" stroke="${c}" stroke-width="2"/><rect x="${X(x.q1)}" y="${y + 4}" width="${fix(Math.max(1, X(x.q3) - X(x.q1)))}" height="32" rx="3" fill="${c}" fill-opacity=".2"/><path d="M${X(x.m)} ${y + 4}V${y + 36}" stroke="${c}" stroke-width="3"/>${x.out.slice(0, 500).map((o) => `<circle cx="${X(o)}" cy="${y + 20}" r="3.5" fill="none" stroke="${c}" stroke-width="1.5"/>`).join('')}`; }).join('')}`);
      return { svg, table: { caption: 'Five numbers', head: ['Group', 'Smallest', 'Q1', 'Median', 'Q3', 'Largest', 'IQR', 'Outliers'], rows: f.map((x): Cell[] => [x.name, x.v[0], tidy(x.q1), tidy(x.m), tidy(x.q3), x.v[x.v.length - 1], tidy(x.q3 - x.q1), x.out.slice(0, 20).join(', ') || 'none']) } };
    },
    about: {
      seo: 'Box Plot Maker: Box and Whisker, Several Groups',
      intro: 'Make a box and whisker plot for one or several groups of numbers, with the quartiles, the median and outliers in a table, and save it as SVG.',
      notes: ['The box holds the middle half of the values and the thick line is the median.', 'Whiskers reach to the last value within 1.5 × IQR of the box. Those beyond are drawn as circles.', 'Quartiles are interpolated like QUARTILE.INC in Excel. Some school books use another rule.'],
      example: '40 65 68 70 72 75 77 79 83\nmedian 72, outlier 40',
      faq: [['What is the IQR?', 'The width of the box, Q3 minus Q1.'], ['Should I delete outliers?', 'Only if you know they are mistakes.'], ['What does a box plot hide?', 'Two humps. Look at a histogram too.']],
    },
  },

  /* ---- Tests and chances ---- */
  'anova-calculator': {
    lead: 'p-value',
    fields: [area('d', 'Groups', '6 8 4 5 3 4\n8 12 9 11 6 8\n13 9 11 8 7 12', { rows: 5, hint: 'One group on each line, with a name and a colon if you like.' })],
    run: ({ s }) => {
      const g = groupsOf(s.d);
      if (g.some((x) => x.v.length < 2)) throw new Error('Each group needs at least two values.');
      const all = g.flatMap((x) => x.v);
      const m = mean(all);
      const ssb = sum(g.map((x) => x.v.length * (mean(x.v) - m) ** 2));
      const ssw = sum(g.map((x) => { const k = mean(x.v); return sum(x.v.map((v) => (v - k) ** 2)); }));
      const [d1, d2] = [g.length - 1, all.length - g.length];
      if (!Number.isFinite(ssb + ssw)) throw new Error('The numbers are too large.');
      if (!(ssw > 0)) throw new Error('There is no spread within the groups, so the test cannot be done.');
      const F = ssb / d1 / (ssw / d2);
      const p = p01(betaInc(d2 / (d2 + d1 * F), d2 / 2, d1 / 2));
      const row = (l: string, ss: number, d: number): Cell[] => [l, fix(ss, 4), d, fix(ss / d, 4)];
      return { rows: [['F', fix(F, 4)], ['p-value', chance(p)], ['Do the means differ?', verdict(p)], ['Share explained (η²)', percent((ssb / (ssb + ssw)) * 100, 2)], ['Groups', g.map((x) => `${x.name}: ${fix(mean(x.v), 4)}`).join(', ')]], table: { caption: 'ANOVA table', head: ['Source', 'Sum of squares', 'df', 'Mean square'], rows: [row('Between groups', ssb, d1), row('Within groups', ssw, d2), ['Total', fix(ssb + ssw, 4), d1 + d2, '']] } };
    },
    about: {
      seo: 'One-Way ANOVA Calculator with F and p-Value',
      intro: 'Test whether three or more groups have the same mean with a one-way analysis of variance: F, p-value, effect size and the full ANOVA table.',
      notes: ['F compares the spread between the groups with the spread inside them.', 'The test expects roughly normal values with a similar spread in each group.', 'It says that some means differ, but not which. Follow with t-tests, corrected for their number.'],
      example: 'Three groups of six\nF = 9.2647, p = 0.002399',
      faq: [['Why not many t-tests?', 'Each has a 5% chance of a false alarm, and those add up.'], ['What if I have two groups?', 'ANOVA gives the same p as Student’s t-test, with F = t².'], ['What does η² tell?', 'The share of all spread that the groups explain.']],
    },
  },
  'mann-whitney-u-test-calculator': {
    lead: 'p-value, two-sided',
    fields: [area('a', 'Group 1', '19 22 16 29 24', { rows: 3 }), area('b', 'Group 2', '20 11 17 12', { rows: 3 })],
    run: ({ s }) => {
      const [a, b] = [numberList(s.a, { max: 5000 }), numberList(s.b, { max: 5000 })];
      const all = [...a.map((v) => ({ v, g: 0 })), ...b.map((v) => ({ v, g: 1 }))].sort((x, y) => x.v - y.v);
      const [n1, n2, N] = [a.length, b.length, all.length];
      let [R, ties] = [0, 0];
      for (let i = 0; i < N;) { let j = i; while (j < N && all[j].v === all[i].v) j++; const t = j - i; ties += t ** 3 - t; for (let k = i; k < j; k++) if (all[k].g === 0) R += (i + j + 1) / 2; i = j; }
      const U1 = R - (n1 * (n1 + 1)) / 2;
      const U = Math.min(U1, n1 * n2 - U1);
      let p: number;
      const exact = !ties && n1 * n2 <= 400;
      if (exact) {
        // ways[k][u]: how many choices of k of the first i ranks give this U.
        const ways = Array.from({ length: n1 + 1 }, () => new Float64Array(n1 * n2 + 1));
        ways[0][0] = 1;
        for (let i = 1; i <= N; i++) for (let k = Math.min(i, n1); k >= 1; k--) { const add = i - k; for (let u = n1 * n2; u >= add; u--) ways[k][u] += ways[k - 1][u - add]; }
        const total = sum([...ways[n1]]);
        p = Math.min(1, (2 * sum([...ways[n1].slice(0, U + 1)])) / total);
      } else {
        const sd = Math.sqrt(((n1 * n2) / 12) * (N + 1 - ties / (N * (N - 1))));
        if (!(sd > 0)) throw new Error('All values are equal, so there is nothing to test.');
        p = p01(2 * (1 - normalCdf(Math.max(0, Math.abs(U - (n1 * n2) / 2) - 0.5) / sd)));
      }
      const med = (v: number[]) => quantile(asc(v), 0.5);
      return { rows: [['U', U], ['p-value, two-sided', chance(p)], ['Do the groups differ?', verdict(p)], ['Way of working', exact ? 'Exact' : 'Normal approximation'], ['Chance that a value of group 1 is larger', percent((U1 / (n1 * n2)) * 100, 1)], ['Medians', `${showNumber(tidy(med(a)))} and ${showNumber(tidy(med(b)))}`]] };
    },
    about: {
      seo: 'Mann-Whitney U Test Calculator with Exact p',
      intro: 'Compare two groups without assuming a normal distribution: the Mann-Whitney U test (Wilcoxon rank sum) with an exact p-value for small samples.',
      notes: ['All values are ranked together, so only their order matters and outliers do no harm.', 'Without ties and with small groups the p-value is exact. Otherwise a normal approximation with corrections is used.', 'Use it for unpaired groups only.'],
      example: '19 22 16 29 24 and 20 11 17 12\nU = 3, p = 0.111',
      faq: [['When should I prefer it to the t-test?', 'For grades, ratings and small or skewed samples.'], ['Does it compare medians?', 'Only if both groups have the same shape. In general it asks which group tends to be larger.'], ['How small may the groups be?', 'With four against four, p can fall to 0.029. Below that, 5% cannot be reached.']],
    },
  },
  'fisher-exact-test-calculator': {
    fields: [num('a', 'Group 1, yes', 8, { min: 0, max: 1e5, int: true }), num('b', 'Group 1, no', 2, { min: 0, max: 1e5, int: true }), num('c', 'Group 2, yes', 1, { min: 0, max: 1e5, int: true }), num('d', 'Group 2, no', 5, { min: 0, max: 1e5, int: true })],
    run: ({ n }) => {
      const { a, b, c, d } = n;
      const N = a + b + c + d;
      if (!N) throw new Error('At least one count must be above zero.');
      const [r, k] = [a + b, a + c];
      const P = (x: number) => Math.exp(lnChoose(r, x) + lnChoose(N - r, k - x) - lnChoose(N, k));
      const [lo, hi] = [Math.max(0, k - (N - r)), Math.min(r, k)];
      const at = P(a);
      let [two, less, more] = [0, 0, 0];
      for (let x = lo; x <= hi; x++) { const q = P(x); if (q <= at * (1 + 1e-7)) two += q; if (x <= a) less += q; if (x >= a) more += q; }
      const share = (x: number, y: number): Cell => (x + y ? percent((x / (x + y)) * 100, 1) : '–');
      return { rows: [['p-value, two-sided', chance(two)], ['Do the groups differ?', verdict(two)], ['Group 1 has more', chance(more)], ['Group 1 has fewer', chance(less)], ['Odds ratio', b * c ? fix((a * d) / (b * c), 4) : a * d ? 'Endless: a cell is zero' : 'Cannot be worked out'], ['Yes in group 1', share(a, b)], ['Yes in group 2', share(c, d)]] };
    },
    about: {
      seo: 'Fisher’s Exact Test Calculator for 2 × 2 Tables',
      intro: 'Test whether two groups differ in a yes or no question with Fisher’s exact test, right for small samples too, with odds ratio and one-sided values.',
      notes: ['All tables with the same totals are weighed by the hypergeometric distribution.', 'The two-sided value adds up all tables that are no more likely than yours, as in R.', 'With large counts, the chi-square test gives nearly the same.'],
      example: '8 of 10 against 1 of 6\np = 0.034965',
      faq: [['When do I need it?', 'When a cell of the table would be expected to hold fewer than five.'], ['What is the odds ratio?', 'How many times higher the odds of a yes are in group 1.'], ['Who was Fisher?', 'The statistician who tested whether a lady could taste if milk or tea went into the cup first.']],
    },
  },
  'ab-test-calculator': calc(
    [num('va', 'Visitors, A', 5000, { min: 1, max: 1e12, int: true }), num('ca', 'Conversions, A', 200, { min: 0, int: true, max: 1e12 }), num('vb', 'Visitors, B', 5000, { min: 1, max: 1e12, int: true }), num('cb', 'Conversions, B', 250, { min: 0, int: true, max: 1e12 }), select('l', 'Certainty wanted', [['95', '95%'], ['90', '90%'], ['99', '99%']])],
    ({ n, s }) => {
      if (n.ca > n.va || n.cb > n.vb) throw new Error('There are more conversions than visitors.');
      const [a, b] = [n.ca / n.va, n.cb / n.vb];
      const pool = (n.ca + n.cb) / (n.va + n.vb);
      const se = Math.sqrt(pool * (1 - pool) * (1 / n.va + 1 / n.vb));
      if (!(se > 0)) throw new Error('Nobody or everybody converted, so there is nothing to compare.');
      const z = (b - a) / se;
      const p = p01(2 * (1 - normalCdf(Math.abs(z))));
      const L = Number(s.l);
      const zc = normalInv(0.5 + L / 200);
      const e = zc * Math.sqrt((a * (1 - a)) / n.va + (b * (1 - b)) / n.vb);
      const sure = p < 1 - L / 100;
      const need = a === b ? 0 : Math.ceil(((zc + 0.8416212) ** 2 * (a * (1 - a) + b * (1 - b))) / (a - b) ** 2);
      return { rows: [['Result', sure ? `${b > a ? 'B' : 'A'} is better` : 'Not decided yet'], ['Rate of A', percent(a * 100, 3)], ['Rate of B', percent(b * 100, 3)], ['Lift of B', a ? percent((b / a - 1) * 100, 2) : '–'], ['p-value', chance(p)], ['z', fix(z, 4)], ['Difference lies between', `${fix((b - a - e) * 100, 3)} and ${fix((b - a + e) * 100, 3)} points`], ['Visitors needed in each for this difference', need ? need : '–']], note: Math.min(n.ca, n.cb, n.va - n.ca, n.vb - n.cb) < 10 ? 'With fewer than ten conversions in a group, the result is only rough.' : undefined };
    },
    {
      seo: 'A/B Test Calculator: Significance and Lift',
      intro: 'See whether version B of a page or mail really beats version A: conversion rates, lift, p-value, confidence interval and visitors still needed.',
      notes: ['A two-sided z-test for two shares is used.', 'Choose the number of visitors before you start. Stopping as soon as it looks good gives many false winners.', 'The visitors needed are for 80% power.'],
      example: '200 of 5,000 against 250 of 5,000\np = 0.016, B is better',
      faq: [['What does the p-value mean?', 'How often chance alone would make a difference this large, if A and B were equal.'], ['How long should a test run?', 'At least one or two full weeks, so that all weekdays count.'], ['Can I test three versions?', 'Compare them in pairs, and ask for 99% instead of 95%.']],
    }),
  'hypergeometric-distribution-calculator': {
    fields: [num('N', 'All items', 60, { min: 1, max: 1e6, int: true }), num('K', 'Winning items among them', 24, { min: 0, max: 1e6, int: true }), num('n', 'Items drawn', 7, { min: 0, max: 1e6, int: true }), num('k', 'Winners wanted', 3, { min: 0, max: 1e6, int: true })],
    run: ({ n: { N, K, n, k } }) => {
      if (K > N) throw new Error('There cannot be more winners than items.');
      if (n > N) throw new Error('You cannot draw more than there are.');
      const P = (x: number) => Math.exp(lnChoose(K, x) + lnChoose(N - K, n - x) - lnChoose(N, n));
      const [lo, hi] = [Math.max(0, n - (N - K)), Math.min(n, K)];
      let below = 0;
      let above = 0;
      for (let x = lo; x <= hi; x++) { if (x < k) below += P(x); else if (x > k) above += P(x); }
      const at = k < lo || k > hi ? 0 : P(k);
      const m = (n * K) / N;
      const first = Math.max(lo, Math.min(k, hi) - 10);
      return { rows: [['Exactly', percent(p01(at) * 100, 4)], ['At least', percent(p01(at + above) * 100, 4)], ['At most', percent(p01(at + below) * 100, 4)], ['At least one winner', percent(p01(1 - (lo > 0 ? 0 : P(0))) * 100, 4)], ['Expected winners', tidy(m)], ['Standard deviation', N > 1 ? fix(Math.sqrt(m * (1 - K / N) * ((N - n) / (N - 1))), 6) : 0]], table: { caption: 'Chances', head: ['Winners', 'Exactly', 'At least'], rows: (() => { const list = Array.from({ length: Math.min(21, hi - first + 1) }, (_, i) => first + i); let tail = 0; for (let x = first; x <= hi; x++) tail += P(x); return list.map((x): Cell[] => { const row: Cell[] = [x, percent(p01(P(x)) * 100, 4), percent(p01(tail) * 100, 4)]; tail -= P(x); return row; }); })() } };
    },
    about: {
      seo: 'Hypergeometric Calculator: Card Draw Odds',
      intro: 'Find the chance of drawing a number of winners without putting anything back: lands in an opening hand, faulty parts in a sample, or raffle tickets.',
      notes: ['P = C(K, k) × C(N − K, n − k) ÷ C(N, n).', 'For cards: all items are the deck, winners the copies of the card, and items drawn the cards you see.', 'If each item is put back, use the binomial distribution instead.'],
      example: '60 cards, 24 lands, 7 drawn, 3 lands\n30.87%',
      faq: [['How do I plan a deck with it?', 'Set the winners you need by a turn and try numbers of copies until “At least” is high enough.'], ['How is it used in quality control?', 'To find how large a sample must be to catch faulty parts.'], ['When is the binomial close enough?', 'If you draw less than 5% of all items.']],
    },
  },
  'geometric-distribution-calculator': calc(
    [num('p', 'Chance of success each time (%)', 5, { gt: 0, max: 100 }), num('k', 'Tries', 20, { min: 1, max: 1e9, int: true }), num('w', 'Certainty wanted (%)', 90, { gt: 0, max: 99.9999999 })],
    ({ n }) => {
      const p = n.p / 100;
      const q = (k: number) => (p === 1 ? 0 : Math.exp(k * Math.log1p(-p)));
      const need = p === 1 ? 1 : Math.max(1, Math.ceil(Math.log(1 - n.w / 100) / Math.log1p(-p) - 1e-9));
      return { rows: [['At least one success', percent((1 - q(n.k)) * 100, 4)], ['No success at all', percent(q(n.k) * 100, 4)], ['First success on exactly that try', percent(q(n.k - 1) * p * 100, 4)], [`Tries for ${showNumber(n.w)}% certainty`, need], ['Tries on average', tidy(1 / p)], ['Half have it after', p === 1 ? 1 : Math.max(1, Math.ceil(Math.log(0.5) / Math.log1p(-p) - 1e-9))]] };
    },
    {
      seo: 'Drop Chance Calculator: Tries until Success',
      intro: 'Find how likely at least one success is after a number of tries, and how many tries you need: for rare drops in games, sales calls or attempts.',
      notes: ['At least one = 1 − (1 − p)^tries.', 'With a chance of 1 in 100, 100 tries succeed only 63.4% of the time.', 'Earlier failures do not make success more likely, unless a game has a pity rule.'],
      example: '5%, 20 tries\n64.15%',
      faq: [['Am I due after many failures?', 'No. Each try starts afresh. To believe otherwise is the gambler’s fallacy.'], ['How long is an unlucky row?', 'One player in ten is still without success after 2.3 times the average.'], ['What is this distribution called?', 'Geometric. It counts tries up to the first success.']],
    }),
  'moving-average-calculator': {
    fields: [area('d', 'Values in order', '22 24 25 23 26 28 26 29 27 28', { rows: 4 }), num('k', 'Window', 3, { min: 1, max: 1000, int: true }), select('m', 'Kind', [['s', 'Simple'], ['e', 'Exponential'], ['w', 'Weighted'], ['c', 'Simple, centred']])],
    run: ({ n, s }) => {
      const v = numberList(s.d, { max: 5000, min: 2 });
      if (n.k > v.length) throw new Error(`The window is longer than the list of ${v.length} values.`);
      if (s.m === 'c' && n.k % 2 === 0) throw new Error('A centred average needs an odd window.');
      const a = 2 / (n.k + 1);
      let ema = mean(v.slice(0, n.k));
      const half = (n.k - 1) / 2;
      const out = v.map((x, i) => {
        if (s.m === 'c') return i < half || i + half >= v.length ? NaN : mean(v.slice(i - half, i + half + 1));
        if (i < n.k - 1) return NaN;
        const w = v.slice(i - n.k + 1, i + 1);
        if (s.m === 's') return mean(w);
        if (s.m === 'w') return sum(w.map((y, j) => y * (j + 1))) / ((n.k * (n.k + 1)) / 2);
        if (i >= n.k) ema += a * (x - ema);
        return ema;
      });
      if (out.some((x) => x === Infinity || x === -Infinity)) throw new Error('The numbers are too large.');
      const good = out.filter(Number.isFinite);
      const [lo, hi] = [Math.min(...v), Math.max(...v)];
      const e = (hi - lo) * 0.06 || 1;
      return { svg: v.length > 1 && hi - lo < 1e12 && Math.abs(hi) < 1e12 ? plot(v.map((_, i) => i + 1), [v, out], lo - e, hi + e, ['Values', 'Average']) : undefined, rows: [['Last average', tidy(good[good.length - 1])], ['Last value', v[v.length - 1]], ['Averages', good.length]], table: { caption: 'Averages', head: ['No.', 'Value', 'Average'], rows: v.map((x, i): Cell[] => [i + 1, x, Number.isFinite(out[i]) ? tidy(out[i]) : '–']) } };
    },
    about: {
      seo: 'Moving Average Calculator: SMA, EMA, WMA',
      intro: 'Smooth a series with a simple, exponential, weighted or centred moving average, and see it as a chart with a table of every value to copy.',
      notes: ['The exponential average starts with the mean of the first window and then takes 2 ÷ (window + 1) of each new value.', 'The weighted one counts the newest value most, falling evenly.', 'A centred average does not lag behind, but ends earlier.'],
      example: '22 24 25 23 ..., window 3\n23.6667, 24, ...',
      faq: [['Which window should I use?', 'The length of the cycle you want to remove: 7 for days of a week, 12 for months.'], ['Why does the average lag?', 'It looks at old values, on average half a window back.'], ['Is it used for shares?', 'Yes, often over 50 and 200 days. It describes the past and does not foretell prices.']],
    },
  },

  /* ---- Calculus and angles ---- */
  'taylor-series-calculator': {
    fields: [select('f', 'Function', [['exp', 'eˣ'], ['sin', 'sin x'], ['cos', 'cos x'], ['ln', 'ln(1 + x)'], ['geo', '1 ÷ (1 − x)'], ['atan', 'arctan x'], ['sinh', 'sinh x'], ['cosh', 'cosh x'], ['sqrt', '√(1 + x)']]), num('n', 'Highest power', 7, { min: 0, max: 40, int: true }), num('x', 'Value at x', 1, { min: -50, max: 50 })],
    run: ({ n, s }) => {
      type F = [(k: number) => [number, string], (x: number) => number, (x: number) => boolean, string];
      const fact = (k: number) => { let r = 1n; for (let i = 2n; i <= BigInt(k); i++) r *= i; return r; };
      const inv = (k: number, sign = 1): [number, string] => [sign / Number(fact(k)), `${sign < 0 ? '-' : ''}1/${fact(k)}`];
      const none: [number, string] = [0, '0'];
      const gcd = (a: bigint, b: bigint): bigint => (b ? gcd(b, a % b) : a);
      const T: Record<string, F> = {
        exp: [(k) => inv(k), Math.exp, () => true, 'for every x'],
        sin: [(k) => (k % 2 ? inv(k, k % 4 === 1 ? 1 : -1) : none), Math.sin, () => true, 'for every x'],
        cos: [(k) => (k % 2 ? none : inv(k, k % 4 === 0 ? 1 : -1)), Math.cos, () => true, 'for every x'],
        sinh: [(k) => (k % 2 ? inv(k) : none), Math.sinh, () => true, 'for every x'],
        cosh: [(k) => (k % 2 ? none : inv(k)), Math.cosh, () => true, 'for every x'],
        ln: [(k) => (k ? [(k % 2 ? 1 : -1) / k, `${k % 2 ? '' : '-'}1/${k}`] : none), (x) => Math.log1p(x), (x) => x > -1 && x <= 1, 'for −1 < x ≤ 1'],
        geo: [() => [1, '1'], (x) => 1 / (1 - x), (x) => Math.abs(x) < 1, 'for −1 < x < 1'],
        atan: [(k) => (k % 2 ? [(k % 4 === 1 ? 1 : -1) / k, `${k % 4 === 1 ? '' : '-'}1/${k}`] : none), Math.atan, (x) => Math.abs(x) <= 1, 'for −1 ≤ x ≤ 1'],
        sqrt: [(k) => { let [a, b] = [1n, 1n]; for (let i = 0; i < k; i++) { a *= BigInt(1 - 2 * i); b *= BigInt(2 * (i + 1)); } const g = gcd(a < 0n ? -a : a, b); return [Number(a) / Number(b), `${a / g}/${b / g}`]; }, (x) => Math.sqrt(1 + x), (x) => Math.abs(x) <= 1, 'for −1 ≤ x ≤ 1'],
      };
      const [c, f, inside, where] = T[s.f];
      const up = (k: number) => [...String(k)].map((d) => '⁰¹²³⁴⁵⁶⁷⁸⁹'[Number(d)]).join('');
      let at = 0;
      const rows: Cell[][] = [];
      const words: string[] = [];
      for (let k = 0; k <= n.n; k++) {
        const [v, t] = c(k);
        if (!v) continue;
        at += v * n.x ** k;
        const plain = t.replace(/\/1$/, '').replace('-', '');
        const pw = k === 0 ? '' : k === 1 ? 'x' : `x${up(k)}`;
        const [p, q] = plain.split('/');
        const term = `${p === '1' && pw ? '' : p}${pw}${q ? `/${q}` : ''}`;
        words.push(words.length ? `${v < 0 ? '−' : '+'} ${term}` : `${v < 0 ? '−' : ''}${term}`);
        rows.push([k, t.replace(/\/1$/, ''), Number(at.toPrecision(12))]);
      }
      const real = f(n.x);
      const ok = Number.isFinite(real);
      return { text: words.join(' ') || '0', textLabel: 'Polynomial', rows: [['Series at x', Number(at.toPrecision(12))], ['Function at x', ok ? Number(real.toPrecision(12)) : 'Not defined'], ...(ok ? [['Difference', Number((at - real).toPrecision(3))] as [string, Cell]] : []), ['The series holds', where]], table: { caption: 'Term by term', head: ['Power', 'Coefficient', 'Sum so far'], rows }, note: inside(n.x) ? undefined : 'Here the series does not come close to the function, however many terms you take.', tone: 'error' };
    },
    about: {
      seo: 'Taylor Series Calculator: Maclaurin Terms',
      intro: 'Write out the Maclaurin series of eˣ, sine, cosine, logarithm, arctangent and roots with exact coefficients, and see how close it comes at any x.',
      notes: ['The coefficient of xᵏ is the k-th derivative at 0 divided by k!.', 'The table shows the sum after each term, so you can watch it close in.', 'Outside the range shown the sum runs away.'],
      example: 'sin x up to x⁷\nx − x³/6 + x⁵/120 − x⁷/5040',
      faq: [['What is the difference between Taylor and Maclaurin?', 'Maclaurin is the Taylor series around zero.'], ['Do pocket calculators work like this?', 'Similarly, but with polynomials tuned to have the smallest error over a range.'], ['Why does ln stop at 1?', 'At x = −1 the function has a pole, and the series reaches just as far to the other side.']],
    },
  },
  'trigonometry-calculator': {
    lead: false,
    fields: [text('a', 'Angle', '30'), select('u', 'In', [['d', 'Degrees'], ['r', 'Radians, such as pi/6'], ['g', 'Gradians']])],
    run: ({ s }) => {
      let v: number;
      try { v = compile(s.a.replace(/°/g, ''))({}); } catch { throw new Error('Enter an angle such as 30, 22.5 or pi/6.'); }
      if (!Number.isFinite(v) || Math.abs(v) > 1e9) throw new Error('Enter an angle of at most a billion.');
      const deg = s.u === 'd' ? v : s.u === 'r' ? (v * 180) / Math.PI : v * 0.9;
      const turn = ((deg % 360) + 360) % 360;
      const near = Math.round(turn * 1e9) / 1e9 % 360;
      const EX: Record<number, [string, string]> = { 0: ['0', '1'], 15: ['(√6 − √2)/4', '(√6 + √2)/4'], 30: ['1/2', '√3/2'], 45: ['√2/2', '√2/2'], 60: ['√3/2', '1/2'], 75: ['(√6 + √2)/4', '(√6 − √2)/4'], 90: ['1', '0'] };
      const TN: Record<number, string> = { 0: '0', 15: '2 − √3', 30: '√3/3', 45: '1', 60: '√3', 75: '2 + √3' };
      const ref = near <= 90 ? near : near <= 180 ? 180 - near : near <= 270 ? near - 180 : 360 - near;
      const r = (near * Math.PI) / 180;
      const [sg, cg] = [near > 180 ? -1 : 1, near > 90 && near < 270 ? -1 : 1];
      const right = ref % 90 === 0;
      const sin = right ? (ref === 0 ? 0 : sg) : Math.sin(r);
      const cos = right ? (ref === 0 ? cg : 0) : Math.cos(r);
      const show = (x: number) => tidy(Number(x.toPrecision(12)));
      const ex = EX[ref];
      const sign = (t: string, k: number) => (t === '0' || k > 0 ? t : t.startsWith('(') || !/[−+]/.test(t) ? `−${t}` : `−(${t})`);
      const row = (l: string, x: number, e?: string): Cell[] => [l, Number.isFinite(x) ? show(x) : 'Not defined', Number.isFinite(x) ? (e ?? '–') : '–'];
      const g = (n: number, d: number) => (d ? n / d : NaN);
      const XY = `${fix(110 + 80 * cos)} ${fix(110 - 80 * sin)}`;
      return {
        table: { caption: 'Functions', head: ['Function', 'Value', 'Exact'], rows: [row('sin', sin, ex && sign(ex[0], sg)), row('cos', cos, ex && sign(ex[1], cg)), row('tan', g(sin, cos), TN[ref] && sign(TN[ref], sg * cg)), row('csc', g(1, sin)), row('sec', g(1, cos)), row('cot', g(cos, sin))] },
        rows: [['Degrees', unit(tidy(deg), '°')], ['Radians', tidy((deg * Math.PI) / 180)], ['Gradians', tidy(deg / 0.9)], ['Turns', tidy(deg / 360)], ['Within one turn', unit(near, '°')], ['Reference angle', unit(tidy(ref), '°')], ['Quadrant', near % 90 === 0 ? 'On an axis' : ['I', 'II', 'III', 'IV'][Math.floor(near / 90)]]],
        svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 220 220" width="220" height="220"><rect width="220" height="220" fill="#fff"/><path d="M10 110H210M110 10V210" stroke="#b8c6cc"/><circle cx="110" cy="110" r="80" fill="none" stroke="#4e5f67" stroke-width="1.5"/><path d="M110 110L${XY}" stroke="${COLOURS[0]}" stroke-width="2.5"/><path d="M${XY}V110" stroke="${COLOURS[1]}" stroke-width="2.5"/><path d="M110 110H${fix(110 + 80 * cos)}" stroke="${COLOURS[2]}" stroke-width="2.5"/><circle cx="${XY.replace(' ', '" cy="')}" r="4.5" fill="${COLOURS[0]}"/></svg>`,
      };
    },
    about: {
      seo: 'Trigonometry Calculator: Sin, Cos, Tan, Exact',
      intro: 'Get all six trigonometric functions of an angle in degrees, radians or gradians, with exact values for special angles and a unit circle.',
      notes: ['On the unit circle, the cosine is the way to the right and the sine the way up.', 'Exact values with roots are shown for multiples of 15°.', 'Tangent and secant do not exist at 90° and 270°.'],
      example: '30°\nsin 1/2, cos √3/2, tan √3/3',
      faq: [['What is a radian?', 'The angle whose arc is as long as the radius, about 57.3°.'], ['How do I find an angle from a sine?', 'Use asin in the scientific calculator.'], ['What is the reference angle?', 'The angle to the nearest part of the horizontal axis. It gives the same values except for the sign.']],
    },
  },

  /* ---- Money ---- */
  'budget-calculator': calc(
    [pos('i', 'Income a month after tax', 3000), num('n', 'Needs (%)', 50, { min: 0, max: 100 }), num('w', 'Wants (%)', 30, { min: 0, max: 100 }), num('s', 'Savings and debts (%)', 20, { min: 0, max: 100 }), area('e', 'Your spending', 'Rent 1100 n\nFood 400 n\nRestaurants 250 w\nHobbies 200 w\nSavings 500 s', { optional: true, rows: 6, hint: 'Name, amount and n, w or s for needs, wants or savings.' })],
    ({ n, s }) => {
      if (Math.abs(n.n + n.w + n.s - 100) > 1e-9) throw new Error(`The three shares must add up to 100%. They make ${showNumber(tidy(n.n + n.w + n.s))}%.`);
      const items = linesOf(s.e).filter((l) => l.trim()).map((l, i) => { const m = /^(.*?)[\s,;:]*(\d[\d,]*(?:\.\d+)?)[\s,;]*([nws])\w*\s*$/i.exec(l); if (!m) throw new Error(`Line ${i + 1} needs a name, an amount and n, w or s.`); return { v: Number(m[2].replace(/,/g, '')), k: m[3].toLowerCase() }; });
      const spent = (k: string) => sum(items.filter((x) => x.k === k).map((x) => x.v));
      const row = (l: string, k: string, share: number): Cell[] => { const plan = (n.i * share) / 100; return [l, money(plan), ...(items.length ? [money(spent(k)), money(plan - spent(k))] : [])]; };
      const all = sum(items.map((x) => x.v));
      return { rows: [['Needs', money((n.i * n.n) / 100)], ['Wants', money((n.i * n.w) / 100)], ['Savings and debts', money((n.i * n.s) / 100)], ...(items.length ? [['Planned in all', money(all)], ['Left of the income', money(n.i - all)]] as [string, Cell][] : [])], table: { caption: 'Plan', head: ['', 'Budget', ...(items.length ? ['Spent', 'Left'] : [])], rows: [row('Needs', 'n', n.n), row('Wants', 'w', n.w), row('Savings and debts', 's', n.s)] }, note: all > n.i ? 'You spend more than you earn.' : undefined, tone: 'error' };
    },
    {
      seo: '50/30/20 Budget Calculator for Your Income',
      intro: 'Split your income by the 50/30/20 rule or your own shares, enter what you spend, and see how much is left for needs, wants and savings.',
      notes: ['Half for needs such as rent, food and insurance, 30% for wants, 20% for savings and paying off debts.', 'Where rents are high, 60/20/20 is more realistic. Change the shares to fit.', 'Nothing is stored or sent. Copy your list if you want to keep it.'],
      example: '3,000 a month\n1,500, 900 and 600',
      faq: [['Is a car a need or a want?', 'What you must have to get to work is a need. The extra for a nicer one is a want.'], ['Which income counts?', 'What reaches your account, after tax.'], ['What should savings be used for first?', 'An emergency fund of three months, then costly debts, then the rest.']],
    }),
  'net-worth-calculator': {
    fields: [area('a', 'What you own', 'Home 250000\nCar 12000\nSavings 18000\nFunds 40000', { rows: 5, hint: 'A name and a value on each line.' }), area('d', 'What you owe', 'Mortgage 170000\nCar loan 6000', { rows: 4, optional: true })],
    run: ({ s }) => {
      const a = pairs(s.a, { max: 200 });
      const d = s.d.trim() ? pairs(s.d, { max: 200 }) : [];
      const [A, D] = [sum(a.map((x) => x[1])), sum(d.map((x) => x[1]))];
      return { rows: [['Net worth', money(A - D)], ['You own', money(A)], ['You owe', money(D)], ...(A > 0 ? [['Debts compared with what you own', percent((D / A) * 100, 1)] as [string, Cell]] : [])], table: { caption: 'Largest first', head: ['Item', 'Value', 'Share of what you own'], rows: [...a.map((x): [string, number] => x), ...d.map((x): [string, number] => [x[0], -x[1]])].sort((x, y) => Math.abs(y[1]) - Math.abs(x[1])).map(([l, v]): Cell[] => [l, money(v), A > 0 ? percent((v / A) * 100, 1) : '–']) }, note: A < D ? 'You owe more than you own. That is common after studies or in the first years of a mortgage.' : undefined };
    },
    about: {
      seo: 'Net Worth Calculator: What You Own Less Debts',
      intro: 'Add up what you own and take away what you owe to find your net worth, with the share of each item. Your numbers never leave your browser.',
      notes: ['Net worth = everything you own − everything you owe.', 'Use the price you would get today, not what you paid.', 'The direction from year to year tells more than the number itself.'],
      example: '320,000 owned, 176,000 owed\n144,000',
      faq: [['Should I count my home?', 'Yes, with the mortgage among the debts. Many also look at the number without it.'], ['What about my pension?', 'Count what is in your own account. Claims on a state pension are usually left out.'], ['How often should I do it?', 'Once or twice a year.']],
    },
  },
  'fire-calculator': calc(
    [pos('e', 'Spending a year', 30000), num('h', 'Saved so far', 50000, { min: 0 }), pos('s', 'Saving a year', 20000), num('r', 'Return after inflation (%)', 5, { min: -10, max: 30 }), num('w', 'Withdrawal rate (%)', 4, { gt: 0, max: 20 }), num('a', 'Your age', 30, { min: 0, max: 110 })],
    ({ n }) => {
      const goal = n.e / (n.w / 100);
      const g = n.r / 100;
      const years = n.h >= goal ? 0 : g === 0 ? (goal - n.h) / n.s : Math.log((goal * g + n.s) / (n.h * g + n.s)) / Math.log1p(g);
      if (!(years >= 0) || years > 200) return { rows: [['You need', money(goal)], ['You get there', 'Never at this pace']], note: 'Save more, spend less, or expect to work longer.', tone: 'error' };
      const at = (y: number) => (g === 0 ? n.h + n.s * y : n.h * (1 + g) ** y + (n.s * ((1 + g) ** y - 1)) / g);
      return { rows: [['You need', money(goal)], ['Years to go', fix(years, 1)], ['Your age then', fix(n.a + years, 1)], ['Share of income saved', percent((n.s / (n.s + n.e)) * 100, 1)], ['On the way', percent(Math.min(100, (n.h / goal) * 100), 1)], ['Each 100 less a month brings it closer by', unit(Math.max(0, years - (() => { const G = Math.max(0, n.e - 1200) / (n.w / 100); const S = n.s + Math.min(1200, n.e); return n.h >= G ? 0 : g === 0 ? (G - n.h) / S : Math.log((G * g + S) / (n.h * g + S)) / Math.log1p(g); })()), 'years', 1)]], table: { caption: 'The way there, in today’s money', head: ['Year', 'Age', 'Saved'], rows: Array.from({ length: Math.min(61, Math.ceil(years) + 1) }, (_, y): Cell[] => [y, fix(n.a + y, 1), money(at(y))]) } };
    },
    {
      seo: 'FIRE Calculator: When Can You Retire Early?',
      intro: 'Find how much money you need to live from it, how many years of saving that takes and how old you will be, in the spirit of the FIRE movement.',
      notes: ['The goal is yearly spending ÷ withdrawal rate: at 4%, that is 25 times what you spend.', 'Returns are after inflation, so all sums are in today’s money.', 'The 4% rule comes from US history over 30 years. For longer times, many take 3 to 3.5%. This is arithmetic, not financial advice.'],
      example: 'Spend 30,000, save 20,000 a year\n750,000 in 19.2 years',
      faq: [['What does FIRE stand for?', 'Financial Independence, Retire Early.'], ['What counts most?', 'The share you save. It raises your savings and lowers the goal at once.'], ['Are taxes included?', 'No. Add them to your spending.']],
    }),
  'emergency-fund-calculator': calc(
    [area('e', 'Costs a month you cannot avoid', 'Rent 900\nFood 350\nInsurance 150\nTransport 120\nElectricity 80', { rows: 6, hint: 'A name and an amount on each line.' }), num('m', 'Months to cover', 4, { gt: 0, max: 60 }), num('h', 'Set aside already', 1500, { min: 0 }), pos('s', 'You can save a month', 300)],
    ({ n, s }) => {
      const c = sum(pairs(s.e, { max: 100 }).map((x) => x[1]));
      if (!(c > 0)) throw new Error('At least one cost must be above zero.');
      const goal = c * n.m;
      const left = Math.max(0, goal - n.h);
      return { rows: [['Goal', money(goal)], ['Costs a month', money(c)], ['Still missing', money(left)], ['Time to get there', left ? unit(Math.ceil(left / n.s), Math.ceil(left / n.s) === 1 ? 'month' : 'months') : 'You are there'], ['What you have lasts', unit(n.h / c, 'months', 1)]] };
    },
    {
      seo: 'Emergency Fund Calculator: How Much to Save',
      intro: 'Work out how much to set aside for a lost job or a broken boiler from the costs you cannot avoid, and how many months it takes to save it.',
      notes: ['Goal = costs you cannot avoid × months.', 'Three months do for a secure job without children. Six and more suit the self-employed and families with one income.', 'Keep it where you can reach it within a day, not in shares.'],
      example: '1,600 a month, 4 months\n6,400',
      faq: [['Should I pay off debts first?', 'Many save one month of costs, then pay off costly debts, then fill up the fund.'], ['What is a real emergency?', 'Something urgent, needed and not foreseen. Holidays and yearly bills are none.'], ['Does the fund lose value?', 'A little by inflation. See that as the price of sleeping well.']],
    }),
  'rent-vs-buy-calculator': calc(
    [pos('p', 'Price of the home', 300000), num('d', 'Own money (%)', 20, { min: 0, max: 100 }), num('i', 'Mortgage rate (%)', 4, { min: 0, max: 30 }), num('t', 'Mortgage years', 30, { gt: 0, max: 50 }), num('c', 'Costs of buying (%)', 5, { min: 0, max: 30 }), num('m', 'Upkeep and taxes a year (%)', 1.5, { min: 0, max: 20 }), num('g', 'Prices rise a year (%)', 2, { min: -20, max: 30 }), pos('r', 'Rent a month', 1200), num('u', 'Rent rises a year (%)', 2, { min: -10, max: 30 }), num('v', 'Return on savings (%)', 4, { min: -10, max: 30 }), num('y', 'Years you stay', 10, { min: 1, max: 50, int: true })],
    ({ n }) => {
      const loan = n.p * (1 - n.d / 100);
      const q = n.i / 1200;
      const N = n.t * 12;
      const pay = loan === 0 ? 0 : q === 0 ? loan / N : (loan * q) / -Math.expm1(-N * Math.log1p(q));
      const v = Math.expm1(Math.log1p(n.v / 100) / 12);
      const start = (n.p * n.d) / 100 + (n.p * n.c) / 100;
      let [debt, renter, buyer, even] = [loan, start, 0, 0];
      const rows: Cell[][] = [];
      const own = (y: number) => n.p * (1 + n.g / 100) ** y;
      for (let y = 1; y <= n.y; y++) {
        for (let k = 0; k < 12; k++) {
          const p = debt > 0.005 ? Math.min(pay, debt * (1 + q)) : 0;
          debt = Math.max(0, debt * (1 + q) - p);
          const buy = p + (own(y - 1) * n.m) / 1200;
          const rent = n.r * (1 + n.u / 100) ** (y - 1);
          // Whoever pays less this month puts the difference aside.
          renter = renter * (1 + v) + Math.max(0, buy - rent);
          buyer = buyer * (1 + v) + Math.max(0, rent - buy);
        }
        const b = own(y) - debt + buyer;
        if (!even && b >= renter) even = y;
        rows.push([y, money(b), money(renter), money(b - renter)]);
      }
      const diff = own(n.y) - debt + buyer - renter;
      return { rows: [['Better off by', `${diff >= 0 ? 'Buying' : 'Renting'}`], ['Difference', money(Math.abs(diff))], ['Mortgage a month', money(pay)], ['Money needed at the start', money(start)], ['Buying is ahead from', even ? `Year ${even}` : `Not within ${n.y} years`]], table: { caption: 'What you would own', head: ['Year', 'Buying', 'Renting', 'Difference'], rows } };
    },
    {
      seo: 'Rent vs Buy Calculator: Which Leaves You Richer?',
      intro: 'Compare buying a home with renting and saving the difference, year by year, with mortgage, upkeep, rising prices and rents, and buying costs.',
      notes: ['Both pay the same each month. Whoever has the lower cost saves the rest at your return on savings.', 'The renter also saves the money the buyer needs at the start.', 'Taxes and the cost of selling are left out. The result hangs on guesses about prices, so try several.'],
      example: '300,000 against 1,200 a month, 10 years\nbuying is ahead by 29,187.53',
      faq: [['What is a quick rule?', 'If the home costs more than 25 to 30 yearly rents, renting is often cheaper.'], ['Which value matters most?', 'How long you stay and how fast prices rise.'], ['Is owning not always better in the end?', 'No. It forces you to save, which helps many, but the sums can go either way.']],
    }),
  'kelly-criterion-calculator': calc(
    [num('p', 'Chance to win (%)', 55, { gt: 0, max: 100 }), pos('b', 'Win for each 1 staked', 1), num('k', 'Share of Kelly used (%)', 50, { gt: 0, max: 100 }), pos('c', 'Your capital', 1000)],
    ({ n }) => {
      const p = n.p / 100;
      const f = p - (1 - p) / n.b;
      const edge = p * n.b - (1 - p);
      const grow = (x: number) => p * Math.log1p(x * n.b) + (p === 1 ? 0 : (1 - p) * Math.log1p(-x));
      if (f <= 0) return { rows: [['Stake', 'Nothing'], ['Expected result for each 1', fix(edge, 4)]], note: 'The odds are against you, so the best stake is none.', tone: 'error' };
      const used = (f * n.k) / 100;
      return { rows: [['Full Kelly', percent(f * 100, 3)], ['Your stake', percent(used * 100, 3)], ['Amount', money(used * n.c)], ['Expected result for each 1', fix(edge, 4)], ['Growth for each bet', used < 1 ? percent(Math.expm1(grow(used)) * 100, 4) : '–'], ['Bets to double', used < 1 && grow(used) > 0 ? fix(Math.log(2) / grow(used), 0) : '–']], note: 'This assumes that you know the true chance. In practice it is a guess, and a stake above Kelly loses in the long run.' };
    },
    {
      seo: 'Kelly Criterion Calculator: Stake and Growth',
      intro: 'Work out the share of a capital that grows it fastest for a known chance and payout, with half Kelly, expected result and number of bets to double.',
      notes: ['f = p − (1 − p) ÷ b, where b is the win for each 1 staked.', 'Half Kelly gives three quarters of the growth with half the swings.', 'A formula from information theory (J. L. Kelly, 1956), shown for learning and not as advice to bet or invest.'],
      example: '55%, even money\n10% of the capital',
      faq: [['What do I enter for decimal odds of 2.5?', 'A win of 1.5 for each 1 staked.'], ['What if I stake twice the Kelly share?', 'The growth falls to zero. Beyond, you go broke in the long run.'], ['Does it work in a casino?', 'It tells the truth there: stake nothing, since every game is against you.']],
    }),

  /* ---- Writing ---- */
  'citation-generator': {
    fields: [select('k', 'Source', [['w', 'Website'], ['b', 'Book'], ['j', 'Journal article']]), text('a', 'Authors', 'Jane Doe; John A. Smith', { optional: true, hint: 'First name then last name, separated by semicolons.' }), text('t', 'Title', 'The Life of Bees'), text('y', 'Year', '2023', { optional: true }), text('p', 'Publisher or site', 'Example Press', { optional: true, when: (r) => r.k !== 'j' }), text('J', 'Journal', 'Journal of Insects', { when: (r) => r.k === 'j' }), text('v', 'Volume(issue)', '12(3)', { optional: true, when: (r) => r.k === 'j' }), text('g', 'Pages', '45-67', { optional: true, when: (r) => r.k === 'j' }), text('u', 'Address or DOI', '', { optional: true, when: (r) => r.k !== 'b' })],
    run: ({ s }) => {
      const clean = (x = '') => x.trim().replace(/\s+/g, ' ').replace(/[.\s]+$/, '');
      const title = clean(s.t);
      if (!title) throw new Error('Enter the title.');
      const people = (s.a ?? '').split(';').map((x) => x.trim().replace(/\s+/g, ' ')).filter(Boolean).map((x) => { if (x.includes(',')) { const [l, f = ''] = x.split(',').map((p) => p.trim()); return { l, f }; } const p = x.split(' '); const l = p.pop()!; return { l, f: p.join(' ') }; });
      if (people.length > 50) throw new Error('Enter at most 50 authors.');
      const ini = (f: string) => f.split(/[\s-]+/).filter(Boolean).map((w) => `${[...w][0].toUpperCase()}.`).join(' ');
      const [year, pub, jour, vol, pages, url] = [clean(s.y), clean(s.p), clean(s.J), clean(s.v), clean(s.g).replace(/-+/g, '–'), s.u?.trim() ?? ''];
      const vm = /^([^()]*)(?:\(([^)]*)\))?$/.exec(vol);
      const [V, I] = [vm?.[1].trim() ?? vol, vm?.[2]?.trim() ?? ''];
      const link = /^10\.\d{4,}\//.test(url) ? `https://doi.org/${url}` : url;
      const end = (x: string) => (/[.?!]$/.test(x) ? x : `${x}.`);
      const join = (l: string[], and: string, comma: boolean) => (l.length < 2 ? l.join('') : `${l.slice(0, -1).join(', ')}${comma || l.length > 2 ? ',' : ''} ${and} ${l[l.length - 1]}`);
      const apaNames = people.map((p) => (p.f ? `${p.l}, ${ini(p.f)}` : p.l));
      const apaWho = apaNames.length > 20 ? `${apaNames.slice(0, 19).join(', ')}, … ${apaNames[apaNames.length - 1]}` : join(apaNames, '&', true);
      const full = (p: { l: string; f: string }) => `${p.f} ${p.l}`.trim();
      const inv = (p: { l: string; f: string }) => (p.f ? `${p.l}, ${p.f}` : p.l);
      const mlaWho = people.length === 0 ? '' : people.length === 1 ? inv(people[0]) : people.length === 2 ? `${inv(people[0])}, and ${full(people[1])}` : `${inv(people[0])}, et al`;
      const chiWho = people.length === 0 ? '' : join([inv(people[0]), ...people.slice(1).map(full)], 'and', true);
      const date = `(${year || 'n.d.'})`;
      const space = (...l: string[]) => l.filter(Boolean).join(' ');
      const j = s.k === 'j';
      const apaBody = j ? `${jour}${V ? `, ${V}` : ''}${I ? `(${I})` : ''}${pages ? `, ${pages}` : ''}.` : pub ? `${pub}.` : '';
      const apa = apaWho ? space(end(apaWho), `${date}.`, end(title), apaBody, link) : space(end(title), `${date}.`, apaBody, link);
      const mlaTail = j ? [`${jour}`, V && `vol. ${V}`, I && `no. ${I}`, year, pages && `pp. ${pages}`, link] : [pub, year, link];
      const mla = space(mlaWho && end(mlaWho), s.k === 'b' ? end(title) : `“${end(title)}”`, `${mlaTail.filter(Boolean).join(', ')}.`).replace(/ \.$/, '');
      const chi = j ? space(chiWho && end(chiWho), `“${end(title)}”`, `${jour}${V ? ` ${V}` : ''}${I ? `, no. ${I}` : ''}${year ? ` (${year})` : ''}${pages ? `: ${pages}` : ''}.`, link && end(link)) : space(chiWho && end(chiWho), s.k === 'b' ? end(title) : `“${end(title)}”`, [pub, year].filter(Boolean).length ? `${[pub, year].filter(Boolean).join(', ')}.` : '', link && end(link));
      const key = `${(people[0]?.l ?? title.split(' ')[0]).normalize('NFD').replace(/[^A-Za-z]/g, '').toLowerCase() || 'source'}${year}`;
      const bib = [`@${{ w: 'misc', b: 'book', j: 'article' }[s.k]}{${key},`, ...[people.length && ['author', people.map(inv).join(' and ')], ['title', `{${title}}`], j && ['journal', jour], V && j && ['volume', V], I && j && ['number', I], pages && j && ['pages', pages.replace(/–/g, '--')], year && ['year', year], pub && !j && [s.k === 'b' ? 'publisher' : 'howpublished', pub], link && ['url', link]].filter(Boolean).map((r) => `  ${(r as string[])[0]} = {${(r as string[])[1]}},`), '}'].join('\n');
      const short = people.length === 0 ? `“${title.slice(0, 40)}”` : people.length === 1 ? people[0].l : people.length === 2 ? `${people[0].l} & ${people[1].l}` : `${people[0].l} et al.`;
      return { rows: [['In the text, APA', `(${short}, ${year || 'n.d.'})`], ['In the text, MLA', `(${short.replace(' & ', ' and ')}${pages ? ` ${pages.split('–')[0]}` : ''})`]], text: `APA 7\n${apa}\n\nMLA 9\n${mla}\n\nChicago 17\n${chi}\n\nBibTeX\n${bib}`, textLabel: 'References', file: 'citation.txt' };
    },
    about: {
      seo: 'Citation Generator: APA, MLA, Chicago, BibTeX',
      intro: 'Make a reference for a book, website or journal article in APA 7, MLA 9, Chicago 17 and BibTeX at once, with the short form for your text.',
      notes: ['Write titles of books and journals in italics yourself. Plain text cannot carry them.', 'APA wants only the first word of a title in capitals, MLA and Chicago every main word. Titles are left as you enter them.', 'Without a year, APA writes n.d. for “no date”.'],
      example: 'Jane Doe, The Life of Bees, 2023\nDoe, J. (2023). The Life of Bees. ...',
      faq: [['Which style do I need?', 'Ask your school or journal. Psychology uses APA, languages MLA and history Chicago.'], ['How do I enter a last name of two words?', 'Put it first, with a comma: van Gogh, Vincent.'], ['Is my text sent anywhere?', 'No. Unlike most generators, this one looks nothing up and works in your browser.']],
    },
  },
  'speech-time-calculator': calc(
    [area('t', 'Text', 'Friends, Romans, countrymen, lend me your ears; I come to bury Caesar, not to praise him.', { optional: true, rows: 6 }), num('w', 'Or number of words', '', { optional: true, min: 1, max: 1e9, int: true }), num('s', 'Speaking, words a minute', 130, { min: 20, max: 1000 }), num('r', 'Reading, words a minute', 240, { min: 20, max: 5000 })],
    ({ n, s }) => {
      const inText = (s.t.match(/[\p{L}\p{N}]+(?:['’.-][\p{L}\p{N}]+)*/gu) ?? []).length;
      const w = Number.isNaN(n.w) ? inText : n.w;
      if (!w) throw new Error('Enter a text or a number of words.');
      const t = (rate: number) => { const x = Math.round((w / rate) * 60); const h = Math.floor(x / 3600); return `${h ? `${h} h ` : ''}${Math.floor((x % 3600) / 60)} min ${x % 60} s`; };
      const five = (m: number): Cell[] => [unit(m, m === 1 ? 'minute' : 'minutes'), Math.round(m * n.s), Math.round(m * n.r)];
      return { rows: [['Speaking time', t(n.s)], ['Reading time', t(n.r)], ['Words', w], ['Pages, 1.5 line spacing (about 350 words)', fix(w / 350, 1)], ['Pages, double spacing (about 250 words)', fix(w / 250, 1)], ['Slides at one a minute', Math.max(1, Math.round(w / n.s))]], table: { caption: 'Words for a given time', head: ['Time', 'Speaking', 'Reading'], rows: [1, 2, 3, 5, 10, 15, 20, 30, 45, 60].map(five) } };
    },
    {
      seo: 'Speech Time Calculator: Words to Minutes',
      intro: 'Find how long a speech takes to give or a text to read, how many pages it fills, and how many words you need for a talk of five or ten minutes.',
      notes: ['Calm speech runs at 110 to 130 words a minute, lively talk at 150 and an auctioneer at 250.', 'Adults read 200 to 260 words a minute in silence.', 'Leave a tenth of the time for pauses, laughter and questions.'],
      example: '1,300 words at 130\n10 minutes',
      faq: [['How many words are five minutes?', 'About 650 at a calm pace.'], ['How do I find my own pace?', 'Read one page aloud with a stopwatch and divide the words by the minutes.'], ['How many words fit on a page?', 'About 500 with single and 250 with double line spacing, at 12 points.']],
    }),
};
export default specs;
