// Expected values: textbook exercises, Biopython's documented examples (Tm_NN, ProtParam) and hand calculation.
const near = (label, want, tol) => (o) => {
  const v = o.rows.find(([l]) => l === label)?.[1];
  const got = parseFloat(String(v?.show ?? v).replace(/,/g, ''));
  return Math.abs(got - want) <= tol || `${label}: got ${got}, want ${want}`;
};
const bal = (e, k) => [{ e }, { Coefficients: k }];
export default {
  'chemical-equation-balancer': [[{}, { Coefficients: '2, 16, 2, 2, 8, 5' }], bal('Fe^2+ + MnO4^- + H^+ -> Fe^3+ + Mn^2+ + H2O', '5, 1, 8, 5, 1, 4'), bal('H2+O2=H2O', '2, 1, 2'), bal('C6H12O6 + O2 → CO2 + H2O', '1, 6, 6, 6'), bal('K4Fe(CN)6 + KMnO4 + H2SO4 -> KHSO4 + Fe2(SO4)3 + MnSO4 + HNO3 + CO2 + H2O', '10, 122, 299, 162, 5, 122, 60, 60, 188'), bal('Cr2O7^2- + H^+ + e^- -> Cr^3+ + H2O', '1, 14, 6, 2, 7'), [{ e: 'H2 -> O2' }, { error: /cannot be balanced/ }], [{ e: 'H2 + O2' }, { error: /arrow/ }], [{ e: 'Xx -> H2' }, { error: /no element/ }], [{ e: 'C + O2 -> CO + CO2' }, { error: /several independent/ }]],
  'stoichiometry-calculator': [[{}, { 'Limiting reactant': 'H₂', table: { 2: ['NH₃', null, 1.6534, 28.16] } }], [{ e: 'CaCO3 -> CaO + CO2', a: 'CO2 = 1 mol' }, { table: { 0: [null, null, 1, 100.09] } }], [{ a: 'He = 1 g' }, { error: /not in the equation/ }]],
  'empirical-formula-calculator': [[{}, { 'Empirical formula': 'CH₂O', 'Molecular formula': 'C₆H₁₂O₆' }], [{ a: 'Fe 69.94\nO 30.06', m: '' }, { 'Empirical formula': 'Fe₂O₃' }], [{ a: 'C 60.00%\nH 4.48%\nO 35.52%', m: 180 }, { 'Molecular formula': 'C₉H₈O₄' }]],
  'electron-configuration-calculator': [[{}, { 'Short form': '[Ar] 3d⁶ 4s²', 'Unpaired electrons': 4 }], [{ q: 3 }, { 'Short form': '[Ar] 3d⁵' }], [{ e: 'copper' }, { 'Short form': '[Ar] 3d¹⁰ 4s¹' }], [{ e: 'Cl', q: -1 }, { 'Full form': '1s² 2s² 2p⁶ 3s² 3p⁶' }], [{ e: '92' }, { 'Short form': '[Rn] 5f³ 6d¹ 7s²' }], [{ e: 'Pd' }, { 'Short form': '[Kr] 4d¹⁰', Magnetism: 'Diamagnetic' }], [{ e: 'Pb', q: 2 }, { 'Short form': '[Xe] 4f¹⁴ 5d¹⁰ 6s²' }], [{ e: 'H', q: 1 }, { 'Full form': 'No electrons' }], [{ e: 'Zz' }, { error: /no such element/ }]],
  'nernst-equation-calculator': [[{}, near('Potential E', 1.15916, 1e-5)], [{ e: 0, z: 1, q: 28, t: 37 }, near('Potential E', -0.08905, 1e-4)]],
  'arrhenius-equation-calculator': [[{}, near('Activation energy', 52.95, 0.01)], [{ k2: '', ea: 50, k1: 1 }, near('k₂', 1.9245, 0.001)], [{ t2: 25 }, { error: /differ/ }]],
  'buffer-ph-calculator': [[{ ha: 0.1, a: 1 }, near('pH', 5.756, 1e-9)], [{ b: '7.198', p: 7.4 }, near('Base needed', 61.42, 0.01)], [{ b: '7.198', p: 4 }, { note: /weak here/ }]],
  'titration-curve-calculator': [[{}, near('pH there', 8.73, 0.01)], [{}, near('pH at the start', 2.88, 0.01)], [{ w: 's' }, near('pH there', 7, 0.01)], [{ w: 's' }, near('pH at the start', 1, 0.01)], [{ k: 'b', pk: 9.25 }, near('pH there', 5.2755, 0.006)], [{ x: 50 }, near('pH after 50 ml', 12.52, 0.01)]],
  'gibbs-free-energy-calculator': [[{}, near('Free energy ΔG', -32.963, 0.001)], [{ h: 178.3, s: 160.5, t: 25 }, near('Changes direction at', 837.8, 0.2)], [{ h: 10, s: -5 }, { Favoured: 'At no temperature' }]],
  'average-atomic-mass-calculator': [[{}, near('Average atomic mass', 35.45293, 1e-5)], [{ a: '62.9296 69.15\n64.9278 30.85' }, { 'Closest element': /Copper/ }], [{ a: 'x' }, { error: /mass and percent/ }]],
  'boiling-point-altitude-calculator': [[{ h: 0 }, near('Water boils at', 100, 0.05)], [{ h: 8849 }, near('Water boils at', 70, 1.5)], [{ h: 0 }, near('Cooking time, about', 10, 0.05)], [{ h: 20000 }, { error: /11,000/ }]],
  'beer-lambert-calculator': [[{}, near('Concentration', 80.386, 0.001)], [{ a: '', c: 0.0001, e: 10000 }, near('Light that passes', 10, 0.001)], [{ c: 1 }, { error: /three/ }]],
  'michaelis-menten-calculator': [[{}, near('Rate', 66.667, 0.001)], [{ i: 2 }, near('Rate', 50, 0.001)], [{ i: 2, t: 'n' }, near('Rate', 33.333, 0.001)], [{ i: 2, t: 'u' }, near('Rate', 40, 0.001)]],
  'freezing-point-depression-calculator': [[{}, near('Freezing point', -3.72, 0.001)], [{ v: '5.12|5.5|2.53|80.1', i: 1 }, near('Freezing point', 0.38, 0.001)]],
  'primer-melting-temperature-calculator': [[{ c: 50 }, near('Melting temperature', 60.3, 0.05)], [{ q: 'ACGTTGCA', c: 50 }, { 'Wallace rule': 24 }], [{ q: 'ACGTX' }, { error: /A, C, G and T/ }]],
  'protein-molecular-weight-calculator': [[{}, near('Molecular weight', 17103.16, 0.3)], [{}, near('Isoelectric point, about', 7.72, 0.01)], [{}, near('Hydropathy (GRAVY)', -0.597, 0.001)], [{}, near('Absorptivity at 280 nm', 17420, 0)], [{ q: 'G' }, near('Molecular weight', 75.07, 0.01)], [{ q: 'GXG' }, { error: /20 amino acids/ }]],
  'hardy-weinberg-calculator': [[{}, near('Chi-square', 0.2215, 0.0001)], [{}, near('p-value', 0.6379, 0.0002)], [{ m: 'q' }, near('Carriers (Aa)', 3.92, 1e-6)], [{ a: 0, b: 0, c: 0 }, { error: /at least one/ }], [{ a: 5, b: 0, c: 0 }, { note: /Only one allele/ }]],
  'bacterial-growth-calculator': [[{}, near('Generations', 24, 1e-9)], [{ b: 1e6, d: '' }, near('Doubling time', 48.165, 0.001)], [{ b: 10, d: '' }, { error: /larger/ }]],
};
