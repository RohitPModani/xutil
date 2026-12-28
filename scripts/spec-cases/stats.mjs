// Expected values were worked out separately in Python (exact counting, numerical integration, plain loops).
const near = (label, want, tol = 1e-3) => (o) => {
  const v = o.rows.find(([l]) => l === label)?.[1];
  const got = parseFloat(String(v?.show ?? v).replace(/,/g, '').replace('−', '-'));
  return Math.abs(got - want) <= tol || `${label}: got ${got}, want ${want}`;
};
const cell = (r, c, want) => (o) => { const v = o.table.rows[r][c]; const got = String(v?.copy ?? v); return got === String(want) || `row ${r}, column ${c}: got ${got}, want ${want}`; };
const count = (re, want) => (o) => { const k = (o.svg.match(re) ?? []).length; return k === want || `found ${k}, want ${want}`; };
export default {
  'bar-chart-maker': [[{}, { Total: 76, Largest: 'Fri' }], [{}, count(/rx="3"/g, 5)], [{ d: 'a -5\nb 5' }, { Total: 0 }], [{ d: '<b> 5' }, count(/&lt;b&gt;/g, 1)], [{ d: 'abc' }, { error: /Line 1/ }]],
  'pie-chart-maker': [[{}, cell(0, 2, '45')], [{ d: 'one 5' }, count(/<circle/g, 1)], [{ d: 'a -5' }, { error: /negative/ }], [{ d: 'a 0' }, { error: /above zero/ }]],
  'line-chart-maker': [[{}, cell(0, 4, '75')], [{ d: 'x,y\na,1\nb,\nc,3' }, cell(0, 2, '2')], [{ d: 'x,y\na,1\nb,z' }, { error: /line 3/ }]],
  'scatter-plot-maker': [[{}, { 'Line of best fit': 'y = 1.94857x + 0.146667' }], [{}, near('Correlation r', 0.998895, 1e-6)], [{ d: '1 1\n1 2' }, { 'Correlation r': /Cannot/ }], [{ d: '1 2 3' }, { error: /two numbers/ }]],
  'histogram-maker': [[{}, (o) => o.table.rows.reduce((a, r) => a + r[2], 0) === 20 || 'counts do not add up'], [{ d: '1 2 3 4', k: 2 }, cell(0, 2, 2)], [{ d: '5 5 5' }, { Bars: 1 }]],
  'box-plot-maker': [[{}, cell(1, 3, 72)], [{}, cell(1, 2, 68)], [{}, cell(1, 4, 77)], [{}, cell(1, 7, '40')]],
  'anova-calculator': [[{}, near('F', 9.2647, 1e-4)], [{}, near('p-value', 0.002399, 1e-6)], [{ d: '1 2 3' }, { error: /two groups/ }], [{ d: '1 1\n2 2' }, { error: /no spread/ }]],
  'mann-whitney-u-test-calculator': [[{}, { U: 3 }], [{}, near('p-value, two-sided', 0.111111, 1e-6)], [{ a: '1 2 2', b: '2 3 4' }, { 'Way of working': /Normal/ }], [{ a: '1 2 3', b: '1 2 3' }, near('p-value, two-sided', 1)]],
  'fisher-exact-test-calculator': [[{}, near('p-value, two-sided', 0.034965, 1e-6)], [{}, near('Group 1 has more', 0.024476, 1e-6)], [{}, near('Odds ratio', 20)], [{ b: 0 }, { 'Odds ratio': /Endless/ }]],
  'ab-test-calculator': [[{}, { Result: 'B is better' }], [{}, near('z', 2.4120, 1e-3)], [{}, near('p-value', 0.015869, 1e-6)], [{ cb: 210 }, { Result: /Not decided/ }], [{ ca: 6000 }, { error: /more conversions/ }]],
  'hypergeometric-distribution-calculator': [[{}, near('Exactly', 30.8704, 1e-3)], [{}, near('At least', 58.7929, 1e-3)], [{ N: 52, K: 4, n: 5, k: 4 }, near('Exactly', 0.0018, 1e-4)], [{ K: 61 }, { error: /more winners/ }], [{ k: 9 }, near('Exactly', 0)]],
  'geometric-distribution-calculator': [[{}, near('At least one success', 64.1514, 1e-3)], [{}, { 'Tries for 90% certainty': 45 }], [{ p: 100 }, near('At least one success', 100)], [{ p: 1, k: 100 }, near('At least one success', 63.3968, 1e-3)]],
  'moving-average-calculator': [[{}, near('Last average', 28)], [{ m: 'e' }, near('Last average', 27.64583, 1e-3)], [{ m: 'w' }, near('Last average', 27.8333, 1e-3)], [{ m: 'c', k: 4 }, { error: /odd/ }], [{ k: 11 }, { error: /longer/ }]],
  'taylor-series-calculator': [[{ f: 'sin' }, { text: 'x − x³/6 + x⁵/120 − x⁷/5040' }], [{ f: 'sin' }, near('Series at x', 0.841468253968, 1e-11)], [{ f: 'sqrt', n: 3 }, { text: '1 + x/2 − x²/8 + x³/16' }], [{ f: 'ln', x: 2 }, { note: /does not come close/ }], [{ n: 40 }, near('Difference', 0, 1e-14)]],
  'trigonometry-calculator': [[{}, cell(0, 2, '1/2')], [{ a: '270' }, cell(2, 1, 'Not defined')], [{ a: '210' }, cell(1, 2, '−√3/2')], [{ a: '-45' }, cell(2, 2, '−1')], [{ a: '105' }, cell(2, 2, '−(2 + √3)')], [{ a: 'pi/6', u: 'r' }, cell(0, 1, 0.5)], [{ a: '180' }, cell(0, 1, 0)], [{ a: 'x' }, { error: /angle/ }]],
  'budget-calculator': [[{ e: '' }, near('Needs', 1500)], [{}, near('Left of the income', 550)], [{ n: 60 }, { error: /110%/ }]],
  'net-worth-calculator': [[{}, near('Net worth', 144000)], [{ d: '' }, near('Net worth', 320000)]],
  'fire-calculator': [[{}, near('You need', 750000)], [{}, near('Years to go', 19.2, 0.05)], [{ h: 800000 }, near('Years to go', 0)], [{ r: 0, h: 0, s: 750000 }, near('Years to go', 1)]],
  'emergency-fund-calculator': [[{}, near('Goal', 6400)], [{}, near('Time to get there', 17)], [{ h: 9000 }, { 'Time to get there': 'You are there' }]],
  'rent-vs-buy-calculator': [[{}, near('Mortgage a month', 1145.8, 0.005)], [{}, near('Difference', 29187.53, 0.005)]],
  'kelly-criterion-calculator': [[{}, near('Full Kelly', 10)], [{}, near('Amount', 50)], [{ p: 40 }, { Stake: 'Nothing' }], [{ p: 60, b: 2 }, near('Full Kelly', 40)]],
  'citation-generator': [[{ k: 'b' }, { text: /Doe, J\., & Smith, J\. A\. \(2023\)\. The Life of Bees\. Example Press\.\n/ }], [{ k: 'j' }, { text: /Journal of Insects, 12\(3\), 45–67\./ }], [{ k: 'j' }, { text: /vol\. 12, no\. 3, 2023, pp\. 45–67\./ }], [{ k: 'j' }, { text: /Journal of Insects 12, no\. 3 \(2023\): 45–67\./ }], [{ a: '', y: '' }, { text: /The Life of Bees\. \(n\.d\.\)\. Example Press\./ }], [{ a: 'van Gogh, Vincent', k: 'b' }, { text: /van Gogh, V\. \(2023\)/ }], [{ t: '.' }, { error: /title/ }]],
  'speech-time-calculator': [[{ t: '', w: 1300 }, { 'Speaking time': '10 min 0 s' }], [{}, { Words: 16 }], [{ t: '', w: '' }, { error: /Enter/ }]],
};
