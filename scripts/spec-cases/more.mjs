// Expected values: worked out in Python from the formulas, and published examples
// (Postel 1969, NARA Soundex rules, Hull's option prices, NIST constants).
const row = (o, k) => o.rows.find(([a]) => a === k)?.[1];
export default {
  'soundex-calculator': [
    [{ w: 'Robert Rupert Rubin Ashcraft Ashcroft Tymczak Pfister Honeyman' }, { table: { 0: ['Robert', 'R163'], 2: ['Rubin', 'R150'], 3: ['Ashcraft', 'A261'], 4: ['Ashcroft', 'A261'], 5: ['Tymczak', 'T522'], 6: ['Pfister', 'P236'], 7: ['Honeyman', 'H555'] } }],
    [{ w: 'Müller-Lüdenscheidt Wikipedia Breschnew' }, { table: { 0: ['Müller-Lüdenscheidt', null, null, '65752682'], 1: ['Wikipedia', null, null, '3412'], 2: ['Breschnew', null, null, '17863'] } }],
    [{ w: 'Smith Schmidt Macdonald' }, { table: { 0: ['Smith', 'S530', 'SNAT'], 1: ['Schmidt', 'S530', 'SNAD'], 2: ['Macdonald', 'M235', 'MCDANALD'] } }],
    [{ w: '123' }, { error: /name/ }],
  ],
  'price-elasticity-calculator': [[{}, { 'Elasticity (midpoint)': -1.222, 'From the old price': -1, 'Demand is': 'elastic', 'Sales after': 960 }], [{ p: 10, q: 10 }, { error: /differ/ }], [{ b: 95 }, { 'Demand is': 'inelastic' }]],
  'gini-coefficient-calculator': [[{}, { 'Gini coefficient': 0.4, Average: 40, 'Richest fifth has': 50 }], [{ v: '5 5 5' }, { 'Gini coefficient': 0 }], [{ v: '0 0 0 1' }, { 'Gini coefficient': 0.75, 'Corrected for small groups': 1 }], [{ v: '1 -1' }, { error: /below zero/ }]],
  // Hull, Options, Futures and Other Derivatives, example 15.6: 4.76 and 0.81.
  'black-scholes-calculator': [[{}, { Call: 3.3086, Put: 7.2781 }], [{ s: 42, k: 40, t: 182.5, r: 10, v: 20 }, { Call: 4.7594, Put: 0.8086 }]],
  'expected-value-calculator': [[{}, { 'Expected value': 7 }], [{ v: '1 1/6\n2 1/6\n3 1/6\n4 1/6\n5 1/6\n6 1/6' }, { 'Expected value': 3.5, Variance: 2.91666666667 }], [{ v: '10 50%' }, { note: /scaled/ }], [{ v: 'a' }, { error: /Line 1/ }]],
  'lottery-odds-calculator': [[{}, { Jackpot: '1 in 13,983,816', table: { 3: [3, '1 in 56.6559'] } }], [{ n: 69, k: 5, b: 26 }, { Jackpot: '1 in 292,201,338' }], [{ n: 50, k: 5, b: 66 }, { 'Different tickets': '139838160' }], [{ n: 6, k: 6 }, { error: /Fewer/ }]],
  'dice-probability-calculator': [[{}, { Exactly: 16.667, 'At least': 58.333, 'At most': 58.333, Average: 7 }], [{ n: 3, t: 18 }, { Exactly: 0.463 }], [{ n: 1, s: 20, t: 15, m: 5 }, { 'At least': 55 }], [{ t: 50 }, { Exactly: 0, 'At most': 100 }]],
  'birthday-paradox-calculator': [[{}, { 'Chance that two share one': 50.7297, 'People for an even chance': 23 }], [{ n: 366 }, { 'Chance that two share one': 100 }], [{ d: 4294967296, n: 1000 }, (o) => Math.abs(row(o, 'Chance that two share one').copy - 0.0116) < 0.0001], [{ d: 4294967296 }, { 'People for an even chance': '77,164' }]],
  'sharpe-ratio-calculator': [[{}, { 'Sharpe ratio (a year)': 1.921, 'Sortino ratio (a year)': 4.574, 'Total return': 13.45, 'Largest drop': 1.4 }], [{ v: '1 1 1' }, { error: /same/ }]],
  'map-scale-calculator': [[{}, { 'In reality': 1 }], [{ s: '50,000', m: 1, u: 'in' }, { 'In reality': 1.27 }], [{ r: 5 }, { '5 km on the map': 20 }], [{ s: 'x' }, { error: /1:25000/ }]],
  'antipode-calculator': [[{}, { 'As numbers': '-51.5074, 179.8722' }], [{ p: '40.4168, -3.7038' }, { 'As numbers': '-40.4168, 176.2962' }], [{ p: '0, 0' }, { 'As numbers': '0, 180' }]],
  'horizon-distance-calculator': [[{}, { Horizon: 4.99 }], [{ r: '' }, { Horizon: 4.65 }], [{ h: 0, t: 100, d: 50, r: '' }, (o) => Math.abs(row(o, 'Hidden at that distance') === 'Everything' ? 1 : 196.21 - row(o, 'Hidden at that distance').copy) < 0.05 && row(o, 'Still to be seen') === 'Nothing']],
  'antenna-length-calculator': [[{}, { Wavelength: 2.068, 'Half-wave dipole': 98.21, 'Each arm': 49.1 }]],
  'link-budget-calculator': [[{}, { 'Loss on the way': '100.05 dB', Received: '-72.05 dBm', 'Fresnel zone in the middle': 5.58824 }], [{ d: 100 }, { tone: 'error' }]],
  'room-mode-calculator': [[{}, { 'Lowest resonance': 34.3, 'Schroeder frequency': 179, table: { 2: [54.9, '1-1-0'] }, note: /69 Hz/ }]],
  'reverberation-time-calculator': [[{}, { 'Reverberation time (Sabine)': 0.64, Absorption: 12.5 }], [{ a: '10 2' }, { error: /0 to 1/ }], [{ a: '10 0' }, { error: /absorb/ }]],
  'bragg-law-calculator': [[{}, { 'Angle 2θ': '28.448°' }], [{ m: 'd' }, { Spacing: 0.31358 }], [{ d: 0.05 }, { error: /no reflection/ }]],
  'radiation-dose-calculator': [[{}, { Dose: 2.5, 'Time until 1 mSv': 400 }], [{ h: 3, d: 1 }, { Dose: 1.25 }], [{ r: 1000, u: '1000', d: 1 }, { Dose: 1, tone: 'error' }]],
  'photon-energy-calculator': [[{}, { Energy: 2.25426, 'Per mole': 217.503, Frequency: 545.077, Kind: 'Green light' }], [{ m: 'ev', v: 13.605693 }, { Wavelength: 91.1267, Kind: 'Ultraviolet' }], [{ m: 'thz', v: 0.0001 }, { Kind: 'Radio waves' }]],
  'laser-beam-calculator': [[{}, { 'Diameter at that distance': 80.5768, 'Divergence (full angle)': 0.805706, 'Stays narrow for (Rayleigh)': 1.24115 }]],
  'heat-transfer-calculator': [[{}, { 'U-value': 0.222, 'Heat lost now': 55, 'Inner surface': 19.3 }], [{ l: 'brick' }, { error: /Line 1/ }]],
  'garbled-text-fixer': [
    [{ t: 'CafÃ© MÃ¼nchen' }, (o) => (o.text ?? '').includes('Café München')],
    [{ t: 'plain café' }, (o) => (o.text ?? 'plain café').includes('plain café')],
  ],
};
