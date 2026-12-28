import { calc } from './engineering';
import { area, check, fix, num, percent, pos, select, showNumber, text, unit, type Cell, type Specs } from './engine';
import { known, optional, si } from './science';

const nan = Number.isNaN;
type Rows = [string, Cell][];
const ENZYMES: [string, string][] = [['EcoRI', 'G^AATTC'], ['BamHI', 'G^GATCC'], ['HindIII', 'A^AGCTT'], ['NotI', 'GC^GGCCGC'], ['XhoI', 'C^TCGAG'], ['SalI', 'G^TCGAC'], ['PstI', 'CTGCA^G'], ['SmaI', 'CCC^GGG'], ['KpnI', 'GGTAC^C'], ['SacI', 'GAGCT^C'], ['NcoI', 'C^CATGG'], ['NdeI', 'CA^TATG'], ['XbaI', 'T^CTAGA'], ['SpeI', 'A^CTAGT'], ['EcoRV', 'GAT^ATC'], ['BglII', 'A^GATCT'], ['ClaI', 'AT^CGAT'], ['ApaI', 'GGGCC^C'], ['NheI', 'G^CTAGC'], ['HaeIII', 'GG^CC'], ['AluI', 'AG^CT'], ['TaqI', 'T^CGA'], ['MspI', 'C^CGG'], ['HinfI', 'G^ANTC']];
const bases = (s: string, what = 'sequence') => {
  const q = s.replace(/^>.*$/gm, '').replace(/[\s\d]/g, '').toUpperCase().replace(/U/g, 'T');
  if (!q) throw new Error(`Enter a ${what}.`);
  const odd = /[^ACGTN]/.exec(q);
  if (odd) throw new Error(`“${odd[0]}” is not a base. Use A, C, G, T and N.`);
  return q;
};

const specs: Specs = {
  'transformer-calculator': calc(
    [pos('v1', 'Voltage in (V)', 230), pos('v2', 'Voltage out (V)', 12), pos('n1', 'Primary turns', 1000), pos('p', 'Load (W)', 60), num('e', 'Efficiency (%)', 90, { gt: 0, max: 100 })],
    ({ n }) => {
      const a = n.v1 / n.v2;
      const i2 = n.p / n.v2;
      const R = n.v2 / i2;
      return { rows: [['Turns ratio', `${fix(a, 4)} : 1`], ['Secondary turns', fix(n.n1 / a, 1)], ['Current out', si(i2, 'A')], ['Current in', si(n.p / (n.e / 100) / n.v1, 'A')], ['Heat lost', si(n.p / (n.e / 100) - n.p, 'W')], ['Load seen from the mains side', si(R * a * a, 'Ω')], ['Type', a > 1 ? 'Steps down' : a < 1 ? 'Steps up' : 'Isolates']] };
    },
    {
      seo: 'Transformer Calculator: Turns Ratio and Current',
      intro: 'Find the turns ratio, secondary turns, currents on both sides, heat lost and the reflected load of a transformer from its voltages and power.',
      notes: ['V₁ ÷ V₂ = N₁ ÷ N₂, and the currents go the other way.', 'A resistance on the secondary side looks a² times as large from the primary side.', 'Real windings get 2 to 5% more secondary turns to make up for losses.'],
      example: '230 V to 12 V, 1,000 turns\n52.2 turns',
      faq: [['Does it work with direct current?', 'No. A transformer needs a changing field, and direct current would only heat it.'], ['Why do large ones have few turns?', 'Large cores carry more flux, so each turn makes more voltage.'], ['Is it safe to wind one myself?', 'Mains voltage kills. Leave the primary side to certified parts.']],
    }),
  'rl-time-constant-calculator': calc(
    [pos('l', 'Inductance (mH)', 10), pos('r', 'Resistance (Ω)', 100), pos('v', 'Voltage (V)', 12), num('t', 'Time (µs)', 100, { min: 0 })],
    ({ n }) => {
      const tau = n.l / 1000 / n.r;
      const I = n.v / n.r;
      const x = Math.exp((-n.t * 1e-6) / tau);
      return { rows: [['Time constant', si(tau, 's')], ['Final current', si(I, 'A')], ['Current at that time', si(I * (1 - x), 'A')], ['Share of the final current', percent((1 - x) * 100, 2)], ['Voltage across the coil', si(n.v * x, 'V')], ['Time to 99%', si(tau * Math.log(100), 's')], ['Energy in the coil at the end', si((n.l / 2000) * I * I, 'J')], ['Cut-off frequency', si(1 / (2 * Math.PI * tau), 'Hz')]] };
    },
    {
      seo: 'RL Time Constant Calculator: Coil and Resistor',
      intro: 'See how fast the current rises in a coil with a resistor: time constant, current and voltage at any time, energy stored and cut-off frequency.',
      notes: ['τ = L ÷ R. After one τ the current has reached 63.2%, after five τ 99.3%.', 'The energy ½ × L × I² must go somewhere when you switch off. Without a diode it makes a spark.', 'The resistance of the coil itself counts too.'],
      example: '10 mH, 100 Ω\n100 µs',
      faq: [['Why is a diode put across a relay?', 'It lets the current die down slowly. Otherwise hundreds of volts destroy the transistor.'], ['What about capacitors?', 'Use the RC time constant calculator.'], ['Why does the current not jump at once?', 'The growing field makes a voltage against it (Lenz’s law).']],
    }),
  'pcb-trace-width-calculator': calc(
    [pos('i', 'Current (A)', 2), pos('t', 'Copper (oz/ft²)', 1), pos('d', 'Rise in temperature (°C)', 10), select('l', 'Layer', [['0.048', 'Outside'], ['0.024', 'Inside']]), pos('L', 'Length (mm)', 50)],
    ({ n, s }) => {
      const mil2 = (n.i / (Number(s.l) * n.d ** 0.44)) ** (1 / 0.725);
      const th = n.t * 1.378;
      const w = mil2 / th;
      const R = (1.724e-8 * (1 + 0.00393 * n.d) * (n.L / 1000)) / (mil2 * 6.4516e-10);
      return { rows: [['Width', unit(w * 0.0254, 'mm', 3)], ['In mils', fix(w, 1)], ['Cross-section', unit(mil2 * 6.4516e-4, 'mm²', 4)], ['Resistance', si(R, 'Ω')], ['Voltage drop', si(R * n.i, 'V')], ['Heat', si(R * n.i * n.i, 'W')]], note: n.i > (s.l === '0.048' ? 35 : 17.5) || w > 400 || n.d > 100 ? 'These values lie outside the measurements behind IPC-2221, so treat the result as a rough guess.' : undefined };
    },
    {
      seo: 'PCB Trace Width Calculator (IPC-2221)',
      intro: 'Find how wide a copper trace must be for its current and allowed heating, on outer and inner layers, with resistance, voltage drop and heat.',
      notes: ['IPC-2221: I = k × ΔT^0.44 × A^0.725, with k = 0.048 outside and 0.024 inside and the area in square mils.', 'One ounce of copper is 35 µm (1.378 mils) thick.', 'The newer IPC-2152 often allows narrower traces, since planes nearby carry heat away.'],
      example: '2 A, 1 oz, 10 °C, outside\n0.781 mm',
      faq: [['How much heating is fine?', '10 °C is careful and 20 °C common.'], ['What can I do if there is no room?', 'Use both sides, thicker copper, or tin the bare trace.'], ['Do short peaks count?', 'Take the effective (RMS) value of the current.']],
    }),
  'adc-resolution-calculator': calc(
    [num('b', 'Bits', 12, { min: 1, max: 32, int: true }), pos('r', 'Reference voltage (V)', 3.3), num('v', 'Voltage measured (V)', 1.65, { optional: true }), num('c', 'Or reading', '', { optional: true, int: true, min: 0 })],
    ({ n }) => {
      const N = 2 ** n.b;
      const lsb = n.r / N;
      const rows: Rows = [['Smallest step', si(lsb, 'V')], ['Steps', N], ['Best signal to noise', unit(6.02 * n.b + 1.76, 'dB', 2)]];
      if (!nan(n.v) && !nan(n.c)) throw new Error('Fill in either the voltage or the reading.');
      if (!nan(n.v)) { if (n.v < 0) throw new Error('The voltage must not be negative.'); const k = Math.min(N - 1, Math.floor(n.v / lsb)); rows.unshift(['Reading', k], ['In hexadecimal', `0x${k.toString(16).toUpperCase()}`]); }
      if (!nan(n.c)) { if (n.c >= N) throw new Error(`The largest reading with ${n.b} bits is ${N - 1}.`); rows.unshift(['Voltage', si(n.c * lsb, 'V')]); }
      return { rows, note: n.v > n.r ? 'The voltage is above the reference, so the reading stays at its highest value. Many inputs do not survive this.' : undefined, tone: 'error' };
    },
    {
      seo: 'ADC Resolution Calculator: Bits to Millivolts',
      intro: 'Turn the reading of an analogue-to-digital converter into volts and back, with the smallest step, the number of steps and the ideal noise limit.',
      notes: ['Step = reference ÷ 2^bits. Reading = voltage ÷ step, rounded down.', 'An Arduino Uno has 10 bits at 5 V, an ESP32 12 bits at about 3.3 V.', 'Noise often makes the last one or two bits useless. Averaging helps.'],
      example: '12 bits, 3.3 V, reading of 1.65 V\n2,048',
      faq: [['Do I divide by 1023 or 1024?', 'By 1024. The steps are 1,024 and the highest reading stands for a whole step.'], ['How do I measure higher voltages?', 'With a voltage divider in front.'], ['What do more bits bring?', 'Each one halves the step, if noise is low enough.']],
    }),
  'smd-resistor-code-calculator': {
    fields: [text('c', 'Code on the resistor', '4702', { hint: 'Such as 103, 4702, 4R7, R050 or 01C.' })],
    run: ({ s }) => {
      const c = s.c.trim().toUpperCase();
      const E96 = [100, 102, 105, 107, 110, 113, 115, 118, 121, 124, 127, 130, 133, 137, 140, 143, 147, 150, 154, 158, 162, 165, 169, 174, 178, 182, 187, 191, 196, 200, 205, 210, 215, 221, 226, 232, 237, 243, 249, 255, 261, 267, 274, 280, 287, 294, 301, 309, 316, 324, 332, 340, 348, 357, 365, 374, 383, 392, 402, 412, 422, 432, 442, 453, 464, 475, 487, 499, 511, 523, 536, 549, 562, 576, 590, 604, 619, 634, 649, 665, 681, 698, 715, 732, 750, 768, 787, 806, 825, 845, 866, 887, 909, 931, 953, 976];
      const MUL: Record<string, number> = { Z: 1e-3, Y: 1e-2, R: 1e-2, X: 0.1, S: 0.1, A: 1, B: 10, H: 10, C: 100, D: 1e3, E: 1e4, F: 1e5 };
      let [v, kind, tol] = [0, '', ''];
      let m;
      if ((m = /^(\d{2})([ZYRXSABHCDEF])$/.exec(c)) && Number(m[1]) >= 1 && Number(m[1]) <= 96) [v, kind, tol] = [E96[Number(m[1]) - 1] * MUL[m[2]], 'EIA-96', '1%'];
      else if (/^0+$/.test(c)) [v, kind, tol] = [0, 'Bridge (zero ohms)', '–'];
      else if ((m = /^(\d*)([RM])(\d*)$/.exec(c)) && (m[1] || m[3]) && c.length <= 5) [v, kind, tol] = [Number(`${m[1] || 0}.${m[3] || 0}`) * (m[2] === 'M' ? 1e-3 : 1), m[2] === 'M' ? 'Milliohms with a point' : 'With a decimal point', m[1].length + m[3].length > 2 ? 'usually 1%' : 'usually 5%'];
      else if ((m = /^(\d{2,3})(\d)$/.exec(c))) [v, kind, tol] = [Number(m[1]) * 10 ** Number(m[2]), c.length === 3 ? 'Three digits' : 'Four digits', c.length === 3 ? 'usually 5%' : 'usually 1%'];
      else throw new Error('This is not a resistor code. Enter three or four characters, such as 103, 4702, 4R7 or 01C.');
      return { rows: [['Resistance', si(v, 'Ω')], ['System', kind], ['Tolerance', tol]] };
    },
    about: {
      seo: 'SMD Resistor Code Calculator: 3, 4 Digits, EIA-96',
      intro: 'Read the number printed on an SMD resistor: three or four digits, codes with R for the decimal point, and EIA-96 codes with a letter such as 01C.',
      notes: ['The last digit counts zeros: 103 is 10 and three zeros, 10,000 Ω.', 'R stands for the decimal point: 4R7 is 4.7 Ω and R050 is 0.05 Ω.', 'EIA-96 has two digits for a value from a table and a letter for the factor.'],
      example: '4702\n47 kΩ',
      faq: [['What does 0 or 000 mean?', 'A bridge of zero ohms, used like a wire.'], ['My resistor has no print. Why?', 'Parts of size 0402 and smaller are too small. Measure them out of the circuit.'], ['Is 100 one hundred ohms?', 'No, 10 Ω: ten and no zeros. Four-digit 1000 is 100 Ω.']],
    },
  },
  'capacitor-code-calculator': {
    fields: [text('c', 'Code or value', '104K', { hint: 'A code such as 104, 473J or 4n7, or a value such as 100nF.' })],
    run: ({ s }) => {
      const c = s.c.trim().replace(/\s+/g, '');
      const T: Record<string, string> = { B: '±0.1 pF', C: '±0.25 pF', D: '±0.5 pF', F: '±1%', G: '±2%', J: '±5%', K: '±10%', M: '±20%', Z: '-20% to +80%' };
      const U: Record<string, number> = { p: 1, n: 1e3, u: 1e6, µ: 1e6, μ: 1e6, m: 1e9 };
      let pF: number;
      let tol = '';
      let m;
      if ((m = /^(\d{2})(\d)([BCDFGJKMZ])?$/i.exec(c))) { pF = Number(m[1]) * (m[2] === '8' ? 0.01 : m[2] === '9' ? 0.1 : 10 ** Number(m[2])); tol = m[3] ? T[m[3].toUpperCase()] : ''; }
      else if ((m = /^(\d{1,4})([pnuµμm])(\d{1,3})F?$/.exec(c))) pF = Number(`${m[1]}.${m[3]}`) * U[m[2]];
      else if ((m = /^(\d{1,7}(?:\.\d{1,6})?)([pnuµμm])F?$/.exec(c))) pF = Number(m[1]) * U[m[2]];
      else if ((m = /^(\d{1,2}(?:\.\d{1,3})?)([BCDFGJKMZ])?$/i.exec(c))) { pF = Number(m[1]); tol = m[2] ? T[m[2].toUpperCase()] : ''; }
      else throw new Error('This is not a capacitor code. Enter something like 104, 473J, 4n7 or 100nF.');
      if (!(pF > 0)) throw new Error('The value must be greater than zero.');
      const e = Math.max(0, Math.floor(Math.log10(pF) + 1e-9) - 1);
      const code = pF >= 10 && e <= 7 && Math.abs(pF / 10 ** e - Math.round(pF / 10 ** e)) < 1e-6 ? `${Math.round(pF / 10 ** e)}${e}` : 'none: it needs more than two digits or is below 10 pF';
      return { rows: [['Capacitance', si(pF * 1e-12, 'F')], ['In picofarads', unit(pF, 'pF')], ['In nanofarads', unit(pF / 1e3, 'nF')], ['In microfarads', unit(pF / 1e6, 'µF')], ['Three-digit code', code], ...(tol ? [['Tolerance', tol] as [string, Cell]] : [])] };
    },
    about: {
      seo: 'Capacitor Code Calculator: 104 Is 100 nF',
      intro: 'Read the code on a ceramic or film capacitor, such as 104 or 473J, in pF, nF and µF with its tolerance, or find the code for a value you need.',
      notes: ['The first two digits are the value in picofarads and the third the number of zeros: 104 is 100,000 pF.', 'The letter behind is the tolerance: J is 5%, K 10% and M 20%.', 'A letter in the middle stands for the point: 4n7 is 4.7 nF.'],
      example: '104K\n100 nF, ±10%',
      faq: [['What does a plain 47 mean?', '47 pF: two digits are the value itself.'], ['What is 2A or 1H on the capacitor?', 'The voltage: 2A is 100 V and 1H is 50 V.'], ['Which one do chips need beside them?', 'Usually 100 nF, code 104.']],
    },
  },
  'heat-sink-calculator': calc(
    [pos('p', 'Heat (W)', 10), num('j', 'Highest chip temperature (°C)', 125), num('a', 'Air temperature (°C)', 40), num('c', 'Chip to case (°C/W)', 1.5, { min: 0 }), num('s', 'Case to heat sink (°C/W)', 0.5, { min: 0 }), num('h', 'Heat sink (°C/W)', '', { optional: true, min: 0, hint: 'Leave blank to find what you need.' })],
    ({ n }) => {
      if (n.j <= n.a) throw new Error('The chip must be allowed to get warmer than the air.');
      const need = (n.j - n.a) / n.p - n.c - n.s;
      const rows: Rows = [['Heat sink needed', need > 0 ? unit(need, '°C/W or less', 3) : 'Impossible with these parts']];
      if (!nan(n.h)) { const t = n.a + n.p * (n.c + n.s + n.h); rows.push(['Chip temperature with yours', unit(t, '°C', 1)], ['Heat sink temperature', unit(n.a + n.p * n.h, '°C', 1)], ['Heat it could carry', unit((n.j - n.a) / (n.c + n.s + n.h || 1e-9), 'W', 1)]); }
      return { rows, note: need <= 0 ? 'Even a perfect heat sink is not enough. Lower the power, or spread it over several parts.' : undefined, tone: 'error' };
    },
    {
      seo: 'Heat Sink Calculator: Thermal Resistance Needed',
      intro: 'Find the thermal resistance a heat sink must have to keep a transistor or chip cool, or the temperature the chip reaches with the one you own.',
      notes: ['Heat flows like current: temperature difference = power × sum of the thermal resistances.', 'Chip to case is in the data sheet. A pad or paste between case and heat sink adds 0.1 to 1 °C/W.', 'Leave 20 to 30 °C of room below the limit for a long life.'],
      example: '10 W, 125 °C, air 40 °C\n6.5 °C/W',
      faq: [['How much does a fan help?', 'It makes a heat sink two to four times better.'], ['Which air temperature counts?', 'That inside the case, often 10 to 20 °C above the room.'], ['Can I do without a heat sink?', 'A TO-220 case alone manages about 1 to 1.5 W.']],
    }),
  'rc-filter-calculator': calc(
    [select('t', 'Filter', [['l', 'Low-pass'], ['h', 'High-pass']]), pos('r', 'Resistor (Ω)', 1000, optional), pos('c', 'Capacitor (nF)', 100, optional), pos('f', 'Cut-off frequency (Hz)', '', optional), pos('x', 'Frequency to look at (Hz)', 10000)],
    ({ n, s }) => {
      known(n, ['r', 'c', 'f'], 2, 'two of resistor, capacitor and cut-off frequency');
      const r = nan(n.r) ? 1e9 / (2 * Math.PI * n.f * n.c) : n.r;
      const c = (nan(n.c) ? 1e9 / (2 * Math.PI * n.f * r) : n.c) * 1e-9;
      const fc = 1 / (2 * Math.PI * r * c);
      const q = n.x / fc;
      const g = (s.t === 'l' ? 1 : q) / Math.sqrt(1 + q * q);
      const row = (f: number): Cell[] => { const k = f / fc; const a = (s.t === 'l' ? 1 : k) / Math.sqrt(1 + k * k); return [si(f, 'Hz'), fix(20 * Math.log10(a), 2), percent(a * 100, 2)]; };
      return { rows: [['Cut-off frequency', si(fc, 'Hz')], ['Resistor', si(r, 'Ω')], ['Capacitor', si(c, 'F')], ['Gain there', unit(20 * Math.log10(g), 'dB', 2)], ['Voltage that gets through', percent(g * 100, 2)], ['Phase', unit(((s.t === 'l' ? -Math.atan(q) : Math.PI / 2 - Math.atan(q)) * 180) / Math.PI, '°', 1)]], table: { caption: 'Response', head: ['Frequency', 'Gain (dB)', 'Voltage'], rows: [0.01, 0.1, 0.5, 1, 2, 10, 100].map((k) => row(k * fc)) } };
    },
    {
      seo: 'RC Filter Calculator: Low-Pass and High-Pass',
      intro: 'Design a low-pass or high-pass filter from a resistor and a capacitor: cut-off frequency, the missing part, and gain and phase at any frequency.',
      notes: ['fc = 1 ÷ (2π × R × C). There, 70.7% of the voltage gets through (-3 dB).', 'Beyond it, the gain falls by 20 dB for every tenfold frequency.', 'What comes after the filter should have at least ten times the resistance.'],
      example: '1 kΩ, 100 nF\n1.5915 kHz',
      faq: [['How do I make it steeper?', 'Put two in a row with a buffer between, or use an active filter.'], ['What is a low-pass good for?', 'Smoothing PWM, taking hiss from audio, and calming sensors.'], ['Which part should I choose first?', 'The capacitor, since fewer values are sold.']],
    }),
  'wheatstone-bridge-calculator': calc(
    [pos('v', 'Supply (V)', 5), pos('a', 'R1, upper left (Ω)', 350), pos('b', 'R2, lower left (Ω)', 350), pos('c', 'R3, upper right (Ω)', 350), pos('d', 'R4, lower right (Ω)', 351, optional)],
    ({ n }) => {
      if (nan(n.d)) return { rows: [['R4 for balance', si((n.b * n.c) / n.a, 'Ω')], ['Voltage across the bridge', '0 V']] };
      const out = n.v * (n.d / (n.c + n.d) - n.b / (n.a + n.b));
      return { rows: [['Voltage across the bridge', si(out, 'V')], ['Per volt of supply', unit((out / n.v) * 1000, 'mV/V', 4)], ['R4 for balance', si((n.b * n.c) / n.a, 'Ω')], ['Left middle', si((n.v * n.b) / (n.a + n.b), 'V')], ['Right middle', si((n.v * n.d) / (n.c + n.d), 'V')], ['Source resistance', si((n.a * n.b) / (n.a + n.b) + (n.c * n.d) / (n.c + n.d), 'Ω')]] };
    },
    {
      seo: 'Wheatstone Bridge Calculator: Output and Balance',
      intro: 'Find the output voltage of a Wheatstone bridge from its four resistors, or the fourth resistor that balances it, for strain gauges and sensors.',
      notes: ['Out = V × (R4 ÷ (R3 + R4) - R2 ÷ (R1 + R2)).', 'The bridge is balanced when R1 × R4 = R2 × R3. The supply voltage then plays no part.', 'Leave R4 blank to find the value for balance.'],
      example: '5 V, 350 Ω, one at 351 Ω\n3.5663 mV',
      faq: [['Why use a bridge at all?', 'It turns a tiny change of resistance into a voltage around zero, which is easy to amplify.'], ['What does mV/V mean for load cells?', 'The output at full load for each volt of supply.'], ['How do I cancel temperature?', 'Put a second gauge beside it in the next arm, without load.']],
    }),
  'power-factor-correction-calculator': calc(
    [pos('p', 'Real power (kW)', 10), num('a', 'Power factor now', 0.75, { gt: 0, max: 1 }), num('b', 'Power factor wanted', 0.95, { gt: 0, max: 1 }), pos('v', 'Voltage (V)', 400), pos('f', 'Frequency (Hz)', 50), select('t', 'Supply', [['3', 'Three-phase'], ['1', 'Single-phase']])],
    ({ n, s }) => {
      if (n.b < n.a) throw new Error('The wanted power factor is lower than the one now.');
      const tan = (c: number) => Math.sqrt(1 - c * c) / c;
      const Q = n.p * (tan(n.a) - tan(n.b));
      const three = s.t === '3';
      const I = (c: number) => (n.p * 1000) / c / (n.v * (three ? Math.sqrt(3) : 1));
      const C = (Q * 1000) / (2 * Math.PI * n.f * n.v ** 2 * (three ? 3 : 1));
      return { rows: [['Capacitor bank', unit(Q, 'kvar', 3)], [three ? 'Each of three in delta' : 'Capacitor', si(C, 'F')], ['Current before', unit(I(n.a), 'A', 2)], ['Current after', unit(I(n.b), 'A', 2)], ['Heat in the cables falls by', percent((1 - (n.a / n.b) ** 2) * 100, 1)], ['Apparent power before', unit(n.p / n.a, 'kVA', 2)], ['After', unit(n.p / n.b, 'kVA', 2)]] };
    },
    {
      seo: 'Power Factor Correction Calculator: kvar and µF',
      intro: 'Find the capacitor bank that raises a power factor to the value you want, in kvar and microfarads, with the current and cable losses it saves.',
      notes: ['Q = P × (tan φ₁ - tan φ₂).', 'For three phases, the capacitors sit in delta between the lines.', 'Do not aim at 1. With harmonics, capacitors can resonate and burn, so chokes are added.'],
      example: '10 kW from 0.75 to 0.95\n5.532 kvar',
      faq: [['Does it lower my bill at home?', 'No. Homes pay only for real power.'], ['Which power factor is asked of factories?', 'Often 0.9 to 0.95, with a charge below that.'], ['What makes it low?', 'Motors that run with little load, welders and old lamps with chokes.']],
    }),
  'stepper-steps-per-mm-calculator': calc(
    [select('t', 'Drive', [['b', 'Belt'], ['s', 'Lead screw'], ['g', 'Extruder gear']]), pos('a', 'Motor step (°)', 1.8), select('m', 'Microsteps', ['16', '1', '2', '4', '8', '32', '64', '128', '256']), pos('p', 'Belt pitch (mm)', 2, { when: (r) => r.t === 'b' }), pos('z', 'Pulley teeth', 20, { when: (r) => r.t === 'b' }), pos('l', 'Lead: way per turn (mm)', 8, { when: (r) => r.t === 's' }), pos('d', 'Effective gear diameter (mm)', 7.3, { when: (r) => r.t === 'g' }), pos('g', 'Gear ratio (motor turns per turn)', 1)],
    ({ n, s }) => {
      const steps = (360 / n.a) * Number(s.m) * n.g;
      const way = s.t === 'b' ? n.p * n.z : s.t === 's' ? n.l : Math.PI * n.d;
      const k = steps / way;
      return { rows: [['Steps per mm', fix(k, 3)], ['Smallest step', unit(1000 / k, 'µm', 3)], ['Way per turn', unit(way, 'mm', 3)], ['Steps per turn', steps], ['Step rate at 100 mm/s', si(k * 100, 'Hz')]] };
    },
    {
      seo: 'Steps per mm Calculator for 3D Printers and CNC',
      intro: 'Work out steps per millimetre for belts, lead screws and extruder gears of 3D printers and CNC machines, with the smallest step and step rate.',
      notes: ['Steps per mm = 360 ÷ step angle × microsteps × gear ratio ÷ way per turn.', 'A T8 lead screw with four starts moves 8 mm a turn, with a pitch of 2 mm.', 'To correct an axis: new = old × wanted ÷ measured distance.'],
      example: '1.8°, 16 microsteps, 2 mm belt, 20 teeth\n80',
      faq: [['Do more microsteps make it more exact?', 'Smoother, yes. The real precision hardly improves beyond 16.'], ['Should I tune the axes with a cube?', 'Better trust the arithmetic for belts and screws. The cube also measures the filament.'], ['What about the extruder?', 'Mark 120 mm of filament, feed 100 and measure what is left.']],
    }),

  /* ---- Laboratory ---- */
  'percent-yield-calculator': calc(
    [pos('a', 'Actual yield (g)', 7.5, optional), pos('t', 'Theoretical yield (g)', 10, optional), pos('p', 'Percent yield (%)', '', optional)],
    ({ n }) => {
      known(n, ['a', 't', 'p'], 2, 'two of the three values');
      const t = nan(n.t) ? (n.a / n.p) * 100 : n.t;
      const a = nan(n.a) ? (t * n.p) / 100 : n.a;
      const p = (a / t) * 100;
      return { rows: [['Percent yield', percent(p, 2)], ['Actual yield', unit(a, 'g', 4)], ['Theoretical yield', unit(t, 'g', 4)], ['Lost', unit(Math.max(0, t - a), 'g', 4)]], note: p > 100 ? 'More than 100% cannot be. The product is probably wet or impure.' : undefined, tone: 'error' };
    },
    {
      seo: 'Percent Yield Calculator for Chemistry',
      intro: 'Work out the percent yield of a reaction from actual and theoretical yield, or find either yield from the other two values, with the amount lost.',
      notes: ['Percent yield = actual ÷ theoretical × 100.', 'The theoretical yield comes from the limiting reactant. The stoichiometry calculator finds it.', 'Over several steps the yields multiply: 80% three times leaves 51%.'],
      example: '7.5 g of 10 g\n75%',
      faq: [['What is a good yield?', 'Above 90% is excellent, 70 to 80% good, and below 40% poor for one step.'], ['Why is it never 100%?', 'Side reactions, equilibrium, and losses in filtering and pouring.'], ['Can I use moles instead of grams?', 'Yes, if both are in moles.']],
    }),
  'alligation-calculator': calc(
    [num('a', 'Stronger solution (%)', 70, { min: 0, max: 100 }), num('b', 'Weaker solution (%)', 0, { min: 0, max: 100, hint: '0 for water.' }), num('c', 'Wanted (%)', 40, { min: 0, max: 100 }), pos('v', 'Amount wanted (ml)', 1000)],
    ({ n }) => {
      if (n.a <= n.b) throw new Error('The first solution must be the stronger one.');
      if (n.c < n.b || n.c > n.a) throw new Error('The wanted strength must lie between the two.');
      const x = (n.v * (n.c - n.b)) / (n.a - n.b);
      return { rows: [['Take of the stronger', unit(x, 'ml', 2)], ['Take of the weaker', unit(n.v - x, 'ml', 2)], ['Parts', `${showNumber(Number((n.c - n.b).toPrecision(8)))} : ${showNumber(Number((n.a - n.c).toPrecision(8)))}`], ['Pure substance in it', unit((n.v * n.c) / 100, 'ml', 2)]] };
    },
    {
      seo: 'Alligation Calculator: Mix Two Solutions',
      intro: 'Find how much of a strong and a weak solution, or of water, to mix for the strength you want: for alcohol, acids, syrup, bleach or antifreeze.',
      notes: ['Parts of the strong = wanted - weak. Parts of the weak = strong - wanted.', 'Exact by weight. By volume, alcohol and water shrink by up to 4% when mixed.', 'Always pour acid into water, never water into acid.'],
      example: '70% and water to 1,000 ml of 40%\n571.43 ml and 428.57 ml',
      faq: [['Can I mix two percentages by taking the average?', 'Only for equal amounts.'], ['Does it work for fat in milk?', 'Yes, for anything that is a share of the whole.'], ['How do I dilute a molar solution?', 'With the dilution calculator.']],
    }),
  'serial-dilution-calculator': calc(
    [pos('c', 'Starting concentration', 1000), text('u', 'Unit', 'µg/ml'), num('f', 'Dilution factor', 10, { gt: 1, max: 1e6 }), num('k', 'Tubes', 6, { min: 1, max: 40, int: true }), pos('v', 'Final volume in each tube (µl)', 1000)],
    ({ n, s }) => {
      // Each tube but the last gives away what the next one needs.
      const total = n.v / (1 - 1 / n.f);
      const move = total / n.f;
      const u = s.u.trim().slice(0, 20);
      return { rows: [['Carry over', unit(move, 'µl', 2)], ['Diluent in each tube', unit(total - move, 'µl', 2)], ['Volume while mixing', unit(total, 'µl', 2)], ['Diluent in all', unit((total - move) * n.k, 'µl', 1)], ['Whole dilution', `1 : ${showNumber(Number((n.f ** n.k).toPrecision(6)))}`]], table: { caption: 'Tubes', head: ['Tube', u ? `Concentration (${u})` : 'Concentration', 'Dilution'], rows: Array.from({ length: n.k }, (_, i): Cell[] => [i + 1, Number((n.c / n.f ** (i + 1)).toPrecision(6)), `1 : ${showNumber(Number((n.f ** (i + 1)).toPrecision(6)))}`]) } };
    },
    {
      seo: 'Serial Dilution Calculator with Pipetting Volumes',
      intro: 'Plan a serial dilution: how much to carry over, how much diluent to put in each tube, and the concentration in every tube of the row.',
      notes: ['Carry over = final volume ÷ (factor - 1). Every tube then ends with the volume you asked for, once the last one has given away its share too.', 'Change the tip at each step, or the concentrations come out too high.', 'Errors add up along the row, so prefer few large steps with volumes above 10 µl.'],
      example: '1:10, 1,000 µl each\ncarry over 111.11 µl into 1,000 µl',
      faq: [['What is a 1:10 dilution?', 'One part in ten parts altogether: one of sample and nine of diluent.'], ['How do I count colonies back?', 'Multiply by the dilution and divide by the volume plated.'], ['What should I do with the last tube?', 'Throw away the same volume, so that all are equal.']],
    }),
  'pcr-master-mix-calculator': calc(
    [num('k', 'Reactions', 24, { min: 1, max: 10000, int: true }), num('x', 'Extra (%)', 10, { min: 0, max: 100 }), pos('v', 'Volume of a reaction (µl)', 25), pos('b', 'Buffer or master mix, times', 2), num('p', 'Each primer, stock (µM)', 10, { gt: 0 }), num('q', 'Each primer, final (µM)', 0.4, { gt: 0 }), num('t', 'Template in each (µl)', 2, { min: 0 })],
    ({ n }) => {
      if (n.b < 1) throw new Error('The buffer must be at least 1×.');
      const m = n.v / n.b;
      const pr = (n.v * n.q) / n.p;
      const w = n.v - m - 2 * pr - n.t;
      if (w < -1e-9) throw new Error('The parts add up to more than the reaction. Use stronger stocks or less template.');
      const N = n.k * (1 + n.x / 100);
      const row = (l: string, x: number): Cell[] => [l, fix(x, 2), fix(x * N, 1)];
      return { rows: [['Put into each tube', unit(n.v - n.t, 'µl', 2)], ['Then add template', unit(n.t, 'µl', 2)], ['Mix made for', unit(N, 'reactions', 1)], ['Whole mix', unit((n.v - n.t) * N, 'µl', 1)]], table: { caption: 'Pipetting plan', head: ['Part', 'One (µl)', 'Mix (µl)'], rows: [row(`Master mix ${showNumber(n.b)}×`, m), row('Forward primer', pr), row('Reverse primer', pr), row('Water', Math.max(0, w))] } };
    },
    {
      seo: 'PCR Master Mix Calculator: Volumes per Reaction',
      intro: 'Get the pipetting plan for a PCR: master mix, both primers and water for one reaction and for all of them, with a little extra for pipetting losses.',
      notes: ['Volume of a part = final ÷ stock × reaction volume.', 'Count the controls: one without template and one that surely works.', '10% extra is usual, 5% for large plates.'],
      example: '24 reactions of 25 µl, 2× mix\n12.5 µl mix, 1 µl of each primer, 9.5 µl water',
      faq: [['How much primer is right?', '0.2 to 0.5 µM. More makes primer dimers.'], ['How much template?', '1 to 10 ng of plasmid or 10 to 100 ng of genomic DNA.'], ['In which order do I pipette?', 'Water first, then mix and primers, and the template last.']],
    }),
  'cell-counting-calculator': calc(
    [num('c', 'Cells counted', 180, { min: 0 }), num('q', 'Large squares counted', 4, { gt: 0, max: 9 }), num('d', 'Dilution factor', 2, { min: 1 }), num('x', 'Dead (stained) cells', 9, { min: 0 }), pos('v', 'Volume of the suspension (ml)', 5), pos('w', 'Cells wanted', 1000000)],
    ({ n }) => {
      if (n.x > n.c) throw new Error('There are more dead cells than cells counted.');
      const all = (n.c / n.q) * n.d * 1e4;
      const live = ((n.c - n.x) / n.q) * n.d * 1e4;
      return { rows: [['Living cells per ml', live], ['All cells per ml', all], ['Alive', n.c ? percent((live / all) * 100, 1) : '–'], ['Living cells in all', live * n.v], ['Take for the cells wanted', live ? unit((n.w / live) * 1000, 'µl', 1) : '–']], note: live && n.w > live * n.v ? 'There are not that many living cells in the suspension.' : n.c && n.c < 100 ? 'Count at least 100 cells. With fewer, chance makes the result uncertain by more than 10%.' : undefined };
    },
    {
      seo: 'Cell Counting Calculator: Hemocytometer',
      intro: 'Work out cells per millilitre, the share alive and the volume to take from a count in a Neubauer chamber, with dilution and trypan blue staining.',
      notes: ['Cells per ml = cells ÷ large squares × dilution × 10,000. One large square holds 0.1 µl.', 'Mixing one to one with trypan blue is a dilution of 2.', 'Count cells on two of the four sides of a square only.'],
      example: '180 cells, 9 dead, 4 squares, 1:2\n855,000 living cells per ml',
      faq: [['Is it for all chambers?', 'For those 0.1 mm deep with 1 mm squares, such as Neubauer improved.'], ['How many should lie in a square?', '20 to 50. Dilute if there are more.'], ['Which share alive is good?', 'More than 90% for healthy cultures.']],
    }),
  'centrifuge-rcf-calculator': calc(
    [pos('r', 'Radius of the rotor (mm)', 100), pos('n', 'Speed (rpm)', 3000, optional), pos('g', 'Force (× g)', '', optional), pos('t', 'Time (min)', 10), pos('q', 'Radius of another rotor (mm)', '', optional)],
    ({ n }) => {
      known(n, ['n', 'g'], 1, 'either speed or force');
      const k = 1.118e-6;
      const g = nan(n.g) ? k * n.r * n.n ** 2 : n.g;
      const rpm = nan(n.n) ? Math.sqrt(n.g / (k * n.r)) : n.n;
      const rows: Rows = [['Force', unit(g, '× g', 1)], ['Speed', unit(rpm, 'rpm', 0)], ['Speed at the rim', unit((2 * Math.PI * n.r * rpm) / 60000, 'm/s', 1)], ['Force times time', unit(g * n.t, 'g·min', 0)]];
      if (!nan(n.q)) rows.push(['Speed for the same force in the other rotor', unit(Math.sqrt(g / (k * n.q)), 'rpm', 0)]);
      return { rows };
    },
    {
      seo: 'RCF to RPM Calculator for Centrifuges',
      intro: 'Turn centrifuge speed into relative force (× g) and back from the radius of the rotor, and find the speed that gives the same force in another rotor.',
      notes: ['RCF = 1.118 × 10⁻⁶ × radius in mm × rpm².', 'Measure from the axle to the bottom of the tube, for the largest force.', 'Protocols should name × g, since rpm means nothing without the rotor.'],
      example: '100 mm, 3,000 rpm\n1,006.2 × g',
      faq: [['Twice the speed gives how much force?', 'Four times as much.'], ['What does it take to spin down cells?', 'Around 300 × g for 5 minutes for mammalian cells and 4,000 × g for bacteria.'], ['What happens above the limit of the rotor?', 'It can burst. Never exceed the speed printed on it.']],
    }),
  'osmotic-pressure-calculator': calc(
    [pos('m', 'Concentration (mol/l)', 0.154), select('i', 'Substance', [['1', 'Does not split (sugar, urea)'], ['2', 'Splits in two (NaCl)'], ['3', 'Splits in three (CaCl₂)'], ['4', 'Splits in four (AlCl₃)']], '2'), num('o', 'Osmotic coefficient', 0.93, { gt: 0, max: 2 }), num('t', 'Temperature (°C)', 37, { gt: -273.15 })],
    ({ n, s }) => {
      const osm = n.m * Number(s.i) * n.o;
      const bar = osm * 0.0831446262 * (n.t + 273.15);
      return { rows: [['Osmotic pressure', unit(bar, 'bar', 3)], ['In atmospheres', unit(bar / 1.01325, 'atm', 3)], ['In mmHg', unit(bar * 750.061683, 'mmHg', 0)], ['Osmolarity', unit(osm * 1000, 'mosm/l', 1)], ['Height of water it lifts', unit(bar * 10.1972, 'm', 1)], ['Compared with blood', osm < 0.275 ? 'Hypotonic: cells swell' : osm > 0.3 ? 'Hypertonic: cells shrink' : 'Isotonic']] };
    },
    {
      seo: 'Osmotic Pressure Calculator and Osmolarity',
      intro: 'Find the osmotic pressure and osmolarity of a solution from concentration and temperature, and see whether it is isotonic with human blood.',
      notes: ['Van ’t Hoff: Π = i × φ × c × R × T.', 'The coefficient φ corrects for ions that hold each other: 0.93 for salt near 0.15 mol/l, and 1 for dilute sugar.', 'Blood has 275 to 300 mosm/l.'],
      example: '0.154 mol/l NaCl, 37 °C\n7.386 bar',
      faq: [['Why is saline 0.9%?', 'That is 0.154 mol/l, which has about the same osmolarity as blood.'], ['What does reverse osmosis need?', 'More pressure than the osmotic one: about 27 bar for sea water, and 55 to 70 in practice.'], ['Does it hold for strong solutions?', 'Only roughly above 0.5 mol/l.']],
    }),
  'shannon-diversity-index-calculator': {
    fields: [area('l', 'Species and counts', 'Oak 45\nBeech 30\nBirch 15\nPine 10', { hint: 'One on each line, with the number at the end.' })],
    run: ({ s }) => {
      const list = s.l.split('\n').filter((l) => l.trim()).map((l, i): [string, number] => { const m = /^(.*?)[\s,;:\t]*(\d+(?:\.\d+)?)\s*$/.exec(l); if (!m) throw new Error(`Line ${i + 1} has no number at the end.`); return [m[1].trim().slice(0, 60) || `Species ${i + 1}`, Number(m[2])]; }).filter(([, n]) => n > 0);
      if (!list.length) throw new Error('Enter at least one species with a count above zero.');
      const N = list.reduce((a, [, n]) => a + n, 0);
      if (!Number.isFinite(N)) throw new Error('The counts are too large.');
      const p = list.map(([, n]) => n / N);
      const H = Math.max(0, -p.reduce((a, x) => a + x * Math.log(x), 0));
      const D = p.reduce((a, x) => a + x * x, 0);
      return { rows: [['Shannon index H′', fix(H, 4)], ['Evenness J′', list.length > 1 ? fix(H / Math.log(list.length), 4) : '–'], ['Effective number of species', fix(Math.exp(H), 2)], ['Simpson index 1 - D', fix(1 - D, 4)], ['Inverse Simpson 1/D', fix(1 / D, 2)], ['Species', list.length], ['Individuals', N]], table: { caption: 'Shares', head: ['Species', 'Count', 'Share', '-p ln p'], rows: list.slice(0, 500).map(([l, n]): Cell[] => [l, n, percent((n / N) * 100, 2), fix(-(n / N) * Math.log(n / N) || 0, 4)]) } };
    },
    about: {
      seo: 'Shannon Diversity Index Calculator with Simpson',
      intro: 'Work out the Shannon and Simpson diversity of a community from species counts, with evenness and the effective number of species, in one step.',
      notes: ['H′ = -Σ p × ln p, where p is the share of each species.', 'Evenness is H′ ÷ ln(species) and reaches 1 when all are equally common.', 'The effective number says how many equally common species would be just as diverse.'],
      example: '45, 30, 15, 10\nH′ = 1.2353',
      faq: [['What are usual values?', 'Between 1.5 and 3.5 in ecology, rarely above 4.'], ['Which logarithm is used?', 'The natural one. With log₂, divide by 0.6931.'], ['Shannon or Simpson?', 'Shannon weighs rare species more, Simpson the common ones.']],
    },
  },
  'restriction-site-finder': {
    lead: 'Enzymes that cut',
    fields: [area('q', 'DNA sequence', 'ATGGAATTCCGGATCCAAGCTTGCGGCCGCTCGAGGATATCTGCAGCCCGGGTAA'), select('e', 'Enzymes', [['*', 'All 24'], ...ENZYMES.map(([n, x]): [string, string] => [n, `${n} (${x})`])]), check('c', 'The DNA is a ring (plasmid)')],
    run: ({ s, b }) => {
      const q = bases(s.q, 'DNA sequence');
      const list = ENZYMES.filter(([n]) => s.e === '*' || s.e === n);
      // The search runs over the joint of a ring.
      const long = b.c ? q + q.slice(0, 7) : q;
      const out = list.map(([name, site]) => {
        const cut = site.indexOf('^');
        const re = new RegExp(`(?=${site.replace('^', '').replace('N', '[ACGT]')})`, 'g');
        const at = [...long.matchAll(re)].map((m) => m.index).filter((i) => i < q.length).map((i) => ((i + cut - 1) % q.length) + 1).sort((x, y) => x - y);
        const ends = at.length ? (b.c ? at.map((x, i) => (at[(i + 1) % at.length] - x + q.length) % q.length || q.length) : [at[0], ...at.slice(1).map((x, i) => x - at[i]), q.length - at[at.length - 1]]) : [q.length];
        return { name, site, at, ends: ends.sort((x, y) => y - x) };
      });
      const hit = out.filter((o) => o.at.length);
      const brief = (l: number[]) => `${l.slice(0, 40).join(', ')}${l.length > 40 ? ' …' : ''}`;
      return { rows: [['Length', unit(q.length, 'bp')], ['Enzymes that cut', hit.length], ['Cut once', hit.filter((o) => o.at.length === 1).map((o) => o.name).join(', ') || 'none'], ['Do not cut', out.filter((o) => !o.at.length).map((o) => o.name).join(', ') || 'none']], ...(hit.length && { table: { caption: 'Cuts', head: ['Enzyme', 'Site', 'Cuts after base', 'Fragments (bp)'], rows: hit.map((o): Cell[] => [o.name, o.site, brief(o.at), brief(o.ends)]) } }) };
    },
    about: {
      seo: 'Restriction Site Finder: Enzyme Cutter Online',
      intro: 'Find where 24 common restriction enzymes cut a DNA sequence, with the fragments of a digest, for linear DNA and plasmids, in your browser.',
      notes: ['The mark ^ shows the cut in the upper strand. “Cuts after base” counts from 1.', 'All sites read the same on both strands, so one search finds them all.', 'Methylation is left out. It blocks ClaI, XbaI and others in some places.'],
      example: 'ATGGAATTCC with EcoRI\ncut after base 4',
      faq: [['How often does an enzyme cut?', 'A site of six bases comes once in 4,096 on average, one of four once in 256.'], ['Is my sequence sent anywhere?', 'No, it stays in your browser.'], ['Which enzymes fit together?', 'Those with equal ends, such as BamHI and BglII, or XhoI and SalI.']],
    },
  },
  'sequence-alignment-tool': {
    fields: [area('a', 'First sequence', 'GATTACA', { rows: 3 }), area('b', 'Second sequence', 'GCATGCU', { rows: 3 }), select('t', 'Alignment', [['g', 'Global, end to end (Needleman-Wunsch)'], ['l', 'Local, best part (Smith-Waterman)']]), num('m', 'Match', 1, { min: 0, max: 100 }), num('x', 'Mismatch', -1, { min: -100, max: 0 }), num('g', 'Gap', -1, { min: -100, max: 0, hint: 'For each missing letter.' })],
    run: ({ n, s }) => {
      const clean = (q: string, w: string) => { const r = q.replace(/^>.*$/gm, '').replace(/[\s\d*]/g, '').toUpperCase(); if (!r) throw new Error(`Enter the ${w} sequence.`); if (/[^A-Z-]/.test(r)) throw new Error(`The ${w} sequence may hold letters only.`); if (r.length > 3000) throw new Error('Enter at most 3,000 letters each.'); return r.replace(/-/g, ''); };
      const [a, b] = [clean(s.a, 'first'), clean(s.b, 'second')];
      const [N, M, loc] = [a.length, b.length, s.t === 'l'];
      const W = M + 1;
      const F = new Float64Array((N + 1) * W);
      if (!loc) { for (let i = 1; i <= N; i++) F[i * W] = i * n.g; for (let j = 1; j <= M; j++) F[j] = j * n.g; }
      let [best, at] = [0, 0];
      for (let i = 1; i <= N; i++) for (let j = 1; j <= M; j++) { const k = i * W + j; F[k] = Math.max(F[k - W - 1] + (a[i - 1] === b[j - 1] ? n.m : n.x), F[k - W] + n.g, F[k - 1] + n.g, loc ? 0 : -Infinity); if (F[k] > best) [best, at] = [F[k], k]; }
      let k = loc ? at : N * W + M;
      const score = F[k];
      const eq = (x: number, y: number) => Math.abs(x - y) < 1e-9;
      let [x, y, z, same] = ['', '', '', 0];
      let [i, j] = [Math.floor(k / W), k % W];
      while (loc ? F[k] > 0 : i > 0 || j > 0) {
        const hit = i > 0 && j > 0 && a[i - 1] === b[j - 1];
        if (i > 0 && j > 0 && eq(F[k], F[k - W - 1] + (hit ? n.m : n.x))) { x = a[i - 1] + x; y = b[j - 1] + y; z = (hit ? '|' : '.') + z; if (hit) same++; i--; j--; }
        else if (i > 0 && eq(F[k], F[k - W] + n.g)) { x = a[i - 1] + x; y = `-${y}`; z = ` ${z}`; i--; }
        else { x = `-${x}`; y = b[j - 1] + y; z = ` ${z}`; j--; }
        k = i * W + j;
      }
      if (!x) throw new Error('The two have nothing in common with these scores.');
      const parts: string[] = [];
      for (let p = 0; p < x.length; p += 60) parts.push([x, z, y].map((l) => l.slice(p, p + 60)).join('\n'));
      const gaps = [...x + y].filter((c) => c === '-').length;
      return { rows: [['Score', score], ['Identical', `${same} of ${x.length} (${fix((same / x.length) * 100, 1)}%)`], ['Gaps', gaps], ...(loc ? [['Starts at', `${i + 1} in the first, ${j + 1} in the second`] as [string, Cell]] : [])], text: parts.join('\n\n'), textLabel: 'Alignment', file: 'alignment.txt' };
    },
    about: {
      seo: 'Sequence Alignment Tool: Global and Local',
      intro: 'Align two DNA, RNA or protein sequences end to end or by their best matching part, with your own scores, and see identity, gaps and the alignment.',
      notes: ['The global method is that of Needleman and Wunsch (1970), the local one that of Smith and Waterman (1981).', 'A bar marks equal letters, a dot unequal ones.', 'Several alignments can share the best score. One of them is shown.'],
      example: 'GATTACA and GCATGCU\nscore 0',
      faq: [['Global or local?', 'Global for sequences of similar length, local to find a common part in long ones.'], ['Does it use BLOSUM?', 'No, only one score for equal and one for unequal letters.'], ['How long may they be?', '3,000 letters each. That takes less than a second.']],
    },
  },

  /* ---- Earth and sky ---- */
  'escape-velocity-calculator': calc(
    [select('b', 'Body', [['5.9722e24|6371', 'Earth'], ['7.342e22|1737.4', 'Moon'], ['6.4171e23|3389.5', 'Mars'], ['3.3011e23|2439.7', 'Mercury'], ['4.8675e24|6051.8', 'Venus'], ['1.89813e27|69911', 'Jupiter'], ['5.6834e26|58232', 'Saturn'], ['8.6813e25|25362', 'Uranus'], ['1.02409e26|24622', 'Neptune'], ['1.303e22|1188.3', 'Pluto'], ['1.98847e30|695700', 'Sun'], ['x', 'Another']]), pos('m', 'Mass (10²⁴ kg)', 5.9722, { when: (r) => r.b === 'x' }), pos('r', 'Radius (km)', 6371, { when: (r) => r.b === 'x' }), num('h', 'Height above the ground (km)', 0, { min: 0 })],
    ({ n, s }) => {
      const [M, R] = s.b === 'x' ? [n.m * 1e24, n.r * 1000] : s.b.split('|').map((x, i) => Number(x) * (i ? 1000 : 1));
      const r = R + n.h * 1000;
      const mu = 6.6743e-11 * M;
      const v = Math.sqrt((2 * mu) / r);
      if (v >= 299792458) throw new Error('Nothing escapes from here: this would be a black hole.');
      return { rows: [['Escape velocity', unit(v / 1000, 'km/s', 3)], ['In km/h', unit(v * 3.6, 'km/h', 0)], ['Speed of a circular orbit', unit(v / Math.SQRT2 / 1000, 'km/s', 3)], ['Gravity there', unit(mu / r ** 2, 'm/s²', 3)], ['Compared with the ground on Earth', unit(mu / r ** 2 / 9.80665, 'g', 3)], ['Energy for each kilogram', si((v * v) / 2, 'J')]] };
    },
    {
      seo: 'Escape Velocity Calculator: Planets and Moons',
      intro: 'Find the speed needed to leave the Earth, the Moon, the planets or any body for good, with orbital speed and gravity at the ground or at a height.',
      notes: ['v = √(2 × G × M ÷ r). A circular orbit needs 1 ÷ √2 of it.', 'Air and the turning of the planet are left out.', 'For the gas giants, the mean radius stands for the ground.'],
      example: 'Earth, at the ground\n11.186 km/s',
      faq: [['Must a rocket really reach this speed?', 'Only without an engine. With steady thrust it could leave at any speed.'], ['Does the mass of the rocket matter?', 'Not for the speed, but very much for the fuel.'], ['Why has the Moon no air?', 'Warm gas molecules are faster than its 2.4 km/s often enough to get away.']],
    }),
  'roche-limit-calculator': calc(
    [pos('R', 'Radius of the planet (km)', 6371), pos('a', 'Density of the planet (kg/m³)', 5514), pos('b', 'Density of the moon (kg/m³)', 3344)],
    ({ n }) => {
      const q = Math.cbrt(n.a / n.b);
      const [rigid, fluid] = [1.25992 * n.R * q, 2.44 * n.R * q];
      return { rows: [['For a rigid moon', unit(rigid, 'km', 0)], ['For a liquid moon', unit(fluid, 'km', 0)], ['In planet radii', `${fix(rigid / n.R, 3)} to ${fix(fluid / n.R, 3)}`], ['Height above the ground, rigid', rigid > n.R ? unit(rigid - n.R, 'km', 0) : 'Below the ground: it would crash whole']] };
    },
    {
      seo: 'Roche Limit Calculator: When Moons Break Up',
      intro: 'Find how close a moon can come to its planet before the tides tear it apart, for a rigid and for a liquid moon, from radius and densities.',
      notes: ['Rigid: d = 1.26 × R × ∛(density of planet ÷ density of moon). Liquid: 2.44 in place of 1.26.', 'Real moons lie between the two.', 'Small bodies are held together by their own strength, so satellites are not torn apart.'],
      example: 'Earth and Moon\n9,483 km to 18,365 km',
      faq: [['Do the rings of Saturn lie inside it?', 'Yes, nearly all of them. The ice there cannot gather into a moon.'], ['Will our Moon ever get there?', 'It moves away by 3.8 cm a year, so not in the foreseeable future.'], ['Which moon is next?', 'Phobos sinks towards Mars and will break up in some 40 million years.']],
    }),
  'habitable-zone-calculator': calc(
    [pos('l', 'Brightness of the star (Sun = 1)', 1, optional), pos('m', 'Or its mass (Sun = 1)', '', optional), num('d', 'Distance of the planet (AU)', 1, optional), num('a', 'Albedo of the planet', 0.3, { min: 0, max: 0.99 })],
    ({ n }) => {
      known(n, ['l', 'm'], 1, 'either brightness or mass');
      const m = n.m;
      const L = nan(n.l) ? (m < 0.43 ? 0.23 * m ** 2.3 : m < 2 ? m ** 4 : m < 55 ? 1.4 * m ** 3.5 : 32000 * m) : n.l;
      const [i, o] = [Math.sqrt(L / 1.1), Math.sqrt(L / 0.53)];
      const rows: Rows = [['Inner edge', unit(i, 'AU', 3)], ['Outer edge', unit(o, 'AU', 3)], ['Brightness', unit(L, '× Sun', 4)], ['Same light as on Earth at', unit(Math.sqrt(L), 'AU', 3)]];
      if (!nan(n.d)) rows.push(['The planet is', n.d < i ? 'Too hot' : n.d > o ? 'Too cold' : 'Inside the zone'], ['Its temperature without greenhouse gases', unit(278.5 * (L * (1 - n.a)) ** 0.25 / Math.sqrt(n.d) - 273.15, '°C', 1)]);
      return { rows };
    },
    {
      seo: 'Habitable Zone Calculator for Any Star',
      intro: 'Find the zone around a star where water could be liquid, from its brightness or mass, and see whether a planet lies inside and how warm it would be.',
      notes: ['Inner edge √(L ÷ 1.1) and outer edge √(L ÷ 0.53), in units of the distance Earth to Sun.', 'If you give the mass, the brightness follows from the usual mass-luminosity rule.', 'The Earth would have -18 °C without greenhouse gases. With them it has +15.'],
      example: 'Sun\n0.953 to 1.374 AU',
      faq: [['Does life exist there?', 'Nobody knows. The zone only says that water could be liquid with the right air.'], ['Is Mars inside?', 'With these edges just outside, with more hopeful ones inside.'], ['Can moons further out have water?', 'Yes, below ice, warmed by tides, as on Europa.']],
    }),
  'drake-equation-calculator': calc(
    [pos('R', 'New stars a year', 2), num('p', 'Share with planets (%)', 100, { min: 0, max: 100 }), num('n', 'Habitable planets each', 0.4, { min: 0 }), num('l', 'Share where life begins (%)', 10, { min: 0, max: 100 }), num('i', 'Share where it becomes intelligent (%)', 1, { min: 0, max: 100 }), num('c', 'Share that sends signals (%)', 10, { min: 0, max: 100 }), pos('L', 'Years they do so', 10000)],
    ({ n }) => {
      const N = n.R * (n.p / 100) * n.n * (n.l / 100) * (n.i / 100) * (n.c / 100) * n.L;
      const birth = N / n.L;
      // Spread evenly over a disc 100,000 light-years wide.
      const d = N > 0 ? 50000 / Math.sqrt(N) : 0;
      return { rows: [['Civilisations in the Milky Way now', Number(N.toPrecision(4))], ['A new one every', birth ? unit(Number((1 / birth).toPrecision(4)), 'years') : 'Never'], ['Distance to the next', N >= 1 ? unit(Number(d.toPrecision(3)), 'light-years') : 'We are probably alone'], ['Chance that there is at least one', percent((1 - Math.exp(-N)) * 100, 2)]] };
    },
    {
      seo: 'Drake Equation Calculator: Are We Alone?',
      intro: 'Try your own values in the Drake equation and see how many civilisations might be sending signals in our galaxy now, and how far the next one is.',
      notes: ['N = R × fp × ne × fl × fi × fc × L, by Frank Drake in 1961.', 'The first three values are known fairly well. The others are guesses over many powers of ten.', 'The distance assumes that they are spread evenly over the disc of the galaxy.'],
      example: '2, 100%, 0.4, 10%, 1%, 10%, 10,000 years\n0.8',
      faq: [['What did Drake himself get?', 'Between 1,000 and 100,000,000.'], ['What is the Fermi paradox?', 'If there are many, why have we seen none?'], ['Which value matters most?', 'All equally, but the lifetime is the least known.']],
    }),
  'standard-atmosphere-calculator': calc(
    [num('h', 'Altitude (m)', 3000, { min: -5000, max: 47000 }), num('t', 'Deviation from standard (°C)', 0, { min: -60, max: 60 })],
    ({ n }) => {
      const LAY: [number, number][] = [[0, -0.0065], [11000, 0], [20000, 0.001], [32000, 0.0028]];
      let [T, p] = [288.15, 101325];
      const k = 9.80665 / 287.05287;
      for (let i = 0; i < 4; i++) {
        const [h0, l] = LAY[i];
        const top = Math.min(n.h, LAY[i + 1]?.[0] ?? 47000);
        const dh = top - h0;
        if (dh > 0 || i === 0) { p *= l ? (1 + (l * dh) / T) ** (-k / l) : Math.exp((-k * dh) / T); T += l * dh; }
        if (n.h <= top) break;
      }
      const real = T + n.t;
      if (real <= 0) throw new Error('This would be below absolute zero.');
      const rho = p / (287.05287 * real);
      const a = Math.sqrt(1.4 * 287.05287 * real);
      return { rows: [['Pressure', unit(p / 100, 'hPa', 2)], ['Temperature', unit(real - 273.15, '°C', 2)], ['Density', unit(rho, 'kg/m³', 4)], ['Oxygen compared with sea level', percent((p / 101325) * 100, 1)], ['Speed of sound', unit(a, 'm/s', 1)], ['Pressure in mmHg', unit(p / 133.322387, 'mmHg', 1)], ['In inches of mercury', unit(p / 3386.38867, 'inHg', 2)], ['In feet', unit(n.h / 0.3048, 'ft', 0)]] };
    },
    {
      seo: 'Standard Atmosphere Calculator: Pressure by Altitude',
      intro: 'Find air pressure, temperature, density, oxygen and speed of sound at any altitude up to 47 km in the international standard atmosphere (ISA).',
      notes: ['Up to 11 km it gets 6.5 °C colder with each kilometre. Then it stays at -56.5 °C up to 20 km.', 'Real weather differs. The field for the deviation changes temperature, density and sound.', 'Altitudes are geopotential heights. The difference to true ones is 5 m at 5,500 m.'],
      example: '3,000 m\n701.09 hPa, -4.5 °C',
      faq: [['How much oxygen is there on Everest?', 'About a third of that at sea level.'], ['Is there less oxygen in the air up there?', 'The share stays at 21%, but all the air is thinner.'], ['What pressure is in an airliner?', 'As at 1,800 to 2,400 m.']],
    }),
  'air-density-calculator': calc(
    [num('t', 'Temperature (°C)', 25, { min: -90, max: 60 }), pos('p', 'Pressure at the place (hPa)', 1013.25), num('h', 'Relative humidity (%)', 50, { min: 0, max: 100 })],
    ({ n }) => {
      const T = n.t + 273.15;
      const es = 6.112 * Math.exp((17.62 * n.t) / (243.12 + n.t));
      const e = (es * n.h) / 100;
      if (e >= n.p) throw new Error('The pressure is lower than that of the water vapour.');
      const rho = ((n.p - e) * 100) / (287.058 * T) + (e * 100) / (461.495 * T);
      const da = (1 - (rho / 1.225) ** (1 / 4.2558797)) / 2.25577e-5;
      return { rows: [['Density', unit(rho, 'kg/m³', 4)], ['Compared with the standard', percent((rho / 1.225) * 100, 2)], ['Density altitude', unit(da, 'm', 0)], ['In feet', unit(da / 0.3048, 'ft', 0)], ['Water in a cubic metre', unit(((e * 100) / (461.495 * T)) * 1000, 'g', 2)], ['Dry air at the same pressure', unit((n.p * 100) / (287.058 * T), 'kg/m³', 4)]] };
    },
    {
      seo: 'Air Density Calculator with Humidity and Altitude',
      intro: 'Work out the density of air from temperature, pressure and humidity, with the density altitude that pilots, drone fliers and racers need.',
      notes: ['Dry air and water vapour are added up, each by the gas law. The vapour pressure follows the formula by Magnus.', 'Enter the real pressure at the place, not the one of the weather report, which is reduced to sea level.', 'Humid air is lighter than dry air, since water molecules are lighter than nitrogen.'],
      example: '25 °C, 1,013.25 hPa, 50%\n1.177 kg/m³',
      faq: [['What is density altitude?', 'The height in the standard atmosphere with the same density. On hot days it lies far above the real one.'], ['Does a ball fly further in warm air?', 'Yes, about 1% for every 3 °C.'], ['How do I find the pressure at my place?', 'With the standard atmosphere calculator, or a phone with a barometer.']],
    }),
  'absolute-humidity-calculator': calc(
    [num('t', 'Temperature (°C)', 20, { min: -45, max: 60 }), num('h', 'Relative humidity (%)', 60, { min: 0, max: 100 }), num('u', 'Temperature after warming or cooling (°C)', 5, { min: -45, max: 60 }), pos('v', 'Room (m³)', 50)],
    ({ n }) => {
      const es = (t: number) => 6.112 * Math.exp((17.62 * t) / (243.12 + t));
      const g = (e: number, t: number) => (216.679 * e) / (t + 273.15);
      const e = (es(n.t) * n.h) / 100;
      const rh = (e / es(n.u)) * 100;
      return { rows: [['Water in a cubic metre', unit(g(e, n.t), 'g', 2)], ['At most possible', unit(g(es(n.t), n.t), 'g', 2)], ['Water in the room', unit((g(e, n.t) * n.v) / 1000, 'l', 3)], ['Vapour pressure', unit(e, 'hPa', 2)], ['Mixing ratio at 1013 hPa', unit((622 * e) / (1013.25 - e), 'g/kg', 2)], [`Relative humidity at ${showNumber(n.u)} °C`, rh > 100 ? '100%, and water condenses' : percent(rh, 1)]] };
    },
    {
      seo: 'Absolute Humidity Calculator: Grams per m³',
      intro: 'Turn temperature and relative humidity into grams of water in each cubic metre, and see what happens when that air is warmed or cooled.',
      notes: ['The vapour pressure follows the formula by Magnus and the grams the gas law.', 'Compare the grams outside and inside to know whether airing will dry a cellar.', 'Warm air can hold about 7% more water for each degree.'],
      example: '20 °C, 60%\n10.36 g/m³',
      faq: [['When should I air the cellar?', 'When the air outside holds fewer grams than that inside. In summer mostly at night.'], ['Why is heated air dry in winter?', 'Cold air holds little water. Warmed, the same grams are a small share.'], ['What is comfortable?', '40 to 60% at 20 to 22 °C.']],
    }),
  'shadow-length-calculator': calc(
    [pos('h', 'Height (m)', 10, optional), pos('l', 'Shadow (m)', '', optional), num('a', 'Height of the sun (°)', 35, { optional: true, gt: 0, max: 90 }), num('s', 'Slope of the ground (°)', 0, { min: -45, max: 45, hint: 'Positive if the ground rises along the shadow.' })],
    ({ n }) => {
      known(n, ['h', 'l', 'a'], 2, 'two of height, shadow and height of the sun');
      const s = (n.s * Math.PI) / 180;
      const a = nan(n.a) ? Math.atan2(n.h - n.l * Math.sin(s), n.l * Math.cos(s)) : (n.a * Math.PI) / 180;
      const down = Math.sin(a) * Math.cos(s) + Math.cos(a) * Math.sin(s);
      if (a <= 0 || down <= 1e-9) throw new Error('With these values the shadow never ends.');
      const l = nan(n.l) ? (n.h * Math.cos(a)) / down : n.l;
      const h = nan(n.h) ? (n.l * down) / Math.max(1e-12, Math.cos(a)) : n.h;
      return { rows: [['Shadow along the ground', unit(l, 'm', 3)], ['Height', unit(h, 'm', 3)], ['Height of the sun', unit((a * 180) / Math.PI, '°', 2)], ['Shadow for each metre of height', unit(l / h, 'm', 3)]] };
    },
    {
      seo: 'Shadow Length Calculator: Trees and Buildings',
      intro: 'Find how long a shadow is from height and sun angle, or the height of a tree or building from its shadow, on level or on sloping ground.',
      notes: ['On level ground: shadow = height ÷ tan(height of the sun).', 'To measure a tree without angles: tree = its shadow × height of a stick ÷ shadow of the stick.', 'The sunrise and sunset calculator tells how high the sun stands at noon.'],
      example: '10 m, sun at 35°\n14.281 m',
      faq: [['When is the shadow as long as the thing?', 'With the sun at 45°.'], ['How far apart should solar panels stand?', 'Take the height of the sun at noon on 21 December.'], ['Why is the edge of a shadow blurred?', 'The sun is half a degree wide, so the edge fades over about 1% of the distance.']],
    }),
};
export default specs;
