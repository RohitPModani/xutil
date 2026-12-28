import { area, check, fix, num, percent, plainNumber, pos, select, showNumber, unit, type Cell, type FieldDef, type Specs } from './engine';
import { tidy } from '../utils/numberInput';

const nan = Number.isNaN;
const FT = 0.3048;
const KG_LB = 0.45359237;
const ok = (n: number) => {
  if (!Number.isFinite(n) || Math.abs(n) > 1e15) throw new Error('The result is too large. Check the measurements.');
  return n;
};
const up = (n: number) => Math.ceil(ok(n) - 1e-9);
const cash = (n: number): Cell => {
  ok(n);
  return { show: n.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }), copy: n.toFixed(2) };
};
/* Building tools ask for lengths in metres or feet and answer in both. */
const system = select('u', 'Units', [['m', 'Metric'], ['f', 'Imperial']]);
const isM = (r: Record<string, string>) => r.u === 'm';
const isF = (r: Record<string, string>) => r.u === 'f';
const len = (k: string, label: string, m: number, f: number, opts: { hint?: string; when?: (r: Record<string, string>) => boolean } = {}): FieldDef[] => [
  num(`${k}m`, `${label} (m)`, m, { gt: 0, max: 100000, ...opts, when: (r) => isM(r) && (opts.when?.(r) ?? true) }),
  num(`${k}f`, `${label} (ft)`, f, { gt: 0, max: 300000, ...opts, when: (r) => isF(r) && (opts.when?.(r) ?? true) }),
];
/** The length in metres, whichever unit was typed. */
const m = (n: Record<string, number>, s: Record<string, string>, k: string) => (s.u === 'm' ? n[`${k}m`] : n[`${k}f`] * FT);
const areaOf = (a: number): Cell => ({ show: `${showNumber(fix(ok(a), 2))} m² (${showNumber(fix(a / FT / FT, 1))} sq ft)`, copy: String(fix(a, 2)) });
const volOf = (v: number): Cell => ({ show: `${showNumber(fix(ok(v), 3))} m³ (${showNumber(fix(v / 0.764554857984, 3))} cu yd)`, copy: String(fix(v, 3)) });
const waste = num('w', 'Allowance for waste (%)', 10, { min: 0, max: 100 });

const GRADES: [string, number][] = [['A+', 4], ['A', 4], ['A-', 3.7], ['B+', 3.3], ['B', 3], ['B-', 2.7], ['C+', 2.3], ['C', 2], ['C-', 1.7], ['D+', 1.3], ['D', 1], ['D-', 0.7], ['F', 0]];

/** 1 1/2 cups, ½ tsp, 200 g → the amount and the rest of the line. */
const FRACTIONS: Record<string, number> = { '½': 1 / 2, '⅓': 1 / 3, '⅔': 2 / 3, '¼': 1 / 4, '¾': 3 / 4, '⅕': 1 / 5, '⅖': 2 / 5, '⅗': 3 / 5, '⅘': 4 / 5, '⅙': 1 / 6, '⅚': 5 / 6, '⅛': 1 / 8, '⅜': 3 / 8, '⅝': 5 / 8, '⅞': 7 / 8 };
const kitchen = (n: number): string => {
  if (n >= 20 || Math.abs(n - Math.round(n)) < 0.02) return showNumber(n >= 20 ? Math.round(n) : Math.round(n));
  const w = Math.floor(n);
  const near = Object.entries(FRACTIONS).filter(([, v]) => [2, 3, 4, 8].some((d) => Math.abs(v * d - Math.round(v * d)) < 1e-9)).find(([, v]) => Math.abs(n - w - v) < 0.021);
  return near ? `${w || ''}${near[0]}` : showNumber(fix(n, 2));
};

const specs: Specs = {
  'paint-calculator': {
    fields: [system, ...len('l', 'Room length', 5, 16), ...len('b', 'Room width', 4, 13), ...len('h', 'Wall height', 2.5, 8), num('d', 'Doors', 1, { min: 0, max: 100, int: true }), num('win', 'Windows', 2, { min: 0, max: 100, int: true }), num('c', 'Coats', 2, { min: 1, max: 10, int: true }), check('ceil', 'Paint the ceiling too', false), pos('cov', 'Coverage (m² per litre)', 10, { max: 100, hint: 'On the tin. 10 m²/L is about 400 sq ft per US gallon.' })],
    run: ({ n, s, b }) => {
      const [l, w, h] = [m(n, s, 'l'), m(n, s, 'b'), m(n, s, 'h')];
      const gross = 2 * (l + w) * h;
      const net = gross - n.d * 1.9 - n.win * 1.5;
      if (net <= 0) throw new Error('The doors and windows take up more than the walls. Check the numbers.');
      const a = net + (b.ceil ? l * w : 0);
      const litres = ok((a * n.c) / n.cov);
      return { rows: [['Paint needed', unit(litres, 'litres', 1)], ['In US gallons', unit(litres / 3.785411784, 'gallons', 2)], ['Area to paint', areaOf(a)], ['Walls without openings', areaOf(net)], ...(b.ceil ? ([['Ceiling', areaOf(l * w)]] as [string, Cell][]) : []), ['Tins of 5 litres', up(litres / 5)]] };
    },
    about: {
      seo: 'Paint Calculator: How Much Paint for a Room',
      intro: 'A paint calculator that tells you how many litres or gallons a room needs from its size, doors, windows and coats, with the ceiling if you like.',
      notes: ['A door is counted as 1.9 m² and a window as 1.5 m².', 'Coverage is on the tin: 8 to 12 m² per litre for most wall paint, less on bare plaster or rough walls.', 'New plaster needs a primer or a thinned first coat as well.'],
      example: 'Room 5 × 4 × 2.5 m, 1 door, 2 windows, 2 coats\n8 litres',
      faq: [
        ['How many coats do I need?', 'Two for most colours. Going from dark to light, or using strong reds and yellows, can take three.'],
        ['Should I buy extra?', 'Yes, a little for touch-ups. Buy it all at once with the same batch number, since batches can differ in shade.'],
        ['How much paint for a ceiling?', 'Length times width, divided by the coverage, times the coats. Tick the box to add it here.'],
      ],
    },
  },
  'tile-calculator': {
    fields: [system, ...len('l', 'Area length', 4, 13), ...len('b', 'Area width', 3, 10), pos('tl', 'Tile length', 30, { hint: 'In cm, or inches for imperial.' }), pos('tw', 'Tile width', 60), num('g', 'Joint', 3, { min: 0, max: 100, hint: 'In mm for both systems.' }), waste, pos('box', 'Tiles in a box', 6, { optional: true, int: true })],
    run: ({ n, s }) => {
      const a = m(n, s, 'l') * m(n, s, 'b');
      const k = s.u === 'm' ? 0.01 : 0.0254;
      const one = (n.tl * k + n.g / 1000) * (n.tw * k + n.g / 1000);
      const net = up(a / one);
      const all = up((a / one) * (1 + n.w / 100));
      return { rows: [['Tiles to buy', all], ['Without waste', net], ...(nan(n.box) ? [] : ([['Boxes', up(all / n.box)]] as [string, Cell][])), ['Area', areaOf(a)], ['Tiles per m²', fix(1 / one, 2)]] };
    },
    about: {
      seo: 'Tile Calculator: How Many Tiles You Need',
      intro: 'A tile calculator that works out how many tiles and boxes a floor or wall needs from its size, the tile, the joint width and an allowance for cuts.',
      notes: ['Each tile is counted together with one joint, so wide joints reduce the number slightly.', 'Allow 10% for a straight layout and 15% for diagonal or herringbone patterns.', 'Add up several areas first, or work out each one and add the results.'],
      example: '4 × 3 m with 30 × 60 cm tiles, 3 mm joint, 10%\n73 tiles, 13 boxes of 6',
      faq: [
        ['Why do I need extra tiles?', 'Edges need cut tiles whose offcuts are often useless, and some break. Spares also help with repairs years later.'],
        ['How do I measure an L-shaped room?', 'Split it into two rectangles, work out the area of each and add them.'],
        ['Does the pattern change the number?', 'The area is the same, but diagonal and herringbone patterns waste more, so raise the allowance.'],
      ],
    },
  },
  'flooring-calculator': {
    fields: [system, ...len('l', 'Room length', 5, 16), ...len('b', 'Room width', 4, 13), waste, pos('p', 'One pack covers (m²)', 2.2, { max: 1000 }), num('c', 'Price per pack', 40, { min: 0, optional: true })],
    run: ({ n, s }) => {
      const a = m(n, s, 'l') * m(n, s, 'b');
      const need = a * (1 + n.w / 100);
      const packs = up(need / n.p);
      const per = 2 * (m(n, s, 'l') + m(n, s, 'b'));
      return { rows: [['Packs', packs], ['Floor area', areaOf(a)], ['With waste', areaOf(need)], ['Left over', areaOf(packs * n.p - a)], ['Skirting board', { show: `${fix(per, 2)} m (${fix(per / FT, 1)} ft), less doorways`, copy: String(fix(per, 2)) }], ...(nan(n.c) ? [] : ([['Cost', cash(packs * n.c)]] as [string, Cell][]))] };
    },
    about: {
      seo: 'Flooring Calculator: Laminate, Vinyl, Wood',
      intro: 'A flooring calculator for laminate, vinyl and wood that gives the number of packs, the cost and the length of skirting for a room.',
      notes: ['Allow 5 to 10% waste for straight boards and 15% for diagonal or herringbone.', 'What a pack covers is printed on it. Divide square feet by 10.764 to get square metres.', 'Floating floors need a gap of about 10 mm at every wall.'],
      example: '5 × 4 m, 10% waste, packs of 2.2 m²\n10 packs',
      faq: [
        ['Which way should boards run?', 'Along the longest wall or towards the main window. It makes the room look longer and hides the joints.'],
        ['Can I return unopened packs?', 'Many shops allow it, so keep the receipt. Keep one pack for repairs, since designs are discontinued.'],
        ['Do I need underlay?', 'Under laminate and engineered wood, usually yes, unless the board has it built in.'],
      ],
    },
  },
  'concrete-calculator': {
    fields: [select('k', 'Shape', [['slab', 'Slab or footing'], ['col', 'Round column or hole']]), num('n', 'How many', 1, { min: 1, max: 10000, int: true }), system, ...len('l', 'Length', 4, 13, { when: (r) => r.k === 'slab' }), ...len('b', 'Width', 3, 10, { when: (r) => r.k === 'slab' }), num('d', 'Thickness (cm)', 10, { gt: 0, max: 1000, when: (r) => r.k === 'slab', hint: '4 inches is about 10 cm.' }), num('dia', 'Diameter (cm)', 30, { gt: 0, max: 5000, when: (r) => r.k === 'col' }), num('h', 'Depth or height (cm)', 80, { gt: 0, max: 100000, when: (r) => r.k === 'col' }), waste],
    run: ({ n, s }) => {
      const one = s.k === 'slab' ? (m(n, s, 'l') * m(n, s, 'b') * n.d) / 100 : (Math.PI * (n.dia / 200) ** 2 * n.h) / 100;
      const v = one * n.n * (1 + n.w / 100);
      return { rows: [['Concrete', volOf(v)], ['Without waste', volOf(one * n.n)], ['Weight', unit(v * 2400, 'kg', 0)], ['Bags of 25 kg dry mix', up((v * 2100) / 25)], ['Bags of 80 lb dry mix', up(v / 0.0169901)], ['Mixed 1 : 2 : 4', `${showNumber(fix((v * 1.54) / 7, 3))} m³ cement, ${showNumber(fix((v * 1.54 * 2) / 7, 3))} m³ sand, ${showNumber(fix((v * 1.54 * 4) / 7, 3))} m³ gravel`]] };
    },
    about: {
      seo: 'Concrete Calculator: Slabs, Footings, Columns',
      intro: 'A concrete calculator for slabs, footings, columns and post holes that gives cubic metres, cubic yards, bags of dry mix and parts for mixing.',
      notes: ['A 25 kg bag of dry mix is taken to give about 12 litres, and an 80 lb bag 0.6 cubic feet. Check yours.', 'Dry cement, sand and gravel shrink when mixed, so 1.54 times the volume is needed.', 'Anything that carries a load needs a design by a structural engineer.'],
      example: 'Slab 4 × 3 m, 10 cm thick, 10% waste\n1.32 m³',
      faq: [
        ['Should I order ready-mix or use bags?', 'Bags up to about half a cubic metre. Beyond that mixing by hand takes too long and joints form between batches.'],
        ['How thick should a slab be?', '10 cm for paths and sheds, 12 to 15 cm for a car, on a well-compacted base.'],
        ['How long does concrete need to dry?', 'You can walk on it after a day or two and drive on it after about a week. Full strength takes 28 days.'],
      ],
    },
  },
  'wallpaper-calculator': {
    fields: [system, ...len('p', 'Total width of the walls', 14, 46), ...len('h', 'Wall height', 2.5, 8), num('rw', 'Roll width (cm)', 53, { gt: 0, max: 500 }), num('rl', 'Roll length (m)', 10.05, { gt: 0, max: 200 }), num('rep', 'Pattern repeat (cm)', 0, { min: 0, max: 200 }), num('trim', 'Trimming per strip (cm)', 10, { min: 0, max: 100 })],
    run: ({ n, s }) => {
      const strips = up((m(n, s, 'p') * 100) / n.rw);
      const h = m(n, s, 'h') * 100 + n.trim;
      const cut = n.rep ? Math.ceil(h / n.rep - 1e-9) * n.rep : h;
      const per = Math.floor((n.rl * 100) / cut + 1e-9);
      if (per < 1) throw new Error('One roll is shorter than a single strip. Check the wall height and roll length.');
      return { rows: [['Rolls', up(strips / per)], ['Strips', strips], ['Strips from one roll', per], ['Length to cut', unit(cut, 'cm', 1)], ['Wasted per roll', unit(n.rl * 100 - per * cut, 'cm', 1)]] };
    },
    about: {
      seo: 'Wallpaper Calculator with Pattern Repeat',
      intro: 'A wallpaper calculator that counts strips and rolls from the width of your walls, their height, the roll size and the pattern repeat.',
      notes: ['Add the widths of all walls you want to paper. Leave doors and windows in; the strips above and below them use most of the saving.', 'With a pattern each strip is cut to a whole number of repeats so that neighbours line up.', 'A standard European roll is 53 cm by 10.05 m.'],
      example: '14 m of wall, 2.5 m high, plain paper\n27 strips, 9 rolls',
      faq: [
        ['Should I buy a spare roll?', 'Yes, from the same batch. Shades differ slightly between batches and a repair needs an exact match.'],
        ['What is a half-drop pattern?', 'One where each strip is shifted by half a repeat. It wastes more, so add about 10%.'],
        ['Where do I find the pattern repeat?', 'On the label, often beside a symbol with two arrows, in centimetres.'],
      ],
    },
  },
  'square-footage-calculator': {
    fields: [area('r', 'Rooms, one per line', 'Living room 16 x 13\nKitchen 10.5 x 9\nHall 12 x 4', { rows: 5, hint: 'Length x width. A name in front is optional.' }), select('u', 'Measured in', [['f', 'Feet'], ['m', 'Metres'], ['i', 'Inches'], ['y', 'Yards']]), num('c', 'Price per square foot', '', { optional: true, min: 0 })],
    run: ({ n, s }) => {
      const k = { f: 1, m: 1 / FT, i: 1 / 12, y: 3 }[s.u]!;
      const list = s.r.split('\n').map((l) => l.trim()).filter(Boolean);
      if (list.length > 200) throw new Error('Enter at most 200 rooms.');
      const rows = list.map((l, i) => {
        const t = /^(.*?)\s*(\d*\.?\d+)\s*(?:ft|m|in|yd|'|")?\s*(?:x|×|\*|by)\s*(\d*\.?\d+)\s*(?:ft|m|in|yd|'|")?$/i.exec(l);
        if (!t) throw new Error(`Line ${i + 1}: write length x width, for example “Kitchen 10.5 x 9”.`);
        return { name: t[1].replace(/[:,-]$/, '').trim() || `Room ${i + 1}`, a: ok(Number(t[2]) * Number(t[3]) * k * k) };
      });
      const sum = ok(rows.reduce((a, r) => a + r.a, 0));
      return { rows: [['Total', unit(sum, 'sq ft', 2)], ['In square metres', unit(sum * FT * FT, 'm²', 2)], ['In square yards', unit(sum / 9, 'sq yd', 2)], ['In acres', unit(sum / 43560, 'acres', 5)], ...(nan(n.c) ? [] : ([['Cost', cash(sum * n.c)]] as [string, Cell][]))], table: { caption: 'By room', head: ['Room', 'Square feet', 'Square metres'], rows: rows.map((r) => [r.name, fix(r.a, 2), fix(r.a * FT * FT, 2)]) } };
    },
    about: {
      intro: 'A square footage calculator that adds up any number of rooms at once, in feet, metres, inches or yards, and works out the cost per square foot.',
      how: ['Type each room on its own line as length x width, with a name if you like.', 'Choose the unit you measured in.', 'Read the total and the area of each room, and add a price to get the cost.'],
      notes: ['One square metre is 10.7639 square feet.', 'Write feet and inches as a decimal: 10 ft 6 in is 10.5.', 'For a triangle enter half of one side; for an L shape use two lines.'],
      example: 'Living room 16 x 13\nKitchen 10.5 x 9\n302.5 sq ft',
      faq: [
        ['How do I convert inches to decimal feet?', 'Divide by 12. 6 inches is 0.5 ft, and 3 inches is 0.25 ft.'],
        ['What counts in the square footage of a house?', 'Usually finished, heated space measured from the outside walls. Garages, unfinished basements and balconies are left out, but rules vary.'],
        ['How big is an acre?', '43,560 square feet, about 4,047 m², or three quarters of a football pitch.'],
      ],
    },
  },
  'gravel-mulch-calculator': {
    fields: [system, ...len('l', 'Length', 6, 20), ...len('b', 'Width', 2, 6), num('d', 'Depth (cm)', 5, { gt: 0, max: 1000, hint: '2 inches is about 5 cm.' }), select('k', 'Material', [['1600', 'Gravel'], ['1700', 'Sand, damp'], ['1300', 'Topsoil'], ['400', 'Bark mulch'], ['700', 'Compost'], ['1500', 'Crushed stone, loose']]), pos('bag', 'Bag size (litres)', 50)],
    run: ({ n, s }) => {
      const v = (m(n, s, 'l') * m(n, s, 'b') * n.d) / 100;
      const t = (v * Number(s.k)) / 1000;
      return { rows: [['Volume', volOf(v)], ['Weight, about', { show: `${showNumber(fix(ok(t), 2))} t (${showNumber(fix(t / 0.90718474, 2))} US tons)`, copy: String(fix(t, 2)) }], ['Bags', up((v * 1000) / n.bag)], ['Area', areaOf(m(n, s, 'l') * m(n, s, 'b'))]] };
    },
    about: {
      seo: 'Gravel, Mulch and Topsoil Calculator',
      intro: 'A gravel and mulch calculator that turns the size and depth of a bed or path into cubic metres, cubic yards, tonnes and bags.',
      notes: ['Weights use typical loose densities; wet material can be a quarter heavier.', 'Gravel and topsoil settle, so add about 10% if the depth matters.', 'Mulch works best 5 to 8 cm deep, kept clear of trunks and stems.'],
      example: '6 × 2 m, 5 cm of gravel\n0.6 m³, 0.96 t',
      faq: [
        ['How deep should gravel be?', '4 to 5 cm on a path over a weed membrane, and 10 cm or more in layers on a drive.'],
        ['Is it cheaper in bulk?', 'Usually from about half a cubic metre upwards, if the lorry can tip it close to where you need it.'],
        ['How much is a cubic yard?', '27 cubic feet, or 0.765 m³. At 3 inches deep it covers 108 square feet.'],
      ],
    },
  },
  'brick-calculator': {
    fields: [system, ...len('l', 'Wall length', 5, 16), ...len('h', 'Wall height', 2, 6.5), num('o', 'Openings (m²)', 0, { min: 0 }), num('bl', 'Brick length (mm)', 215, { gt: 0, max: 2000 }), num('bh', 'Brick height (mm)', 65, { gt: 0, max: 2000 }), num('bw', 'Brick width (mm)', 102.5, { gt: 0, max: 2000 }), num('j', 'Mortar joint (mm)', 10, { min: 0, max: 50 }), select('t', 'Wall thickness', [['1', 'Half brick (one layer)'], ['2', 'One brick (two layers)']]), num('w', 'Allowance for waste (%)', 5, { min: 0, max: 100 })],
    run: ({ n, s }) => {
      const a = m(n, s, 'l') * m(n, s, 'h') - n.o;
      if (!(a > 0)) throw new Error('The openings are as large as the wall.');
      const per = 1e6 / ((n.bl + n.j) * (n.bh + n.j));
      const k = Number(s.t);
      const net = a * per * k;
      const bricks = up(net * (1 + n.w / 100));
      const joint = k === 2 ? 1 + (n.j / 1000) / ((2 * n.bw) / 1000) : 1;
      const mortar = Math.max(0, (a * k * n.bw) / 1000 * joint - (net * n.bl * n.bh * n.bw) / 1e9) * 1.1;
      return { rows: [['Bricks', bricks], ['Bricks per m²', fix(per * k, 1)], ['Wall area', areaOf(a)], ['Mortar, about', unit(mortar, 'm³', 3)], ['Cement for 1 : 4 mortar', unit(ok(((mortar * 1.33) / 5) * 1440), 'kg', 0)], ['Sand', unit(ok((mortar * 1.33 * 4) / 5), 'm³', 3)]] };
    },
    about: {
      seo: 'Brick Calculator with Mortar',
      intro: 'A brick calculator that gives the number of bricks for a wall of any size, with mortar, cement and sand, for any brick format and joint.',
      notes: ['The default is the UK brick of 215 × 102.5 × 65 mm with 10 mm joints, which makes 59.3 per m² in a half-brick wall.', 'US modular bricks are 194 × 57 × 92 mm. Indian modular bricks are 190 × 90 × 90 mm.', 'Mortar includes 10% for losses. Dry sand and cement shrink by about a quarter when mixed.', 'High or load-bearing walls need an engineer.'],
      example: '5 × 2 m, half brick, 5% waste\n623 bricks',
      faq: [
        ['How many bricks per square metre?', 'About 60 UK bricks for a single layer and 120 for a wall one brick thick.'],
        ['How high can I build without a permit?', 'It depends on the place. Often 1 m beside a road and 2 m elsewhere, but ask your council first.'],
        ['How many bricks can I lay in a day?', 'A practised bricklayer lays 400 to 600. A beginner should plan for 100 to 200.'],
      ],
    },
  },
  'roof-pitch-calculator': {
    fields: [select('k', 'You know', [['rise', 'Rise and run'], ['deg', 'Angle in degrees'], ['x12', 'Pitch as x in 12']]), pos('a', 'Rise', 2, { when: (r) => r.k === 'rise', max: 1e6 }), pos('b', 'Run', 4, { when: (r) => r.k === 'rise', max: 1e6, hint: 'Half the width of a gable roof.' }), num('d', 'Angle (°)', 30, { gt: 0, max: 89, when: (r) => r.k === 'deg' }), pos('x', 'Inches of rise per 12 in', 6, { when: (r) => r.k === 'x12', max: 1000 }), pos('fw', 'Building width', 8, { max: 1e6 }), pos('fl', 'Building length', 12, { max: 1e6 }), num('ov', 'Overhang on each side', 0.5, { min: 0, max: 1000, hint: 'Same unit as width and length.' })],
    run: ({ n, s }) => {
      const t = s.k === 'rise' ? n.a / n.b : s.k === 'deg' ? Math.tan((n.d * Math.PI) / 180) : n.x / 12;
      const f = Math.hypot(1, t);
      const half = n.fw / 2;
      return { rows: [['Angle', unit((Math.atan(t) * 180) / Math.PI, '°', 2)], ['Pitch', `${plainNumber(fix(t * 12, 2))} in 12`], ['Gradient', percent(t * 100, 1)], ['Rise of the roof', fix(ok(half * t), 3)], ['Rafter length with overhang', fix(ok((half + n.ov) * f), 3)], ['Gable roof area, both sides', fix(ok((n.fw + 2 * n.ov) * (n.fl + 2 * n.ov) * f), 2)], ['Area factor', fix(f, 4)]] };
    },
    about: {
      seo: 'Roof Pitch Calculator: Angle, Rafters, Area',
      intro: 'A roof pitch calculator that converts between rise and run, degrees and x in 12, and gives rafter length and roof area for a gable roof.',
      notes: ['Pitch as “6 in 12” means 6 inches of rise for every 12 inches of run, an angle of 26.57°.', 'Rafter length leaves out the thickness of the ridge board and the cut at the wall.', 'Lengths can be in any unit as long as all are the same.'],
      example: 'Rise 2, run 4\n26.57°, 6 in 12',
      faq: [
        ['How do I measure pitch from the attic?', 'Hold a level against a rafter, mark 12 inches along it, and measure straight up from there to the rafter.'],
        ['What pitch is needed for tiles?', 'Many clay and concrete tiles need at least 22 to 30°. Metal and membrane roofs can be much flatter.'],
        ['How much larger is the roof than the floor?', 'By the area factor. At 30° it is 15% more, at 45° 41%.'],
      ],
    },
  },
  'stair-calculator': {
    fields: [num('h', 'Total rise, floor to floor (cm)', 270, { gt: 0, max: 5000 }), num('r', 'Preferred riser (cm)', 18, { min: 8, max: 25 }), num('t', 'Tread depth (cm)', 27, { min: 15, max: 60 }), num('w', 'Stair opening length (cm)', '', { optional: true, gt: 0, max: 5000, hint: 'Checks headroom if you enter it.' }), num('f', 'Floor thickness (cm)', 30, { min: 0, max: 200 })],
    run: ({ n }) => {
      const k = Math.max(1, Math.round(n.h / n.r));
      const riser = n.h / k;
      const run = (k - 1) * n.t;
      const comfort = 2 * riser + n.t;
      const rows: [string, Cell][] = [['Risers', k], ['Riser height', unit(riser, 'cm', 2)], ['Treads', k - 1], ['Total run', unit(run, 'cm', 1)], ['Angle', unit((Math.atan(riser / n.t) * 180) / Math.PI, '°', 1)], ['Stringer length', unit(Math.hypot((k - 1) * riser, run), 'cm', 1)], ['Comfort (2 × riser + tread)', { show: `${fix(comfort, 1)} cm: ${comfort >= 60 && comfort <= 65 ? 'good' : comfort < 60 ? 'steps are short' : 'steps are long'}`, copy: String(fix(comfort, 1)) }]];
      if (!nan(n.w)) rows.push(['Headroom, about', unit(Math.max(0, (n.w / n.t) * riser - n.f), 'cm', 1)]);
      return { rows, note: 'Check your building code. Many limit risers to 19 or 20 cm and ask for 200 cm of headroom.' };
    },
    about: {
      seo: 'Stair Calculator: Risers, Treads and Stringer',
      intro: 'A stair calculator that divides the height between floors into equal risers and gives the run, angle, stringer length and a comfort check.',
      notes: ['All risers must be the same height. A difference of even 5 mm makes people stumble.', 'The comfort rule is 2 × riser + tread between 60 and 65 cm, the length of a step.', 'The upper floor is the last step, so there is one tread fewer than risers.'],
      example: '270 cm rise, 18 cm risers, 27 cm treads\n15 risers, run 378 cm, 33.7°',
      faq: [
        ['What is a comfortable stair?', 'Risers of about 17 cm and treads of about 29 cm, an angle near 30°.'],
        ['How do I measure the total rise?', 'From finished floor to finished floor, including any flooring still to be laid.'],
        ['What does the stringer length include?', 'Only the slope from the first to the last tread. Add material for the cuts at top and bottom.'],
      ],
    },
  },
  'board-foot-calculator': {
    fields: [num('q', 'Pieces', 4, { min: 1, max: 100000, int: true }), pos('t', 'Thickness (in)', 1, { max: 1000 }), pos('w', 'Width (in)', 6, { max: 1000 }), pos('l', 'Length (ft)', 8, { max: 10000 }), num('p', 'Price per board foot', 5, { min: 0, optional: true }), num('waste', 'Allowance for waste (%)', 0, { min: 0, max: 200 })],
    run: ({ n }) => {
      const bf = ((n.t * n.w * n.l) / 12) * n.q * (1 + n.waste / 100);
      return { rows: [['Board feet', fix(ok(bf), 3)], ['Per piece', fix((n.t * n.w * n.l) / 12, 3)], ['In cubic metres', unit(bf * 0.002359737216, 'm³', 5)], ['Linear feet', fix(n.l * n.q, 2)], ...(nan(n.p) ? [] : ([['Cost', cash(bf * n.p)]] as [string, Cell][]))] };
    },
    about: {
      seo: 'Board Foot Calculator for Lumber',
      intro: 'A board foot calculator that gives the volume and cost of hardwood lumber from thickness, width and length, with an allowance for waste.',
      notes: ['Board feet = thickness in inches × width in inches × length in feet ÷ 12.', 'Hardwood is sold by nominal thickness: 4/4 counts as 1 inch even after planing.', 'Softwood such as 2×4 is usually sold by the piece or by linear foot.'],
      example: '4 boards, 1 in × 6 in × 8 ft\n16 board feet',
      faq: [
        ['What is a board foot?', 'A volume of 144 cubic inches: a piece 12 inches wide, 12 inches long and 1 inch thick.'],
        ['How much waste should I plan for?', '15 to 30% for furniture, because of knots, cracks and matching the grain.'],
        ['What does 8/4 mean?', 'Eight quarters of an inch, so 2 inches of rough thickness.'],
      ],
    },
  },
  'btu-calculator': {
    fields: [system, ...len('l', 'Room length', 5, 16), ...len('b', 'Room width', 4, 13), ...len('h', 'Ceiling height', 2.5, 8), select('sun', 'Sun', [['1', 'Average'], ['1.1', 'Very sunny'], ['0.9', 'Shaded']]), num('p', 'People', 2, { min: 1, max: 100, int: true }), check('k', 'It is a kitchen', false), select('ins', 'Insulation, for heating', [['60', 'Average'], ['40', 'Good, modern'], ['100', 'Poor, old']])],
    run: ({ n, s, b }) => {
      const a = m(n, s, 'l') * m(n, s, 'b');
      const h = m(n, s, 'h');
      const btu = (a / FT / FT) * 20 * Math.max(1, h / 2.44) * Number(s.sun) + Math.max(0, n.p - 2) * 600 + (b.k ? 4000 : 0);
      const heat = a * h * Number(s.ins);
      const sizes = [5000, 6000, 8000, 9000, 10000, 12000, 14000, 18000, 24000, 30000, 36000];
      return { rows: [['Cooling', unit(Math.round(ok(btu)), 'BTU/h')], ['Cooling in kW', unit(btu * 0.00029307107, 'kW', 2)], ['Air conditioner size', sizes.find((x) => x >= btu * 0.97) ? `${showNumber(sizes.find((x) => x >= btu * 0.97)!)} BTU/h` : 'Several units'], ['Tons of refrigeration', fix(btu / 12000, 2)], ['Heating, about', unit(ok(heat / 1000), 'kW', 2)], ['Floor area', areaOf(a)]], note: 'A rule of thumb for one room. A whole house needs a proper heat-load calculation.' };
    },
    about: {
      seo: 'BTU Calculator: Air Conditioner Size for a Room',
      intro: 'A BTU calculator that estimates the air conditioner size and heating power a room needs from its size, height, sun, people and insulation.',
      notes: ['Cooling is taken as 20 BTU/h per square foot, raised for high ceilings, 10% more in full sun, 600 for each person beyond two and 4,000 for a kitchen.', 'Heating is taken as 40 to 100 W per cubic metre depending on insulation.', 'A unit that is far too large cools quickly but leaves the air damp.'],
      example: '5 × 4 m, 2.5 m high, 2 people\n4,411 BTU/h, so a 5,000 unit',
      faq: [
        ['What does BTU stand for?', 'British thermal unit. 1 kW of cooling is 3,412 BTU per hour.'],
        ['What is a ton of cooling?', '12,000 BTU per hour, the cooling from melting one US ton of ice in a day.'],
        ['Is a bigger air conditioner better?', 'No. It switches on and off all the time, wears faster and removes less moisture.'],
      ],
    },
  },
  'aquarium-volume-calculator': {
    fields: [select('k', 'Shape', [['box', 'Rectangular'], ['cyl', 'Cylinder'], ['bow', 'Bow front']]), pos('l', 'Length or diameter', 80, { max: 10000 }), pos('w', 'Width at the sides', 35, { max: 10000, when: (r) => r.k !== 'cyl' }), pos('mid', 'Width in the middle', 45, { max: 10000, when: (r) => r.k === 'bow' }), pos('h', 'Water height', 35, { max: 10000 }), select('u', 'Measured in', [['1', 'Centimetres'], ['2.54', 'Inches']]), num('sub', 'Sand, stones and wood (%)', 10, { min: 0, max: 90 })],
    run: ({ n, s }) => {
      const k = Number(s.u);
      const [l, w, mid, h] = [n.l * k, n.w * k, n.mid * k, n.h * k];
      let base = l * w;
      if (s.k === 'cyl') base = (Math.PI * l * l) / 4;
      if (s.k === 'bow') {
        const d = mid - w;
        if (!(d > 0) || d > l / 2) throw new Error('The middle must be wider than the sides, by no more than half the length.');
        const r = (l * l) / (8 * d) + d / 2;
        base += r * r * Math.acos((r - d) / r) - (r - d) * Math.sqrt(2 * r * d - d * d);
      }
      const v = ok((base * h) / 1000);
      const net = v * (1 - n.sub / 100);
      return { rows: [['Volume', unit(v, 'litres', 1)], ['Water in it', unit(net, 'litres', 1)], ['In US gallons', unit(net / 3.785411784, 'gallons', 1)], ['Weight of the water', unit(net, 'kg', 1)], ['Heater, about', unit(Math.round(net), 'W')], ['Filter flow', unit(net * 4, 'litres per hour', 0)], ['A 25% water change', unit(net / 4, 'litres', 1)]] };
    },
    about: {
      seo: 'Aquarium Volume Calculator: Litres and Gallons',
      intro: 'An aquarium volume calculator for rectangular, round and bow-front tanks that gives real water volume, weight, heater size and filter flow.',
      notes: ['Measure inside the glass, and use the height of the water, not of the tank.', 'Heater and filter figures are common rules: about 1 W per litre and four times the volume per hour.', 'The glass, sand and stand weigh extra. Check the floor for tanks above about 300 litres.'],
      example: '80 × 35 × 35 cm, 10% décor\n98 litres, 88.2 of water',
      faq: [
        ['How many fish can I keep?', 'It depends on their size and habits more than on litres. Look up each species, and stock slowly.'],
        ['Why does the real volume matter?', 'Medicines and water conditioners are dosed by litre, and the printed size of a tank is usually too high.'],
        ['How often should I change water?', 'About a quarter each week suits most tropical tanks.'],
      ],
    },
  },
  'pool-volume-calculator': {
    fields: [select('k', 'Shape', [['rect', 'Rectangular'], ['round', 'Round'], ['oval', 'Oval']]), system, ...len('l', 'Length or diameter', 8, 26), ...len('b', 'Width', 4, 13, { when: (r) => r.k !== 'round' }), ...len('s', 'Depth at the shallow end', 1.2, 4), ...len('d', 'Depth at the deep end', 1.8, 6), num('ppm', 'Raise chlorine by (ppm)', 2, { min: 0, max: 100 })],
    run: ({ n, s }) => {
      const [l, w] = [m(n, s, 'l'), m(n, s, 'b')];
      const a = s.k === 'rect' ? l * w : s.k === 'round' ? (Math.PI * l * l) / 4 : (Math.PI * l * w) / 4;
      const v = ok((a * (m(n, s, 's') + m(n, s, 'd'))) / 2);
      return { rows: [['Volume', unit(v * 1000, 'litres', 0)], ['In US gallons', unit(v * 264.172052358, 'gallons', 0)], ['In cubic metres', unit(v, 'm³', 2)], ['Surface', areaOf(a)], ['Pure chlorine for that rise', unit(v * n.ppm, 'g', 1)], ['As 65% calcium hypochlorite', unit((v * n.ppm) / 0.65, 'g', 1)], ['Filter flow for one turnover in 6 h', unit(v / 6, 'm³/h', 2)]] };
    },
    about: {
      seo: 'Pool Volume Calculator: Litres and Gallons',
      intro: 'A pool volume calculator for rectangular, round and oval pools with a sloping floor, in litres and gallons, with chlorine dose and filter flow.',
      notes: ['Volume = surface × average depth.', '1 ppm is 1 gram in a cubic metre of water.', 'Always follow the label of the product and the reading of a test kit. Never mix pool chemicals with one another.'],
      example: '8 × 4 m, 1.2 to 1.8 m deep\n48,000 litres, 12,680 US gallons',
      faq: [
        ['How do I measure a kidney-shaped pool?', 'Take the length and the average of the two widths, and use the oval shape. It is close enough for dosing.'],
        ['How long does it take to fill?', 'A garden hose gives about 1,000 litres an hour, so 48,000 litres take two days.'],
        ['What chlorine level is right?', 'Usually 1 to 3 ppm of free chlorine with a pH from 7.2 to 7.6.'],
      ],
    },
  },
  'fuel-cost-calculator': {
    fields: [select('u', 'Consumption in', [['l', 'L/100 km'], ['mpg', 'mpg (US)'], ['uk', 'mpg (UK)'], ['kml', 'km/L'], ['kwh', 'kWh/100 km (electric)']]), pos('d', 'Distance', 450, { hint: 'In km, or miles for mpg.' }), pos('c', 'Consumption', 6.5), num('p', 'Price per litre, gallon or kWh', 1.7, { min: 0 }), num('q', 'People sharing', 1, { min: 1, max: 100, int: true }), check('back', 'There and back', false)],
    run: ({ n, s, b }) => {
      const d = n.d * (b.back ? 2 : 1);
      const fuel = s.u === 'l' || s.u === 'kwh' ? (d * n.c) / 100 : d / n.c;
      const cost = ok(fuel * n.p);
      const miles = s.u === 'mpg' || s.u === 'uk';
      const name = s.u === 'kwh' ? 'kWh' : miles ? 'gallons' : 'litres';
      const co2 = s.u === 'kwh' ? NaN : fuel * (s.u === 'mpg' ? 3.785411784 : s.u === 'uk' ? 4.54609 : 1) * 2.31;
      return { rows: [['Trip cost', cash(cost)], ...(n.q > 1 ? ([['Each person pays', cash(cost / n.q)]] as [string, Cell][]) : []), [s.u === 'kwh' ? 'Energy used' : 'Fuel used', unit(ok(fuel), name, 2)], [miles ? 'Cost per mile' : 'Cost per km', cash(cost / d)], ['Distance', unit(d, miles ? 'miles' : 'km')], ...(nan(co2) ? [] : ([['CO₂ from petrol', unit(ok(co2), 'kg', 1)]] as [string, Cell][]))] };
    },
    about: {
      seo: 'Fuel Cost Calculator for Trips',
      intro: 'A fuel cost calculator for a trip in a petrol, diesel or electric car that splits the cost between passengers and handles L/100 km, mpg and km/L.',
      notes: ['With mpg enter miles and the price per gallon; otherwise kilometres and the price per litre or kWh.', 'Real consumption is often 10 to 20% above the figure in the brochure, and higher on motorways and in winter.', 'CO₂ is counted as 2.31 kg per litre of petrol. Diesel gives about 2.68 kg.'],
      example: '450 km at 6.5 L/100 km and 1.70 a litre\n29.25 litres, 49.73',
      faq: [
        ['How do I measure my real consumption?', 'Fill up, note the kilometres, drive, fill up again: litres ÷ kilometres × 100.'],
        ['Does it include wear and tolls?', 'No, only fuel. The full cost of a car per kilometre is typically two to four times as high.'],
        ['How do I convert mpg to L/100 km?', 'Divide 235.2 by US mpg or 282.5 by UK mpg.'],
      ],
    },
  },
  'gpa-calculator': {
    fields: [area('c', 'Grade and credits, one course per line', 'A 3\nB+ 4\nA- 3\nC 2', { rows: 6, hint: 'A letter or a number from 0 to 4, then the credits. A name in front is allowed.' }), num('g', 'Current GPA', '', { optional: true, min: 0, max: 5 }), num('h', 'Credits so far', '', { optional: true, min: 0, max: 1000 })],
    run: ({ n, s }) => {
      const rows = s.c.split('\n').map((l) => l.trim()).filter(Boolean).map((l, i) => {
        const t = /^(?:(.*?)[\s,;:]+)?([A-F][+-]?|\d(?:\.\d+)?)[\s,;]+(\d+(?:\.\d+)?)$/i.exec(l.replace(/[−–]/g, '-'));
        const letter = t && GRADES.find(([x]) => x === t[2].toUpperCase());
        const p = t && (letter ? letter[1] : /^\d/.test(t[2]) ? Number(t[2]) : NaN);
        if (!t || p === null || nan(p) || p > 5) throw new Error(`Line ${i + 1}: write a grade and its credits, for example “B+ 3”.`);
        return { name: t[1]?.trim() || `Course ${i + 1}`, g: t[2].toUpperCase(), p, c: Number(t[3]) };
      });
      const cr = rows.reduce((a, r) => a + r.c, 0);
      if (!(cr > 0)) throw new Error('The credits must add up to more than zero.');
      const pts = rows.reduce((a, r) => a + r.p * r.c, 0);
      const both = !nan(n.g) && !nan(n.h);
      return { rows: [['GPA', { show: fix(pts / cr, 3).toFixed(2), copy: fix(pts / cr, 3).toFixed(2) }], ['Credits', cr], ['Grade points', fix(pts, 2)], ...(both ? ([['New overall GPA', { show: ((pts + n.g * n.h) / (cr + n.h)).toFixed(2), copy: ((pts + n.g * n.h) / (cr + n.h)).toFixed(2) }]] as [string, Cell][]) : [])], table: { caption: 'Courses', head: ['Course', 'Grade', 'Points', 'Credits'], rows: rows.map((r) => [r.name, r.g, r.p, r.c]) } };
    },
    about: {
      seo: 'GPA Calculator with Credits (4.0 Scale)',
      intro: 'A GPA calculator on the 4.0 scale that weights each course by its credits and combines the term with your current cumulative GPA.',
      how: ['Type one course per line: the letter grade and the credits, such as `B+ 3`.', 'Add your current GPA and credits to see the new overall figure.', 'Read the GPA and check each course in the table.'],
      notes: ['A is 4.0, A− 3.7, B+ 3.3, B 3.0 and so on down to F, 0.', 'For weighted honours or AP grades type the points instead of a letter, for example `4.5 3`.', 'Some schools count A+ as 4.3 or use no plus and minus. Type the points if yours does.'],
      example: 'A 3\nB+ 4\nA- 3\nC 2\nGPA 3.36',
      faq: [
        ['How is GPA calculated?', 'Multiply the points of each grade by the credits, add them up, and divide by the total credits.'],
        ['Does a pass/fail course count?', 'Usually a pass gives credits but no points, so leave it out.'],
        ['How can I raise my GPA?', 'The more credits you have, the slower it moves. Use the cumulative fields to try out future grades.'],
      ],
    },
  },
  'final-grade-calculator': {
    fields: [num('c', 'Current grade (%)', 82, { min: 0, max: 200 }), num('w', 'Final exam weight (%)', 30, { gt: 0, max: 100 }), num('t', 'Grade you want (%)', 85, { min: 0, max: 200 })],
    run: ({ n }) => {
      const k = n.w / 100;
      const need = (n.t - n.c * (1 - k)) / k;
      return { rows: [['You need on the final', percent(need, 2)], ['With 100% you would get', percent(n.c * (1 - k) + n.w, 2)], ['With 0% you would get', percent(n.c * (1 - k), 2)]], table: { caption: 'What each exam result gives', head: ['Final exam', 'Overall'], rows: [100, 95, 90, 85, 80, 75, 70, 65, 60, 50].map((x) => [`${x}%`, `${fix(n.c * (1 - k) + x * k, 2)}%`]) }, note: need > 100 ? 'More than 100% would be needed, so this grade is only possible with extra credit.' : need <= 0 ? 'You already have it, whatever happens in the exam.' : undefined };
    },
    about: {
      seo: 'Final Grade Calculator: What Do I Need?',
      intro: 'A final grade calculator that tells you the exam result you need for the overall grade you want, and what every possible result would give you.',
      notes: ['Needed = (target − current × (1 − weight)) ÷ weight.', 'Current grade means the average of everything before the final exam.', 'If the final is worth the same as a test, use its share of all marks as the weight.'],
      example: 'Current 82%, final worth 30%, target 85%\n92%',
      faq: [
        ['What if I need more than 100%?', 'Then the target is out of reach without extra credit. The second row shows the best you can still get.'],
        ['How do I find the weight of the final?', 'In the syllabus. If points are used, divide the points of the final by all points of the course.'],
        ['Does it work with several exams left?', 'Yes. Treat them as one exam with their combined weight; the result is the average you need on them.'],
      ],
    },
  },
  'recipe-scaler': {
    fields: [area('r', 'Ingredients, one per line', '250 g flour\n1 1/2 cups milk\n2 eggs\n½ tsp salt\nPepper to taste', { rows: 7 }), pos('a', 'Recipe serves', 4, { max: 10000 }), pos('b', 'You want to serve', 6, { max: 10000 })],
    run: ({ n, s }) => {
      const k = n.b / n.a;
      const num1 = String.raw`\d+\s+\d+\/\d+|\d+\/\d+|\d*[½⅓⅔¼¾⅕⅖⅗⅘⅙⅚⅛⅜⅝⅞]|\d+(?:[.,]\d+)?`;
      const value = (t: string) => {
        const mix = /^(?:(\d+)\s+)?(\d+)\/(\d+)$/.exec(t);
        if (mix) return Number(mix[3]) ? Number(mix[1] ?? 0) + Number(mix[2]) / Number(mix[3]) : NaN;
        const last = t[t.length - 1];
        return FRACTIONS[last] ? Number(t.slice(0, -1) || 0) + FRACTIONS[last] : Number(t.replace(',', '.'));
      };
      const line = (l: string) => {
        const t = new RegExp(`^(\\s*(?:[-*•]\\s*)?)(${num1})(?:(\\s*[-–]\\s*)(${num1}))?`, 'u').exec(l);
        if (!t) return l;
        const [x, y] = [value(t[2]), t[4] ? value(t[4]) : NaN];
        if (nan(x)) return l;
        return `${t[1]}${kitchen(ok(x * k))}${t[4] ? `${t[3]}${kitchen(ok(y * k))}` : ''}${l.slice(t[0].length)}`;
      };
      return { rows: [['Multiply by', tidy(k)]], text: s.r.split('\n').map(line).join('\n'), textLabel: 'Scaled recipe', file: 'recipe.txt' };
    },
    about: {
      seo: 'Recipe Scaler: Resize Ingredients for Servings',
      intro: 'A recipe scaler that rewrites a pasted ingredient list for more or fewer servings, understands fractions such as 1 1/2 and ½, and keeps the text.',
      how: ['Paste the ingredients, one per line, with the amount first.', 'Enter how many the recipe serves and how many you need.', 'Copy the new list. Lines without an amount stay as they are.'],
      notes: ['Results are rounded to common kitchen fractions such as ¼, ⅓ and ½ where they fit, and to whole numbers from 20 upwards.', 'Ranges such as 2-3 are scaled at both ends.', 'Salt, spices and raising agents often need a little less than the full factor. Taste as you go.'],
      example: '1 1/2 cups milk for 4\n2¼ cups milk for 6',
      faq: [
        ['How do I scale eggs?', 'Round to the nearest whole egg, or beat one and use part of it: a medium egg is about 50 g without the shell.'],
        ['Does the baking time change?', 'For a larger tin or a deeper cake, yes. Start checking at the original time and use a skewer.'],
        ['Can I convert cups to grams here?', 'Not here. Use the cooking converter, which knows the weight of a cup of flour or sugar.'],
      ],
    },
  },
  'coffee-ratio-calculator': {
    fields: [select('k', 'Start from', [['w', 'Water'], ['c', 'Coffee']]), pos('w', 'Water (ml)', 500, { max: 100000, when: (r) => r.k === 'w' }), pos('c', 'Coffee (g)', 30, { max: 10000, when: (r) => r.k === 'c' }), select('m', 'Method', [['16', 'Filter or pour-over, 1:16'], ['15', 'French press, 1:15'], ['14', 'AeroPress, 1:14'], ['2', 'Espresso, 1:2'], ['8', 'Cold brew concentrate, 1:8'], ['10', 'Moka pot, 1:10'], ['x', 'Your own ratio']]), num('r', 'Parts of water', 17, { gt: 0, max: 100, when: (r) => r.m === 'x' })],
    run: ({ n, s }) => {
      const r = s.m === 'x' ? n.r : Number(s.m);
      const c = s.k === 'w' ? n.w / r : n.c;
      const w = c * r;
      return { rows: [['Coffee', unit(c, 'g', 1)], ['Water', unit(w, 'ml', 0)], ['Ratio', `1 : ${plainNumber(r)}`], ['Level tablespoons, about', fix(c / 5, 1)], ...(r >= 10 ? ([['Bloom with', unit(c * 2, 'ml', 0)], ['In the cup, about', unit(Math.max(0, w - c * 2), 'ml', 0)]] as [string, Cell][]) : [])] };
    },
    about: {
      seo: 'Coffee Ratio Calculator: Grams of Coffee to Water',
      intro: 'A coffee ratio calculator that tells you how many grams of coffee to use for your water, or the other way round, for seven brewing methods.',
      notes: ['The ratio is by weight. 1 ml of water weighs 1 g.', 'Grounds hold back about twice their weight in water, so the cup gets less than you pour.', 'Tablespoons vary a lot with roast and grind. A scale makes the bigger difference to taste.'],
      example: '500 ml, 1:16\n31.3 g of coffee',
      faq: [
        ['What is the golden ratio for coffee?', 'The Specialty Coffee Association suggests about 55 g per litre, close to 1:18. Many people prefer 1:15 to 1:17.'],
        ['My coffee is bitter. What should I change?', 'Grind coarser or brew for less time before you change the ratio. Sour coffee needs the opposite.'],
        ['What is blooming?', 'Wetting the grounds with twice their weight of water for 30 seconds, so that trapped gas escapes before you pour the rest.'],
      ],
    },
  },
  'pizza-size-calculator': {
    fields: [pos('d1', 'Pizza A diameter', 30, { max: 1000 }), num('q1', 'How many A', 1, { min: 1, max: 1000, int: true }), num('p1', 'Price each, A', 10, { min: 0 }), pos('d2', 'Pizza B diameter', 40, { max: 1000 }), num('q2', 'How many B', 1, { min: 1, max: 1000, int: true }), num('p2', 'Price each, B', 14, { min: 0 })],
    run: ({ n }) => {
      const [a, b] = [(Math.PI * n.d1 * n.d1 * n.q1) / 4, (Math.PI * n.d2 * n.d2 * n.q2) / 4];
      const [ca, cb] = [(n.p1 * n.q1) / a, (n.p2 * n.q2) / b];
      const best = Math.abs(ca - cb) < 1e-12 ? 'Both cost the same' : ca < cb ? 'A' : 'B';
      return { rows: [['Better value', best], ['Area of A', unit(ok(a), 'square units', 1)], ['Area of B', unit(ok(b), 'square units', 1)], ['B compared with A', `${plainNumber(fix(b / a, 3))} times the pizza`], ['Price of A per 100 square units', cash(ca * 100)], ['Price of B per 100 square units', cash(cb * 100)], ...(ca && cb && best.length === 1 ? ([['Saving per bite', percent((1 - Math.min(ca, cb) / Math.max(ca, cb)) * 100, 1)]] as [string, Cell][]) : [])] };
    },
    about: {
      seo: 'Pizza Size Calculator: Which Is Better Value?',
      intro: 'A pizza size calculator that compares two deals by area, not diameter, to show which gives you more pizza for your money.',
      notes: ['Area grows with the square of the diameter, so a 40 cm pizza is 78% larger than a 30 cm one.', 'Centimetres or inches both work, as long as both pizzas use the same.', 'Thickness and toppings are not counted.'],
      example: '30 cm for 10 against 40 cm for 14\nB is better value by 21.3%',
      faq: [
        ['Is one large pizza more than two medium ones?', 'Often. One 18-inch pizza has more area than two 12-inch ones.'],
        ['How much pizza do I need per person?', 'About 700 cm² each, which is one 30 cm pizza, or three slices of a large one.'],
        ['Does the crust matter?', 'A larger pizza also has relatively less crust around the edge, so its advantage is even bigger.'],
      ],
    },
  },
  'baking-pan-converter': {
    fields: [select('k1', 'Recipe’s tin', [['r', 'Round'], ['s', 'Rectangular']]), pos('a1', 'Diameter or length', 20, { max: 1000 }), pos('b1', 'Width', 20, { max: 1000, when: (r) => r.k1 === 's' }), pos('h1', 'Depth', 5, { max: 1000 }), select('k2', 'Your tin', [['r', 'Round'], ['s', 'Rectangular']], 's'), pos('a2', 'Diameter or length of yours', 23, { max: 1000 }), pos('b2', 'Width of yours', 23, { max: 1000, when: (r) => r.k2 === 's' }), pos('h2', 'Depth of yours', 5, { max: 1000 })],
    run: ({ n, s }) => {
      const base = (k: string, a: number, b: number) => (k === 'r' ? (Math.PI * a * a) / 4 : a * b);
      const [x, y] = [base(s.k1, n.a1, n.b1), base(s.k2, n.a2, n.b2)];
      const f = y / x;
      return { rows: [['Multiply the ingredients by', fix(f, 2)], ['For the full depth of both tins', fix((y * n.h2) / (x * n.h1), 2)], ['Area of the recipe’s tin', fix(x, 1)], ['Area of yours', fix(y, 1)], ['If you change nothing, depth is', percent(100 / f, 0)], ['Eggs instead of 3', fix(3 * f, 1)]], note: n.h2 < n.h1 * 0.9 ? 'Your tin is shallower. Fill it no more than two thirds so that the batter does not run over.' : undefined };
    },
    about: {
      seo: 'Baking Pan Converter: Resize Cake Recipes',
      intro: 'A baking pan converter that tells you how much to multiply a cake recipe by when your tin has another shape or size than the one it asks for.',
      notes: ['The factor compares the areas, so the cake keeps its height and roughly its baking time.', 'Use centimetres or inches, but the same for both tins.', 'A cake that turns out thinner bakes faster. Check it ten minutes early.'],
      example: 'Round 20 cm to square 23 cm\nMultiply by 1.68',
      faq: [
        ['Can I swap a round tin for a square one?', 'Yes. A square tin of the same width holds 27% more, so go about 2 to 3 cm smaller or scale the recipe.'],
        ['What do I do with part of an egg?', 'Beat it and weigh out the share. A medium egg without shell is about 50 g.'],
        ['Should I change the oven temperature?', 'Not for the same depth. For a deeper cake lower it by 10 to 20 °C and bake longer.'],
      ],
    },
  },
  'tv-distance-calculator': {
    fields: [num('d', 'Screen diagonal (inches)', 55, { gt: 0, max: 1000 }), select('r', 'Shape', [['16:9', '16:9 television'], ['21:9', '21:9 ultrawide'], ['16:10', '16:10 monitor'], ['4:3', '4:3'], ['32:9', '32:9 super ultrawide']]), select('p', 'Resolution', [['3840', '4K (3840 wide)'], ['1920', 'Full HD (1920)'], ['2560', 'QHD (2560)'], ['7680', '8K (7680)'], ['1280', 'HD (1280)']]), num('m', 'Your distance (m)', '', { optional: true, gt: 0, max: 1000 })],
    run: ({ n, s }) => {
      const [a, b] = s.r.split(':').map(Number);
      const w = (n.d * 0.0254 * a) / Math.hypot(a, b);
      const at = (deg: number) => w / 2 / Math.tan((deg * Math.PI) / 360);
      const both = (x: number): Cell => ({ show: `${fix(x, 2)} m (${fix(x / FT, 1)} ft)`, copy: String(fix(x, 2)) });
      const sharp = w / Number(s.p) / Math.tan(Math.PI / 180 / 60);
      return { rows: [['Cinema feel (40°)', both(at(40))], ['Mixed use (30°)', both(at(30))], ['Pixels visible closer than', both(sharp)], ['Screen width', unit(w * 100, 'cm', 1)], ['Screen height', unit((w * 100 * b) / a, 'cm', 1)], ...(nan(n.m) ? [] : ([['Your viewing angle', unit((2 * Math.atan(w / 2 / n.m) * 180) / Math.PI, '°', 1)], ['Best size for your distance (30°)', unit(((2 * n.m * Math.tan(Math.PI / 12)) / a) * Math.hypot(a, b) / 0.0254, 'inches', 0)]] as [string, Cell][]))] };
    },
    about: {
      seo: 'TV Viewing Distance and Size Calculator',
      intro: 'A TV distance calculator that tells you how far to sit from a screen, or how big a screen suits your sofa, and when single pixels become visible.',
      notes: ['30° is the SMPTE minimum for films and 40° is close to a good cinema seat.', 'Pixels are taken as visible above one arc minute, the resolution of normal eyesight.', 'Screen width and height leave out the frame and stand.'],
      example: '55 inch 4K\n1.67 m for a cinema feel, 2.27 m for mixed use',
      faq: [
        ['Is 4K worth it at my distance?', 'If you sit further away than the full HD figure, your eyes cannot see the extra detail. Contrast and colour may still be better.'],
        ['Is sitting too close bad for the eyes?', 'It does no lasting harm, but it can tire them. Look away now and then.'],
        ['How high should the TV hang?', 'With the middle of the screen near eye level when seated, about 100 to 110 cm from the floor.'],
      ],
    },
  },
  'dog-age-calculator': {
    fields: [select('k', 'Animal', [['dog', 'Dog'], ['cat', 'Cat']]), num('a', 'Age (years)', 5, { gt: 0, max: 35 }), select('s', 'Adult weight', [['4', 'Small, up to 10 kg'], ['5', 'Medium, 10 to 25 kg'], ['6', 'Large, 25 to 45 kg'], ['7.5', 'Giant, over 45 kg']], '5', { when: (r) => r.k === 'dog' })],
    run: ({ n, s }) => {
      const per = s.k === 'cat' ? 4 : Number(s.s);
      const h = n.a <= 1 ? 15 * n.a : n.a <= 2 ? 15 + 9 * (n.a - 1) : 24 + per * (n.a - 2);
      return { rows: [['In human years', fix(h, 1)], ...(s.k === 'dog' && n.a >= 1 ? ([['By the DNA study (Labradors)', fix(16 * Math.log(n.a) + 31, 1)]] as [string, Cell][]) : []), ['By the old rule of seven', fix(n.a * 7, 1)], ['Stage of life', h < 15 ? 'Puppy or kitten' : h < 28 ? 'Young adult' : h < 50 ? 'Adult' : h < 70 ? 'Senior' : 'Geriatric']] };
    },
    about: {
      seo: 'Dog Age Calculator (and Cat Years)',
      intro: 'A dog age calculator that converts dog or cat years into human years by size, and compares the result with the DNA study and the old rule of seven.',
      notes: ['The first year counts as 15 human years and the second as 9. After that it is 4 to 7.5 a year by size, following the American Veterinary Medical Association.', 'A 2020 study of DNA in Labradors gave 16 × ln(age) + 31.', 'Large dogs age faster than small ones, which nobody can fully explain yet.'],
      example: 'Medium dog, 5 years\n39 human years',
      faq: [
        ['Is one dog year really seven human years?', 'No. A one-year-old dog is close to a teenager, and later the pace depends on size.'],
        ['When is a dog a senior?', 'Around 7 to 8 years for large dogs and 10 to 11 for small ones.'],
        ['How old is my cat in human years?', 'Two years are 24, and each one after that adds 4. A ten-year-old cat is about 56.'],
      ],
    },
  },
  'unit-price-calculator': {
    fields: [area('l', 'Price and size, one product per line', 'Small 2.49 250g\nLarge 7.99 1kg\nMulti 5.50 3 x 200g', { rows: 5, hint: 'A name, the price, then the size with g, kg, ml, L, oz, lb or pcs.' })],
    run: ({ s }) => {
      const U: Record<string, [string, number]> = { mg: ['kg', 1e-6], g: ['kg', 1e-3], kg: ['kg', 1], oz: ['kg', 0.028349523125], lb: ['kg', KG_LB], ml: ['litre', 1e-3], cl: ['litre', 0.01], l: ['litre', 1], 'fl oz': ['litre', 0.0295735295625], gal: ['litre', 3.785411784], pcs: ['piece', 1], pc: ['piece', 1], m: ['metre', 1], '': ['piece', 1] };
      const rows = s.l.split('\n').map((l) => l.trim()).filter(Boolean).map((l, i) => {
        const t = /^(.*?)\s*[$€£₹]?(\d+(?:[.,]\d+)?)\s*[,;]?\s+(?:(\d+)\s*[x×]\s*)?(\d+(?:[.,]\d+)?)\s*(fl oz|mg|kg|g|oz|lb|ml|cl|l|gal|pcs?|m)?$/i.exec(l);
        if (!t) throw new Error(`Line ${i + 1}: write a price and a size, for example “Large 7.99 1kg”.`);
        const [kind, k] = U[(t[5] ?? '').toLowerCase()];
        const q = Number(t[3] ?? 1) * Number(t[4].replace(',', '.')) * k;
        if (!(q > 0)) throw new Error(`Line ${i + 1}: the size must be greater than zero.`);
        return { name: t[1].replace(/[:,;]$/, '').trim() || `Product ${i + 1}`, kind, p: ok(Number(t[2].replace(',', '.')) / q) };
      });
      if (!rows.length) throw new Error('Enter at least one product.');
      if (rows.length > 200) throw new Error('Enter at most 200 products.');
      if (new Set(rows.map((r) => r.kind)).size > 1) throw new Error('Compare like with like: use weights, volumes or pieces, not a mixture.');
      const best = Math.min(...rows.map((r) => r.p));
      return { rows: [['Cheapest', rows.filter((r) => r.p === best).map((r) => r.name).join(', ')], [`Price per ${rows[0].kind}`, cash(best)]], table: { caption: 'Compared', head: ['Product', `Per ${rows[0].kind}`, 'More than the cheapest'], rows: [...rows].sort((a, b) => a.p - b.p).map((r) => [r.name, cash(r.p), best > 0 ? `${fix((r.p / best - 1) * 100, 1)}%` : '–']) } };
    },
    about: {
      seo: 'Unit Price Calculator: Compare Products',
      intro: 'A unit price calculator that compares any number of products by price per kilogram, litre or piece, and understands multipacks and mixed units.',
      how: ['Type one product per line: a name, the price and the size, such as `Large 7.99 1kg`.', 'Write a multipack as `3 x 200g`.', 'Read which is cheapest and how much more the others cost.'],
      notes: ['Grams, kilograms, ounces and pounds can be mixed, and so can millilitres, litres, fluid ounces and gallons.', 'Fluid ounces and gallons are US measures.', 'Decimal commas are accepted in prices and sizes.'],
      example: 'Small 2.49 250g  9.96 per kg\nLarge 7.99 1kg   7.99 per kg',
      faq: [
        ['Is the larger pack always cheaper?', 'No. Shops know that people assume so. Special offers often make the small one better value.'],
        ['What about things I will not finish?', 'Food you throw away is the most expensive of all. Compare by what you will really use.'],
        ['Can I compare by piece?', 'Yes. Use pcs, or leave out the unit: `Eggs 3.20 10`.'],
      ],
    },
  },
  'grade-calculator': {
    fields: [area('l', 'Score, maximum and weight, one per line', 'Homework 45/50 20\nMidterm 78/100 30\nProject 88% 20', { rows: 6, hint: 'Write 45/50 or 90%. The weight at the end is optional.' })],
    run: ({ s }) => {
      const rows = s.l.split('\n').map((l) => l.trim()).filter(Boolean).map((l, i) => {
        const t = /^(.*?)\s*(\d+(?:\.\d+)?)\s*(?:\/\s*(\d+(?:\.\d+)?)|%)(?:[\s,;]+(\d+(?:\.\d+)?)\s*%?)?$/.exec(l);
        if (!t || t[3] === '0' || (t[3] && !(Number(t[3]) > 0))) throw new Error(`Line ${i + 1}: write a score such as “Midterm 78/100 30”.`);
        return { name: t[1].replace(/[:,;]$/, '').trim() || `Item ${i + 1}`, p: t[3] ? (Number(t[2]) / Number(t[3])) * 100 : Number(t[2]), w: t[4] === undefined ? NaN : Number(t[4]) };
      });
      const some = rows.some((r) => !nan(r.w));
      if (some && rows.some((r) => nan(r.w))) throw new Error('Give every line a weight, or none of them.');
      const w = some ? rows.reduce((a, r) => a + r.w, 0) : rows.length;
      if (!(w > 0)) throw new Error('The weights must add up to more than zero.');
      const g = ok(rows.reduce((a, r) => a + r.p * (some ? r.w : 1), 0) / w);
      const letter = ([['A', 93], ['A-', 90], ['B+', 87], ['B', 83], ['B-', 80], ['C+', 77], ['C', 73], ['C-', 70], ['D+', 67], ['D', 63], ['D-', 60]] as const).find(([, x]) => g >= x - 1e-9)?.[0] ?? 'F';
      return { rows: [['Grade so far', percent(g, 2)], ['Letter (common US scale)', letter], ...(some ? ([['Weight covered', percent(w, 2)]] as [string, Cell][]) : [])], table: { caption: 'Items', head: ['Item', 'Score', 'Weight'], rows: rows.map((r) => [r.name, `${fix(r.p, 2)}%`, some ? `${plainNumber(r.w)}%` : 'Equal']) } };
    },
    about: {
      seo: 'Grade Calculator with Weighted Scores',
      intro: 'A grade calculator that averages homework, tests and projects with their weights, from scores such as 45/50 or 88%, and shows the letter grade.',
      notes: ['Each score is turned into a percentage and weighted. If the weights cover only part of the course, the result is your grade so far.', 'Without weights every line counts the same.', 'Letter grades follow a common US scale, with A from 93%. Your school may differ.'],
      example: 'Homework 45/50 20\nMidterm 78/100 30\nProject 88% 20\n84.29%, B',
      faq: [
        ['How do weighted grades work?', 'Multiply each percentage by its weight, add them up, and divide by the total weight.'],
        ['What do I need on the final?', 'Take the result from here to the final grade calculator, together with the weight of the exam.'],
        ['How do I enter extra credit?', 'Scores above the maximum are allowed, such as 52/50.'],
      ],
    },
  },
  'fence-calculator': {
    fields: [system, ...len('l', 'Fence length', 30, 100), ...len('g', 'Post spacing', 2.4, 8), ...len('h', 'Fence height', 1.8, 6), num('r', 'Rails per section', 3, { min: 0, max: 10, int: true }), num('pw', 'Picket width (cm)', 10, { gt: 0, max: 500 }), num('gap', 'Gap between pickets (cm)', 1, { min: 0, max: 500 })],
    run: ({ n, s }) => {
      const [l, g, h] = [m(n, s, 'l'), m(n, s, 'g'), m(n, s, 'h')];
      const sec = Math.max(1, up(l / g));
      const depth = Math.max(0.6, h / 3);
      const hole = Math.PI * 0.15 ** 2 * depth;
      return { rows: [['Posts', sec + 1], ['Sections', sec], ['Real spacing', { show: `${fix(l / sec, 3)} m (${fix(l / sec / FT, 2)} ft)`, copy: String(fix(l / sec, 3)) }], ['Rails', sec * n.r], ['Pickets', up((l * 100 + n.gap) / (n.pw + n.gap))], ['Post length', { show: `${fix(h + depth, 2)} m (${fix((h + depth) / FT, 1)} ft)`, copy: String(fix(h + depth, 2)) }], ['Concrete for 30 cm holes', unit(ok(hole * (sec + 1)), 'm³', 2)]] };
    },
    about: {
      seo: 'Fence Calculator: Posts, Rails and Pickets',
      intro: 'A fence calculator that counts posts, rails and pickets for a straight fence, and gives the post length and concrete for the holes.',
      notes: ['There is always one more post than sections.', 'Posts are set a third of the fence height deep, and at least 60 cm. Go below the frost line where the ground freezes.', 'Each gate needs two posts of its own. Work out the stretches between corners and gates separately.', 'Concrete is for the whole hole, without subtracting the post.'],
      example: '30 m, posts every 2.4 m\n14 posts, 13 sections',
      faq: [
        ['How far apart should posts be?', '2.4 m or 8 ft is usual for wood. Go down to 1.8 m for tall or windy fences.'],
        ['How do I handle corners?', 'Work out each straight side on its own and count a shared corner post only once.'],
        ['Do I need permission?', 'Often for fences over 1.8 to 2 m, or along a road. Ask your council, and check the boundary with your neighbour.'],
      ],
    },
  },
  'split-bill-calculator': {
    fields: [area('l', 'Who paid what', 'Anna 60\nBen 25\nCara 0\nDev 15', { rows: 6, hint: 'A name and an amount per line. Repeat a name for several payments.' })],
    run: ({ s }) => {
      const paid = new Map<string, number>();
      s.l.split('\n').map((l) => l.trim()).filter(Boolean).forEach((l, i) => {
        const t = /^(.+?)[\s:,;=]+[$€£₹]?(\d+(?:[.,]\d{1,2})?)$/.exec(l);
        if (!t) throw new Error(`Line ${i + 1}: write a name and an amount, for example “Anna 60”.`);
        const k = t[1].trim();
        paid.set(k, ok((paid.get(k) ?? 0) + Math.round(Number(t[2].replace(',', '.')) * 100)));
      });
      if (paid.size < 2) throw new Error('Enter at least two people.');
      if (paid.size > 100) throw new Error('Enter at most 100 people.');
      const sum = [...paid.values()].reduce((a, b) => a + b, 0);
      const base = Math.floor(sum / paid.size);
      let extra = sum - base * paid.size;
      // The odd cents go to the first people in the list.
      const bal = [...paid].map(([k, v]) => ({ k, v: v - base - (extra-- > 0 ? 1 : 0) }));
      const rows: Cell[][] = [];
      for (;;) {
        const give = bal.reduce((a, b) => (b.v < a.v ? b : a));
        const get = bal.reduce((a, b) => (b.v > a.v ? b : a));
        if (give.v >= 0 || get.v <= 0) break;
        const x = Math.min(-give.v, get.v);
        rows.push([give.k, get.k, cash(x / 100)]);
        give.v += x;
        get.v -= x;
      }
      return { rows: [['Total', cash(sum / 100)], ['Each person’s share', cash(sum / 100 / paid.size)], ['Payments needed', rows.length]], table: rows.length ? { caption: 'Who pays whom', head: ['From', 'To', 'Amount'], rows } : undefined, note: rows.length ? undefined : 'Everyone is even.' };
    },
    about: {
      seo: 'Split Bill Calculator: Who Owes Whom',
      intro: 'A split bill calculator for trips and shared flats: list who paid what and get the few payments that make everyone even, down to the cent.',
      how: ['Write each person with the amount they paid. Include people who paid nothing, with 0.', 'Repeat a name to add another payment by the same person.', 'Copy the table and send it to the group.'],
      notes: ['Everyone is assumed to owe an equal share of the total.', 'The largest debt is matched with the largest credit each time, so at most one payment fewer than there are people is needed.', 'Cents that cannot be shared equally go to the first people in the list.'],
      example: 'Anna 60, Ben 25, Cara 0, Dev 15\nCara pays Anna 25.00, Dev pays Anna 10.00',
      faq: [
        ['Is anything stored or shared?', 'No. The names and amounts stay on your device.'],
        ['What if someone should pay less?', 'Leave out what was only for the others, settle that separately, and split the rest here.'],
        ['Does it handle several currencies?', 'No. Convert everything into one currency first.'],
      ],
    },
  },
};

export default specs;
