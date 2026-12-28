import { area, check, fix, linesOf, money, num, percent, pos, select, text, unit, type Cell, type Specs } from './engine';

const up = (n: number) => Math.ceil(n - 1e-9);
const clock = (s: string, what: string): number => {
  const m = /^\s*(?:(\d{1,3}):)?(\d{1,3}):(\d{1,2}(?:\.\d+)?)\s*$/.exec(s) ?? /^()()\s*(\d{1,6}(?:\.\d+)?)\s*$/.exec(s);
  if (!m || (m[2] && Number(m[3]) >= 60)) throw new Error(`Write the ${what} like 1:45 or 1:05:30.`);
  const t = Number(m[1] || 0) * 3600 + Number(m[2] || 0) * 60 + Number(m[3]);
  if (!(t > 0)) throw new Error(`The ${what} must be more than zero.`);
  return t;
};
const time = (s: number) => { const t = Math.round(s); const [h, m, x] = [Math.floor(t / 3600), Math.floor((t % 3600) / 60), t % 60]; return h ? `${h}:${String(m).padStart(2, '0')}:${String(x).padStart(2, '0')}` : `${m}:${String(x).padStart(2, '0')}`; };
/** Overs are written 12.3 for 12 overs and 3 balls. */
const overs = (s: string, what: string): number => { const m = /^\s*(\d{1,4})(?:\.([0-5]))?\s*$/.exec(s); if (!m) throw new Error(`Write the ${what} like 18.3 for 18 overs and 3 balls. The last digit goes up to 5.`); return Number(m[1]) + Number(m[2] ?? 0) / 6; };
const rowsOf = (s: string, what: string, example: string): [string, number][] => linesOf(s).filter((l) => l.trim()).map((l) => { const m = /^\s*(.*?)[\s,;:=]+(\d+(?:\.\d+)?)\s*(?:g|kg|ml|h|%)?\s*$/i.exec(l); if (!m || Number(m[2]) > 1e9) throw new Error(`“${l.trim().slice(0, 40)}” must be ${what}, such as ${example}.`); return [m[1].trim(), Number(m[2])]; });

const specs: Specs = {
  /* ---- Kitchen ---------------------------------------------------------------- */
  'bakers-percentage-calculator': {
    fields: [area('i', 'Ingredients (g)', 'Flour 500\nWater 350\nSalt 10\nYeast 3', { rows: 6, hint: 'The flour first. Further flours start with “Flour”.' }), num('t', 'Dough you want (g)', '', { min: 1, max: 1e8, optional: true })],
    run: ({ n, s }) => {
      const x = rowsOf(s.i, 'a name and an amount', 'Water 350');
      const isFlour = (a: string, i: number) => i === 0 || /flour|mehl|farine/i.test(a);
      const flour = x.filter(([a], i) => isFlour(a, i)).reduce((a, b) => a + b[1], 0);
      if (!flour) throw new Error('Enter the flour on the first line.');
      const sum = x.reduce((a, b) => a + b[1], 0);
      const water = x.filter(([a]) => /water|milk|wasser|milch/i.test(a)).reduce((a, b) => a + b[1], 0);
      const k = Number.isNaN(n.t) ? 1 : n.t / sum;
      return { rows: [['Dough', unit(sum * k, 'g', 1)], ['Hydration', percent((water / flour) * 100, 1)]], table: { caption: 'Recipe', head: ['Ingredient', 'Per cent of flour', 'Amount (g)'], rows: x.map(([a, b]) => [a || '–', Number(fix((b / flour) * 100, 2)), Number(fix(b * k, 1))]) } };
    },
    about: {
      seo: 'Baker’s Percentage Calculator and Dough Scaler',
      intro: 'A baker’s percentage calculator that sets every ingredient against the flour, shows the hydration and scales the dough to the weight you need.',
      notes: ['The flour always counts as 100 per cent, and everything else is compared with it.', 'Usual values: salt 2%, fresh yeast 1 to 3%, water 60 to 80%.', 'Half of a sourdough starter with equal parts is flour and half water. Enter the two separately.'],
      example: '500 g flour, 350 g water\n70% hydration',
      faq: [['What does hydration tell me?', 'How wet the dough is. 60% is firm as for rolls, 70% soft, and 80% sticky with large holes, as for ciabatta.'], ['How much dough for one pizza?', 'About 250 g for 30 cm.'], ['Do the values add up to 100%?', 'No. The flour alone is 100%, so the sum is about 170%.']],
    },
  },
  'brine-calculator': {
    fields: [select('m', 'Method', [['d', 'Salt straight on the food'], ['w', 'Salt water over the food'], ['e', 'Food and water weighed together']]), pos('f', 'Food (g)', 1000, { max: 1e8 }), pos('w', 'Water (g or ml)', 800, { max: 1e8, when: (r) => r.m !== 'd' }), pos('p', 'Salt (%)', 2, { max: 26 })],
    run: ({ n, s }) => {
      const base = s.m === 'd' ? n.f : s.m === 'w' ? n.w : n.f + n.w;
      const g = (base * n.p) / 100;
      return { rows: [['Salt', unit(g, 'g', 1)], ['About', `${fix(g / 18, 1)} level tablespoons of fine salt`], ['Salt in everything', percent((g / (n.f + (s.m === 'd' ? 0 : n.w) + g)) * 100, 2)]], note: s.m !== 'w' && n.p < 2 ? 'Below 2% harmful germs may grow while vegetables ferment.' : s.m === 'w' && n.p < 3 ? 'In salt water poured over, the food takes up salt and thins it. 3 to 5% is usual.' : undefined };
    },
    about: {
      seo: 'Brine Calculator: Salt for Fermenting, Pickling',
      intro: 'A brine calculator that weighs the salt for fermenting vegetables, sauerkraut, kimchi, pickles and brined meat, by water, by food or by both.',
      notes: ['Sauerkraut: 2 to 2.5% of the cabbage. Pickles in brine: 3.5 to 5% of the water. Kimchi: 2 to 3%.', 'Weigh the salt. A spoon holds very different amounts of fine and coarse salt.', 'Everything must stay below the liquid, or mould will grow.'],
      example: '1 kg cabbage at 2%\n20 g salt',
      faq: [['Which salt should I use?', 'Any without iodine and anti-caking agents, which can make the brine cloudy.'], ['What does the method “together” do?', 'It counts food and water as one, which gives the most even result in the end.'], ['Can I use less salt?', 'Better not. It keeps harmful germs away until the acid does.']],
    },
  },
  'sous-vide-pasteurization-calculator': {
    fields: [num('t', 'Core temperature (°C)', 60, { min: 54.4, max: 75 }), select('g', 'Food', [['p', 'Poultry'], ['b', 'Beef, pork, lamb']])],
    run: ({ n, s }) => {
      // FSIS appendix A: 6.5-log (red meat) and 7-log (poultry, fattest entry) reduction of salmonella.
      // One curve on each side of 60 °C that never falls below a table value.
      if (s.g === 'p' && n.t < 57.8) throw new Error('For poultry the tables start at 57.8 °C. Choose a higher temperature.');
      const at = (t: number) => (s.g === 'b' ? 12 : 37) * 10 ** ((60 - t) / (t < 60 ? 5.5 : s.g === 'b' ? 6 : 6.5));
      const min = at(n.t);
      return { rows: [['Hold the core for', time(Math.ceil(min * 60))], ['In minutes', unit(min, 'min', 1)]], table: { caption: 'At other temperatures', head: ['Core (°C)', 'Minutes'], rows: [55, 57, 58, 60, 62, 63, 65, 68, 70].filter((t) => s.g === 'b' || t > 57.8).map((t) => [t, Math.ceil(at(t) * 10) / 10]) }, note: 'The time counts from when the core has reached this temperature, not from when the bag goes in. Food for small children, pregnant, old or ill people should be cooked through.' };
    },
    about: {
      seo: 'Pasteurization Time Calculator for Sous Vide',
      intro: 'A pasteurization calculator that estimates how long the core of meat must stay at a temperature to kill salmonella, for sous vide and slow cooking.',
      notes: ['It follows the tables of the US food safety service (FSIS), brought into one formula that stays on the safe side of them.', 'Above about 70 °C the germs die within seconds.', 'Use a thermometer in the core. Heating a thick piece can take hours before the time starts.'],
      example: 'Beef at 60 °C\n12 minutes',
      faq: [['Why does poultry take longer?', 'It carries salmonella more often and has more fat, so the rules ask for a larger safety margin.'], ['Does this kill every germ?', 'No. Spores of some bacteria survive. Eat the food at once or cool it quickly.'], ['Is medium-rare chicken safe?', 'At 60 °C it is, if the core stays there long enough. Many people do not like its texture.']],
    },
  },
  'abv-calculator': {
    fields: [num('o', 'Original gravity', 1.05, { min: 0.98, max: 1.2 }), num('f', 'Final gravity', 1.01, { min: 0.97, max: 1.2 })],
    run: ({ n }) => {
      if (n.f > n.o) throw new Error('The final gravity must be below the original one.');
      const abv = (n.o - n.f) * 131.25;
      const alt = ((76.08 * (n.o - n.f)) / (1.775 - n.o)) * (n.f / 0.794);
      const plato = (g: number) => -616.868 + 1111.14 * g - 630.272 * g ** 2 + 135.997 * g ** 3;
      const [oe, ae] = [plato(n.o), plato(n.f)];
      const abw = (0.79 * alt) / n.f;
      const re = 0.1808 * oe + 0.8192 * ae;
      return { rows: [['Alcohol', percent(abv, 2)], ['By the finer formula', percent(alt, 2)], ['Sugar used up (apparent)', n.o === 1 ? '–' : percent(((n.o - n.f) / (n.o - 1)) * 100, 1)], ['Original extract', `${fix(oe, 2)} °P`], ['Final extract', `${fix(ae, 2)} °P`], ['Energy', unit(Math.max(0, (6.9 * abw + 4 * (re - 0.1)) * n.f * 10), 'kcal per litre', 0)]] };
    },
    about: {
      seo: 'ABV Calculator for Beer, Wine and Mead',
      intro: 'An ABV calculator that works out the alcohol of beer, wine, cider or mead from the gravity before and after fermentation, with extract and energy.',
      notes: ['Simple formula: (original − final) × 131.25.', 'The finer one is closer for strong drinks above 7 per cent.', 'Read the hydrometer at the temperature printed on it, mostly 20 °C.'],
      example: '1.050 to 1.010\n5.25%',
      faq: [['My refractometer shows another final value. Why?', 'Alcohol disturbs it. After fermentation use a hydrometer or a correction.'], ['What is degrees Plato?', 'Grams of sugar in 100 g of wort. 12 °P is about 1.048.'], ['Does sugar for the bottle count?', 'It adds about 0.2 to 0.3 per cent.']],
    },
  },
  'priming-sugar-calculator': {
    fields: [pos('v', 'Beer (litres)', 19, { max: 1e6 }), num('t', 'Warmest temperature since fermentation (°C)', 20, { min: -2, max: 40 }), pos('c', 'CO₂ you want (volumes)', 2.4, { max: 6 }), select('b', 'Bottle size', [['0.33', '330 ml'], ['0.355', '355 ml (12 oz)'], ['0.5', '500 ml'], ['0.75', '750 ml']], '0.5')],
    run: ({ n, s }) => {
      const f = n.t * 1.8 + 32;
      const has = 3.0378 - 0.050062 * f + 0.00026555 * f * f;
      const need = n.c - has;
      if (need <= 0) throw new Error(`The beer already holds ${fix(has, 2)} volumes of CO₂. No sugar is needed.`);
      // Palmer: 15.195 g of dextrose per US gallon and volume; table sugar needs 0.91 of that.
      const corn = need * (15.195 / 3.785411784) * n.v;
      const g = corn * 0.91;
      const b = Number(s.b);
      return { rows: [['Table sugar', unit(g, 'g', 1)], ['Corn sugar (dextrose)', unit(corn, 'g', 1)], ['Honey', unit(g * 1.35, 'g', 1)], ['Per bottle', unit((g / n.v) * b, 'g', 2)], ['Bottles', up(n.v / b)], ['CO₂ in the beer now', `${fix(has, 2)} volumes`]], note: n.c > 3.2 ? 'More than 3.2 volumes can burst normal bottles. Use strong ones.' : undefined, tone: n.c > 3.2 ? 'error' : undefined };
    },
    about: {
      seo: 'Priming Sugar Calculator for Bottling Beer',
      intro: 'A priming sugar calculator that tells how much sugar, dextrose or honey your beer needs in the bottle to get the fizz you want, without bursting.',
      notes: ['The beer still holds CO₂ from fermentation, more of it when it is cold.', 'Volumes: British ale 1.5 to 2, pale ale 2.2 to 2.7, lager 2.5, wheat beer 3 to 4.', 'Boil the sugar in a little water, and stir it in gently before you fill the bottles.'],
      example: '19 l at 20 °C, 2.4 volumes\n106.8 g table sugar',
      faq: [['Which temperature do I enter?', 'The warmest the beer has had after fermentation ended, since gas that has left does not come back.'], ['How long does it take?', 'About two weeks at room temperature.'], ['Must fermentation be over?', 'Yes. The gravity must stay the same for three days, or the bottles can burst.']],
    },
  },
  'cooking-time-calculator': {
    fields: [select('k', 'Roast', [['chicken', 'Chicken, 180 °C'], ['turkey', 'Turkey, 165 °C'], ['beef-r', 'Beef, rare, 180 °C'], ['beef-m', 'Beef, medium, 180 °C'], ['beef-w', 'Beef, well done, 180 °C'], ['pork', 'Pork, 180 °C'], ['lamb-m', 'Lamb, medium, 180 °C']]), pos('w', 'Weight (kg)', 1.8, { max: 30 }), text('t', 'Ready at', '19:00')],
    run: ({ n, s }) => {
      const [per, plus, core, rest]: [number, number, number, number] = ({ chicken: [45, 20, 74, 15], turkey: [32, 20, 74, 30], 'beef-r': [40, 20, 50, 20], 'beef-m': [50, 25, 58, 20], 'beef-w': [60, 30, 70, 20], pork: [60, 30, 71, 15], 'lamb-m': [50, 25, 60, 15] } as Record<string, [number, number, number, number]>)[s.k];
      const m = /^\s*([01]?\d|2[0-3]):([0-5]\d)\s*$/.exec(s.t);
      if (!m) throw new Error('Write the time like 19:00.');
      const cook = per * n.w + plus;
      const at = (x: number) => { const t = (((Number(m[1]) * 60 + Number(m[2]) - Math.round(x)) % 1440) + 1440) % 1440; return `${String(Math.floor(t / 60)).padStart(2, '0')}:${String(t % 60).padStart(2, '0')}`; };
      return { rows: [['Time in the oven', `${Math.floor(Math.round(cook) / 60)} h ${Math.round(cook) % 60} min`], ['Into the oven at', at(cook + rest)], ['Out of the oven at', at(rest)], ['Rest', `${rest} min`], ['Core temperature', `${core} °C`]], note: 'Ovens differ. The core temperature decides, not the clock.' };
    },
    about: {
      seo: 'Roast Cooking Time Calculator by Weight',
      intro: 'A roasting time calculator that tells by weight how long chicken, turkey, beef, pork or lamb needs, when to put it in, and the core temperature.',
      notes: ['The rule of thumb is a time per kilogram plus a fixed part.', 'With a fan, set the oven 20 °C lower.', 'While it rests, the core warms by another 3 to 5 °C, and the juice spreads out.'],
      example: 'Chicken, 1.8 kg\n1 h 41 min, core 74 °C',
      faq: [['Where do I measure?', 'In the thickest part, without touching the bone. For poultry between leg and breast.'], ['Does the stuffing count?', 'Yes, weigh the bird with it. The stuffing must reach 74 °C too.'], ['What if it is ready too early?', 'Wrapped in foil and a towel, a large roast stays hot for an hour.']],
    },
  },
  /* ---- Making things ------------------------------------------------------------ */
  '3d-print-cost-calculator': {
    fields: [pos('g', 'Filament used (g)', 85, { max: 1e7 }), pos('p', 'Price per kg', 20, { max: 1e6 }), num('h', 'Printing time (hours)', 6, { min: 0, max: 1e5 }), num('w', 'Power (watts)', 120, { min: 0, max: 1e5 }), num('e', 'Price per kWh', 0.3, { min: 0, max: 1000 }), num('m', 'Printer: price per hour of wear', 0.1, { min: 0, max: 1e5 }), num('f', 'Failed prints (%)', 5, { min: 0, max: 95 }), num('l', 'Your work', 0, { min: 0, max: 1e7 }), num('x', 'Profit on top (%)', 0, { min: 0, max: 10000 })],
    run: ({ n }) => {
      const [a, b, c] = [(n.g / 1000) * n.p, (n.w / 1000) * n.h * n.e, n.h * n.m];
      const once = (a + b + c) / (1 - n.f / 100);
      const all = once + n.l;
      return { rows: [['Cost', money(all)], ['Price with profit', money(all * (1 + n.x / 100))], ['Filament', money(a)], ['Electricity', money(b)], ['Wear', money(c)], ['Failed prints', money(once - a - b - c)], ['Length of 1.75 mm PLA', unit(n.g / 1.24 / (Math.PI * 0.0875 ** 2) / 100, 'm', 1)]] };
    },
    about: {
      seo: '3D Print Cost Calculator: Filament and Power',
      intro: 'A 3D print cost calculator that adds up filament, electricity, wear, failed prints and your work, and gives the price at which you can sell.',
      notes: ['The slicer shows grams and hours after slicing.', 'Wear is the price of the printer and its parts divided by the hours it lasts, such as 400 ÷ 4,000 h.', 'Electricity is mostly the smallest part.'],
      example: '85 g, 6 h\n2.65',
      faq: [['How long does 1 kg of filament last?', 'About 335 m of 1.75 mm PLA.'], ['What does a printer use?', 'Around 80 to 150 W on average, more with a hot bed for ABS.'], ['What profit do shops take?', 'Often 30 to 100 per cent on top, or a fixed price per hour.']],
    },
  },
  'filament-length-calculator': {
    fields: [select('m', 'You know', [['g', 'Weight (g)'], ['l', 'Length (m)']]), pos('v', 'Value', 1000, { max: 1e9 }), select('d', 'Thickness', [['1.75', '1.75 mm'], ['2.85', '2.85 mm']]), select('p', 'Material', [['1.24', 'PLA'], ['1.27', 'PETG'], ['1.04', 'ABS'], ['1.07', 'ASA'], ['1.21', 'TPU'], ['1.14', 'Nylon'], ['1.2', 'Polycarbonate']])],
    run: ({ n, s }) => {
      const perM = Math.PI * (Number(s.d) / 20) ** 2 * 100 * Number(s.p);
      const [g, l] = s.m === 'g' ? [n.v, n.v / perM] : [n.v * perM, n.v];
      return { rows: [['Length', unit(l, 'm', 2)], ['Weight', unit(g, 'g', 2)], ['Volume', unit(g / Number(s.p), 'cm³', 2)], ['One metre weighs', unit(perM, 'g', 3)]] };
    },
    about: {
      seo: 'Filament Length Calculator: Grams to Metres',
      intro: 'A filament calculator that turns the weight of PLA, PETG, ABS, TPU and other filaments into metres and back, for 1.75 and 2.85 mm.',
      notes: ['Length = weight ÷ density ÷ cross-section.', 'To see what is left on a spool, weigh it and take off the empty spool, mostly 150 to 250 g.', 'Filled filaments, with wood or metal, have other densities.'],
      example: '1,000 g PLA, 1.75 mm\n335.28 m',
      faq: [['Will the rest be enough for my print?', 'Compare the grams from the slicer with the weight left, and keep 5 per cent in reserve.'], ['Is the thickness exact?', 'Good filament keeps to within 0.03 mm, which makes up to 3 per cent.'], ['Does colour change the weight?', 'Hardly.']],
    },
  },
  'knitting-gauge-calculator': {
    fields: [pos('s', 'Your swatch: stitches', 22, { max: 1000 }), pos('r', 'Your swatch: rows', 30, { max: 1000 }), pos('c', 'Measured over (cm)', 10, { max: 1000 }), pos('w', 'Width you want (cm)', 50, { max: 1e5 }), pos('h', 'Height you want (cm)', 60, { max: 1e5 }), num('m', 'Pattern repeats every (stitches)', 1, { min: 1, max: 1000, int: true }), num('e', 'Edge stitches', 2, { min: 0, max: 1000, int: true })],
    run: ({ n }) => {
      const raw = (n.w * n.s) / n.c;
      const st = Math.max(1, Math.round((raw - n.e) / n.m)) * n.m + n.e;
      const rows = Math.round((n.h * n.r) / n.c);
      return { rows: [['Cast on', `${st} stitches`], ['Rows', rows], ['That will be', `${fix((st * n.c) / n.s, 1)} × ${fix((rows * n.c) / n.r, 1)} cm`], ['Stitches in all', st * rows]] };
    },
    about: {
      seo: 'Knitting Gauge Calculator: Stitches to Cast On',
      intro: 'A knitting and crochet gauge calculator that turns your swatch into the stitches to cast on and the rows to work, and keeps the pattern repeat whole.',
      notes: ['Knit a swatch of at least 12 × 12 cm, wash it, and count in the middle.', 'Stitches are rounded so that the pattern fits, plus the edge stitches.', 'One stitch more or less over 10 cm changes a jumper by a whole size.'],
      example: '22 stitches per 10 cm, 50 cm wide\n110 stitches',
      faq: [['My gauge does not match the pattern. What now?', 'Too many stitches: take thicker needles. Too few: thinner ones.'], ['Does it work for crochet?', 'Yes, in the same way.'], ['Do I need the rows?', 'For pieces with a fixed height, such as sleeves with decreases, yes.']],
    },
  },
  'resin-volume-calculator': {
    fields: [select('k', 'Shape', [['box', 'Box'], ['cyl', 'Cylinder']]), pos('l', 'Length or diameter (cm)', 30, { max: 1e5 }), pos('w', 'Width (cm)', 20, { max: 1e5, when: (r) => r.k !== 'cyl' }), pos('h', 'Height (cm)', 1, { max: 1e5 }), text('r', 'Resin to hardener', '2:1'), pos('d', 'Density (g/cm³)', 1.1, { max: 30 }), num('x', 'Extra (%)', 5, { min: 0, max: 200 })],
    run: ({ n, s }) => {
      const m = /^\s*(\d+(?:\.\d+)?)\s*[:/]\s*(\d+(?:\.\d+)?)\s*$/.exec(s.r);
      if (!m || !(Number(m[1]) > 0) || !(Number(m[2]) > 0)) throw new Error('Write the mix like 2:1 or 100:60.');
      const v = (s.k === 'cyl' ? (Math.PI / 4) * n.l ** 2 : n.l * n.w) * n.h * (1 + n.x / 100);
      const g = v * n.d;
      const a = Number(m[1]) / (Number(m[1]) + Number(m[2]));
      return { rows: [['Volume', unit(v, 'ml', 1)], ['Weight', unit(g, 'g', 1)], ['Resin', unit(g * a, 'g', 1)], ['Hardener', unit(g * (1 - a), 'g', 1)]], note: n.h > 2 ? 'Most table resins may be poured only 1 to 2 cm thick at a time. Thick layers get hot and crack.' : 'The parts are given by weight. If your resin is mixed by volume, use the volume in the same ratio.' };
    },
    about: {
      seo: 'Epoxy Resin Calculator: Volume and Mix Ratio',
      intro: 'An epoxy resin calculator that tells how much resin and hardener to mix for a table, tray or mould, from its size, the ratio and a little extra.',
      notes: ['Volume = length × width × height. 1 cm³ is 1 ml.', 'Look at the label for whether the ratio is by weight or by volume. The two are not the same.', 'For odd moulds, fill them with water and pour it into a measuring jug.'],
      example: '30 × 20 × 1 cm, 2:1\n693 g: 462 g resin, 231 g hardener',
      faq: [['Can I add more hardener to be faster?', 'No. The mix then stays sticky or gets too hot.'], ['How much for a coat?', 'About 1 kg per square metre and millimetre.'], ['Why does it stay sticky?', 'Mostly wrong weighing, too little stirring, or a room below 18 °C.']],
    },
  },
  'candle-wax-calculator': {
    fields: [num('n', 'Candles', 6, { min: 1, max: 1e6, int: true }), pos('v', 'Water one jar holds (ml)', 200, { max: 1e6 }), select('w', 'Wax', [['0.86', 'Soy'], ['0.9', 'Paraffin'], ['0.96', 'Beeswax'], ['0.92', 'Coconut']]), num('f', 'Fragrance (% of the wax)', 8, { min: 0, max: 20 }), num('p', 'Fill up to (%)', 85, { min: 10, max: 100 })],
    run: ({ n, s }) => {
      const all = n.v * (n.p / 100) * Number(s.w);
      const wax = all / (1 + n.f / 100);
      return { rows: [['Wax in all', unit(wax * n.n, 'g', 0)], ['Fragrance in all', unit((all - wax) * n.n, 'g', 1)], ['Wax for one', unit(wax, 'g', 1)], ['Fragrance for one', unit(all - wax, 'g', 1)]], note: n.f > 10 ? 'Most waxes hold at most 10 per cent. More can sweat out or burn badly.' : undefined };
    },
    about: {
      seo: 'Candle Wax Calculator: Wax and Fragrance',
      intro: 'A candle wax calculator that tells how much soy, paraffin or beeswax and fragrance oil your jars need, from the water that fits into one.',
      notes: ['Fill a jar with water and weigh it: grams are millilitres.', 'Wax is lighter than water, so a 200 ml jar takes less than 200 g.', 'Fragrance is counted on the wax: 8 per cent means 8 g for each 100 g of wax.'],
      example: '6 jars of 200 ml, soy, 8%\n812 g wax, 65 g fragrance',
      faq: [['How much fragrance is right?', '6 to 10 per cent for soy, 3 to 6 for paraffin. Follow the maker of the wax.'], ['At what heat do I add it?', 'Mostly at 60 to 65 °C, and then stir for two minutes.'], ['Which wick do I need?', 'It depends on the width of the jar and the wax. Test one before you make many.']],
    },
  },
  'soap-lye-calculator': {
    fields: [area('o', 'Oils (g)', 'Olive 500\nCoconut 250\nPalm 250', { rows: 6, hint: 'Olive, coconut, palm, sunflower, rapeseed, castor, shea, cocoa butter, lard, tallow, almond, avocado, rice bran.' }), num('s', 'Superfat (%)', 5, { min: 0, max: 30 }), num('w', 'Water (% of the oils)', 33, { min: 15, max: 60 }), select('k', 'Lye', [['n', 'NaOH, for bars'], ['k', 'KOH, for liquid soap']]), num('p', 'Purity of the lye (%)', 100, { min: 50, max: 100 })],
    run: ({ n, s }) => {
      // Saponification values in mg KOH per g, usual middle values.
      const SAP: [RegExp, number, string][] = [[/oliv/, 190, 'Olive'], [/coco(?!a)|kokos/, 257, 'Coconut'], [/kernel/, 247, 'Palm kernel'], [/palm/, 199, 'Palm'], [/sunflower/, 189, 'Sunflower'], [/rape|canola/, 186, 'Rapeseed'], [/castor/, 180, 'Castor'], [/shea/, 179, 'Shea butter'], [/cocoa|cacao/, 194, 'Cocoa butter'], [/lard/, 198, 'Lard'], [/tallow/, 200, 'Tallow'], [/almond/, 195, 'Sweet almond'], [/avocado/, 186, 'Avocado'], [/rice/, 187, 'Rice bran'], [/soy/, 191, 'Soybean'], [/hemp/, 193, 'Hemp'], [/jojoba/, 92, 'Jojoba']];
      const x = rowsOf(s.o, 'an oil and an amount', 'Olive 500').map(([a, g]) => { const f = SAP.find(([r]) => r.test(a.toLowerCase())); if (!f) throw new Error(`“${a.slice(0, 30)}” is not in the list of oils. Without its value the lye cannot be worked out safely.`); return { name: f[2], g, v: f[1] }; });
      const oils = x.reduce((a, b) => a + b.g, 0);
      if (!oils) throw new Error('Enter at least one oil.');
      const pure = (x.reduce((a, b) => a + b.g * b.v, 0) / 1000) * (s.k === 'n' ? 39.997 / 56.106 : 1) * (1 - n.s / 100);
      const lye = pure / (n.p / 100);
      const water = (oils * n.w) / 100;
      return { rows: [[s.k === 'n' ? 'Lye (NaOH)' : 'Lye (KOH)', unit(lye, 'g', 1)], ['Water', unit(water, 'g', 1)], ['Strength of the lye water', percent((lye / (lye + water)) * 100, 1)], ['Soap mass', unit(oils + lye + water, 'g', 0)]], table: { caption: 'Oils', head: ['Oil', 'Amount (g)', 'Share (%)', 'KOH per g (mg)'], rows: x.map((y) => [y.name, y.g, Number(fix((y.g / oils) * 100, 1)), y.v]) }, note: 'Lye burns skin and eyes. Wear goggles and gloves, and always add the lye to the water, never the water to the lye.', tone: 'error' };
    },
    about: {
      seo: 'Soap Lye Calculator: NaOH and KOH for Oils',
      intro: 'A soap calculator that works out lye and water for cold-process soap from your oils, with superfat, for hard bars with NaOH or liquid soap with KOH.',
      notes: ['Each oil needs its own amount of lye, given by its saponification value.', 'Superfat is oil that stays free. 5 to 8 per cent makes the soap mild and gives a safety margin.', 'Oils vary a little from maker to maker. Check your recipe with a second calculator before you start.'],
      example: '1,000 g of oils, 5% superfat\n141.5 g NaOH',
      faq: [['Can I swap one oil for another?', 'Only if you work out the lye again.'], ['When can I use the soap?', 'After four to six weeks of drying.'], ['Which purity does KOH have?', 'Mostly 90 per cent. Look at the label and enter it.']],
    },
  },
  'fabric-calculator': {
    fields: [pos('w', 'Width of a piece (cm)', 40, { max: 1e4 }), pos('h', 'Length of a piece (cm)', 60, { max: 1e4 }), num('n', 'Pieces', 8, { min: 1, max: 1e5, int: true }), pos('b', 'Width of the fabric (cm)', 140, { max: 1e4 }), num('s', 'Seam all round (cm)', 1.5, { min: 0, max: 50 }), num('x', 'Shrinking (%)', 5, { min: 0, max: 50 }), check('t', 'Pieces may be turned', true)],
    run: ({ n, b }) => {
      const [w, h] = [n.w + 2 * n.s, n.h + 2 * n.s];
      const plan = (a: number, c: number) => { const per = Math.floor(n.b / a + 1e-9); return per ? { per, rows: Math.ceil(n.n / per), len: Math.ceil(n.n / per) * c } : null; };
      const o = [plan(w, h), b.t ? plan(h, w) : null].map((p, i) => p && { ...p, turned: i === 1 }).filter((p) => p !== null).sort((a, c) => a!.len - c!.len)[0];
      if (!o) throw new Error('A piece is wider than the fabric.');
      const len = o.len / (1 - n.x / 100);
      return { rows: [['Fabric to buy', unit(up(len / 10) / 10, 'm', 1)], ['Exactly', unit(len, 'cm', 1)], ['Side by side', `${o.per} pieces${o.turned ? ', turned' : ''}`], ['Rows', o.rows], ['Used', percent(((w * h * n.n) / (n.b * o.len)) * 100, 1)]] };
    },
    about: {
      seo: 'Fabric Calculator: How Many Metres Do I Need?',
      intro: 'A fabric calculator that lays rectangular pieces on the width of the fabric, adds seams and shrinking, and tells how many metres to buy.',
      notes: ['It compares both directions and takes the one that needs less.', 'Do not turn pieces if the fabric has a direction, a stripe or a pile such as velvet.', 'For patterns that must match, add one repeat per row.'],
      example: '8 cushions of 40 × 60 cm on 140 cm\n1.9 m',
      faq: [['How wide is fabric?', 'Cotton mostly 110 or 140 to 150 cm, home fabrics 140 or 280 cm.'], ['Should I wash it first?', 'Yes, cotton and linen shrink by 3 to 8 per cent.'], ['Can it plan clothes?', 'Only roughly, by the rectangle around each part. Curved parts can be laid closer.']],
    },
  },
  /* ---- Garden and house ------------------------------------------------------------ */
  'plant-spacing-calculator': {
    fields: [pos('l', 'Bed length (m)', 4, { max: 1e5 }), pos('w', 'Bed width (m)', 1.2, { max: 1e5 }), pos('p', 'Between plants (cm)', 30, { max: 1e5 }), pos('r', 'Between rows (cm)', 30, { max: 1e5 }), select('s', 'Pattern', [['g', 'Straight rows'], ['t', 'Shifted rows (triangle)']]), num('e', 'Free edge (cm)', 15, { min: 0, max: 1e5 })],
    run: ({ n, s }) => {
      const [L, W] = [n.l * 100 - 2 * n.e, n.w * 100 - 2 * n.e];
      if (L < 0 || W < 0) throw new Error('The edge is wider than the bed.');
      const gap = s.s === 't' ? n.r * Math.sqrt(0.75) : n.r;
      const rows = Math.floor(W / gap + 1e-9) + 1;
      const per = Math.floor(L / n.p + 1e-9) + 1;
      const less = Math.max(0, Math.floor((L - n.p / 2) / n.p + 1e-9) + 1);
      const all = s.s === 't' ? Math.ceil(rows / 2) * per + Math.floor(rows / 2) * less : rows * per;
      if (all > 1e12) throw new Error('That is too many plants. Check the units.');
      return { rows: [['Plants', all], ['Rows', rows], ['In a row', s.s === 't' && less !== per ? `${per} and ${less}` : per], ['Per square metre', fix(all / (n.l * n.w), 1)]] };
    },
    about: {
      seo: 'Plant Spacing Calculator: Plants per Bed',
      intro: 'A plant spacing calculator that tells how many plants fit into a bed in straight or shifted rows, with a free edge, and how many that is per m².',
      notes: ['Shifted rows stand closer together at the same distance between plants, which fits in up to 15 per cent more.', 'Typical distances in cm: lettuce 25, tomatoes 60, carrots 5 with 30 between rows, box hedge 15.', 'The space given on the seed bag is for full-grown plants.'],
      example: '4 × 1.2 m at 30 cm\n52 plants',
      faq: [['Can I plant closer?', 'A little, in rich soil and with enough water. Too close brings mildew.'], ['How many plants for a hedge?', 'Take a bed as wide as a line: 0 edge and one row.'], ['What about ground cover?', '6 to 12 plants per m², until they have grown together.']],
    },
  },
  'fertilizer-calculator': {
    fields: [text('n', 'N-P-K on the bag', '12-6-18'), pos('a', 'Area (m²)', 100, { max: 1e9 }), pos('t', 'Nitrogen you want (g/m²)', 5, { max: 1000 })],
    run: ({ n, s }) => {
      const m = /^\s*(\d{1,2}(?:\.\d+)?)\s*[-:/+ ]\s*(\d{1,2}(?:\.\d+)?)\s*[-:/+ ]\s*(\d{1,2}(?:\.\d+)?)\s*$/.exec(s.n);
      if (!m) throw new Error('Write the numbers like 12-6-18.');
      const [N, P, K] = m.slice(1).map(Number);
      if (N + P + K > 100) throw new Error('The three numbers cannot add up to more than 100.');
      if (!N) throw new Error('This fertiliser has no nitrogen, so it cannot be counted by nitrogen.');
      const g = n.t / (N / 100);
      return { rows: [['Fertiliser', unit((g * n.a) / 1000, 'kg', 3)], ['Per square metre', unit(g, 'g', 1)], ['Phosphate (P₂O₅)', unit((g * P) / 100, 'g/m²', 2)], ['Potash (K₂O)', unit((g * K) / 100, 'g/m²', 2)], ['Pure phosphorus', unit(((g * P) / 100) * 0.4364, 'g/m²', 2)], ['Pure potassium', unit(((g * K) / 100) * 0.8301, 'g/m²', 2)]], note: n.t > 10 ? 'More than 10 g of nitrogen per m² at once can burn plants and end up in the groundwater. Split it over the year.' : undefined };
    },
    about: {
      seo: 'Fertilizer Calculator: NPK Amount per Area',
      intro: 'A fertilizer calculator that tells how much of an NPK fertiliser to spread for the nitrogen your lawn or bed needs, and how much P and K come with it.',
      notes: ['12-6-18 means 12% nitrogen, 6% phosphate and 18% potash by weight.', 'A lawn needs about 15 to 25 g of nitrogen per m² a year, in three or four parts.', 'A soil test tells what is missing. Many gardens have more than enough phosphate.'],
      example: '12-6-18 for 100 m² at 5 g N\n4.167 kg',
      faq: [['When should I fertilise?', 'While plants grow, from spring to late summer, and not in frost or drought.'], ['Is organic fertiliser counted the same way?', 'Yes, but only a part of its nitrogen works in the first year.'], ['What does P₂O₅ mean?', 'An old way to state phosphorus. Only 44 per cent of it is pure phosphorus.']],
    },
  },
  'grass-seed-calculator': {
    fields: [pos('a', 'Lawn (m²)', 80, { max: 1e9 }), select('k', 'You are', [['35', 'Sowing a new lawn'], ['20', 'Thickening an old one'], ['50', 'Mending bare spots']]), num('g', 'Or as on the bag (g/m²)', '', { min: 1, max: 1000, optional: true }), pos('b', 'Bag (kg)', 1, { max: 1e5 })],
    run: ({ n, s }) => { const g = Number.isNaN(n.g) ? Number(s.k) : n.g; const kg = (n.a * g) / 1000; return { rows: [['Seed', unit(kg, 'kg', 2)], ['Bags', up(kg / n.b)], ['Rate', unit(g, 'g/m²')], ['Topsoil for 1 cm', unit(n.a * 0.01, 'm³', 2)]] }; },
    about: {
      seo: 'Grass Seed Calculator: How Much for My Lawn?',
      intro: 'A grass seed calculator that tells how much seed and how many bags you need for a new lawn, for thickening an old one, or for mending bare spots.',
      notes: ['Usual amounts: 30 to 40 g per m² for a new lawn and 15 to 25 g for thickening.', 'Sow half lengthways and half across, so that no strips stay bare.', 'Keep the ground moist for three weeks, with little water several times a day.'],
      example: '80 m², new lawn\n2.8 kg',
      faq: [['When is the best time?', 'From April to June and from late August to September, once the soil has 10 °C.'], ['Does more seed help?', 'No. Too many seedlings take light and water from each other.'], ['Must I cover the seed?', 'Only press it on. Grass needs light to sprout.']],
    },
  },
  'rainwater-harvesting-calculator': {
    fields: [pos('a', 'Roof area seen from above (m²)', 80, { max: 1e8 }), pos('r', 'Rain a year (mm)', 700, { max: 20000 }), select('k', 'Roof', [['0.9', 'Tiles, slate or metal'], ['0.8', 'Flat, with foil'], ['0.6', 'Flat, with gravel'], ['0.4', 'Green roof']]), num('f', 'Lost in the filter (%)', 10, { min: 0, max: 90 }), num('u', 'You use a day (litres)', 100, { min: 0, max: 1e7 })],
    run: ({ n, s }) => {
      const y = n.a * n.r * Number(s.k) * (1 - n.f / 100);
      const use = n.u * 365;
      const tank = (Math.min(y, use || y) * 21) / 365;
      return { rows: [['Water a year', unit(y / 1000, 'm³', 1)], ['A day on average', unit(y / 365, 'litres', 0)], ['Covers of your use', use ? percent(Math.min(100, (y / use) * 100), 0) : '–'], ['Tank for three weeks', unit(up(tank / 100) * 100, 'litres', 0)], ['A shower of 10 mm brings', unit(n.a * 10 * Number(s.k), 'litres', 0)]] };
    },
    about: {
      seo: 'Rainwater Harvesting Calculator: Roof and Tank',
      intro: 'A rainwater calculator that shows how many litres your roof collects in a year, how much of your use that covers, and how large the tank should be.',
      notes: ['1 mm of rain on 1 m² is exactly 1 litre.', 'What counts is the ground the roof covers, not the slope.', 'A tank for about three weeks is a usual size. Larger ones rarely fill up.'],
      example: '80 m², 700 mm\n45.4 m³ a year',
      faq: [['Where do I find the yearly rain?', 'At the weather service. Berlin has about 570 mm, London 600, Mumbai 2,200.'], ['Can I drink it?', 'Not without treatment. It suits the garden, the toilet and washing.'], ['How much does a garden need?', 'About 10 to 20 litres per m² and week in summer.']],
    },
  },
  'solar-panel-calculator': {
    fields: [pos('u', 'Electricity you use a year (kWh)', 3500, { max: 1e9 }), pos('s', 'Yield (kWh a year per kWp)', 1000, { max: 3000 }), pos('w', 'Panel (Wp)', 440, { max: 2000 }), pos('a', 'Panel area (m²)', 2, { max: 20 }), num('c', 'Price per kWp', 1500, { min: 0, max: 1e7 }), num('e', 'Price of electricity (kWh)', 0.35, { min: 0, max: 1000 }), num('o', 'You use yourself (%)', 30, { min: 0, max: 100 }), num('f', 'Paid for the rest (kWh)', 0.08, { min: 0, max: 1000 })],
    run: ({ n }) => {
      const k = up((n.u / n.s / n.w) * 1000);
      const kwp = (k * n.w) / 1000;
      const y = kwp * n.s;
      const gain = Math.min(n.u, y * (n.o / 100)) * n.e + (y - Math.min(n.u, y * (n.o / 100))) * n.f;
      const cost = kwp * n.c;
      return { rows: [['Panels', k], ['Power', unit(kwp, 'kWp', 2)], ['Roof', unit(k * n.a, 'm²', 1)], ['Electricity a year', unit(y, 'kWh', 0)], ['Cost', money(cost)], ['Worth a year', money(gain)], ['Paid back after', gain > 0 ? unit(cost / gain, 'years', 1) : 'Never']] };
    },
    about: {
      seo: 'Solar Panel Calculator: Panels, Roof, Payback',
      intro: 'A solar panel calculator that tells how many panels make as much electricity as you use, how much roof they need and when they have paid for themselves.',
      notes: ['The yield depends on the place: about 950 kWh per kWp in Germany or England, 1,500 in Spain, 1,600 in India.', 'Without a battery a home uses about 30 per cent itself, with one 60 to 70.', 'Panels lose about 0.4 per cent of their power a year. That is not counted here.'],
      example: '3,500 kWh a year\n8 panels, 3.52 kWp',
      faq: [['Which direction is best?', 'South brings most, and east and west spread it better over the day, at 80 to 85 per cent of the yield.'], ['How do I find my yield?', 'The free PVGIS service of the EU shows it for any address.'], ['Is a battery worth it?', 'It depends on the price. Count its cost and the higher share of own use.']],
    },
  },
  'appliance-energy-calculator': {
    fields: [area('d', 'Devices: watts and hours a day', 'Fridge 40 24\nTelevision 100 4\nRouter 10 24\nKettle 2200 0.2', { rows: 7 }), num('p', 'Price per kWh', 0.3, { min: 0, max: 1000 })],
    run: ({ n, s }) => {
      const x = linesOf(s.d).filter((l) => l.trim()).map((l, i) => { const m = /^\s*(.*?)[\s,;:]+(\d+(?:\.\d+)?)\s*w?[\s,;x×]+(\d+(?:\.\d+)?)\s*h?\s*$/i.exec(l); if (!m) throw new Error(`Line ${i + 1} must be a name, watts and hours, such as Television 100 4.`); if (Number(m[3]) > 24) throw new Error(`Line ${i + 1} has more than 24 hours a day.`); if (Number(m[2]) > 1e9) throw new Error(`Line ${i + 1} has too many watts.`); return { t: m[1] || `Device ${i + 1}`, k: (Number(m[2]) * Number(m[3]) * 365) / 1000 }; });
      if (!x.length) throw new Error('Enter at least one device.');
      const all = x.reduce((a, b) => a + b.k, 0);
      return { rows: [['A year', unit(all, 'kWh', 0)], ['Costs a year', money(all * n.p)], ['Costs a month', money((all * n.p) / 12)]], table: { caption: 'Largest first', head: ['Device', 'kWh a year', 'Cost a year', 'Share (%)'], rows: [...x].sort((a, b) => b.k - a.k).map((y) => [y.t, Number(fix(y.k, 1)), money(y.k * n.p), all ? Number(fix((y.k / all) * 100, 1)) : 0]) } };
    },
    about: {
      seo: 'Appliance Energy Calculator: kWh and Cost',
      intro: 'An appliance energy calculator that adds up what your devices use in a year, what that costs, and which of them eats up most of the money.',
      notes: ['kWh = watts × hours ÷ 1,000.', 'A fridge runs only part of the time. Its average is about 20 to 50 W, not the number on the plate.', 'A plug-in meter for a few coins shows the real use.'],
      example: 'Router, 10 W all day\n87.6 kWh a year',
      faq: [['What does standby cost?', 'Each watt all year is 8.8 kWh, at 0.30 so about 2.60.'], ['Where do I find the watts?', 'On the plate at the back. If only amperes are given, multiply by the volts.'], ['What uses most in a home?', 'Heating, hot water and air conditioning, then fridge, dryer and cooking.']],
    },
  },
  /* ---- On the road ---------------------------------------------------------------- */
  'ev-charging-calculator': {
    fields: [pos('b', 'Battery (kWh)', 60, { max: 5000 }), num('f', 'From (%)', 20, { min: 0, max: 100 }), num('t', 'To (%)', 80, { min: 0, max: 100 }), select('p', 'Charger', [['2.3', 'Socket, 2.3 kW'], ['7.4', 'Wall box, 7.4 kW'], ['11', 'Wall box, 11 kW'], ['22', 'Station, 22 kW'], ['50', 'Fast, 50 kW'], ['150', 'Fast, 150 kW']], '11'), num('l', 'Lost while charging (%)', 10, { min: 0, max: 50 }), num('e', 'Price per kWh', 0.35, { min: 0, max: 1000 }), pos('u', 'Car uses (kWh per 100 km)', 17, { max: 1000 })],
    run: ({ n, s }) => {
      if (n.t <= n.f) throw new Error('“To” must be above “From”.');
      const k = Number(s.p);
      const add = (n.b * (n.t - n.f)) / 100;
      const grid = add / (1 - n.l / 100);
      // Above 80% cars slow down; count that part at half speed on fast chargers.
      const slow = k >= 50 ? (n.b * Math.max(0, n.t - Math.max(80, n.f))) / 100 : 0;
      const h = (add + slow) / (1 - n.l / 100) / k;
      return { rows: [['Time', `${Math.floor(Math.round(h * 60) / 60)} h ${Math.round(h * 60) % 60} min`], ['Electricity', unit(grid, 'kWh', 1)], ['Cost', money(grid * n.e)], ['Range added', unit((add / n.u) * 100, 'km', 0)], ['Cost per 100 km', money((n.u / (1 - n.l / 100)) * n.e)]], note: k >= 50 ? 'On fast chargers the car sets the pace. In cold weather, or if the car takes less, it lasts longer.' : k > 11 ? 'Many cars take only 11 kW from such a station.' : undefined };
    },
    about: {
      seo: 'EV Charging Calculator: Time, Cost and Range',
      intro: 'An EV charging calculator that tells how long your electric car charges, what it costs with losses, and how many kilometres that brings.',
      notes: ['Time = energy ÷ power. About 10 per cent is lost at home, up to 20 at a plain socket.', 'Above 80 per cent fast charging slows down a lot, which is roughly counted in.', 'The slowest part decides: car, cable or station.'],
      example: '60 kWh, 20 to 80%, 11 kW\n3 h 38 min, 40 kWh',
      faq: [['Should I charge to 100%?', 'For daily use 80 per cent is kinder to most batteries. Before a long trip a full one is fine.'], ['Is charging at a socket safe?', 'Now and then, with a good cable. For every night get a wall box.'], ['What does my car use?', 'Mostly 14 to 22 kWh per 100 km, more in winter and on motorways.']],
    },
  },
  'tire-size-calculator': {
    fields: [text('a', 'Now', '205/55 R16'), text('b', 'Instead', '225/45 R17'), pos('v', 'Speedometer shows (km/h)', 100, { max: 1000 })],
    run: ({ n, s }) => {
      const p = (t: string) => { const m = /^\s*[A-Z]{0,2}\s*(\d{3})\s*[/ ]\s*(\d{2})\s*[-/ ]?\s*Z?R?F?\s*(\d{2}(?:\.\d)?)\b.*$/i.exec(t); if (!m) throw new Error(`“${t.trim().slice(0, 30)}” is not a tyre size. Write it like 205/55 R16.`); const [w, r, d] = m.slice(1).map(Number); const side = (w * r) / 100; return { w, side, rim: d, dia: d * 25.4 + 2 * side }; };
      const [a, b] = [p(s.a), p(s.b)];
      const k = b.dia / a.dia;
      const real = n.v * k;
      const d = (k - 1) * 100;
      return { rows: [['Difference', percent(d, 2)], ['Real speed', unit(real, 'km/h', 1)], ['Height of the car changes by', unit((b.dia - a.dia) / 2, 'mm', 1)]], table: { caption: 'Compared', head: ['', 'Now', 'Instead'], rows: [['Diameter (mm)', fix(a.dia, 1), fix(b.dia, 1)], ['Diameter (inches)', fix(a.dia / 25.4, 1), fix(b.dia / 25.4, 1)], ['Width (mm)', a.w, b.w], ['Side wall (mm)', fix(a.side, 1), fix(b.side, 1)], ['Circumference (mm)', fix(a.dia * Math.PI, 0), fix(b.dia * Math.PI, 0)], ['Turns per km', fix(1e6 / (a.dia * Math.PI), 0), fix(1e6 / (b.dia * Math.PI), 0)]] }, note: Math.abs(d) > 3 ? 'The difference is above 3 per cent. Speedometer and ABS may go wrong, and it is often not allowed.' : 'Check your papers for which sizes are allowed for your car.', tone: Math.abs(d) > 3 ? 'error' : undefined };
    },
    about: {
      seo: 'Tire Size Calculator: Compare Two Sizes',
      intro: 'A tire size calculator that compares two sizes such as 205/55 R16 and 225/45 R17, with diameter, circumference and how wrong the speedometer goes.',
      notes: ['205/55 R16 is 205 mm wide, with a side wall of 55 per cent of the width, on a rim of 16 inches.', 'A larger wheel makes the car faster than the speedometer says.', 'Stay within 2 to 3 per cent of the original circumference.'],
      example: '205/55 R16 to 225/45 R17\n0.38%',
      faq: [['What do 91V and the like mean?', 'How much weight the tyre carries (91 is 615 kg) and how fast it may go (V is 240 km/h).'], ['Can I just put on wider tyres?', 'Only if they fit the rim and the car, and your papers allow them.'], ['Do larger rims use more fuel?', 'Mostly a little, since they are heavier and wider.']],
    },
  },
  'bike-gear-calculator': {
    fields: [text('c', 'Chainrings (teeth)', '50, 34'), text('k', 'Sprockets (teeth)', '11, 12, 13, 14, 16, 18, 20, 22, 25, 28, 32'), pos('w', 'Wheel circumference (mm)', 2105, { max: 5000, hint: '700×25C is 2105, 29×2.2 is 2290.' }), pos('r', 'Cadence (turns a minute)', 90, { max: 300 })],
    run: ({ n, s }) => {
      const p = (t: string, w: string) => { const v = [...new Set((t.match(/\d+/g) ?? []).map(Number))]; if (!v.length || v.length > 14 || v.some((x) => x < 5 || x > 130)) throw new Error(`Enter the ${w} as numbers of teeth from 5 to 130, such as 50, 34.`); return v; };
      const [c, k] = [p(s.c, 'chainrings').sort((a, b) => b - a), p(s.k, 'sprockets').sort((a, b) => a - b)];
      const speed = (r: number) => (r * n.w * n.r * 60) / 1e6;
      const all = c.flatMap((a) => k.map((b) => a / b));
      const [hi, lo] = [Math.max(...all), Math.min(...all)];
      return { rows: [['Range', percent((hi / lo) * 100, 0)], ['Fastest gear', `${fix((hi * n.w) / 1000, 2)} m a turn, ${fix(speed(hi), 1)} km/h`], ['Easiest gear', `${fix((lo * n.w) / 1000, 2)} m a turn, ${fix(speed(lo), 1)} km/h`]], table: { caption: 'All gears', head: ['Chainring', 'Sprocket', 'Ratio', 'Metres a turn', 'Gear inches', 'km/h'], rows: c.flatMap((a) => k.map((b): Cell[] => [a, b, Number(fix(a / b, 2)), Number(fix(((a / b) * n.w) / 1000, 2)), Number(fix(((a / b) * n.w) / Math.PI / 25.4, 1)), Number(fix(speed(a / b), 1))])) } };
    },
    about: {
      seo: 'Bike Gear Calculator: Ratio, Speed, Gear Inches',
      intro: 'A bike gear calculator that lists every combination of chainring and sprocket with ratio, metres per turn, gear inches and speed at your cadence.',
      notes: ['Metres a turn = chainring ÷ sprocket × circumference of the wheel.', 'For steep hills a ratio of 1 or below helps.', 'Do not combine the large chainring with the largest sprocket. The chain runs too much at an angle.'],
      example: '50/11 at 90 turns\n51.7 km/h',
      faq: [['What are gear inches?', 'The width of a wheel driven directly, as on a penny-farthing, that would take you as far.'], ['How do I measure my wheel?', 'Roll the bike with your weight on it for one turn and measure the way.'], ['Which cadence is good?', 'Most riders feel well at 70 to 95 turns a minute.']],
    },
  },
  'engine-displacement-calculator': {
    fields: [pos('b', 'Bore (mm)', 86, { max: 2000 }), pos('s', 'Stroke (mm)', 86, { max: 5000 }), num('n', 'Cylinders', 4, { min: 1, max: 48, int: true }), num('c', 'Combustion chamber of one cylinder (cm³)', 50, { min: 0, max: 1e6 }), pos('r', 'Turns a minute', 6000, { max: 30000 })],
    run: ({ n }) => {
      const one = (Math.PI / 4) * (n.b / 10) ** 2 * (n.s / 10);
      return { rows: [['Displacement', unit(one * n.n, 'cm³', 1)], ['In litres', unit((one * n.n) / 1000, 'l', 2)], ['In cubic inches', unit((one * n.n) / 16.387064, 'cu in', 1)], ['One cylinder', unit(one, 'cm³', 1)], ['Compression', n.c ? `${fix((one + n.c) / n.c, 1)} : 1` : '–'], ['Shape', n.b > n.s * 1.001 ? 'Short stroke (oversquare)' : n.s > n.b * 1.001 ? 'Long stroke (undersquare)' : 'Square'], ['Average piston speed', unit((2 * (n.s / 1000) * n.r) / 60, 'm/s', 1)]] };
    },
    about: {
      seo: 'Engine Displacement and Compression Calculator',
      intro: 'An engine displacement calculator from bore, stroke and cylinders, in cc, litres and cubic inches, with compression ratio and piston speed.',
      notes: ['Displacement = π/4 × bore² × stroke × cylinders.', 'Compression = (cylinder + chamber) ÷ chamber. The chamber includes the gasket and the shape of the piston.', 'Road cars reach a piston speed of about 20 m/s, racing engines 25.'],
      example: '86 × 86 mm, 4 cylinders\n1,998.2 cm³',
      faq: [['Which compression is usual?', 'Petrol engines 9.5 to 13, diesel 15 to 18.'], ['What does boring out bring?', 'Displacement grows with the square: 87 instead of 86 mm gives 2.3 per cent more.'], ['Is a long stroke better?', 'It pulls well from low revs. A short stroke allows higher revs.']],
    },
  },
  'horsepower-calculator': {
    fields: [select('m', 'From', [['t', 'Torque and revs'], ['q', 'Quarter mile time'], ['w', 'Weight, speed and time']]), pos('t', 'Torque (Nm)', 300, { max: 1e6, when: (r) => r.m === 't' || !r.m }), pos('r', 'Turns a minute', 5000, { max: 1e5, when: (r) => r.m === 't' || !r.m }), pos('g', 'Weight with driver (kg)', 1500, { max: 1e6, when: (r) => r.m === 'q' || r.m === 'w' }), pos('q', 'Quarter mile (s)', 13.5, { max: 200, when: (r) => r.m === 'q' }), pos('v', 'Speed reached (km/h)', 100, { max: 1000, when: (r) => r.m === 'w' }), pos('s', 'In (seconds)', 7, { max: 1000, when: (r) => r.m === 'w' })],
    run: ({ n, s }) => {
      const kw = s.m === 't' ? (n.t * n.r * 2 * Math.PI) / 60000 : s.m === 'q' ? (n.g * 2.20462262 / (n.q / 5.825) ** 3) * 0.745699872 : (0.5 * n.g * (n.v / 3.6) ** 2) / n.s / 1000;
      return { rows: [['Power', unit(kw, 'kW', 1)], ['Horsepower (hp)', unit(kw / 0.745699872, 'hp', 1)], ['Metric horsepower (PS)', unit(kw / 0.73549875, 'PS', 1)], ...((s.m === 't' ? [] : [['Per tonne', unit(kw / 0.73549875 / (n.g / 1000), 'PS/t', 1)]]) as [string, Cell][])], note: s.m === 'w' ? 'This is the average power at the wheels without air drag. The engine itself has 30 to 60 per cent more.' : s.m === 'q' ? 'An estimate from experience. Grip and gears change it.' : undefined };
    },
    about: {
      seo: 'Horsepower Calculator: Torque, Quarter Mile',
      intro: 'A horsepower calculator that works out kW, hp and PS from torque and revs, from the quarter mile time, or from how fast a car speeds up.',
      notes: ['kW = Nm × turns a minute ÷ 9,549.', '1 kW is 1.36 PS or 1.34 hp. The metric PS is a little smaller than the hp.', 'Quarter mile: hp = weight in pounds ÷ (time ÷ 5.825)³.'],
      example: '300 Nm at 5,000\n157.1 kW, 213.6 PS',
      faq: [['Torque or power, which counts?', 'Power decides how fast a car speeds up. Torque at low revs makes driving relaxed.'], ['Why do power and torque in lb-ft cross at 5,252?', 'It follows from the units: hp = lb-ft × revs ÷ 5,252.'], ['Where does the rest of the fuel go?', 'About two thirds are lost as heat.']],
    },
  },
  /* ---- Sport ---------------------------------------------------------------------- */
  'cricket-run-rate-calculator': {
    fields: [num('t', 'Runs of the first side', 180, { min: 0, max: 5000, int: true }), num('r', 'Runs so far', 95, { min: 0, max: 5000, int: true }), text('o', 'Overs so far', '11.3'), num('m', 'Overs in all', 20, { min: 1, max: 100, int: true })],
    run: ({ n, s }) => {
      const o = overs(s.o, 'overs');
      if (o > n.m) throw new Error('More overs have been bowled than there are in all.');
      const balls = Math.round((n.m - o) * 6);
      const need = n.t + 1 - n.r;
      return { rows: [['Run rate now', o ? fix(n.r / o, 2) : '–'], ['Needed', need <= 0 ? 'Won' : balls ? `${need} from ${balls} balls` : 'Lost'], ['Required run rate', need > 0 && balls ? fix((need / balls) * 6, 2) : '–'], ['On course for', o ? Math.round((n.r / o) * n.m) : '–'], ['First side’s rate', fix(n.t / n.m, 2)]] };
    },
    about: {
      seo: 'Cricket Run Rate Calculator: Required Rate',
      intro: 'A cricket run rate calculator with the present rate, the rate needed to win, the balls left and the projected score, for T20, ODI and any other length.',
      notes: ['Run rate = runs ÷ overs. 11.3 overs are 11 and a half, not 11.3.', 'The target is one run more than the first side made.', 'The projected score assumes that the rate stays the same.'],
      example: '95 after 11.3 overs, 180 to beat\n86 from 51 balls, 10.12',
      faq: [['How is net run rate worked out?', 'With the net run rate calculator, over all matches of a tournament.'], ['What is a good rate in T20?', 'About 8 to 9 is usual, and above 10 is strong.'], ['What about rain?', 'Then the Duckworth–Lewis–Stern method sets a new target. Its tables are not public.']],
    },
  },
  'net-run-rate-calculator': {
    fields: [area('m', 'Matches: runs, overs, runs against, overs', '180 20 165 20\n150 18.2 149 20\n120 20 121 17.4', { rows: 5 }), num('o', 'Overs in a full match', 20, { min: 1, max: 100, int: true })],
    run: ({ n, s }) => {
      let [a, b, c, d] = [0, 0, 0, 0];
      const rows = linesOf(s.m).filter((l) => l.trim()).map((l, i): Cell[] => {
        const p = l.trim().replace(/\//g, ' ').split(/[\s,;]+/);
        const all = p.map((x) => /x$|out$/i.test(x));
        const v = p.map((x) => x.replace(/x$|out$/i, ''));
        if (v.length !== 4 || !/^\d{1,4}$/.test(v[0]) || !/^\d{1,4}$/.test(v[2])) throw new Error(`Line ${i + 1} needs four numbers, such as 180 20 165 19.3.`);
        const [x, y] = [all[1] ? n.o : overs(v[1], 'overs'), all[3] ? n.o : overs(v[3], 'overs')];
        if (!x || !y) throw new Error(`Line ${i + 1} has no overs.`);
        a += Number(v[0]); b += x; c += Number(v[2]); d += y;
        return [i + 1, fix(Number(v[0]) / x, 3), fix(Number(v[2]) / y, 3), fix(Number(v[0]) / x - Number(v[2]) / y, 3)];
      });
      if (!rows.length) throw new Error('Enter at least one match.');
      const nrr = a / b - c / d;
      return { rows: [['Net run rate', { show: `${nrr > 0 ? '+' : ''}${fix(nrr, 3)}`, copy: String(fix(nrr, 3)) }], ['Runs scored', `${a} in ${fix(b, 2)} overs`], ['Runs against', `${c} in ${fix(d, 2)} overs`]], table: { caption: 'Each match', head: ['Match', 'For', 'Against', 'Difference'], rows } };
    },
    about: {
      seo: 'Net Run Rate (NRR) Calculator for Cricket',
      intro: 'A net run rate calculator for a whole tournament: enter runs and overs of each match and get the NRR as it stands in the table, also for sides all out.',
      notes: ['NRR = all runs scored ÷ all overs faced − all runs against ÷ all overs bowled.', 'A side that is all out counts as if it had faced all its overs. Write an x after the overs: 17.4x.', 'It is not the average of the rates of each match.'],
      example: '180 in 20 against 165 in 20\n+0.75',
      faq: [['Why does 18.2 not mean 18.2 overs?', 'It stands for 18 overs and 2 balls, so 18.33.'], ['How do matches without a result count?', 'Not at all. Leave them out.'], ['What about matches cut short by rain?', 'Use the target and the overs that the referee sets.']],
    },
  },
  'batting-average-calculator': {
    fields: [select('g', 'Game', [['c', 'Cricket'], ['b', 'Baseball']]), num('r', 'Runs', 850, { min: 0, max: 1e6, int: true, when: (x) => x.g !== 'b' }), num('i', 'Innings', 22, { min: 0, max: 1e5, int: true, when: (x) => x.g !== 'b' }), num('n', 'Not out', 3, { min: 0, max: 1e5, int: true, when: (x) => x.g !== 'b' }), num('f', 'Balls faced', 1020, { min: 0, max: 1e7, int: true, when: (x) => x.g !== 'b' }), num('ab', 'At bats', 500, { min: 0, max: 1e6, int: true, when: (x) => x.g === 'b' }), num('h', 'Hits', 150, { min: 0, max: 1e6, int: true, when: (x) => x.g === 'b' }), num('d', 'Doubles', 30, { min: 0, max: 1e6, int: true, when: (x) => x.g === 'b' }), num('t', 'Triples', 5, { min: 0, max: 1e6, int: true, when: (x) => x.g === 'b' }), num('hr', 'Home runs', 25, { min: 0, max: 1e6, int: true, when: (x) => x.g === 'b' }), num('bb', 'Walks', 60, { min: 0, max: 1e6, int: true, when: (x) => x.g === 'b' }), num('hp', 'Hit by pitch', 5, { min: 0, max: 1e6, int: true, when: (x) => x.g === 'b' }), num('sf', 'Sacrifice flies', 5, { min: 0, max: 1e6, int: true, when: (x) => x.g === 'b' })],
    run: ({ n, s }) => {
      if (s.g === 'c') {
        if (n.n > n.i) throw new Error('There cannot be more not-outs than innings.');
        return { rows: [['Batting average', n.i > n.n ? fix(n.r / (n.i - n.n), 2) : 'Never out yet'], ['Strike rate', n.f ? fix((n.r / n.f) * 100, 2) : '–'], ['Runs per innings', n.i ? fix(n.r / n.i, 2) : '–'], ['Times out', n.i - n.n]] };
      }
      if (n.h > n.ab || n.d + n.t + n.hr > n.h) throw new Error('Hits cannot exceed at bats, and doubles, triples and home runs together cannot exceed the hits.');
      if (!n.ab) throw new Error('Enter at least one at bat.');
      const f3 = (x: number) => x.toFixed(3).replace(/^0/, '');
      const ba = n.h / n.ab;
      const obp = (n.h + n.bb + n.hp) / (n.ab + n.bb + n.hp + n.sf);
      const slg = (n.h + n.d + 2 * n.t + 3 * n.hr) / n.ab;
      return { rows: [['Batting average', f3(ba)], ['On-base percentage', f3(obp)], ['Slugging', f3(slg)], ['OPS', f3(obp + slg)], ['Isolated power', f3(slg - ba)]] };
    },
    about: {
      seo: 'Batting Average Calculator: Cricket, Baseball',
      intro: 'A batting average calculator for cricket, with strike rate and not-outs, and for baseball, with on-base percentage, slugging and OPS.',
      notes: ['Cricket: runs ÷ times out. An innings that ends not out does not count as out.', 'Baseball: hits ÷ at bats. Walks are not at bats.', 'OPS adds on-base percentage and slugging.'],
      example: '850 runs, 22 innings, 3 not out\n44.74',
      faq: [['What is good in cricket?', 'Above 50 in Tests is outstanding. Don Bradman reached 99.94.'], ['What is good in baseball?', 'Above .300. The league as a whole hits about .245.'], ['Why may a cricket average exceed all scores?', 'Because runs from not-out innings count, but the innings do not.']],
    },
  },
  'era-calculator': {
    fields: [num('e', 'Earned runs', 62, { min: 0, max: 1e5, int: true }), text('i', 'Innings pitched', '180.2', { hint: '.1 and .2 stand for one and two outs.' }), num('h', 'Hits', 150, { min: 0, max: 1e6, int: true }), num('w', 'Walks', 45, { min: 0, max: 1e6, int: true }), num('k', 'Strikeouts', 200, { min: 0, max: 1e6, int: true }), select('g', 'Innings in a game', [['9', '9'], ['7', '7 (softball, youth)'], ['6', '6 (Little League)']])],
    run: ({ n, s }) => {
      const m = /^\s*(\d{1,5})(?:\.([012]))?\s*$/.exec(s.i);
      if (!m) throw new Error('Write innings like 180.2. After the point only 0, 1 or 2 may stand.');
      const ip = Number(m[1]) + Number(m[2] ?? 0) / 3;
      if (!ip) throw new Error('Enter at least one out.');
      const g = Number(s.g);
      return { rows: [['ERA', ((n.e * g) / ip).toFixed(2)], ['WHIP', ((n.h + n.w) / ip).toFixed(3)], [`Strikeouts per ${g} innings`, ((n.k * g) / ip).toFixed(2)], [`Walks per ${g} innings`, ((n.w * g) / ip).toFixed(2)], ['Strikeouts per walk', n.w ? (n.k / n.w).toFixed(2) : '–']] };
    },
    about: {
      seo: 'ERA Calculator with WHIP and K/9 for Pitchers',
      intro: 'An ERA calculator for baseball and softball that works out earned run average, WHIP, strikeouts and walks per game from innings pitched.',
      notes: ['ERA = earned runs × 9 ÷ innings.', '180.2 innings are 180 and two thirds, since the digit counts outs.', 'WHIP = (walks + hits) ÷ innings.'],
      example: '62 earned runs in 180.2\n3.09',
      faq: [['What is a good ERA?', 'Below 3.50 is good in the major leagues, below 3.00 excellent.'], ['Which runs are not earned?', 'Those that score only because of errors or passed balls.'], ['Why divide by 7 for softball?', 'Its games have seven innings.']],
    },
  },
  'golf-handicap-calculator': {
    fields: [area('r', 'Rounds: score, course rating, slope', '92 71.4 128\n88 70.9 125\n95 72.1 131\n90 71.4 128\n87 70.2 120\n93 71.4 128\n91 71.0 126\n89 70.9 125', { rows: 8 }), text('c', 'Course to play: rating, slope, par', '71.4 128 72', { optional: true })],
    run: ({ s }) => {
      const d = linesOf(s.r).filter((l) => l.trim()).map((l, i) => { const v = l.trim().split(/[\s,;/]+/).map(Number); if (v.length !== 3 || v.some((x) => !(x > 0)) || v[0] > 250 || v[1] > 90 || v[1] < 50 || v[2] < 55 || v[2] > 155) throw new Error(`Line ${i + 1} needs score, course rating and slope (55 to 155), such as 92 71.4 128.`); return Math.round(((v[0] - v[1]) * 1130) / v[2]) / 10; });
      const n = d.length;
      if (n < 3) throw new Error('Enter at least three rounds.');
      const last = d.slice(-20);
      const k = last.length;
      const [use, adj] = k <= 3 ? [1, -2] : k === 4 ? [1, -1] : k === 5 ? [1, 0] : k === 6 ? [2, -1] : k <= 8 ? [2, 0] : k <= 11 ? [3, 0] : k <= 14 ? [4, 0] : k <= 16 ? [5, 0] : k <= 18 ? [6, 0] : k === 19 ? [7, 0] : [8, 0];
      const best = [...last].sort((a, b) => a - b).slice(0, use);
      const hi = Math.min(54, Math.round((best.reduce((a, b) => a + b, 0) / use + adj) * 10) / 10);
      const rows: [string, Cell][] = [['Handicap index', hi < 0 ? `+${fix(-hi, 1)}` : fix(hi, 1)], ['Rounds counted', `best ${use} of ${k}`]];
      if (s.c.trim()) { const v = s.c.trim().split(/[\s,;/]+/).map(Number); if (v.length !== 3 || v.some((x) => !(x > 0)) || v[1] > 155 || v[0] > 90 || v[2] > 90) throw new Error('Write the course like 71.4 128 72.'); rows.push(['Course handicap', Math.round((hi * v[1]) / 113 + (v[0] - v[2]))]); }
      return { rows, table: { caption: 'Rounds', head: ['Round', 'Differential'], rows: d.map((x, i) => [i + 1, x]) } };
    },
    about: {
      seo: 'Golf Handicap Calculator (World Handicap System)',
      intro: 'A golf handicap calculator that follows the World Handicap System: differentials from your rounds, the handicap index and the handicap for a course.',
      notes: ['Differential = (score − course rating) × 113 ÷ slope.', 'With 20 rounds the best 8 count. With fewer, fewer count, with a small correction.', 'The official index also caps sudden rises and counts weather. Your club’s value is the one that holds.'],
      example: '8 rounds\nBest 2 count',
      faq: [['Where do I find rating and slope?', 'On the scorecard, for each tee.'], ['Which score do I enter?', 'The adjusted one: at most a net double bogey on each hole.'], ['How high can the index be?', '54.0 for everyone.']],
    },
  },
  'swim-pace-calculator': {
    fields: [pos('d', 'Distance (m)', 1500, { max: 1e6 }), text('t', 'Time', '30:00'), select('p', 'Pool', [['25', '25 m'], ['50', '50 m'], ['22.86', '25 yards']])],
    run: ({ n, s }) => {
      const t = clock(s.t, 'time');
      const p = (t / n.d) * 100;
      return { rows: [['Per 100 m', time(p)], ['Per 100 yards', time(p * 0.9144)], ['Per length', time((t / n.d) * Number(s.p))], ['Lengths', up(n.d / Number(s.p))], ['Speed', unit((n.d / t) * 3.6, 'km/h', 2)]], table: { caption: 'At this pace', head: ['Distance', 'Time'], rows: ([['50 m', 50], ['100 m', 100], ['200 m', 200], ['400 m', 400], ['750 m (sprint triathlon)', 750], ['1,500 m (Olympic triathlon)', 1500], ['1.9 km (half ironman)', 1900], ['3.8 km (ironman)', 3800], ['10 km', 10000]] as [string, number][]).map(([a, b]) => [a, time((t / n.d) * b)]) } };
    },
    about: {
      seo: 'Swim Pace Calculator per 100 m and 100 yd',
      intro: 'A swim pace calculator that turns distance and time into the pace per 100 metres, per 100 yards and per length, with times for triathlon distances.',
      notes: ['Pace = time ÷ distance × 100.', '100 yards are 91.44 m, so the pace per 100 yards is shorter.', 'In open water most people are 5 to 10 per cent slower, except in a wetsuit.'],
      example: '1,500 m in 30:00\n2:00 per 100 m',
      faq: [['What is a usual pace?', 'Beginners swim 2:30 to 3:00, trained swimmers 1:30 to 2:00, and the best below 1:00 per 100 m.'], ['What is CSS?', 'Critical swim speed: a pace you could just hold for about half an hour. Many plans are built on it.'], ['Do turns matter?', 'Yes. Times in a 25 m pool are faster than in 50 m, by about 2 per cent.']],
    },
  },
  'dog-chocolate-calculator': {
    fields: [pos('w', 'Dog (kg)', 10, { max: 150 }), pos('g', 'Chocolate eaten (g)', 50, { max: 1e5 }), select('k', 'Kind', [['2.4', 'Milk chocolate'], ['5.5', 'Dark, 45 to 60%'], ['8', 'Dark, 70 to 85%'], ['16', 'Baking chocolate, unsweetened'], ['26', 'Cocoa powder'], ['0.04', 'White chocolate']])],
    run: ({ n, s }) => {
      const mg = n.g * Number(s.k);
      const d = mg / n.w;
      const [t, tone]: [string, 'success' | 'info' | 'error'] = d < 9 ? ['Below the amounts that usually cause signs', 'info'] : d < 20 ? ['Mild signs are possible, such as thirst and restlessness', 'error'] : d < 40 ? ['Vomiting, diarrhoea and restlessness are likely', 'error'] : d < 60 ? ['Heart trouble is possible. This is an emergency', 'error'] : ['Seizures and death are possible. This is an emergency', 'error'];
      return { rows: [['Theobromine and caffeine', unit(d, 'mg per kg', 1)], ['In all', unit(mg, 'mg', 0)], ['Estimate', t]], note: `Call a vet or an animal poison line now if you are unsure, if the dog is ill, old or very small, or if there are any signs.${d >= 9 ? ' Do not wait for signs. The first hours count.' : ''}`, tone };
    },
    about: {
      seo: 'Dog Chocolate Calculator: How Much Is Toxic?',
      intro: 'A dog chocolate calculator that estimates from weight, amount and kind of chocolate how much theobromine your dog has eaten and how serious that is.',
      notes: ['Dogs break down theobromine very slowly, so it builds up over hours.', 'Signs mostly start after 2 to 12 hours. From 20 mg per kg on, dogs often fall ill.', 'The amounts in chocolate vary. This is an estimate and takes no vet’s place.'],
      example: '10 kg dog, 50 g milk chocolate\n12 mg per kg',
      faq: [['My dog has just eaten chocolate. What do I do?', 'Note the kind and amount, and call a vet at once. Do not make the dog vomit on your own.'], ['Is white chocolate harmless?', 'It has hardly any theobromine, but much fat, which can harm the pancreas.'], ['Does it hold for cats?', 'Cats are at least as sensitive, but they rarely eat sweets. Call a vet as well.']],
    },
  },
};

export default specs;
