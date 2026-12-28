import { fix, num, percent, pos, select, showNumber, text, unit, type About, type Cell, type FieldDef, type Out, type Spec, type Specs, type Vals } from './engine';
import { known, optional, si } from './science';

const nan = Number.isNaN;
const g0 = 9.80665;
/** A calculator whose results must all be real numbers. */
export const calc = (fields: FieldDef[], work: (v: Vals) => Out, about: About): Spec => ({
  fields,
  about,
  run: (v) => {
    const o = work(v);
    if (/NaN|Infinity|∞/.test(JSON.stringify([o.rows, o.table, o.note]) + (o.rows ?? []).map(([, c]) => (typeof c === 'number' && !Number.isFinite(c) ? 'NaN' : '')).join(''))) throw new Error('These values are too large or too small to work with.');
    return o;
  },
});
const MATERIAL: [string, string][] = [['200', 'Steel, 200 GPa'], ['193', 'Stainless steel, 193 GPa'], ['69', 'Aluminium, 69 GPa'], ['117', 'Copper, 117 GPa'], ['110', 'Titanium, 110 GPa'], ['11', 'Softwood along the grain, 11 GPa'], ['30', 'Concrete, 30 GPa'], ['x', 'Another']];
const modulus = [select('m', 'Material', MATERIAL), pos('e', 'Elastic modulus (GPa)', 70, { when: (r) => r.m === 'x' })];
const youngs = ({ n, s }: Vals) => (s.m === 'x' ? n.e : Number(s.m)) * 1e9;
const METAL: [string, string][] = [['7850', 'Steel'], ['8000', 'Stainless steel'], ['2700', 'Aluminium'], ['8960', 'Copper'], ['8500', 'Brass'], ['4506', 'Titanium'], ['11340', 'Lead'], ['7140', 'Zinc'], ['19300', 'Gold'], ['10490', 'Silver'], ['x', 'Another']];

const specs: Specs = {
  'beam-deflection-calculator': calc(
    [select('b', 'Beam', [['ss', 'Supported at both ends'], ['c', 'Fixed at one end (cantilever)'], ['ff', 'Fixed at both ends']]), select('l', 'Load', [['p', 'At one point'], ['u', 'Spread evenly']]), pos('f', 'Load (N, or N/m if spread)', 1000), pos('L', 'Length (m)', 2), ...modulus, pos('i', 'Second moment of area (cm⁴)', 100)],
    (v) => {
      const { n, s } = v;
      const EI = youngs(v) * n.i * 1e-8;
      const [L, F] = [n.L, n.f];
      const k = { ssp: [48, 4, 2], ssu: [384 / 5, 8, 2], cp: [3, 1, 1], cu: [8, 2, 1], ffp: [192, 8, 2], ffu: [384, 12, 2] }[s.b + s.l]!;
      const W = s.l === 'u' ? F * L : F;
      const d = (W * L ** 3) / (k[0] * EI);
      return { rows: [['Largest deflection', si(d, 'm')], ['Share of the length', d ? `1 / ${showNumber(Number((L / d).toPrecision(4)))}` : '0'], ['Largest bending moment', si((W * L) / k[1], 'N·m')], ['Largest shear force', si(W / k[2], 'N')], ['Whole load', si(W, 'N')]], note: L / d < 250 ? 'It bends more than 1/250 of its length, more than most building rules allow.' : undefined, tone: 'info' };
    },
    {
      seo: 'Beam Deflection Calculator: Point and Spread Load',
      intro: 'Work out how far a beam bends, its largest bending moment and shear force, for simply supported, cantilever and fixed beams under two kinds of load.',
      notes: ['Euler-Bernoulli theory: δ = W × L³ ÷ (k × E × I), with k = 48 for a point load in the middle of a supported beam and 3 for one at the end of a cantilever.', 'The point load sits where it bends the beam most: in the middle, or at the free end.', 'The weight of the beam itself is left out. Add it as a spread load.'],
      example: '1,000 N in the middle, 2 m, steel, 100 cm⁴\n0.833 mm',
      faq: [['Where do I find the second moment of area?', 'In the tables of the supplier, or with the second moment of area calculator.'], ['How much bending is allowed?', 'Often 1/250 to 1/360 of the length for floors. Look at your building code.'], ['Can I build with this?', 'Use it to compare ideas. A structure that carries people needs an engineer.']],
    }),
  'second-moment-of-area-calculator': calc(
    [select('t', 'Section', [['r', 'Rectangle'], ['h', 'Rectangular tube'], ['c', 'Round bar'], ['p', 'Round tube'], ['i', 'I-beam']]), pos('d', 'Diameter (mm)', 50, { when: (r) => 'cp'.includes(r.t) }), pos('w', 'Width (mm)', 50, { when: (r) => 'rhi'.includes(r.t) }), pos('h', 'Height (mm)', 100, { when: (r) => 'rhi'.includes(r.t) }), pos('k', 'Wall or flange thickness (mm)', 5, { when: (r) => 'hpi'.includes(r.t) }), pos('q', 'Web thickness (mm)', 5, { when: (r) => r.t === 'i' })],
    ({ n, s }) => {
      let [A, I, J, y] = [0, 0, 0, n.h / 2];
      if ('cp'.includes(s.t)) {
        const di = s.t === 'p' ? n.d - 2 * n.k : 0;
        if (di < 0) throw new Error('The wall is thicker than half the diameter.');
        A = (Math.PI * (n.d ** 2 - di ** 2)) / 4; I = (Math.PI * (n.d ** 4 - di ** 4)) / 64; J = I; y = n.d / 2;
      } else {
        const [w, h] = [n.w, n.h];
        const hi = s.t === 'r' ? 0 : h - 2 * n.k;
        const wi = s.t === 'h' ? w - 2 * n.k : s.t === 'i' ? w - n.q : 0;
        if (hi < 0 || wi < 0) throw new Error('The walls are thicker than the section. Enter smaller ones.');
        A = w * h - wi * hi; I = (w * h ** 3 - wi * hi ** 3) / 12;
        J = s.t === 'i' ? (2 * n.k * w ** 3 + hi * n.q ** 3) / 12 : (h * w ** 3 - hi * wi ** 3) / 12;
      }
      const other = 'cp'.includes(s.t) ? y : n.w / 2;
      return { rows: [['Second moment of area, upright', unit(I / 1e4, 'cm⁴')], ['On its side', unit(J / 1e4, 'cm⁴')], ['Section modulus, upright', unit(I / y / 1000, 'cm³')], ['Section modulus, on its side', unit(J / other / 1000, 'cm³')], ['Area', unit(A / 100, 'cm²')], ['Radius of gyration', unit(Math.sqrt(I / A), 'mm')]] };
    },
    {
      seo: 'Second Moment of Area Calculator: I and W',
      intro: 'Get the second moment of area, section modulus, area and radius of gyration of bars, tubes and I-beams, upright and laid on their side.',
      notes: ['A rectangle has I = b × h³ ÷ 12. Doubling the height makes it eight times stiffer.', 'The section modulus W = I ÷ half the height gives the bending stress: moment ÷ W.', 'Rounded corners are left out, so rolled sections have slightly other values.'],
      example: 'Rectangle 50 × 100 mm\n416.667 cm⁴',
      faq: [['What is it good for?', 'It tells how strongly a shape resists bending. The beam deflection calculator needs it.'], ['Is it the moment of inertia?', 'Engineers often call it that, but it has nothing to do with rotating masses.'], ['Why are I-beams so tall and thin?', 'Material far from the middle counts most.']],
    }),
  'stress-strain-calculator': calc(
    [pos('f', 'Force (N)', 10000), pos('a', 'Cross-section (mm²)', 100), pos('L', 'Length (mm)', 1000), ...modulus, pos('y', 'Yield strength (MPa)', 250)],
    (v) => {
      const { n } = v;
      const st = n.f / n.a;
      const e = (st * 1e6) / youngs(v);
      return { rows: [['Stress', unit(st, 'MPa')], ['Strain', percent(e * 100, 5)], ['Change of length', si((e * n.L) / 1000, 'm')], ['Safety against yielding', fix(n.y / st, 2)], ['Force at the yield point', si(n.y * n.a, 'N')]], note: st > n.y ? 'The stress is above the yield strength: the part stays deformed or breaks, and these values no longer hold.' : undefined, tone: 'error' };
    },
    {
      seo: 'Stress and Strain Calculator with Safety Factor',
      intro: 'From force, cross-section and length, find the stress in a bar, its strain, how much longer or shorter it gets and the safety against yielding.',
      notes: ['Stress σ = F ÷ A, strain ε = σ ÷ E, change of length = ε × L.', 'One MPa is one newton on a square millimetre.', 'The law of Hooke holds only below the yield strength. 250 MPa is ordinary structural steel.'],
      example: '10,000 N on 100 mm²\n100 MPa',
      faq: [['Does it hold for pushing too?', 'Yes, for short parts. Long thin ones buckle first.'], ['What safety factor is usual?', '1.5 to 2 for known static loads and more if people are at risk.'], ['What is the elastic modulus?', 'The stiffness of the material: the stress that would double its length, if it did not break before.']],
    }),
  'column-buckling-calculator': calc(
    [pos('L', 'Length (m)', 3), select('k', 'Ends', [['1', 'Hinged at both ends'], ['0.5', 'Fixed at both ends'], ['0.7', 'Fixed below, hinged above'], ['2', 'Fixed below, free above']]), ...modulus, pos('i', 'Smallest second moment of area (cm⁴)', 50), pos('a', 'Cross-section (cm²)', 10), pos('y', 'Yield strength (MPa)', 250)],
    (v) => {
      const { n, s } = v;
      const Le = n.L * Number(s.k);
      const F = (Math.PI ** 2 * youngs(v) * n.i * 1e-8) / Le ** 2;
      const slender = Le / Math.sqrt(n.i / n.a / 1e4);
      const crush = n.y * n.a * 100;
      return { rows: [['Buckling load (Euler)', si(F, 'N')], ['Slenderness', fix(slender, 1)], ['Effective length', unit(Le, 'm')], ['Stress at buckling', unit(F / (n.a * 100), 'MPa', 2)], ['Load at which it is crushed', si(crush, 'N')], ['It fails first by', F < crush ? 'Buckling' : 'Crushing']], note: F > crush / 2 ? 'The column is stocky, so Euler’s formula promises too much. Use the method of your building code.' : undefined };
    },
    {
      seo: 'Column Buckling Calculator: Euler Load',
      intro: 'Find the load at which a slender column or strut buckles, by Euler’s formula, for four kinds of end support, with slenderness and crushing load.',
      notes: ['Euler: F = π² × E × I ÷ (K × L)², where K depends on how the ends are held.', 'Use the smaller second moment of area. A column always buckles the easy way.', 'Real columns are never quite straight, so stay well below, with a safety factor of 2 to 3.'],
      example: '3 m, hinged, steel, 50 cm⁴\n109.7 kN',
      faq: [['What does the slenderness tell?', 'Above about 100 for steel, Euler’s formula is good. Below, columns fail earlier than it says.'], ['How do I make a column stronger?', 'Halve the free length with a brace, which makes it four times stronger, or use a tube.'], ['Does better steel help?', 'Not against buckling, since only the stiffness counts, and that is the same.']],
    }),
  'bolt-torque-calculator': calc(
    [select('d', 'Thread', [['3|5.03', 'M3'], ['4|8.78', 'M4'], ['5|14.2', 'M5'], ['6|20.1', 'M6'], ['8|36.6', 'M8'], ['10|58', 'M10'], ['12|84.3', 'M12'], ['14|115', 'M14'], ['16|157', 'M16'], ['20|245', 'M20'], ['24|353', 'M24']], '8|36.6'), select('c', 'Strength class', [['640', '8.8'], ['900', '10.9'], ['1080', '12.9'], ['320', '4.8'], ['450', 'A2-70 stainless']]), select('k', 'Threads are', [['0.2', 'Dry, as delivered'], ['0.16', 'Zinc-plated or lightly oiled'], ['0.12', 'Greased']]), num('p', 'Share of the yield strength used (%)', 75, { gt: 0, max: 90 })],
    ({ n, s }) => {
      const [d, A] = s.d.split('|').map(Number);
      const F = (Number(s.c) * A * n.p) / 100;
      const T = (Number(s.k) * d * F) / 1000;
      return { rows: [['Torque', unit(T, 'N·m', 1)], ['In pound-feet', unit(T * 0.737562149, 'lb·ft', 1)], ['Clamping force', si(F, 'N')], ['Like a weight of', unit(F / g0, 'kg', 0)]] };
    },
    {
      seo: 'Bolt Torque Calculator: M3 to M24 in Nm',
      intro: 'Find the tightening torque and clamping force of metric bolts from M3 to M24 in classes 4.8 to 12.9 and stainless steel, dry, plated or greased.',
      notes: ['T = K × d × F, with K near 0.2 for dry steel. The force is the chosen share of the yield strength times the stress area of ISO 898-1.', 'About 90% of the torque is lost to friction, so K is uncertain by 25% or more.', 'The table of the maker always goes first.'],
      example: 'M8, 8.8, dry, 75%\n28.1 N·m',
      faq: [['Why does grease lower the torque?', 'Less is lost to friction, so the same torque would pull the bolt harder and might break it.'], ['What does 8.8 mean?', '800 MPa tensile strength, of which 80% (640 MPa) is the yield strength.'], ['Does it hold for threads in aluminium?', 'Use less. The thread in soft metal tears before the bolt.']],
    }),
  'thermal-expansion-calculator': calc(
    [pos('L', 'Length (m)', 10), select('m', 'Material', [['12', 'Steel'], ['16.5', 'Stainless steel'], ['23.1', 'Aluminium'], ['16.5c', 'Copper'], ['19', 'Brass'], ['12c', 'Concrete'], ['8.5', 'Glass'], ['3.3', 'Borosilicate glass'], ['1.2', 'Invar'], ['70', 'PVC'], ['180', 'Polyethylene'], ['x', 'Another']]), pos('a', 'Expansion (millionths per °C)', 12, { when: (r) => r.m === 'x' }), num('t1', 'From (°C)', -10, { min: -273.15 }), num('t2', 'To (°C)', 40, { min: -273.15 })],
    ({ n, s }) => {
      const a = (s.m === 'x' ? n.a : parseFloat(s.m)) * 1e-6;
      const d = a * n.L * (n.t2 - n.t1);
      return { rows: [['Change of length', unit(d * 1000, 'mm', 3)], ['New length', unit(n.L + d, 'm', 6)], ['Share', percent((d / n.L) * 100, 4)], ['Area grows by', percent(((1 + d / n.L) ** 2 - 1) * 100, 4)], ['Volume grows by', percent(((1 + d / n.L) ** 3 - 1) * 100, 4)]] };
    },
    {
      seo: 'Thermal Expansion Calculator for Metals and Plastic',
      intro: 'See how much longer a rail, pipe, bridge or beam gets with heat and shorter with cold, for eleven materials or your own expansion coefficient.',
      notes: ['ΔL = α × L × ΔT. Areas grow about twice as much in percent and volumes three times.', 'The coefficients hold near room temperature and rise a little with heat.', 'If the ends are held fast, stress builds up instead: about 2.4 MPa for each °C in steel.'],
      example: 'Steel, 10 m, -10 to 40 °C\n6 mm',
      faq: [['Why do plastic pipes creak?', 'They grow six to fifteen times as much as steel and rub on their holders.'], ['Why does concrete go with steel?', 'Both expand nearly equally, so the bond holds.'], ['Do holes grow too?', 'Yes, just like the material that would fill them. That is why warming a nut loosens it.']],
    }),
  'metal-weight-calculator': calc(
    [select('t', 'Shape', [['s', 'Sheet or flat bar'], ['r', 'Round bar'], ['p', 'Round tube'], ['q', 'Square tube'], ['x', 'Hexagonal bar'], ['l', 'Angle']]), select('m', 'Metal', METAL), pos('rho', 'Density (kg/m³)', 7850, { when: (r) => r.m === 'x' }), pos('a', 'Width or diameter (mm)', 50), pos('b', 'Thickness or wall (mm)', 5, { when: (r) => 'spql'.includes(r.t) }), pos('L', 'Length (m)', 6), num('n', 'Pieces', 1, { min: 1, max: 1e6, int: true })],
    ({ n, s }) => {
      if ('pq'.includes(s.t) && 2 * n.b > n.a) throw new Error('The wall is thicker than half the width.');
      if (s.t === 'l' && n.b > n.a) throw new Error('The angle is thicker than its side.');
      const A = { s: n.a * n.b, r: (Math.PI * n.a ** 2) / 4, p: Math.PI * n.b * (n.a - n.b), q: 4 * n.b * (n.a - n.b), x: (Math.sqrt(3) / 2) * n.a ** 2, l: n.b * (2 * n.a - n.b) }[s.t]!;
      const m = A * 1e-6 * (s.m === 'x' ? n.rho : Number(s.m));
      return { rows: [['Total weight', unit(m * n.L * n.n, 'kg', 3)], ['One piece', unit(m * n.L, 'kg', 3)], ['A metre', unit(m, 'kg', 3)], ['Cross-section', unit(A, 'mm²', 2)], ['In pounds', unit(m * n.L * n.n * 2.20462262, 'lb', 2)]] };
    },
    {
      seo: 'Metal Weight Calculator: Steel, Aluminium, Copper',
      intro: 'Work out the weight of sheets, bars, tubes, angles and hexagons in steel, aluminium, copper and other metals, by piece, by metre and in total.',
      notes: ['Weight = cross-section × length × density.', 'For a hexagon, the width is measured across the flats, like a spanner.', 'Rolled and drawn stock may differ by a few percent. Rounded corners are left out.'],
      example: 'Steel flat bar 50 × 5 mm, 6 m\n11.775 kg',
      faq: [['Is there a quick rule for steel?', 'A plate of one square metre weighs 7.85 kg for each millimetre of thickness.'], ['How much lighter is aluminium?', 'About a third of steel for the same size.'], ['How do I enter a coil?', 'As sheet, with the unrolled length.']],
    }),
  'hydraulic-cylinder-calculator': calc(
    [pos('d', 'Bore (mm)', 50), num('r', 'Rod (mm)', 30, { min: 0 }), pos('p', 'Pressure (bar)', 160), pos('q', 'Flow (l/min)', 20), pos('s', 'Stroke (mm)', 300)],
    ({ n }) => {
      if (n.r >= n.d) throw new Error('The rod must be thinner than the bore.');
      const A = (Math.PI * n.d ** 2) / 4;
      const B = A - (Math.PI * n.r ** 2) / 4;
      const F = (a: number) => a * n.p * 0.1;
      const v = (a: number) => (n.q * 1e6) / 60 / a;
      return { rows: [['Force pushing', si(F(A), 'N')], ['Force pulling', si(F(B), 'N')], ['Pushes like', unit(F(A) / g0 / 1000, 'tonnes', 2)], ['Speed out', unit(v(A), 'mm/s', 1)], ['Speed in', unit(v(B), 'mm/s', 1)], ['Time out and in', unit(n.s / v(A) + n.s / v(B), 's', 2)], ['Oil for one stroke out', unit((A * n.s) / 1e6, 'l', 3)], ['Power', si((n.p * 1e5 * n.q) / 60000, 'W')]] };
    },
    {
      seo: 'Hydraulic Cylinder Calculator: Force and Speed',
      intro: 'Find the push and pull force, speed, stroke time, oil volume and power of a hydraulic or pneumatic cylinder from bore, rod, pressure and flow.',
      notes: ['Force = pressure × area. One bar presses with 0.1 N on each square millimetre.', 'When pulling, the rod takes up some of the area, so there is less force and more speed.', 'Friction of the seals costs another 5 to 10%.'],
      example: '50 mm bore, 160 bar\n31.416 kN pushing',
      faq: [['Does it work for air?', 'Yes for the force. Air is squeezed, so real speeds are lower.'], ['How do I make it faster?', 'More flow. More pressure only gives more force.'], ['How strong must the motor be?', 'The power shown, divided by an efficiency of about 0.8.']],
    }),
  'pump-power-calculator': calc(
    [pos('q', 'Flow (m³/h)', 20), pos('h', 'Head (m)', 30), pos('r', 'Density (kg/m³)', 1000), num('e', 'Efficiency (%)', 65, { gt: 0, max: 100 }), num('t', 'Hours a day', 8, { min: 0, max: 24 }), num('c', 'Price of a kWh', 0.3, { min: 0 })],
    ({ n }) => {
      const P = (n.q / 3600) * n.r * g0 * n.h;
      const S = P / (n.e / 100);
      return { rows: [['Power at the shaft', si(S, 'W')], ['In horsepower', unit(S / 745.699872, 'hp', 2)], ['Power in the liquid', si(P, 'W')], ['Pressure', unit((n.r * g0 * n.h) / 1e5, 'bar', 3)], ['Energy a day', unit((S * n.t) / 1000, 'kWh', 2)], ['Cost a year', fix((S * n.t * 365 * n.c) / 1000, 2)]] };
    },
    {
      seo: 'Pump Power Calculator: Flow, Head, Efficiency',
      intro: 'Work out the power a pump needs from flow, head, density and efficiency, in watts and horsepower, with the pressure and the cost of running it.',
      notes: ['P = flow × density × g × head ÷ efficiency.', 'The head includes the height and all losses in pipes and bends.', 'Choose the motor 10 to 20% stronger.'],
      example: '20 m³/h, 30 m, 65%\n2.515 kW',
      faq: [['What efficiency should I take?', 'Small pumps reach 40 to 60%, large ones 75 to 85%.'], ['How do head and pressure go together?', '10 m of water are about 0.98 bar.'], ['How do I find the pipe losses?', 'With the pipe pressure drop calculator.']],
    }),
  'belt-length-calculator': calc(
    [pos('a', 'Large pulley (mm)', 200), pos('b', 'Small pulley (mm)', 100), pos('c', 'Distance of the axles (mm)', 500), pos('n', 'Speed of the small pulley (rpm)', 1500)],
    ({ n }) => {
      const [D, d] = [Math.max(n.a, n.b), Math.min(n.a, n.b)];
      if (n.c <= (D - d) / 2) throw new Error('The axles are too close: one pulley would lie inside the other.');
      const t = Math.asin((D - d) / (2 * n.c));
      const L = 2 * n.c * Math.cos(t) + (Math.PI / 2) * (D + d) + t * (D - d);
      return { rows: [['Belt length', unit(L, 'mm', 1)], ['Ratio', `${fix(D / d, 3)} : 1`], ['Speed of the large pulley', unit((n.n * d) / D, 'rpm', 1)], ['Speed of the belt', unit((Math.PI * d * n.n) / 60000, 'm/s', 2)], ['Angle around the small pulley', unit(180 - (2 * t * 180) / Math.PI, '°', 1)]], note: n.c < (D + d) / 2 ? 'The pulleys would touch each other.' : undefined, tone: 'error' };
    },
    {
      seo: 'Belt Length Calculator for Two Pulleys',
      intro: 'Get the exact length of an open belt around two pulleys, the speed ratio, the speed of the driven pulley and of the belt, and the wrap angle.',
      notes: ['The length is worked out exactly, from the straight parts and the two arcs.', 'For V-belts, use the pitch diameter, not the outer one.', 'Slip of 1 to 2% makes real speeds slightly lower.'],
      example: '200 and 100 mm, 500 mm apart\n1,476.2 mm',
      faq: [['How large must the wrap angle be?', 'At least 120° on the small pulley, or the belt slips.'], ['The belt is not made in this length. What now?', 'Take the next one and move the axles, or add a tensioner.'], ['Does it work for chains?', 'Roughly. Chains need a whole and best an even number of links.']],
    }),
  'spring-rate-calculator': calc(
    [pos('d', 'Wire (mm)', 2), pos('D', 'Outer diameter (mm)', 20), pos('n', 'Active coils', 8), select('g', 'Material', [['79.3', 'Music wire'], ['77.2', 'Hardened steel wire'], ['69', 'Stainless steel 302'], ['41.4', 'Phosphor bronze']]), pos('x', 'Pressed by (mm)', 10)],
    ({ n, s }) => {
      const D = n.D - n.d;
      if (D <= n.d) throw new Error('The wire is too thick for this diameter.');
      const k = (Number(s.g) * 1000 * n.d ** 4) / (8 * D ** 3 * n.n);
      const C = D / n.d;
      const wahl = (4 * C - 1) / (4 * C - 4) + 0.615 / C;
      const F = k * n.x;
      return { rows: [['Spring rate', unit(k, 'N/mm', 3)], ['In pounds an inch', unit(k * 5.71014715, 'lb/in', 2)], ['Force', unit(F, 'N', 2)], ['Shear stress in the wire', unit((wahl * 8 * F * D) / (Math.PI * n.d ** 3), 'MPa', 1)], ['Stored energy', unit((F * n.x) / 2000, 'J', 3)], ['Spring index', fix(C, 2)]], note: C < 4 || C > 12 ? 'A spring index outside 4 to 12 is hard to wind.' : undefined };
    },
    {
      seo: 'Spring Rate Calculator for Coil Springs',
      intro: 'Find the rate of a compression or extension spring from wire, diameter and coils, with the force and the stress in the wire when it is pressed.',
      notes: ['k = G × d⁴ ÷ (8 × D³ × n), with D measured to the middle of the wire.', 'The stress includes the correction by Wahl for the curve of the wire.', 'Active coils are those that can move. Closed ends take away two.'],
      example: '2 mm wire, 20 mm, 8 coils\n3.4 N/mm',
      faq: [['What makes a spring stiffer?', 'Thicker wire most of all: 19% more doubles the rate.'], ['What happens if I cut a spring?', 'It gets stiffer, since fewer coils share the way.'], ['How much stress can it take?', 'Around 45% of the tensile strength of the wire, for music wire often 700 to 900 MPa.']],
    }),
  'cutting-speed-calculator': calc(
    [pos('d', 'Tool or workpiece diameter (mm)', 10), pos('v', 'Cutting speed (m/min)', 100, optional), pos('n', 'Spindle speed (rpm)', '', optional), pos('z', 'Teeth', 4, { int: true, max: 200 }), pos('f', 'Feed per tooth (mm)', 0.05), pos('L', 'Length of cut (mm)', 100)],
    ({ n }) => {
      known(n, ['v', 'n'], 1, 'either the cutting speed or the spindle speed');
      const rpm = nan(n.n) ? (n.v * 1000) / (Math.PI * n.d) : n.n;
      const feed = rpm * n.z * n.f;
      return { rows: [['Spindle speed', unit(rpm, 'rpm', 0)], ['Cutting speed', unit((rpm * Math.PI * n.d) / 1000, 'm/min', 1)], ['Feed', unit(feed, 'mm/min', 0)], ['Feed per turn', unit(n.z * n.f, 'mm', 3)], ['Time for the cut', unit((n.L / feed) * 60, 's', 1)]] };
    },
    {
      seo: 'Cutting Speed Calculator: RPM and Feed Rate',
      intro: 'Turn cutting speed into spindle speed and back for milling, drilling and turning, and get the feed rate and the time for a cut on your machine.',
      notes: ['rpm = 1000 × v ÷ (π × d). Feed = rpm × teeth × feed per tooth.', 'With carbide tools: about 100 to 200 m/min in steel, 300 and more in aluminium. With high-speed steel about a quarter of that.', 'For turning, enter the diameter of the workpiece and one tooth.'],
      example: '10 mm, 100 m/min, 4 teeth\n3,183 rpm, 637 mm/min',
      faq: [['My machine cannot turn that fast. What now?', 'Use its highest speed and lower the feed in the same way.'], ['Where do I find the values?', 'In the catalogue of the tool maker, by material.'], ['What happens if I feed too little?', 'The tool rubs instead of cutting, gets hot and dull.']],
    }),
  'tap-drill-size-calculator': calc(
    [select('t', 'Thread', [['m', 'Metric'], ['u', 'Unified inch (UNC, UNF)']]), pos('d', 'Diameter (mm)', 8, { when: (r) => r.t === 'm' }), pos('p', 'Pitch (mm)', 1.25, { when: (r) => r.t === 'm' }), pos('i', 'Diameter (inch)', 0.25, { when: (r) => r.t === 'u' }), pos('n', 'Threads per inch', 20, { when: (r) => r.t === 'u' }), num('e', 'Depth of thread (%)', 77, { min: 40, max: 100 })],
    ({ n, s }) => {
      const [D, P] = s.t === 'm' ? [n.d, n.p] : [n.i * 25.4, 25.4 / n.n];
      const cut = D - (1.299038 * P * n.e) / 100;
      const form = D - (0.68 * P * n.e) / 100;
      if (D - 1.299038 * P <= 0) throw new Error('The pitch is too coarse for this diameter.');
      return { rows: [['Drill for a cutting tap', unit(cut, 'mm', 2)], ['Usual rule, diameter less pitch', unit(D - P, 'mm', 2)], ['Drill for a forming tap', unit(form, 'mm', 2)], ['In inches', unit(cut / 25.4, 'in', 4)], ['Clearance hole, medium', unit(D * 1.1, 'mm', 1)], ['Pitch', unit(P, 'mm', 3)]] };
    },
    {
      seo: 'Tap Drill Size Calculator: Metric, UNC, UNF',
      intro: 'Find the drill for a tapped hole in metric or inch threads, for cutting and forming taps, at the depth of thread you want, and a clearance hole.',
      notes: ['The simple rule is diameter less pitch: M8 × 1.25 needs 6.8 mm. That gives about 77% of the full thread.', 'More than 77% hardly adds strength, but breaks taps.', 'The clearance hole is a rule of thumb of 10%. Tables of ISO 273 give the exact sizes.'],
      example: 'M8 × 1.25, 77%\n6.75 mm',
      faq: [['Which pitch do normal metric screws have?', 'M3 0.5, M4 0.7, M5 0.8, M6 1, M8 1.25, M10 1.5, M12 1.75.'], ['My drills come in steps of 0.1. Which do I take?', 'The next larger one.'], ['How deep should the thread be?', 'One diameter in steel, one and a half to two in aluminium.']],
    }),
  'sheet-metal-bend-calculator': calc(
    [pos('t', 'Thickness (mm)', 2), pos('r', 'Inside radius (mm)', 2), num('a', 'Bend angle (°)', 90, { gt: 0, max: 179 }), num('k', 'K-factor', 0.42, { min: 0.2, max: 0.5 }), pos('x', 'First leg, outside (mm)', 50), pos('y', 'Second leg, outside (mm)', 30)],
    ({ n }) => {
      const a = (n.a * Math.PI) / 180;
      const ba = a * (n.r + n.k * n.t);
      const back = Math.tan(a / 2) * (n.r + n.t);
      const flat = n.x + n.y - (2 * back - ba);
      if (n.x < back || n.y < back) throw new Error('A leg is shorter than the bend itself. Enter longer legs.');
      return { rows: [['Flat length', unit(flat, 'mm', 3)], ['Bend allowance', unit(ba, 'mm', 3)], ['Bend deduction', unit(2 * back - ba, 'mm', 3)], ['Outside setback', unit(back, 'mm', 3)], ['Middle of the bend, from the first end', unit(n.x - back + ba / 2, 'mm', 3)]] };
    },
    {
      seo: 'Sheet Metal Bend Calculator: Flat Length, K-Factor',
      intro: 'Work out the flat length of a bent sheet from its outside legs, with bend allowance, bend deduction, setback and where to put the bending line.',
      notes: ['Bend allowance = angle in radians × (radius + K × thickness).', 'The angle is how far the sheet is turned: 90° for a right corner.', 'K lies between 0.33 for tight bends and 0.5 for wide ones. Bend a test strip to find yours.'],
      example: '2 mm, radius 2, 90°, legs 50 and 30\n76.461 mm',
      faq: [['What is the K-factor?', 'The place of the layer that neither stretches nor shrinks, as a share of the thickness.'], ['How small may the radius be?', 'At least the thickness for steel, and more for hard aluminium, or it cracks.'], ['Why does the angle spring back?', 'The metal is a little elastic. Bend 1 to 3° further.']],
    }),
  'u-value-calculator': calc(
    [text('l', 'Layers: thickness in mm × conductivity', '12.5 x 0.25, 140 x 0.035, 15 x 0.13', { hint: 'From the inside out, separated by commas.' }), select('w', 'Part', [['0.13|0.04', 'Wall'], ['0.10|0.04', 'Roof'], ['0.17|0.04', 'Floor'], ['0|0', 'Without air films']]), pos('a', 'Area (m²)', 100), num('t', 'Difference in temperature (°C)', 25, { min: 0 })],
    ({ n, s }) => {
      const parts = s.l.split(/[,;]/).filter((x) => x.trim());
      const R = parts.map((p) => { const m = /^\s*([\d.]+)\s*(?:mm)?\s*[x×*/]\s*([\d.]+)\s*$/i.exec(p); if (!m || !(Number(m[1]) > 0) || !(Number(m[2]) > 0)) throw new Error('Write each layer as thickness × conductivity, such as 140 x 0.035.'); return [Number(m[1]), Number(m[2]), Number(m[1]) / 1000 / Number(m[2])]; });
      const [ri, ro] = s.w.split('|').map(Number);
      const sum = ri + ro + R.reduce((x, r) => x + r[2], 0);
      const U = 1 / sum;
      return { rows: [['U-value', unit(U, 'W/m²K', 3)], ['Thermal resistance', unit(sum, 'm²K/W', 3)], ['US R-value', fix(sum * 5.678263, 1)], ['Heat lost', si(U * n.a * n.t, 'W')], ['In a heating season of 200 days', unit((U * n.a * n.t * 24 * 200) / 1000, 'kWh', 0)]], table: { caption: 'Layers', head: ['Thickness (mm)', 'Conductivity', 'Resistance', 'Share'], rows: R.map((r): Cell[] => [r[0], r[1], fix(r[2], 3), percent((r[2] / sum) * 100, 1)]) } };
    },
    {
      seo: 'U-Value Calculator for Walls, Roofs and Floors',
      intro: 'Work out the U-value of a wall, roof or floor from its layers, with thermal resistance, US R-value, the heat it loses and the share of each layer.',
      notes: ['Each layer resists with thickness ÷ conductivity. The U-value is one divided by the sum, air films included (ISO 6946).', 'Typical conductivities in W/mK: mineral wool 0.035, wood 0.13, plasterboard 0.25, brick 0.6, concrete 2.', 'Studs and other bridges are left out. They can add 10 to 30%.'],
      example: 'Plasterboard, 140 mm wool, wood\nabout 0.23 W/m²K',
      faq: [['What is a good U-value?', 'New walls lie at 0.15 to 0.25, old brick ones above 1.'], ['What is the US R-value?', 'The resistance in US units, about 5.68 times the metric one.'], ['Which layer matters most?', 'Nearly always the insulation, as the table shows.']],
    }),
  'air-change-calculator': calc(
    [pos('l', 'Length (m)', 5), pos('w', 'Width (m)', 4), pos('h', 'Height (m)', 2.5), pos('a', 'Air changes an hour', 4, optional), pos('q', 'Flow (m³/h)', '', optional), num('p', 'People', 2, { min: 0, int: true })],
    ({ n }) => {
      known(n, ['a', 'q'], 1, 'either the air changes or the flow');
      const V = n.l * n.w * n.h;
      const q = nan(n.q) ? n.a * V : n.q;
      const ach = q / V;
      return { rows: [['Flow needed', unit(q, 'm³/h', 1)], ['Air changes an hour', fix(ach, 2)], ['In CFM', unit(q / 1.699010796, 'CFM', 1)], ['In litres a second', unit(q / 3.6, 'l/s', 1)], ['Volume of the room', unit(V, 'm³', 2)], ...(n.p ? [['For each person', unit(q / n.p, 'm³/h', 1)] as [string, Cell]] : []), ['99% of old air gone after', unit((Math.log(100) / ach) * 60, 'minutes', 0)]] };
    },
    {
      seo: 'Air Change Calculator: ACH, CFM and m³/h',
      intro: 'Find how much air a fan must move for the air changes an hour you want, or the changes a fan gives, in m³/h, CFM and litres a second.',
      notes: ['Air changes = flow ÷ volume of the room.', 'Usual values: bedroom 0.5 to 1, classroom 4 to 6, kitchen 10 to 15, workshop 6 to 10.', 'The time until the air is fresh assumes even mixing.'],
      example: '5 × 4 × 2.5 m, 4 changes\n200 m³/h',
      faq: [['How much fresh air does a person need?', 'About 30 m³ an hour, so that carbon dioxide stays below 1,000 ppm.'], ['Does an air purifier count?', 'For dust and germs yes, for carbon dioxide no.'], ['Why does my fan move less?', 'Ducts, bends and filters slow the air. Look at the curve of the fan.']],
    }),
  'arc-radius-calculator': calc(
    [pos('w', 'Span of the arch', 1200), pos('h', 'Rise in the middle', 200)],
    ({ n }) => {
      const r = n.h / 2 + n.w ** 2 / (8 * n.h);
      const a = 2 * Math.atan2(n.w / 2, r - n.h);
      return { rows: [['Radius', unit(r, '')], ['Length of the arc', unit(r * a, '')], ['Angle', unit((a * 180) / Math.PI, '°', 3)], ['Area under the arch', unit((r * r * (a - Math.sin(a))) / 2, '')]].map(([l, c]) => [l, typeof c === 'object' ? { show: c.show.trim(), copy: c.copy } : c]) as [string, Cell][], table: { caption: 'Height along the span', head: ['From the edge', 'Height'], rows: Array.from({ length: 11 }, (_, i): Cell[] => { const x = (n.w * i) / 10; return [x, fix(Math.max(0, Math.sqrt(Math.max(0, r * r - (x - n.w / 2) ** 2)) - (r - n.h)), 3)]; }) } };
    },
    {
      seo: 'Arch and Arc Calculator: Radius from Span and Rise',
      intro: 'Find the radius of an arch from its span and rise, the length of the arc, its angle and area, and the height at each tenth of the span to mark it.',
      notes: ['radius = rise ÷ 2 + span² ÷ (8 × rise).', 'All lengths come out in the unit you enter.', 'Mark the heights of the table on a board and join them, if the radius is too long for a string.'],
      example: 'Span 1,200, rise 200\nradius 1,000',
      faq: [['How do I measure a curve I already have?', 'Lay a straight edge across it. Its length is the span and the gap in the middle the rise.'], ['What if the rise is more than half the span?', 'The arch is then more than a half circle. The formula still holds.'], ['Can I use it for lenses and mirrors?', 'Yes. There the rise is called sagitta.']],
    }),
  'tank-volume-calculator': calc(
    [select('t', 'Tank', [['h', 'Lying cylinder'], ['v', 'Standing cylinder'], ['b', 'Box'], ['s', 'Sphere']]), pos('d', 'Diameter (cm)', 100, { when: (r) => r.t !== 'b' }), pos('l', 'Length (cm)', 200, { when: (r) => 'hb'.includes(r.t) }), pos('w', 'Width (cm)', 100, { when: (r) => r.t === 'b' }), pos('h', 'Height (cm)', 150, { when: (r) => 'vb'.includes(r.t) }), num('f', 'Depth of the liquid (cm)', 40, { min: 0 })],
    ({ n, s }) => {
      const top = s.t === 'h' || s.t === 's' ? n.d : n.h;
      if (n.f > top) throw new Error('The liquid is deeper than the tank is high.');
      const r = n.d / 2;
      const seg = (h: number) => r * r * Math.acos(Math.max(-1, Math.min(1, (r - h) / r))) - (r - h) * Math.sqrt(Math.max(0, 2 * r * h - h * h));
      const V = (h: number) => (s.t === 'h' ? seg(h) * n.l : s.t === 'v' ? Math.PI * r * r * h : s.t === 'b' ? n.l * n.w * h : (Math.PI * h * h * (3 * r - h)) / 3) / 1000;
      const [now, full] = [V(n.f), V(top)];
      return { rows: [['Liquid in the tank', unit(now, 'l', 1)], ['Full', unit(full, 'l', 1)], ['Share', percent((now / full) * 100, 1)], ['Room left', unit(full - now, 'l', 1)], ['In US gallons', unit(now / 3.785411784, 'gal', 1)]], table: { caption: 'Dipstick', head: ['Depth (cm)', 'Litres', 'Share'], rows: Array.from({ length: 11 }, (_, i): Cell[] => { const h = (top * i) / 10; return [h, fix(V(h), 1), percent((V(h) / full) * 100, 1)]; }) } };
    },
    {
      seo: 'Tank Volume Calculator: Litres from Depth',
      intro: 'Find how many litres are left in a lying or standing cylinder, a box or a sphere from the depth of the liquid, with a table to mark a dipstick.',
      notes: ['A lying cylinder holds the area of a circular segment times its length.', 'Measure inside the tank. Domed ends hold a little more than shown.', 'At a quarter of the height, a lying cylinder is only 19.6% full.'],
      example: 'Lying, 100 cm × 200 cm, 40 cm deep\n586.7 l',
      faq: [['How do I measure the depth?', 'Put a clean stick in to the bottom and read the wet mark. Never use a flame for light.'], ['Can I use it for heating oil?', 'Yes. One litre gives about 10 kWh.'], ['Why is the table not even?', 'Round tanks are wider in the middle, so each centimetre holds more there.']],
    }),
  'rafter-length-calculator': calc(
    [pos('w', 'Width of the building (m)', 8), num('a', 'Roof angle (°)', 35, { gt: 0, max: 85 }), num('o', 'Overhang, level (m)', 0.5, { min: 0 }), num('r', 'Thickness of the ridge board (mm)', 30, { min: 0 }), pos('L', 'Length of the building (m)', 10)],
    ({ n }) => {
      const a = (n.a * Math.PI) / 180;
      const run = n.w / 2 - n.r / 2000;
      if (run <= 0) throw new Error('The ridge board is wider than the building.');
      const main = run / Math.cos(a);
      const tail = n.o / Math.cos(a);
      return { rows: [['Rafter with overhang', unit(main + tail, 'm', 3)], ['Rafter to the wall', unit(main, 'm', 3)], ['Overhang along the slope', unit(tail, 'm', 3)], ['Height of the ridge above the wall', unit(run * Math.tan(a), 'm', 3)], ['Cut at the ridge', unit(n.a, '° from upright', 1)], ['US pitch', `${fix(12 * Math.tan(a), 2)} in 12`], ['Roof area, both sides', unit(2 * (main + tail) * n.L, 'm²', 1)]] };
    },
    {
      seo: 'Rafter Length Calculator: Angle, Overhang, Ridge',
      intro: 'Work out the length of common rafters from building width, roof angle, overhang and ridge board, with the ridge height, cut angle and roof area.',
      notes: ['Rafter = half the width, less half the ridge board, divided by the cosine of the angle.', 'The length is measured along the top edge. Notches do not change it.', 'Order the boards 10 to 20 cm longer.'],
      example: '8 m wide, 35°, 0.5 m overhang\n5.475 m',
      faq: [['What about hip rafters?', 'They run at another angle and are longer. This page is for common rafters.'], ['How thick must the rafters be?', 'That depends on span, spacing and snow. Use the span tables of your building code.'], ['How do I turn a pitch into degrees?', 'The roof pitch calculator does it.']],
    }),
};
export default specs;
