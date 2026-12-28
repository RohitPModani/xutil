import { area, fix, linesOf, num, percent, pos, select, showNumber, text, unit, type Cell, type Specs } from './engine';
import { known, mass, ok, optional, parseFormula, si } from './science';
import { plot } from './math';
import { ELEMENTS } from '../data/elements';

const R = 8.314462618;
const F = 96485.33212;
const nan = Number.isNaN;
const sig = (v: number, d = 5) => {
  ok(v);
  const a = Math.abs(v);
  return a === 0 || (a >= 1e-4 && a < 1e7) ? showNumber(Number(v.toPrecision(d))) : v.toExponential(d - 1).replace('e+', ' × 10^').replace('e-', ' × 10^-').replace(/\.?0+(?= )/, '');
};
const sub = (f: string) => f.replace(/(?<=[A-Za-z)\]])\d+/g, (d) => [...d].map((c) => '₀₁₂₃₄₅₆₇₈₉'[Number(c)]).join(''));

/* ---- Equations ------------------------------------------------------------ */

interface Species { text: string; atoms: Map<string, number>; charge: number; }
const parseSpecies = (raw: string): Species => {
  const t = raw.trim().replace(/\((?:s|l|g|aq)\)$/i, '').replace(/^\d+\s*(?=[A-Z([])/, '').trim();
  if (/^e(\^?-|⁻)?$/.test(t)) return { text: 'e⁻', atoms: new Map(), charge: -1 };
  const m = /(?:\^(\d*)([+-])|([+-]))$/.exec(t);
  const charge = m ? (m[3] ? (m[3] === '+' ? 1 : -1) : Number(m[1] || 1) * (m[2] === '+' ? 1 : -1)) : 0;
  const body = m ? t.slice(0, m.index) : t;
  const sup = m ? `${Math.abs(charge) > 1 ? [...String(Math.abs(charge))].map((c) => '⁰¹²³⁴⁵⁶⁷⁸⁹'[Number(c)]).join('') : ''}${charge > 0 ? '⁺' : '⁻'}` : '';
  return { text: sub(body) + sup, atoms: parseFormula(body), charge };
};
const gcd = (a: bigint, b: bigint): bigint => (b ? gcd(b, a % b) : a < 0n ? -a : a);
/** Smallest whole coefficients, from the null space of the element matrix. */
export function balance(source: string): { left: Species[]; right: Species[]; k: number[] } {
  const sides = source.replace(/⇌|⟶|→|<?[-=]+>|⇒/g, '=').split('=').map((x) => x.trim());
  if (sides.length !== 2 || !sides[0] || !sides[1]) throw new Error('Write both sides with an arrow between them, such as H2 + O2 -> H2O.');
  const [left, right] = sides.map((x) => x.split(/\s+\+\s+|(?<!\^\d*)\+(?=\s*[A-Z([])/).filter((y) => y.trim()).map(parseSpecies));
  const all = [...left, ...right];
  if (all.length > 20) throw new Error('Use at most 20 substances.');
  const keys = [...new Set(all.flatMap((x) => [...x.atoms.keys()]))];
  const value = (sp: Species, key: string) => (key ? (sp.atoms.get(key) ?? 0) : sp.charge);
  const m = [...keys, ''].map((key) => all.map((sp, i) => BigInt(value(sp, key)) * (i < left.length ? 1n : -1n)));
  const n = all.length;
  const lead: number[] = [];
  let row = 0;
  for (let c = 0; c < n && row < m.length; c++) {
    const p = m.findIndex((r, i) => i >= row && r[c] !== 0n);
    if (p < 0) continue;
    [m[row], m[p]] = [m[p], m[row]];
    for (let i = 0; i < m.length; i++) {
      if (i === row || m[i][c] === 0n) continue;
      const [a, b] = [m[row][c], m[i][c]];
      m[i] = m[i].map((x, j) => x * a - m[row][j] * b);
      const g = m[i].reduce(gcd, 0n);
      if (g > 1n) m[i] = m[i].map((x) => x / g);
    }
    lead.push(c);
    row++;
  }
  const free = Array.from({ length: n }, (_, i) => i).filter((i) => !lead.includes(i));
  if (!free.length) throw new Error('This cannot be balanced. An element or charge is missing on one side.');
  if (free.length > 1) throw new Error('This can be balanced in several independent ways. Split it into separate reactions.');
  const f = free[0];
  const den = lead.reduce((a, c, i) => { const d = m[i][c] < 0n ? -m[i][c] : m[i][c]; return (a / gcd(a, d)) * d; }, 1n);
  let k = Array.from({ length: n }, (_, i) => (i === f ? den : (-m[lead.indexOf(i)][f] * den) / m[lead.indexOf(i)][i]));
  const g = k.reduce(gcd, 0n);
  k = k.map((x) => x / g);
  if (k.some((x) => x <= 0n)) throw new Error('This cannot be balanced as written. A substance is on the wrong side or not part of the reaction.');
  return { left, right, k: k.map(Number) };
}
const written = (e: ReturnType<typeof balance>) => {
  const side = (s: Species[], from: number) => s.map((x, i) => `${e.k[from + i] === 1 ? '' : `${e.k[from + i]} `}${x.text}`).join(' + ');
  return `${side(e.left, 0)} → ${side(e.right, e.left.length)}`;
};

/* ---- Electron shells -------------------------------------------------------- */

const ORDER = '1s 2s 2p 3s 3p 4s 3d 4p 5s 4d 5p 6s 4f 5d 6p 7s 5f 6d 7p'.split(' ');
const ROOM: Record<string, number> = { s: 2, p: 6, d: 10, f: 14 };
const ODD: Record<string, string> = { Cr: '3d5 4s1', Cu: '3d10 4s1', Nb: '4d4 5s1', Mo: '4d5 5s1', Ru: '4d7 5s1', Rh: '4d8 5s1', Pd: '4d10 5s0', Ag: '4d10 5s1', La: '4f0 5d1', Ce: '4f1 5d1', Gd: '4f7 5d1', Pt: '5d9 6s1', Au: '5d10 6s1', Ac: '5f0 6d1', Th: '5f0 6d2', Pa: '5f2 6d1', U: '5f3 6d1', Np: '5f4 6d1', Cm: '5f7 6d1', Lr: '6d0 7p1' };
const fill = (z: number) => {
  const m = new Map<string, number>();
  for (const o of ORDER) {
    const k = Math.min(z, ROOM[o[1]]);
    if (k > 0) m.set(o, k);
    z -= k;
  }
  const odd = ODD[ELEMENTS.find((e) => e[0] === [...m.values()].reduce((a, b) => a + b, 0))?.[1] ?? ''];
  odd?.split(' ').forEach((x) => (Number(x.slice(2)) ? m.set(x.slice(0, 2), Number(x.slice(2))) : m.delete(x.slice(0, 2))));
  return m;
};
const shells = (m: Map<string, number>) => [...m].sort(([a], [b]) => a.localeCompare(b, 'en') && (Number(a[0]) - Number(b[0]) || 'spdf'.indexOf(a[1]) - 'spdf'.indexOf(b[1])));

/* ---- Biology -------------------------------------------------------------------- */

const RESIDUES: Record<string, [name: string, mass: number, hydropathy: number]> = { A: ['Alanine', 71.0788, 1.8], R: ['Arginine', 156.1875, -4.5], N: ['Asparagine', 114.1038, -3.5], D: ['Aspartic acid', 115.0886, -3.5], C: ['Cysteine', 103.1388, 2.5], E: ['Glutamic acid', 129.1155, -3.5], Q: ['Glutamine', 128.1307, -3.5], G: ['Glycine', 57.0519, -0.4], H: ['Histidine', 137.1411, -3.2], I: ['Isoleucine', 113.1594, 4.5], L: ['Leucine', 113.1594, 3.8], K: ['Lysine', 128.1741, -3.9], M: ['Methionine', 131.1926, 1.9], F: ['Phenylalanine', 147.1766, 2.8], P: ['Proline', 97.1167, -1.6], S: ['Serine', 87.0782, -0.8], T: ['Threonine', 101.1051, -0.7], W: ['Tryptophan', 186.2132, -0.9], Y: ['Tyrosine', 163.176, -1.3], V: ['Valine', 99.1326, 4.2] };
const NN: Record<string, [number, number]> = { AA: [-7.9, -22.2], AT: [-7.2, -20.4], TA: [-7.2, -21.3], CA: [-8.5, -22.7], GT: [-8.4, -22.4], CT: [-7.8, -21], GA: [-8.2, -22.2], CG: [-10.6, -27.2], GC: [-9.8, -24.4], GG: [-8, -19.9] };
const wc = (s: string) => [...s].reverse().map((c) => ({ A: 'T', T: 'A', C: 'G', G: 'C' })[c]!).join('');


const specs: Specs = {
  'chemical-equation-balancer': {
    fields: [text('e', 'Equation', 'KMnO4 + HCl -> KCl + MnCl2 + H2O + Cl2', { hint: 'Charges as Fe^3+ or MnO4^-, electrons as e-.' })],
    run: ({ s }) => {
      const e = balance(s.e);
      const all = [...e.left, ...e.right];
      const keys = [...new Set(all.flatMap((x) => [...x.atoms.keys()]))];
      const count = (key: string) => e.left.reduce((a, x, i) => a + (x.atoms.get(key) ?? 0) * e.k[i], 0);
      const q = e.left.reduce((a, x, i) => a + x.charge * e.k[i], 0);
      return { rows: [['Balanced', written(e)], ['Coefficients', e.k.join(', ')]], table: { caption: 'Atoms on each side', head: ['Element', 'Left', 'Right'], rows: [...keys.map((x) => [x, count(x), count(x)]), ...(all.some((x) => x.charge) ? [['Charge', q, q]] : [])] } };
    },
    about: {
      seo: 'Chemical Equation Balancer with Charges',
      intro: 'A chemical equation balancer that finds the smallest whole coefficients for any reaction, including ions, electrons and redox half reactions.',
      notes: ['It solves the system of equations for all elements and the charge exactly, without trial and error.', 'Numbers you type in front of a formula are ignored and worked out again.', 'A balanced equation only shows that atoms add up, not that the reaction really happens.'],
      example: 'KMnO4 + HCl -> KCl + MnCl2 + H2O + Cl2\n2 KMnO₄ + 16 HCl → 2 KCl + 2 MnCl₂ + 8 H₂O + 5 Cl₂',
      faq: [['How do I enter ions?', 'With a caret: `Fe^2+ + MnO4^- + H^+ -> Fe^3+ + Mn^2+ + H2O`.'], ['Do capital letters matter?', 'Yes. Co is cobalt and CO is carbon monoxide.'], ['Why does it say there are several ways?', 'Two independent reactions are mixed, so their ratio is not fixed. Enter them one at a time.']],
    },
  },
  'stoichiometry-calculator': {
    fields: [text('e', 'Equation', 'N2 + H2 -> NH3'), area('a', 'Amounts you have, one per line', 'N2 = 28 g\nH2 = 5 g', { rows: 4, hint: 'In g, kg, mg, mol or mmol.' })],
    run: ({ s }) => {
      const e = balance(s.e);
      const all = [...e.left, ...e.right];
      const molar = all.map((x) => (x.atoms.size ? mass(x.atoms) : 0.000548579909));
      const have = new Map<number, number>();
      for (const line of linesOf(s.a).filter((x) => x.trim())) {
        const m = /^(.+?)\s*[=:]\s*([\d.,]+)\s*(kg|mg|g|mmol|mol)\s*$/.exec(line.trim());
        if (!m) throw new Error(`Write “${line.trim().slice(0, 30)}” like this: N2 = 28 g.`);
        const sp = parseSpecies(m[1]);
        const i = all.findIndex((x) => x.text === sp.text);
        if (i < 0) throw new Error(`${sp.text} is not in the equation.`);
        const v = Number(m[2].replace(/,/g, ''));
        if (!(v > 0)) throw new Error('Amounts must be above zero.');
        have.set(i, m[3].endsWith('mol') ? v * (m[3] === 'mmol' ? 1e-3 : 1) : (v * ({ kg: 1e3, g: 1, mg: 1e-3 }[m[3]] ?? 1)) / molar[i]);
      }
      const reactants = [...have.keys()].filter((i) => i < e.left.length);
      // Given only a product, work back to what it needs.
      const use = reactants.length ? reactants : [...have.keys()];
      if (!use.length) throw new Error('Enter at least one amount.');
      const x = Math.min(...use.map((i) => have.get(i)! / e.k[i]));
      const lim = use.find((i) => have.get(i)! / e.k[i] === x)!;
      return { rows: [['Balanced', written(e)], [reactants.length > 1 ? 'Limiting reactant' : 'Worked out from', all[lim].text]], table: { caption: 'Amounts', head: ['Substance', 'Role', 'Moles', 'Grams', 'Left over (g)'], rows: all.map((sp, i) => [sp.text, i < e.left.length ? 'Used up' : 'Formed', sig(x * e.k[i]), sig(x * e.k[i] * molar[i]), i < e.left.length && have.has(i) && reactants.length ? sig(Math.max(0, have.get(i)! - x * e.k[i]) * molar[i], 4) : '–']) } };
    },
    about: {
      seo: 'Stoichiometry Calculator: Limiting Reactant',
      intro: 'A stoichiometry calculator that balances the equation, finds the limiting reactant and lists what is used, formed and left over in moles and grams.',
      notes: ['Amounts are turned into moles and divided by the coefficients. The smallest result decides how far the reaction goes.', 'Enter only a product to see how much of each reactant it needs.', 'Results assume that the reaction runs to the end. Multiply by the yield for real ones.'],
      example: '28 g N₂ and 5 g H₂\nH₂ limits, 28.16 g NH₃',
      faq: [['What is the limiting reactant?', 'The one that runs out first and stops the reaction.'], ['How do I get the percent yield?', 'Divide what you really got by the grams shown here and multiply by 100.'], ['Can I enter solutions?', 'Work out the moles first: volume in litres times molarity.']],
    },
  },
  'empirical-formula-calculator': {
    fields: [area('a', 'Elements with percent or grams', 'C 40.0\nH 6.71\nO 53.29', { rows: 5 }), pos('m', 'Molar mass (g/mol)', 180.16, { optional: true, hint: 'For the molecular formula.' })],
    run: ({ n, s }) => {
      const parts = linesOf(s.a).filter((x) => x.trim()).map((l) => {
        const m = /^([A-Z][a-z]?)\s*[:=]?\s*(\d*[.,]?\d+)\s*(%|g)?$/.exec(l.trim());
        const el = m && ELEMENTS.find((e) => e[1] === m[1]);
        if (!m || !el) throw new Error(`Write “${l.trim().slice(0, 20)}” as a symbol and a number, such as C 40.0.`);
        const v = Number(m[2].replace(',', '.'));
        if (!(v > 0)) throw new Error('Every share must be above zero.');
        return { s: m[1], mol: v / el[3], w: el[3], v };
      });
      if (parts.length < 2) throw new Error('Enter at least two elements.');
      if (parts.length > 20 || new Set(parts.map((p) => p.s)).size < parts.length) throw new Error('Enter each element once, 20 at most.');
      const min = Math.min(...parts.map((p) => p.mol));
      const r = parts.map((p) => p.mol / min);
      const err = (k: number) => Math.max(...r.map((x) => Math.abs(x * k - Math.round(x * k)) / k));
      const ks = Array.from({ length: 12 }, (_, i) => i + 1);
      const k = ks.find((x) => err(x) < 0.03) ?? ks.reduce((a, b) => (err(b) < err(a) ? b : a));
      const c = r.map((x) => Math.round(x * k));
      const write = (f: number) => sub(parts.map((p, i) => p.s + (c[i] * f === 1 ? '' : c[i] * f)).join(''));
      const w = parts.reduce((a, p, i) => a + p.w * c[i], 0);
      const rows: [string, Cell][] = [['Empirical formula', write(1)], ['Its molar mass', unit(w, 'g/mol', 3)]];
      let note = err(k) >= 0.03 ? 'The ratios are not close to whole numbers, so check the measurements.' : undefined;
      if (!nan(n.m)) {
        const f = Math.round(n.m / w);
        if (f < 1 || Math.abs(n.m / w - f) > 0.1 * f) note = 'The molar mass is not a multiple of the empirical formula, so no molecular formula fits.';
        else rows.push(['Molecular formula', write(f)], ['Multiple', f]);
      }
      return { rows, note, table: { caption: 'Steps', head: ['Element', 'Amount', 'Moles', 'Divided by the smallest', 'Whole number'], rows: parts.map((p, i) => [p.s, String(p.v), sig(p.mol, 4), fix(r[i], 3), c[i]]) } };
    },
    about: {
      seo: 'Empirical Formula Calculator with Steps',
      intro: 'An empirical formula calculator that turns percent composition or grams into the simplest formula, and into the molecular formula with a molar mass.',
      notes: ['Each share is divided by the atomic weight, then by the smallest result, and scaled to whole numbers.', 'Small measuring errors are allowed for, up to 0.03 in the ratios.', 'Percentages do not need to add up to exactly 100.'],
      example: 'C 40.0, H 6.71, O 53.29, 180.16 g/mol\nCH₂O, molecular C₆H₁₂O₆',
      faq: [['What is the difference between the two formulas?', 'The empirical one gives the simplest ratio, the molecular one the real number of atoms.'], ['What if oxygen is missing from my data?', 'In combustion analysis it is what remains up to 100%. Add it as its own line.'], ['Why is a ratio of 1.5 multiplied by 2?', 'Atoms come whole, so 1 : 1.5 becomes 2 : 3.']],
    },
  },
  'electron-configuration-calculator': {
    lead: 'Short form',
    fields: [text('e', 'Element', 'Fe', { hint: 'Symbol, name or atomic number.' }), num('q', 'Charge', 0, { min: -4, max: 8, int: true, hint: '3 for Fe³⁺, -1 for Cl⁻.' })],
    run: ({ n, s }) => {
      const t = s.e.trim().toLowerCase();
      const el = ELEMENTS.find((e) => String(e[0]) === t || e[1].toLowerCase() === t || e[2].toLowerCase() === t || (t === 'aluminum' && e[1] === 'Al') || (t === 'cesium' && e[1] === 'Cs') || (t === 'sulphur' && e[1] === 'S'));
      if (!el) throw new Error('There is no such element. Enter a symbol such as Fe, a name or a number from 1 to 118.');
      const left = el[0] - n.q;
      if (left < 0) throw new Error(`${el[2]} has only ${el[0]} electrons.`);
      if (left > 118) throw new Error('That is more electrons than the known shells hold here.');
      let m = n.q < 0 ? fill(left) : fill(el[0]);
      // Cations lose the outermost shell first, not the last one filled.
      for (let k = n.q; k > 0; k--) {
        const [o, c] = [...m].sort(([a], [b]) => Number(b[0]) - Number(a[0]) || 'spdf'.indexOf(b[1]) - 'spdf'.indexOf(a[1]))[0];
        if (c === 1) m.delete(o);
        else m.set(o, c - 1);
      }
      m = new Map(shells(m));
      const show = (x: [string, number][]) => x.map(([o, c]) => o + [...String(c)].map((d) => '⁰¹²³⁴⁵⁶⁷⁸⁹'[Number(d)]).join('')).join(' ') || 'No electrons';
      const list = [...m];
      const noble = [86, 54, 36, 18, 10, 2].find((z) => z < left && [...fill(z)].every(([o, c]) => m.get(o) === c));
      const core = noble ? fill(noble) : new Map<string, number>();
      const per = [1, 2, 3, 4, 5, 6, 7].map((k) => list.filter(([o]) => Number(o[0]) === k).reduce((a, [, c]) => a + c, 0));
      while (per.length > 1 && !per[per.length - 1]) per.pop();
      const single = list.reduce((a, [o, c]) => a + (c <= ROOM[o[1]] / 2 ? c : ROOM[o[1]] - c), 0);
      return { rows: [['Element', `${el[2]} (${el[1]}, ${el[0]})`], ['Electrons', left], ['Short form', noble ? `[${ELEMENTS[noble - 1][1]}] ${show(list.filter(([o]) => !core.has(o)))}` : show(list)], ['Full form', show(list)], ['Per shell', per.join(', ')], ['Unpaired electrons', single], ['Magnetism', single ? 'Paramagnetic' : 'Diamagnetic']], note: n.q === 0 && ODD[el[1]] ? `${el[2]} is an exception to the filling rule. The measured configuration is shown.` : undefined };
    },
    about: {
      seo: 'Electron Configuration Calculator with Ions',
      intro: 'An electron configuration calculator for all 118 elements and their ions, with short form, electrons per shell and unpaired electrons.',
      notes: ['Shells fill in the order 1s, 2s, 2p, 3s, 3p, 4s, 3d and so on. Known exceptions such as chromium and copper are included.', 'Positive ions lose the outermost electrons first, so iron gives up 4s before 3d.', 'For the heaviest elements the configuration is predicted, not measured.'],
      example: 'Fe with charge 3\n[Ar] 3d⁵',
      faq: [['Why is chromium 3d⁵ 4s¹?', 'A half-filled 3d shell with five parallel spins is slightly lower in energy.'], ['What do unpaired electrons mean?', 'They make a substance paramagnetic, which means that magnets attract it weakly.'], ['Why is 4s filled before 3d but listed after it?', 'It is lower in energy when it fills, but further out, and leaves first.']],
    },
  },
  'nernst-equation-calculator': {
    fields: [num('e', 'Standard potential E° (V)', 1.1, { min: -10, max: 10 }), num('z', 'Electrons moved (z)', 2, { min: 1, max: 20, int: true }), pos('q', 'Reaction quotient Q', 0.01, { hint: 'Products over reactants, for example [Zn²⁺] ÷ [Cu²⁺].' }), num('t', 'Temperature (°C)', 25, { gt: -273.15 })],
    run: ({ n }) => {
      const T = n.t + 273.15;
      const E = n.e - ((R * T) / (n.z * F)) * Math.log(n.q);
      const lnK = (n.z * F * n.e) / (R * T);
      const l = lnK / Math.LN10;
      return { rows: [['Potential E', unit(E, 'V', 5)], ['Change from E°', unit((E - n.e) * 1000, 'mV', 2)], ['Free energy ΔG', unit((-n.z * F * E) / 1000, 'kJ/mol', 3)], ['Equilibrium constant K', Math.abs(l) < 4 ? sig(10 ** l) : `10^${fix(l, 2)}`], ['Runs by itself', E > 0 ? 'Yes' : E < 0 ? 'No, the reverse does' : 'At equilibrium'], ['Slope per factor of 10', unit(((R * T * Math.LN10) / (n.z * F)) * 1000, 'mV', 2)]] };
    },
    about: {
      seo: 'Nernst Equation Calculator: Cell Potential',
      intro: 'A Nernst equation calculator that gives the potential of an electrochemical cell for any concentrations and temperature, with ΔG and equilibrium constant.',
      notes: ['E = E° − (RT ÷ zF) × ln Q. At 25 °C and z = 1 each factor of ten changes E by 59.16 mV.', 'Q uses activities. For dilute solutions concentrations in mol/l are close enough, and solids count as 1.', 'For a cell, E° is cathode minus anode.'],
      example: '1.1 V, z = 2, Q = 0.01\n1.15916 V',
      faq: [['How do I use it for a nerve cell?', 'Set E° to 0 and Q to inside over outside. For potassium at 37 °C with 140 and 5 mmol/l the result is about −89 mV.'], ['When is a battery empty?', 'When Q has reached K. Then E is zero.'], ['Why does a pH electrode give 59 mV per pH?', 'Because z is 1 and pH counts factors of ten.']],
    },
  },
  'arrhenius-equation-calculator': {
    fields: [pos('k1', 'Rate constant k₁', 0.001), num('t1', 'at temperature (°C)', 25, { gt: -273.15 }), num('k2', 'Rate constant k₂', 0.002, optional), num('t2', 'at temperature (°C)', 35, { gt: -273.15 }), num('ea', 'Activation energy (kJ/mol)', '', { optional: true, min: -1000, max: 10000 })],
    run: ({ n }) => {
      known(n, ['k2', 'ea'], 1, 'either k₂ or the activation energy');
      const [a, b] = [n.t1 + 273.15, n.t2 + 273.15];
      if (a === b) throw new Error('The two temperatures must differ.');
      const Ea = nan(n.ea) ? (R * Math.log(n.k2 / n.k1)) / (1 / a - 1 / b) : n.ea * 1000;
      const k = (T: number) => n.k1 * Math.exp((-Ea / R) * (1 / T - 1 / a));
      const lnA = Math.log(n.k1) + Ea / (R * a);
      return { rows: [['Activation energy', unit(Ea / 1000, 'kJ/mol', 3)], ['k₂', sig(k(b))], ['Ratio k₂ ÷ k₁', sig(k(b) / n.k1)], ['Factor for 10 °C more (Q10)', sig(k(a + 10) / n.k1, 4)], ['Frequency factor A', `10^${fix(lnA / Math.LN10, 3)}`], ['Half-life at the first temperature', sig(Math.LN2 / n.k1)], ['Half-life at the second', sig(Math.LN2 / k(b))]] };
    },
    about: {
      seo: 'Arrhenius Equation Calculator: Activation Energy',
      intro: 'An Arrhenius equation calculator that finds the activation energy from two rate constants, or predicts the speed of a reaction at another temperature.',
      notes: ['k = A × e^(−Ea ÷ RT), with R = 8.314 J/(mol·K).', 'Rate constants can be in any unit, as long as both use the same one.', 'The half-lives hold for first-order reactions, in the time unit of k.'],
      example: 'k doubles from 25 to 35 °C\nEa = 52.95 kJ/mol',
      faq: [['Does a reaction double its speed every 10 °C?', 'That is a rule of thumb for an activation energy of about 50 kJ/mol. Others differ widely.'], ['Can I estimate shelf life?', 'Yes, if ageing follows this law: enter k = 1 at the test temperature and read the ratio.'], ['What does a catalyst change?', 'It opens a path with a lower activation energy, so k grows at the same temperature.']],
    },
  },
  'buffer-ph-calculator': {
    fields: [select('b', 'Buffer', [['4.756', 'Acetate (4.76)'], ['7.198', 'Phosphate (7.20)'], ['8.07', 'Tris (8.07)'], ['7.48', 'HEPES (7.48)'], ['6.15', 'MES (6.15)'], ['9.24', 'Borate (9.24)'], ['9.25', 'Ammonium (9.25)'], ['6.35', 'Bicarbonate (6.35)'], ['3.13', 'Citrate, first step (3.13)'], ['own', 'Another acid']]), num('pk', 'pKa', 5, { min: -5, max: 20, when: (r) => r.b === 'own' }), num('p', 'pH you want', '', { optional: true, min: 0, max: 14, hint: 'Or leave blank and enter both parts below.' }), pos('c', 'Total concentration (mol/l)', 0.1, { when: (r) => Boolean(r.p?.trim()) }), pos('v', 'Volume (l)', 1, { when: (r) => Boolean(r.p?.trim()) }), pos('ha', 'Acid (mol/l or mol)', 0.05, { when: (r) => !r.p?.trim() }), pos('a', 'Base (mol/l or mol)', 0.05, { when: (r) => !r.p?.trim() })],
    run: ({ n, s }) => {
      const pk = s.b === 'own' ? n.pk : Number(s.b);
      const target = !nan(n.p);
      const ratio = target ? 10 ** (n.p - pk) : n.a / n.ha;
      const pH = target ? n.p : pk + Math.log10(ratio);
      const share = ratio / (1 + ratio);
      const total = target ? n.c : n.a + n.ha;
      const rows: [string, Cell][] = [['pH', fix(pH, 3)], ['Base ÷ acid', sig(ratio)], ['Share as base', percent(share * 100, 2)], ['Share as acid', percent((1 - share) * 100, 2)]];
      if (target) rows.push(['Base needed', si(share * n.c * n.v, 'mol')], ['Acid needed', si((1 - share) * n.c * n.v, 'mol')]);
      rows.push(['Buffer capacity β', sig(Math.LN10 * total * share * (1 - share), 4)]);
      return { rows, note: Math.abs(pH - pk) > 1 ? 'The pH is more than 1 away from the pKa, so this buffer is weak here. Choose one with a closer pKa.' : undefined };
    },
    about: {
      seo: 'Buffer pH Calculator (Henderson–Hasselbalch)',
      intro: 'A buffer pH calculator with the Henderson–Hasselbalch equation: find the pH of a mixture, or the acid and base you need for the pH you want.',
      notes: ['pH = pKa + log₁₀(base ÷ acid).', 'Values of pKa are for 25 °C and dilute solutions. Tris drops by about 0.03 for each degree warmer.', 'Always check with a pH meter. Salt and temperature shift the result by some hundredths up to tenths.'],
      example: 'Phosphate, pH 7.4, 0.1 mol/l, 1 l\n61.42 mmol base, 38.58 mmol acid',
      faq: [['Which buffer should I choose?', 'One with a pKa within 1 of the pH you want, ideally much closer.'], ['Does diluting change the pH?', 'Hardly, because the ratio stays the same. The capacity falls, though.'], ['Can I add strong acid instead of the weak one?', 'Yes. Start with all of it as base and add as many moles of HCl as the acid shown.']],
    },
  },
  'titration-curve-calculator': {
    fields: [select('k', 'In the flask', [['a', 'Acid, titrated with strong base'], ['b', 'Base, titrated with strong acid']]), select('w', 'Strength', [['w', 'Weak'], ['s', 'Strong']]), num('pk', 'pKa (for a base: of its conjugate acid)', 4.756, { min: -2, max: 16, when: (r) => r.w === 'w' }), pos('c', 'Concentration (mol/l)', 0.1, { max: 20 }), pos('v', 'Volume (ml)', 25), pos('ct', 'Concentration of the titrant (mol/l)', 0.1, { max: 20 }), num('x', 'Titrant added (ml)', 12.5, { min: 0 })],
    run: ({ n, s }) => {
      const base = s.k === 'b';
      const pk = s.w === 's' ? -10 : base ? 14 - n.pk : n.pk;
      // Solve the charge balance for an acid; a base is the mirror image at 14 − pH.
      const ph = (vt: number) => {
        const V = n.v + vt;
        const [ca, cb] = [(n.c * n.v) / V, (n.ct * vt) / V];
        let [lo, hi] = [-2, 16];
        for (let i = 0; i < 80; i++) {
          const m = (lo + hi) / 2;
          const h = 10 ** -m;
          if (h + cb - 1e-14 / h - (ca * 10 ** -pk) / (10 ** -pk + h) > 0) lo = m;
          else hi = m;
        }
        return base ? 14 - lo : lo;
      };
      const eq = ok((n.c * n.v) / n.ct);
      const N = 400;
      const end = Math.max(eq * 2, n.x);
      const xs = Array.from({ length: N + 1 }, (_, i) => (end * i) / N);
      const pe = ph(eq);
      const dyes: [string, number, number][] = [['Methyl orange', 3.1, 4.4], ['Bromocresol green', 3.8, 5.4], ['Methyl red', 4.4, 6.2], ['Bromothymol blue', 6, 7.6], ['Phenol red', 6.8, 8.4], ['Phenolphthalein', 8.3, 10], ['Thymolphthalein', 9.3, 10.5]];
      const dye = dyes.reduce((a, b) => (Math.abs((b[1] + b[2]) / 2 - pe) < Math.abs((a[1] + a[2]) / 2 - pe) ? b : a));
      const show = (v: number) => fix(v, 2);
      return { rows: [['pH at the start', show(ph(0))], [`pH after ${n.x} ml`, show(ph(n.x))], ['Equivalence point', unit(eq, 'ml', 3)], ['pH there', show(pe)], ...((s.w === 'w' ? [['pH half way', show(ph(eq / 2))]] : []) as [string, Cell][]), ['Fitting indicator', `${dye[0]} (${dye[1]} to ${dye[2]})`]], svg: plot(xs, [xs.map(ph)], 0, 14, ['pH against ml']) };
    },
    about: {
      seo: 'Titration Curve Calculator: Acid and Base',
      intro: 'A titration curve calculator for strong and weak acids and bases that draws the pH curve and finds the equivalence point and a fitting indicator.',
      notes: ['The pH comes from the full charge balance, so it is right at the start, half way and beyond the equivalence point.', 'Half way to the equivalence point, the pH of a weak acid equals its pKa.', 'It covers acids with one step. Activity effects are left out.'],
      example: '25 ml acetic acid 0.1 mol/l with NaOH 0.1 mol/l\nEquivalence at 25 ml, pH 8.73',
      faq: [['Why is the equivalence point not at pH 7?', 'With a weak acid its base is left over, which makes the solution slightly alkaline.'], ['How do I choose an indicator?', 'Its change of colour should lie in the steep part of the curve.'], ['How do I find an unknown concentration?', 'Titrate to the change of colour, then divide titrant volume times its concentration by the volume in the flask.']],
    },
  },
  'gibbs-free-energy-calculator': {
    fields: [num('h', 'Enthalpy ΔH (kJ/mol)', -92.22), num('s', 'Entropy ΔS (J/(mol·K))', -198.75), num('t', 'Temperature (°C)', 25, { gt: -273.15 })],
    run: ({ n }) => {
      const T = n.t + 273.15;
      const G = n.h - (T * n.s) / 1000;
      const l = (-G * 1000) / (R * T) / Math.LN10;
      const flip = n.s ? (n.h * 1000) / n.s : NaN;
      return { rows: [['Free energy ΔG', unit(ok(G), 'kJ/mol', 3)], ['Runs by itself', G < 0 ? 'Yes' : G > 0 ? 'No' : 'At equilibrium'], ['Equilibrium constant K', Math.abs(l) < 4 ? sig(10 ** l) : `10^${fix(l, 2)}`], ['Changes direction at', flip > 0 ? unit(flip - 273.15, '°C', 1) : 'No temperature'], ['Favoured', n.h < 0 && n.s >= 0 ? 'At every temperature' : n.h < 0 ? 'Below that temperature' : n.s > 0 ? 'Above that temperature' : 'At no temperature']] };
    },
    about: {
      seo: 'Gibbs Free Energy Calculator: ΔG = ΔH − TΔS',
      intro: 'A Gibbs free energy calculator that tells from enthalpy and entropy whether a reaction runs by itself, and at which temperature that changes.',
      notes: ['ΔG = ΔH − T × ΔS. Mind the units: enthalpy in kilojoules, entropy in joules.', 'K = e^(−ΔG ÷ RT).', 'ΔH and ΔS are taken as constant, which is good enough over some hundred degrees.'],
      example: 'Ammonia synthesis at 25 °C\n-32.963 kJ/mol, runs below 190.9 °C',
      faq: [['Does a negative ΔG mean a fast reaction?', 'No. Diamond should turn into graphite, but takes far too long. Speed depends on the activation energy.'], ['Can a reaction with positive ΔG run?', 'Yes, when it is coupled to another one, as cells do with ATP, or when products are removed.'], ['Where do I find the values?', 'In tables of standard formation enthalpies and entropies: products minus reactants.']],
    },
  },
  'average-atomic-mass-calculator': {
    fields: [area('a', 'Isotopes: mass and share in %', '34.96885 75.76\n36.96590 24.24', { rows: 5 })],
    run: ({ s }) => {
      const p = linesOf(s.a).filter((x) => x.trim()).map((l) => {
        const m = l.trim().split(/[\s;,|]+/).map((x) => Number(x.replace('%', '')));
        if (m.length !== 2 || !(m[0] > 0) || !(m[1] >= 0) || m[0] > 400) throw new Error(`Write “${l.trim().slice(0, 30)}” as mass and percent, such as 34.96885 75.76.`);
        return m;
      });
      const total = p.reduce((a, [, x]) => a + x, 0);
      if (!(total > 0)) throw new Error('The shares add up to zero.');
      const avg = p.reduce((a, [m, x]) => a + m * x, 0) / total;
      const el = ELEMENTS.reduce((a, b) => (Math.abs(b[3] - avg) < Math.abs(a[3] - avg) ? b : a));
      return { rows: [['Average atomic mass', unit(avg, 'u', 5)], ['Closest element', `${el[2]} (${el[3]})`], ['Shares add up to', percent(total, 3)]], note: Math.abs(total - 100) > 0.05 ? 'The shares do not add up to 100%, so they were scaled.' : undefined, table: { caption: 'Contributions', head: ['Mass (u)', 'Share (%)', 'Contribution (u)'], rows: p.map(([m, x]) => [String(m), fix((x / total) * 100, 4), fix((m * x) / total, 5)]) } };
    },
    about: {
      seo: 'Average Atomic Mass Calculator from Isotopes',
      intro: 'An average atomic mass calculator that weighs the masses of isotopes by how common they are, shows each contribution and names the closest element.',
      notes: ['The average is the sum of mass × share for all isotopes.', 'Shares that do not add up to 100% are scaled, and you are told so.', 'Use exact isotope masses. Mass numbers such as 35 give a rougher result.'],
      example: '34.96885 at 75.76%, 36.96590 at 24.24%\n35.45293 u, chlorine',
      faq: [['Why is no atom as heavy as the average?', 'It is a mean of several isotopes, like 1.8 children in a family.'], ['Can I work out the shares from the average?', 'With two isotopes yes: share of the lighter = (heavier − average) ÷ (heavier − lighter).'], ['Why do some elements have a range of weights?', 'The mix of isotopes of hydrogen, lithium and some others differs from place to place.']],
    },
  },
  'boiling-point-altitude-calculator': {
    fields: [num('h', 'Altitude', 1600), select('u', 'Unit', [['1', 'metres'], ['0.3048', 'feet']]), pos('m', 'Cooking time at sea level (minutes)', 10)],
    run: ({ n, s }) => {
      const h = n.h * Number(s.u);
      if (h < -500 || h > 11000) throw new Error('Enter an altitude from -500 to 11,000 metres (36,000 feet).');
      const p = 1013.25 * (1 - 0.0065 * (h / 288.15)) ** 5.255877;
      const boil = 1730.63 / (8.07131 - Math.log10(p * 0.750061683)) - 233.426;
      // Cooking slows down by a factor of two for about 10 °C (Q10 = 2).
      const f = 2 ** ((100 - boil) / 10);
      return { rows: [['Water boils at', unit(boil, '°C', 1)], ['In Fahrenheit', unit(boil * 1.8 + 32, '°F', 1)], ['Air pressure', unit(p, 'hPa', 1)], ['Compared with sea level', percent((p / 1013.25) * 100, 1)], ['Cooking time, about', unit(n.m * f, 'minutes', 1)], ['Oxygen, as if the air held', percent((20.95 * p) / 1013.25, 1)]] };
    },
    about: {
      seo: 'Boiling Point of Water at Altitude Calculator',
      intro: 'A boiling point calculator that shows at which temperature water boils at your altitude, the air pressure there and how much longer food takes.',
      notes: ['Air pressure follows the standard atmosphere, and the boiling point the Antoine equation.', 'Water boils about 1 °C lower for every 300 metres.', 'Cooking times are a rough guide, with a factor of two for each 10 °C. Weather shifts the boiling point by up to 1 °C.'],
      example: '1,600 m (Denver)\n94.7 °C',
      faq: [['Why does pasta take longer in the mountains?', 'Boiling water is cooler there, however high you turn the flame.'], ['Does a pressure cooker help?', 'Yes. It holds the pressure up, so water boils at about 120 °C at sea level.'], ['Does salt raise the boiling point?', 'Only by about 0.2 °C with the amount used for cooking.']],
    },
  },
  'beer-lambert-calculator': {
    fields: [num('a', 'Absorbance', 0.5, optional), num('e', 'Molar absorptivity ε (l/(mol·cm))', 6220, optional), num('c', 'Concentration (mol/l)', '', optional), num('l', 'Path length (cm)', 1, optional)],
    run: ({ n }) => {
      known(n, ['a', 'e', 'c', 'l'], 3, 'three of the four values');
      let { a, e, c, l } = n;
      if (nan(a)) a = e * c * l;
      else if (nan(e)) e = a / (c * l);
      else if (nan(c)) c = a / (e * l);
      else l = a / (e * c);
      return { rows: [['Absorbance', sig(a)], ['Molar absorptivity', sig(e)], ['Concentration', si(c, 'mol/l')], ['Path length', unit(l, 'cm', 4)], ['Light that passes', percent(100 * 10 ** -a, 3)], ['Light absorbed', percent(100 - 100 * 10 ** -a, 3)]], note: a > 2 ? 'Above an absorbance of about 2, most instruments are no longer accurate. Dilute the sample.' : undefined };
    },
    about: {
      seo: 'Beer–Lambert Law Calculator: Absorbance',
      intro: 'A Beer–Lambert law calculator that solves A = εcl for absorbance, concentration, absorptivity or path length, and gives the transmission.',
      notes: ['Fill in three values and leave the fourth blank.', 'The law holds for clear, dilute solutions, best with absorbances from 0.1 to 1.', 'Subtract the absorbance of a blank sample first.'],
      example: 'A 0.5, ε 6,220 (NADH at 340 nm), 1 cm\n80.386 µmol/l',
      faq: [['What does an absorbance of 1 mean?', 'That 10% of the light passes. At 2 it is 1%.'], ['How do I measure DNA?', 'At 260 nm, an absorbance of 1 in 1 cm means about 50 µg/ml of double-stranded DNA.'], ['Why is my calibration line bent?', 'The sample is too concentrated or cloudy, or stray light reaches the detector.']],
    },
  },
  'michaelis-menten-calculator': {
    fields: [pos('v', 'Vmax', 100), pos('k', 'Km', 5), pos('s', 'Substrate concentration', 10), num('i', 'Inhibitor concentration', 0, { min: 0 }), pos('ki', 'Ki', 2, { when: (r) => Number(r.i) > 0 }), select('t', 'Inhibition', [['c', 'Competitive'], ['n', 'Non-competitive'], ['u', 'Uncompetitive']], undefined, { when: (r) => Number(r.i) > 0 })],
    run: ({ n, s }) => {
      const a = n.i > 0 ? 1 + n.i / n.ki : 1;
      const [V, K] = a === 1 ? [n.v, n.k] : s.t === 'c' ? [n.v, n.k * a] : s.t === 'n' ? [n.v / a, n.k] : [n.v / a, n.k / a];
      const rate = (x: number, v = V, k = K) => (v * x) / (k + x);
      const xs = Array.from({ length: 201 }, (_, i) => (Math.max(n.s, 5 * n.k) * 1.2 * i) / 200);
      ok(rate(n.s) + xs[200] + K);
      const curves = [xs.map((x) => rate(x))];
      if (a > 1) curves.push(xs.map((x) => rate(x, n.v, n.k)));
      return { rows: [['Rate', sig(rate(n.s))], ['Share of Vmax', percent((rate(n.s) / n.v) * 100, 2)], ...((a > 1 ? [['Without inhibitor', sig(rate(n.s, n.v, n.k))], ['Seen Vmax', sig(V)], ['Seen Km', sig(K)]] : []) as [string, Cell][]), ['Substrate for half of Vmax', sig(K)], ['Substrate for 90%', sig(9 * K)], ['Lineweaver–Burk slope', sig(K / V)]], svg: plot(xs, curves, 0, n.v * 1.05, a > 1 ? ['With inhibitor', 'Without'] : ['Rate against substrate']) };
    },
    about: {
      seo: 'Michaelis–Menten Calculator with Inhibition',
      intro: 'A Michaelis–Menten calculator that gives the rate of an enzyme for any substrate concentration, with three kinds of inhibition and a plot of the curve.',
      notes: ['v = Vmax × [S] ÷ (Km + [S]). Km is the substrate at which the rate is half of Vmax.', 'Use the same unit for substrate and Km, and for inhibitor and Ki.', 'A competitive inhibitor raises Km, a non-competitive one lowers Vmax, an uncompetitive one lowers both.'],
      example: 'Vmax 100, Km 5, substrate 10\n66.667',
      faq: [['What does a low Km mean?', 'That the enzyme binds its substrate tightly and works well at low concentrations.'], ['Can more substrate beat an inhibitor?', 'Only a competitive one, since both want the same place.'], ['How do I find Km from my data?', 'Measure the rate at several concentrations and fit the curve. A Lineweaver–Burk plot gives a first guess.']],
    },
  },
  'freezing-point-depression-calculator': {
    fields: [select('v', 'Solvent', [['1.86|0|0.512|100', 'Water'], ['5.12|5.5|2.53|80.1', 'Benzene'], ['20.2|6.6|2.79|80.7', 'Cyclohexane'], ['3.9|16.6|3.07|117.9', 'Acetic acid'], ['1.99|-114.6|1.22|78.4', 'Ethanol']]), pos('w', 'Solvent (g)', 1000), pos('m', 'Dissolved substance (g)', 58.44), pos('mm', 'Its molar mass (g/mol)', 58.44), num('i', 'Particles per unit (van ’t Hoff factor)', 2, { min: 1, max: 10, hint: '1 sugar, 2 NaCl, 3 CaCl₂' })],
    run: ({ n, s }) => {
      const [kf, tf, kb, tb] = s.v.split('|').map(Number);
      const b = n.m / n.mm / (n.w / 1000);
      const [df, db] = [n.i * kf * b, n.i * kb * b];
      ok(df + db);
      return { rows: [['Freezing point', unit(tf - df, '°C', 3)], ['Lowered by', unit(df, '°C', 3)], ['Boiling point', unit(tb + db, '°C', 3)], ['Raised by', unit(db, '°C', 3)], ['Molality', unit(b, 'mol/kg', 4)], ...((s.v.startsWith('1.86') ? [['Osmotic pressure at 25 °C, about', unit((n.i * b * 0.997 * R * 298.15) / 100, 'bar', 2)]] : []) as [string, Cell][])], note: b * n.i > 2 ? 'The solution is concentrated, so the simple law is only a rough guide.' : undefined };
    },
    about: {
      seo: 'Freezing Point Depression Calculator',
      intro: 'A freezing point depression calculator that shows how salt, sugar or antifreeze lower the freezing point and raise the boiling point of a solvent.',
      notes: ['ΔT = i × K × molality, with K = 1.86 for the freezing point of water and 0.512 for its boiling point.', 'Only the number of dissolved particles matters, not their kind.', 'Salts do not split up completely in stronger solutions, so the real effect is somewhat smaller.'],
      example: '58.44 g salt in 1 kg water\n-3.72 °C',
      faq: [['How cold can salted roads get?', 'Down to about −21 °C in theory, but below −10 °C salt works too slowly.'], ['Can I find a molar mass with it?', 'Yes. Measure ΔT and change the molar mass until the result matches.'], ['Why does sugar work less well than salt?', 'It is heavier for each particle and does not split into ions.']],
    },
  },
  'primer-melting-temperature-calculator': {
    fields: [text('q', 'Primer (5′ to 3′)', 'CGTTCCAAAGATGTGGGCATGAGCTTAC'), pos('c', 'Primer concentration (nM)', 250), pos('na', 'Sodium (mM)', 50, { max: 5000 })],
    run: ({ n, s }) => {
      const q = s.q.toUpperCase().replace(/[\s\d'′-]/g, '').replace(/U/g, 'T');
      if (!/^[ACGT]{8,100}$/.test(q)) throw new Error('Enter 8 to 100 bases, with A, C, G and T only.');
      const N = q.length;
      const gc = [...q].filter((c) => c === 'G' || c === 'C').length;
      let [h, ds] = [0, 0];
      for (let i = 0; i < N - 1; i++) {
        const [a, b] = NN[q.slice(i, i + 2)] ?? NN[wc(q.slice(i, i + 2))];
        h += a;
        ds += b;
      }
      for (const c of [q[0], q[N - 1]]) {
        h += /[GC]/.test(c) ? 0.1 : 2.3;
        ds += /[GC]/.test(c) ? -2.8 : 4.1;
      }
      const self = wc(q) === q;
      if (self) ds -= 1.4;
      ds += 0.368 * (N - 1) * Math.log(n.na / 1000);
      const tm = (1000 * h) / (ds + 1.987 * Math.log((n.c * 1e-9) / (self ? 1 : 4))) - 273.15;
      const g37 = h - (310.15 * ds) / 1000;
      const run = /(.)\1{3,}/.exec(q)?.[0];
      const tips = [N < 18 || N > 30 ? 'the usual length is 18 to 30 bases' : '', gc / N < 0.4 || gc / N > 0.6 ? 'the GC share is best between 40 and 60%' : '', run ? `there is a run of ${run.length} ${run[0]}` : '', !/[GC]/.test(q[N - 1]) ? 'a G or C at the 3′ end holds better' : '', self ? 'it pairs with itself' : ''].filter(Boolean);
      return { rows: [['Melting temperature', unit(tm, '°C', 1)], ['Start annealing at, about', unit(tm - 5, '°C', 1)], ['Wallace rule', unit(2 * (N - gc) + 4 * gc, '°C', 0)], ['GC formula', unit(64.9 + (41 * (gc - 16.4)) / N, '°C', 1)], ['Length', unit(N, 'bases', 0)], ['GC share', percent((gc / N) * 100, 1)], ['ΔG at 37 °C', unit(g37, 'kcal/mol', 2)], ['Reverse complement', wc(q)]], note: tips.length ? `Worth checking: ${tips.join('; ')}.` : 'Length, GC share and 3′ end look good.' };
    },
    about: {
      seo: 'Primer Melting Temperature (Tm) Calculator',
      intro: 'A primer melting temperature calculator with the nearest-neighbour method of SantaLucia, salt correction, simpler formulas and checks for PCR primers.',
      notes: ['The nearest-neighbour method adds up the energy of each pair of neighbouring bases. It is the most exact of the three.', 'The Wallace rule, 2 °C for A and T and 4 °C for G and C, only suits primers of up to 14 bases.', 'Magnesium and additives such as DMSO are not included. Polymerase makers often give their own rules.'],
      example: 'CGTTCCAAAGATGTGGGCATGAGCTTAC, 250 nM\n61.9 °C',
      faq: [['Which annealing temperature should I try?', 'About 5 °C below the lower melting temperature of the pair, then optimise with a gradient.'], ['How similar should two primers be?', 'Within 2 to 3 °C.'], ['Why do other calculators differ?', 'They assume other salt and primer concentrations or use older tables.']],
    },
  },
  'protein-molecular-weight-calculator': {
    fields: [area('q', 'Protein sequence', 'MAEGEITTFTALTEKFNLPPGNYKKPKLLYCSNGGHFLRILPDGTVDGTRDRSDQHIQLQLSAESVGEVYIKSTETGQYLAMDTSGLLYGSQTPSEECLFLERLEENHYNTYTSKKHAEKNWFVGLKKNGSCKRGPRTHYGQKAILFLPLPV', { rows: 5, hint: 'One-letter code. FASTA headers are ignored.' })],
    run: ({ s }) => {
      const q = s.q.replace(/^>.*$/gm, '').replace(/[\s\d*]/g, '').toUpperCase();
      if (!q) throw new Error('Enter a sequence such as MKTAYIAK.');
      if (q.length > 100_000) throw new Error('Use at most 100,000 amino acids.');
      const bad = [...q].find((c) => !Object.hasOwn(RESIDUES, c));
      if (bad) throw new Error(`“${bad}” is not one of the 20 amino acids.`);
      const n = Object.fromEntries(Object.keys(RESIDUES).map((a) => [a, 0]));
      for (const c of q) n[c]++;
      const w = Object.entries(n).reduce((a, [k, v]) => a + RESIDUES[k][1] * v, 18.01528);
      const nt = ({ A: 7.59, M: 7, S: 6.93, P: 8.36, T: 6.82, V: 7.44, E: 7.7 } as Record<string, number>)[q[0]] ?? 7.5;
      const ct = ({ D: 4.55, E: 4.75 } as Record<string, number>)[q[q.length - 1]] ?? 3.55;
      const charge = (pH: number) => {
        const plus = (k: number, c: number) => c / (1 + 10 ** (pH - k));
        const minus = (k: number, c: number) => c / (1 + 10 ** (k - pH));
        return plus(nt, 1) + plus(10, n.K) + plus(12, n.R) + plus(5.98, n.H) - minus(ct, 1) - minus(4.05, n.D) - minus(4.45, n.E) - minus(9, n.C) - minus(10, n.Y);
      };
      let [lo, hi] = [0, 14];
      for (let i = 0; i < 60; i++) { const mid = (lo + hi) / 2; if (charge(mid) > 0) lo = mid; else hi = mid; }
      const e = 5500 * n.W + 1490 * n.Y;
      const e2 = e + 125 * Math.floor(n.C / 2);
      return { rows: [['Molecular weight', unit(w, 'g/mol', 2)], ['In kilodaltons', unit(w / 1000, 'kDa', 3)], ['Amino acids', q.length], ['Isoelectric point, about', fix(lo, 2)], ['Charge at pH 7.4', fix(charge(7.4), 1)], ['Absorptivity at 280 nm', e2 === e ? sig(e) : `${sig(e)} reduced, ${sig(e2)} with disulfides`], ['Absorbance of 1 g/l at 280 nm', fix(e2 / w, 3)], ['Hydropathy (GRAVY)', fix(Object.entries(n).reduce((a, [k, v]) => a + RESIDUES[k][2] * v, 0) / q.length, 3)], ['Coding DNA', unit((q.length + 1) * 3, 'bases with stop', 0)]], table: { caption: 'Composition', head: ['Amino acid', 'Code', 'Count', 'Share (%)'], rows: Object.entries(n).filter(([, v]) => v).sort((a, b) => b[1] - a[1]).map(([k, v]) => [RESIDUES[k][0], k, v, fix((v / q.length) * 100, 1)]) } };
    },
    about: {
      seo: 'Protein Molecular Weight and pI Calculator',
      intro: 'A protein molecular weight calculator that also gives isoelectric point, charge, absorptivity at 280 nm, hydropathy and composition from a sequence.',
      notes: ['The weight is the sum of the average residue masses plus one water.', 'The isoelectric point uses the pKa values of Bjellqvist, as ExPASy does. Folding can shift it by a whole unit.', 'Sugars, phosphate, tags that you did not enter and a removed first methionine are not counted.'],
      example: '152 amino acids\n17,103.36 g/mol, pI 7.72',
      faq: [['How do I measure concentration at 280 nm?', 'Divide the absorbance in a 1 cm cell by the value for 1 g/l.'], ['Why does my gel show another weight?', 'Charge, shape and modifications change how fast a protein runs. Ten percent off is normal.'], ['Is there a quick estimate?', 'Yes: about 110 Da for each amino acid.']],
    },
  },
  'hardy-weinberg-calculator': {
    fields: [select('m', 'You know', [['g', 'Counts of the three genotypes'], ['q', 'How common the recessive trait is']]), num('a', 'AA', 298, { min: 0, max: 1e12, int: true, when: (r) => r.m === 'g' }), num('b', 'Aa', 489, { min: 0, max: 1e12, int: true, when: (r) => r.m === 'g' }), num('c', 'aa', 213, { min: 0, max: 1e12, int: true, when: (r) => r.m === 'g' }), pos('n', 'One person in', 2500, { min: 1, when: (r) => r.m === 'q' })],
    run: ({ n, s }) => {
      if (s.m === 'q') {
        const q = Math.sqrt(1 / n.n);
        const p = 1 - q;
        const het = 2 * p * q;
        return { rows: [['Share of the recessive allele q', fix(q, 5)], ['Share of the dominant allele p', fix(p, 5)], ['Carriers (Aa)', percent(het * 100, 3)], ['One carrier in', het ? showNumber(Number((1 / het).toPrecision(3))) : '–'], ['Without the allele (AA)', percent(p * p * 100, 3)], ['Affected (aa)', percent(q * q * 100, 4)], ['Risk for a child of two healthy people', het ? `1 in ${showNumber(Math.round(4 / (het / (1 - q * q)) ** 2))}` : '–']] };
      }
      const N = n.a + n.b + n.c;
      if (N < 1) throw new Error('Enter at least one individual.');
      const p = (2 * n.a + n.b) / (2 * N);
      const q = 1 - p;
      const e = [p * p * N, 2 * p * q * N, q * q * N];
      const table = { caption: 'Seen and expected', head: ['Genotype', 'Seen', 'Expected'], rows: ['AA', 'Aa', 'aa'].map((l, i): Cell[] => [l, [n.a, n.b, n.c][i], fix(e[i], 2)]) };
      if (p === 0 || q === 0) return { rows: [['Share of A (p)', fix(p, 4)], ['Share of a (q)', fix(q, 4)]], table, note: 'Only one allele is present, so there is nothing to test.' };
      const x = [n.a, n.b, n.c].reduce((a, o, i) => a + (o - e[i]) ** 2 / e[i], 0);
      // Chi-square tail with one degree of freedom = erfc(√(x/2)); Numerical Recipes approximation, error below 1.2e-7.
      const z = Math.sqrt(x / 2);
      const t = 1 / (1 + 0.5 * z);
      const pv = t * Math.exp(-z * z - 1.26551223 + t * (1.00002368 + t * (0.37409196 + t * (0.09678418 + t * (-0.18628806 + t * (0.27886807 + t * (-1.13520398 + t * (1.48851587 + t * (-0.82215223 + t * 0.17087277)))))))));
      return { rows: [['Share of A (p)', fix(p, 4)], ['Share of a (q)', fix(q, 4)], ['Chi-square', fix(x, 4)], ['p-value', pv < 0.0001 ? 'Below 0.0001' : fix(pv, 4)], ['In equilibrium', pv < 0.05 ? 'No, the difference is significant' : 'Nothing speaks against it'], ['Inbreeding coefficient F', fix(1 - n.b / e[1], 4)]], table, note: Math.min(...e) < 5 ? 'Some expected counts are below 5, so the test is not reliable.' : undefined };
    },
    about: {
      seo: 'Hardy–Weinberg Calculator with Chi-Square Test',
      intro: 'A Hardy–Weinberg calculator that finds allele shares and carriers in a population and tests with chi-square whether genotypes are in equilibrium.',
      notes: ['p² + 2pq + q² = 1, where p and q are the shares of the two alleles.', 'The rule holds for large populations with random mating and without selection, mutation or migration.', 'The test has one degree of freedom.'],
      example: 'Cystic fibrosis, 1 in 2,500\nOne carrier in 25.5',
      faq: [['Why are carriers so common for rare diseases?', 'The share of carriers grows with q, that of patients with q², which is far smaller.'], ['What can disturb the equilibrium?', 'Inbreeding, selection, small groups, mixing of populations, or errors in the lab.'], ['Can I use it for blood groups?', 'Only for those with two alleles, such as MN. The AB0 system has three.']],
    },
  },
  'bacterial-growth-calculator': {
    fields: [num('a', 'Cells at the start', 1000, optional), num('b', 'Cells at the end', '', optional), num('t', 'Time (hours)', 8, optional), num('d', 'Doubling time (minutes)', 20, optional)],
    run: ({ n }) => {
      known(n, ['a', 'b', 't', 'd'], 3, 'three of the four values');
      let { a, b, t, d } = n;
      if (!nan(a) && !nan(b) && b <= a) throw new Error('The number at the end must be larger than at the start.');
      if (nan(b)) b = a * 2 ** ((t * 60) / d);
      else if (nan(a)) a = b / 2 ** ((t * 60) / d);
      else if (nan(t)) t = (d * Math.log2(b / a)) / 60;
      else d = (t * 60) / Math.log2(b / a);
      return { rows: [['Cells at the end', sig(b)], ['Cells at the start', sig(a)], ['Time', unit(t, 'hours', 3)], ['Doubling time', unit(d, 'minutes', 3)], ['Generations', fix(Math.log2(b / a), 3)], ['Growth rate µ', unit((Math.LN2 * 60) / d, 'per hour', 4)], ['Time to grow a thousandfold', unit((Math.log2(1000) * d) / 60, 'hours', 2)]] };
    },
    about: {
      seo: 'Bacterial Growth Calculator: Doubling Time',
      intro: 'A bacterial growth calculator that works out cell numbers, doubling time, generations or time during exponential growth from the other three values.',
      notes: ['Cells = start × 2^(time ÷ doubling time).', 'It only describes the exponential phase. Real cultures first pause and later run out of food at about 10⁹ to 10¹⁰ cells per millilitre.', 'You can enter optical density instead of cell numbers, as long as both values are.'],
      example: '1,000 cells, 8 hours, 20 minutes\n1.6777 × 10^10 cells',
      faq: [['How fast does E. coli double?', 'Every 20 minutes in rich medium at 37 °C, and in 1 to 2 hours in minimal medium.'], ['How do I find the doubling time from optical density?', 'Take two readings in the straight part of a log plot and enter them as start and end.'], ['Why should food not stand warm?', 'At 20 minutes per doubling, one cell becomes 4,096 in four hours.']],
    },
  },
};

export default specs;
