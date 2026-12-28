import { check, fix, num, percent, pos, select, showNumber, text, unit, type Cell, type Specs } from './engine';
import { known, ok, optional, si } from './science';
import { tidy } from '../utils/numberInput';

const C = 299792458;
const H = 6.62607015e-34;
const HBAR = H / (2 * Math.PI);
const EV = 1.602176634e-19;
const KB = 1.380649e-23;
const SIGMA = 5.670374419e-8;
const BIG_G = 6.6743e-11;
const SUN = 1.98847e30;
const AU = 149597870700;
const LY = 9460730472580800;
const YEAR = 31557600;
const g0 = 9.80665;
const nan = Number.isNaN;
const rad = (d: number) => (d * Math.PI) / 180;

/** 1.23 × 10⁻³⁴ kg, for sizes beyond the usual prefixes. */
const sci = (v: number, u = '', d = 5): Cell => {
  ok(v);
  const a = Math.abs(v);
  if (a === 0 || (a >= 1e-3 && a < 1e7)) return { show: `${showNumber(Number(v.toPrecision(Math.max(d, Math.floor(Math.log10(a || 1)) + 1))))}${u && ` ${u}`}`, copy: String(tidy(v)) };
  const [m, e] = v.toExponential(d - 1).split('e');
  const up = [...e.replace('+', '')].map((c) => (c === '-' ? '⁻' : '⁰¹²³⁴⁵⁶⁷⁸⁹'[Number(c)])).join('');
  return { show: `${Number(m)} × 10${up}${u && ` ${u}`}`, copy: String(tidy(v)) };
};
const span = (s: number): Cell => (s < 120 ? si(s, 's') : s < 7200 ? unit(s / 60, 'minutes', 2) : s < 172800 ? unit(s / 3600, 'hours', 2) : s < 2 * YEAR ? unit(s / 86400, 'days', 2) : sci(s / YEAR, 'years'));
/** Kilometres up to a million, then astronomical units, then light-years. */
const far = (m: number): Cell => (m < 1 ? si(m, 'm') : m < 1000 ? unit(m, 'm', 2) : m < 1e10 ? unit(m / 1000, 'km', 3) : m < 0.05 * LY ? sci(m / AU, 'AU') : sci(m / LY, 'light-years'));
const colourOf = (nm: number) => (nm < 380 ? 'Ultraviolet' : nm < 450 ? 'Violet' : nm < 485 ? 'Blue' : nm < 500 ? 'Cyan' : nm < 565 ? 'Green' : nm < 590 ? 'Yellow' : nm < 625 ? 'Orange' : nm <= 750 ? 'Red' : 'Infrared');

const specs: Specs = {
  'doppler-effect-calculator': {
    fields: [select('m', 'Waves', [['s', 'Sound'], ['l', 'Light']]), pos('f', 'Frequency sent (Hz)', 440, { when: (r) => r.m === 's' }), num('vs', 'Source speed towards you (m/s)', 30, { hint: 'Negative if it moves away.', when: (r) => r.m === 's' }), num('vo', 'Your speed towards the source (m/s)', 0, { when: (r) => r.m === 's' }), pos('c', 'Speed of sound (m/s)', 343, { when: (r) => r.m === 's' }), pos('w', 'Wavelength sent (nm)', 656.28, { when: (r) => r.m === 'l' }), num('b', 'Speed away from you (km/s)', 30000, { min: -299792, max: 299792, hint: 'Negative if it comes closer.', when: (r) => r.m === 'l' })],
    run: ({ n, s }) => {
      if (s.m === 'l') {
        const b = (n.b * 1000) / C;
        const k = Math.sqrt((1 + b) / (1 - b));
        const w = n.w * k;
        return { rows: [['Wavelength received', unit(w, 'nm', 3)], ['Redshift z', showNumber(tidy(Number((k - 1).toPrecision(6))))], ['Shift', b === 0 ? 'None' : b > 0 ? 'Towards red' : 'Towards blue'], ['Share of light speed', percent(Math.abs(b) * 100, 4)], ['Colour', `${colourOf(n.w)} to ${colourOf(w).toLowerCase()}`]] };
      }
      if (Math.abs(n.vs) >= n.c) throw new Error('The source is as fast as sound or faster. It makes a shock wave, and this formula does not apply.');
      if (n.vo <= -n.c) throw new Error('You move away as fast as the sound, so it never reaches you.');
      const f = (n.f * (n.c + n.vo)) / (n.c - n.vs);
      const after = (n.f * (n.c - n.vo)) / (n.c + n.vs);
      return { rows: [['Frequency you hear', unit(f, 'Hz', 3)], ['Change', percent((f / n.f - 1) * 100, 2)], ['In semitones', fix(12 * Math.log2(f / n.f), 2)], ['After passing by', n.vo < n.c ? unit(after, 'Hz', 3) : 'Not heard'], ['Wavelength in the air', si((n.c - n.vs) / n.f, 'm')]] };
    },
    about: {
      seo: 'Doppler Effect Calculator: Sound and Light',
      intro: 'A Doppler effect calculator for sound and light that gives the pitch of a passing siren or the redshift of a star from speed and frequency.',
      notes: ['For sound, f′ = f × (c + your speed) ÷ (c − source speed), with both speeds counted as positive when moving closer.', 'For light, the relativistic formula is used, so it holds for any speed below c.', 'Speeds are along the line between the two. A siren that passes at a distance slides from one pitch to the other.'],
      example: '440 Hz, 30 m/s towards you\n482.173 Hz',
      faq: [['Why does a siren drop in pitch as it passes?', 'The waves are squeezed while it comes closer and stretched when it moves away.'], ['What is redshift?', 'The stretching of light from objects that move away. It showed that the universe expands.'], ['What happens at the speed of sound?', 'The waves pile up into a shock wave, heard as a sonic boom.']],
    },
  },
  'black-hole-calculator': {
    fields: [pos('m', 'Mass', 10), select('u', 'Unit', [[String(SUN), 'Solar masses'], ['5.9722e24', 'Earth masses'], ['1', 'kg']])],
    run: ({ n, s }) => {
      const m = n.m * Number(s.u);
      const r = (2 * BIG_G * m) / C ** 2;
      const T = (HBAR * C ** 3) / (8 * Math.PI * BIG_G * m * KB);
      const life = (5120 * Math.PI * BIG_G ** 2 * m ** 3) / (HBAR * C ** 4);
      const g = C ** 4 / (4 * BIG_G * m);
      return { rows: [['Schwarzschild radius', r < 1e-12 ? sci(r, 'm') : far(r)], ['Diameter', 2 * r < 1e-12 ? sci(2 * r, 'm') : far(2 * r)], ['Average density', sci(m / ((4 / 3) * Math.PI * r ** 3), 'kg/m³')], ['Pull at the edge', sci(g / g0, 'g')], ['Tidal pull over 2 m at the edge', sci((2 * BIG_G * m * 2) / r ** 3 / g0, 'g')], ['Innermost stable orbit', 3 * r < 1e-12 ? sci(3 * r, 'm') : far(3 * r)], ['Photon sphere', 1.5 * r < 1e-12 ? sci(1.5 * r, 'm') : far(1.5 * r)], ['Hawking temperature', sci(T, 'K')], ['Time to evaporate', sci(life / YEAR, 'years')], ['Longest fall from edge to centre', sci((Math.PI * r) / 2 / C, 's')]] };
    },
    about: {
      seo: 'Black Hole Calculator: Schwarzschild Radius',
      intro: 'A black hole calculator that turns any mass into its Schwarzschild radius, tidal pull, Hawking temperature, density and time to evaporate.',
      notes: ['The radius is 2GM ÷ c². It grows in step with the mass: about 2.95 km for each solar mass.', 'The numbers are for a black hole that does not spin and has no charge.', 'Tides are stronger at small black holes. At a supermassive one you could cross the edge unharmed.'],
      example: '10 solar masses\n29.533 km',
      faq: [['How small would Earth have to be?', 'About 8.9 mm in radius, the size of a marble.'], ['Can the Sun become a black hole?', 'No, it is too light. It takes a star of roughly 20 solar masses or more.'], ['Do black holes really evaporate?', 'Hawking’s theory says so, but a stellar one would need about 10⁶⁷ years, and it has never been observed.']],
    },
  },
  'orbital-period-calculator': {
    fields: [select('b', 'Around', [['1.32712440018e20', 'Sun'], ['3.986004418e14', 'Earth'], ['4.9048695e12', 'Moon'], ['4.282837e13', 'Mars'], ['1.26686534e17', 'Jupiter'], ['own', 'Another body']]), pos('m', 'Mass (solar masses)', 1, { when: (r) => r.b === 'own' }), num('a', 'Average distance (semi-major axis)', 1, optional), select('u', 'Unit of distance', [[String(AU), 'AU'], ['1000', 'km'], ['1', 'm']]), num('t', 'Period', '', { ...optional, hint: 'Leave blank to work it out.' }), select('tu', 'Unit of period', [[String(YEAR), 'Years'], ['86400', 'Days'], ['3600', 'Hours'], ['60', 'Minutes']]), num('e', 'Eccentricity', 0, { min: 0, max: 0.9999 })],
    run: ({ n, s }) => {
      known(n, ['a', 't'], 1, 'either the distance or the period');
      const mu = s.b === 'own' ? BIG_G * SUN * n.m : Number(s.b);
      const a = nan(n.a) ? Math.cbrt((mu * (n.t * Number(s.tu)) ** 2) / (4 * Math.PI ** 2)) : n.a * Number(s.u);
      const t = 2 * Math.PI * Math.sqrt(a ** 3 / mu);
      const [near, away] = [a * (1 - n.e), a * (1 + n.e)];
      ok(t);
      return { rows: [['Period', span(t)], ['Period in days', sci(t / 86400)], ['Semi-major axis', far(a)], ['In kilometres', sci(a / 1000, 'km')], ['Closest distance', far(near)], ['Farthest distance', far(away)], ['Fastest speed', unit(Math.sqrt(mu * (2 / near - 1 / a)) / 1000, 'km/s', 3)], ['Slowest speed', unit(Math.sqrt(mu * (2 / away - 1 / a)) / 1000, 'km/s', 3)]] };
    },
    about: {
      seo: 'Orbital Period Calculator (Kepler’s Third Law)',
      intro: 'An orbital period calculator after Kepler’s third law: distance to period or period to distance, around the Sun, Earth, planets or any star.',
      notes: ['T² = 4π² × a³ ÷ GM, where a is half the long axis of the ellipse.', 'Distances count from the centre of the body, so add 6,371 km to an altitude above Earth.', 'The mass of the orbiting body is neglected, which is right for planets and satellites but not for double stars.'],
      example: 'Earth, 23.9345 hours\n42,164 km (geostationary)',
      faq: [['How high is a geostationary satellite?', '35,786 km above the ground, or 42,164 km from the centre of Earth.'], ['Does eccentricity change the period?', 'No. Only the semi-major axis matters.'], ['How long is a year on Mars?', 'Enter 1.5237 AU: about 687 days.']],
    },
  },
  'hohmann-transfer-calculator': {
    fields: [select('b', 'Around', [['3.986004418e14|6378.137', 'Earth'], ['1.32712440018e20|0', 'Sun'], ['4.282837e13|3396.2', 'Mars'], ['4.9048695e12|1737.4', 'Moon']]), pos('h1', 'Start: altitude (km)', 400, { hint: 'For the Sun: distance from its centre. 1 AU is 149,597,871 km.' }), pos('h2', 'Target: altitude (km)', 35786)],
    run: ({ n, s }) => {
      const [mu, km] = s.b.split('|').map(Number);
      const [r1, r2] = [(n.h1 + km) * 1000, (n.h2 + km) * 1000];
      const a = (r1 + r2) / 2;
      const v = (r: number, ax: number) => Math.sqrt(mu * (2 / r - 1 / ax));
      const [d1, d2] = [v(r1, a) - v(r1, r1), v(r2, r2) - v(r2, a)];
      const t = Math.PI * Math.sqrt(a ** 3 / mu);
      const T2 = 2 * Math.PI * Math.sqrt(r2 ** 3 / mu);
      ok(t + T2);
      const phase = ((180 - (360 * t) / T2) % 360 + 540) % 360 - 180;
      const kms = (x: number) => unit(x / 1000, 'km/s', 4);
      return { rows: [['Total change of speed', kms(Math.abs(d1) + Math.abs(d2))], ['First burn', kms(d1)], ['Second burn', kms(d2)], ['Travel time', span(t)], ['Speed at the start', kms(v(r1, r1))], ['Speed at the target', kms(v(r2, r2))], ['Lead of the target at launch', unit(phase, '°', 2)]] };
    },
    about: {
      seo: 'Hohmann Transfer Calculator: Delta-v and Time',
      intro: 'A Hohmann transfer calculator that gives both burns, the total delta-v and the travel time between two circular orbits around Earth, Sun, Moon or Mars.',
      notes: ['The transfer is half an ellipse that touches both orbits. It needs the least fuel of any two-burn path in most cases.', 'Burns against the direction of flight are negative.', 'For trips between planets this is the speed relative to the Sun. Leaving and reaching the planets costs extra.'],
      example: 'Earth, 400 km to 35,786 km\n3.854 km/s, 5.29 hours',
      faq: [['How long does a trip to Mars take this way?', 'About 259 days, from 149,597,871 km to 227,939,366 km around the Sun.'], ['Is it always the cheapest way?', 'If the target is more than about 12 times as far out, a three-burn path can be cheaper but takes much longer.'], ['What does the lead angle mean?', 'How far ahead the target must be at launch, so that it is there when you arrive.']],
    },
  },
  'blackbody-radiation-calculator': {
    lead: 'Peak wavelength',
    fields: [num('t', 'Temperature (K)', 5772, optional), num('w', 'Peak wavelength (nm)', '', { ...optional, hint: 'Or enter this to find the temperature.' }), num('e', 'Emissivity', 1, { gt: 0, max: 1 }), pos('a', 'Area (m²)', 1)],
    run: ({ n }) => {
      known(n, ['t', 'w'], 1, 'either the temperature or the peak wavelength');
      const T = nan(n.t) ? 2.897771955e-3 / (n.w * 1e-9) : n.t;
      const w = 2.897771955e-3 / T;
      const M = n.e * SIGMA * T ** 4;
      return { rows: [['Temperature', sci(T, 'K')], ['In Celsius', unit(T - 273.15, '°C', 2)], ['Peak wavelength', si(w, 'm')], ['Peak lies in', w > 1e-3 ? 'Microwaves' : w < 1e-8 ? 'X-rays' : colourOf(w * 1e9)], ['Power per square metre', sci(M, 'W/m²')], ['Total power', sci(M * n.a, 'W')], ['Peak frequency', si(5.878925757e10 * T, 'Hz')], ['Average photon energy', sci((2.701178 * KB * T) / EV, 'eV')]] };
    },
    about: {
      seo: 'Blackbody Radiation Calculator: Wien, Stefan',
      intro: 'A blackbody radiation calculator with Wien’s and the Stefan–Boltzmann law: peak wavelength, colour and radiated power for any temperature.',
      notes: ['Wien: peak wavelength = 2.898 mm·K ÷ T. Stefan–Boltzmann: power per area = εσT⁴.', 'Twice the temperature means sixteen times the radiation.', 'The peak by frequency is not the same point as the peak by wavelength, because the two scales are stretched differently.'],
      example: '5,772 K (the Sun)\nPeak 502.04 nm, 62.94 MW/m²',
      faq: [['Why does the Sun not look green?', 'It peaks in blue-green but shines in all colours, and the mix looks white.'], ['How much does a person radiate?', 'At 306 K about 497 W/m², but nearly as much comes back from the surroundings.'], ['What is emissivity?', 'How well a surface radiates compared with a perfect black one: skin 0.98, polished aluminium 0.05.']],
    },
  },
  'photoelectric-effect-calculator': {
    fields: [pos('w', 'Wavelength of the light (nm)', 400), select('m', 'Metal', [['2.14', 'Caesium (2.14 eV)'], ['2.29', 'Potassium (2.29 eV)'], ['2.36', 'Sodium (2.36 eV)'], ['2.87', 'Calcium (2.87 eV)'], ['4.08', 'Aluminium (4.08 eV)'], ['4.33', 'Zinc (4.33 eV)'], ['4.65', 'Copper (4.65 eV)'], ['5.1', 'Gold (5.10 eV)'], ['5.65', 'Platinum (5.65 eV)'], ['own', 'Another value']], '2.36'), pos('f', 'Work function (eV)', 3, { max: 100, when: (r) => r.m === 'own' })],
    run: ({ n, s }) => {
      const E = (H * C) / (n.w * 1e-9) / EV;
      const phi = s.m === 'own' ? n.f : Number(s.m);
      const K = E - phi;
      const limit: [string, Cell][] = [['Longest wavelength that works', unit((H * C) / (phi * EV) / 1e-9, 'nm', 2)], ['Lowest frequency that works', si((phi * EV) / H, 'Hz')]];
      if (K <= 0) return { rows: [['Electrons leave the metal', 'No'], ['Photon energy', unit(E, 'eV', 4)], ['Missing energy', unit(-K, 'eV', 4)], ...limit] };
      const gamma = 1 + (K * EV) / (9.1093837e-31 * C ** 2);
      return { rows: [['Electrons leave the metal', 'Yes'], ['Photon energy', sci(E, 'eV')], ['Largest kinetic energy', sci(K, 'eV')], ['Stopping voltage', sci(K, 'V')], ['Largest speed', unit((C * Math.sqrt(1 - 1 / gamma ** 2)) / 1000, 'km/s', 1)], ...limit] };
    },
    about: {
      seo: 'Photoelectric Effect Calculator',
      intro: 'A photoelectric effect calculator that tells whether light frees electrons from a metal, and their energy, speed and stopping voltage.',
      notes: ['Einstein’s equation: kinetic energy = hf − φ, where φ is the work function of the metal.', 'Brighter light frees more electrons, but not faster ones. Only the wavelength decides that.', 'Work functions vary by a few tenths of an eV with the crystal face and purity.'],
      example: '400 nm on sodium\n0.7396 eV, 510 km/s',
      faq: [['Why was this effect so important?', 'It showed that light comes in packets of energy. Einstein received the Nobel Prize for it in 1921.'], ['What is the stopping voltage?', 'The reverse voltage at which even the fastest electrons no longer arrive.'], ['Why does red light not work on zinc?', 'Its photons carry about 1.8 eV and zinc needs 4.33 eV.']],
    },
  },
  'de-broglie-wavelength-calculator': {
    fields: [select('p', 'Particle', [['9.1093837139e-31', 'Electron'], ['1.67262192595e-27', 'Proton'], ['1.67492750056e-27', 'Neutron'], ['6.644657345e-27', 'Alpha particle'], ['1.2e-24', 'Fullerene C₆₀'], ['own', 'Something else']]), pos('m', 'Mass (kg)', 0.145, { when: (r) => r.p === 'own' }), select('by', 'Given', [['v', 'Speed'], ['e', 'Kinetic energy']]), pos('v', 'Speed (m/s)', 1e6, { max: 299792457, when: (r) => r.by === 'v' }), pos('e', 'Kinetic energy (eV)', 100, { when: (r) => r.by === 'e' })],
    run: ({ n, s }) => {
      const m = s.p === 'own' ? n.m : Number(s.p);
      const rest = m * C * C;
      const p = s.by === 'v' ? (m * n.v) / Math.sqrt(1 - (n.v / C) ** 2) : Math.sqrt((n.e * EV) ** 2 + 2 * n.e * EV * rest) / C;
      const total = Math.sqrt((p * C) ** 2 + rest ** 2);
      const T = (p * C) ** 2 / (total + rest);
      const w = H / p;
      return { rows: [['Wavelength', w >= 1e-12 && w < 1 ? si(w, 'm') : sci(w, 'm')], ['Momentum', sci(p, 'kg·m/s')], ['Kinetic energy', sci(T / EV, 'eV')], ['Speed', sci((p * C * C) / total, 'm/s')], ['Compared with an atom (0.1 nm)', `${showNumber(Number((w / 1e-10).toPrecision(3)))} times`]] };
    },
    about: {
      seo: 'De Broglie Wavelength Calculator',
      intro: 'A de Broglie wavelength calculator for electrons, protons, neutrons or any object, from speed or kinetic energy, with relativity included.',
      notes: ['λ = h ÷ p. The momentum is worked out with relativity, so fast particles are right too.', 'Electrons at 100 eV have a wavelength the size of an atom, so crystals bend them like a grating.', 'A thrown ball has a wavelength of about 10⁻³⁴ m, which is far too small to notice.'],
      example: 'Electron at 100 eV\n122.64 pm',
      faq: [['Why do electron microscopes see more than light ones?', 'Their electrons have wavelengths thousands of times shorter than light.'], ['Who found the idea?', 'Louis de Broglie in 1924. Davisson and Germer proved it three years later with a nickel crystal.'], ['How do I enter an accelerating voltage?', 'As energy: an electron that passes 100 V gains 100 eV.']],
    },
  },
  'hydrogen-spectrum-calculator': {
    fields: [num('a', 'From level', 3, { min: 1, max: 1000, int: true }), num('b', 'To level', 2, { min: 1, max: 1000, int: true }), num('z', 'Nuclear charge Z', 1, { min: 1, max: 20, int: true, hint: '1 hydrogen, 2 He⁺, 3 Li²⁺' })],
    run: ({ n }) => {
      if (n.a === n.b) throw new Error('Choose two different levels.');
      const [lo, hi] = [Math.min(n.a, n.b), Math.max(n.a, n.b)];
      // Reduced mass of hydrogen for Z = 1; the infinite-mass constant is close enough for heavier ions.
      const RY = n.z === 1 ? 10967758.34 : 10973731.568 * (1 - 1 / (1836.15 * 2 * n.z));
      const line = (x: number, y: number) => 1 / (RY * n.z ** 2 * (1 / x ** 2 - 1 / y ** 2));
      const w = line(lo, hi);
      const names = ['Lyman', 'Balmer', 'Paschen', 'Brackett', 'Pfund', 'Humphreys'];
      const e = (k: number) => (-H * C * RY * n.z ** 2) / k ** 2 / EV;
      return { rows: [['Wavelength in vacuum', unit(w * 1e9, 'nm', 3)], ['Light is', n.a > n.b ? 'Given off' : 'Absorbed'], ['Series', names[lo - 1] ?? `Ends at level ${lo}`], ['Colour', colourOf(w * 1e9)], ['Photon energy', unit((H * C) / w / EV, 'eV', 4)], ['Frequency', si(C / w, 'Hz')], [`Energy of level ${n.a}`, unit(e(n.a), 'eV', 4)], [`Energy of level ${n.b}`, unit(e(n.b), 'eV', 4)]], table: { caption: `Lines that end at level ${lo}`, head: ['From', 'Wavelength (nm)', 'Colour'], rows: Array.from({ length: 8 }, (_, i) => lo + 1 + i).map((k) => [String(k), fix(line(lo, k) * 1e9, 3), colourOf(line(lo, k) * 1e9)]) } };
    },
    about: {
      seo: 'Hydrogen Spectrum Calculator (Rydberg Formula)',
      intro: 'A hydrogen spectrum calculator with the Rydberg formula: wavelength, colour and energy for a jump between any two levels, for ions such as He⁺ too.',
      notes: ['1 ÷ λ = R × Z² × (1 ÷ n₁² − 1 ÷ n₂²).', 'Wavelengths are in vacuum. In air they are about 0.03% shorter: H-alpha is 656.47 nm in vacuum and 656.28 nm in air.', 'Fine structure is left out.'],
      example: 'Level 3 to 2\n656.47 nm, red (H-alpha)',
      faq: [['Which lines can be seen?', 'The Balmer series, which ends at level 2: red, cyan and two violet lines.'], ['Why is H-alpha important?', 'It is the red glow of nebulae and of the Sun’s edge, and astronomers use special filters for it.'], ['Does the formula work for helium?', 'Only for He⁺, which has a single electron.']],
    },
  },
  'reynolds-number-calculator': {
    fields: [select('f', 'Fluid', [['998.2|1.002e-3', 'Water, 20 °C'], ['958.4|2.818e-4', 'Water, 100 °C'], ['1.204|1.825e-5', 'Air, 20 °C'], ['1.292|1.729e-5', 'Air, 0 °C'], ['1060|3.5e-3', 'Blood'], ['918|0.081', 'Olive oil, 20 °C'], ['1420|10', 'Honey'], ['own', 'Another fluid']]), pos('r', 'Density (kg/m³)', 1000, { when: (r) => r.f === 'own' }), pos('u', 'Dynamic viscosity (Pa·s)', 0.001, { when: (r) => r.f === 'own' }), pos('v', 'Speed (m/s)', 1), pos('d', 'Pipe diameter or length (m)', 0.02), select('g', 'Flow', [['p', 'In a pipe'], ['s', 'Along a plate or body']])],
    run: ({ n, s }) => {
      const [r, u] = s.f === 'own' ? [n.r, n.u] : s.f.split('|').map(Number);
      const re = ok((r * n.v * n.d) / u);
      const pipe = s.g === 'p';
      const kind = pipe ? (re < 2300 ? 'Laminar (smooth)' : re < 4000 ? 'In between' : 'Turbulent') : re < 5e5 ? 'Laminar (smooth)' : 'Turbulent';
      const limit = pipe ? 2300 : 5e5;
      return { rows: [['Reynolds number', sci(re)], ['Flow', kind], [`Speed at Re = ${showNumber(limit)}`, sci((limit * u) / (r * n.d), 'm/s')], ['Kinematic viscosity', sci(u / r, 'm²/s')], ...(pipe ? ([['Volume per minute', unit((Math.PI / 4) * n.d ** 2 * n.v * 60000, 'litres', 3)]] as [string, Cell][]) : ([['Boundary layer at the end', si(re < 5e5 ? (4.91 * n.d) / Math.sqrt(re) : (0.37 * n.d) / re ** 0.2, 'm')]] as [string, Cell][]))] };
    },
    about: {
      seo: 'Reynolds Number Calculator: Laminar, Turbulent',
      intro: 'A Reynolds number calculator for water, air, oil, blood or your own fluid that tells whether the flow in a pipe or past a body is laminar or turbulent.',
      notes: ['Re = density × speed × length ÷ viscosity. It compares inertia with friction.', 'In pipes, flow is laminar below about 2,300 and turbulent above 4,000.', 'Viscosity depends strongly on temperature. Enter your own value for other temperatures.'],
      example: 'Water, 1 m/s in a 2 cm pipe\nRe 19,924, turbulent',
      faq: [['Which length do I enter?', 'The inner diameter for pipes, and the length in the direction of flow for plates and wings.'], ['Why do engineers use it?', 'Models with the same Reynolds number behave alike, so a small wing in a tunnel can stand for a large one.'], ['What about square ducts?', 'Use the hydraulic diameter: four times the area divided by the wetted perimeter.']],
    },
  },
  'pipe-pressure-drop-calculator': {
    fields: [select('f', 'Fluid', [['998.2|1.002e-3', 'Water, 20 °C'], ['1.204|1.825e-5', 'Air, 20 °C'], ['own', 'Another fluid']]), pos('r', 'Density (kg/m³)', 850, { when: (r) => r.f === 'own' }), pos('u', 'Dynamic viscosity (Pa·s)', 0.02, { when: (r) => r.f === 'own' }), pos('q', 'Flow (litres per minute)', 20), pos('d', 'Inner diameter (mm)', 20), pos('l', 'Length (m)', 10), select('e', 'Pipe', [['0.0015', 'Copper or plastic (0.0015 mm)'], ['0.045', 'Steel (0.045 mm)'], ['0.15', 'Galvanised steel (0.15 mm)'], ['0.26', 'Cast iron (0.26 mm)'], ['1', 'Concrete (1 mm)']]), num('k', 'Loss factor of bends and valves', 0, { min: 0, max: 1000, hint: 'About 0.9 for each 90° bend.' })],
    run: ({ n, s }) => {
      const [r, u] = s.f === 'own' ? [n.r, n.u] : s.f.split('|').map(Number);
      const d = n.d / 1000;
      const rough = Number(s.e) / n.d;
      if (rough > 0.05) throw new Error('This pipe is too narrow for its roughness. Use a larger diameter or a smoother pipe.');
      const v = n.q / 60000 / ((Math.PI / 4) * d * d);
      const re = (r * v * d) / u;
      let f = 64 / re;
      if (re >= 2300) {
        // Colebrook–White, solved by fixed-point iteration.
        let x = 8;
        for (let i = 0; i < 60; i++) x = -2 * Math.log10(rough / 3.7 + (2.51 * x) / re);
        f = 1 / (x * x);
      }
      const dyn = (r * v * v) / 2;
      const dp = ok((f * n.l * dyn) / d + n.k * dyn);
      return { rows: [['Pressure drop', si(dp, 'Pa')], ['In bar', sci(dp / 1e5, 'bar')], ['In psi', sci(dp / 6894.757293, 'psi')], ['Head of this fluid', sci(dp / (r * g0), 'm')], ['Speed in the pipe', unit(v, 'm/s', 3)], ['Reynolds number', sci(re)], ['Friction factor (Darcy)', fix(f, 5)], ['Flow', re < 2300 ? 'Laminar' : re < 4000 ? 'In between, so the result is uncertain' : 'Turbulent'], ['Power lost', si((dp * n.q) / 60000, 'W')]], note: s.f.startsWith('1.204') && dp > 5000 ? 'The drop is large for air, which gets compressed. Treat the result as rough.' : v > 3 && r > 500 ? 'Water pipes in houses are usually kept below 2 to 3 m/s to avoid noise and wear.' : undefined };
    },
    about: {
      seo: 'Pipe Pressure Drop Calculator (Darcy–Weisbach)',
      intro: 'A pipe pressure drop calculator with the Darcy–Weisbach and Colebrook equations for water, air or any fluid, including bends, valves and roughness.',
      notes: ['Laminar flow uses f = 64 ÷ Re, turbulent flow the Colebrook–White equation.', 'Pressure drop grows roughly with the square of the flow and falls with the fifth power of the diameter.', 'Height differences are not included. Add 0.098 bar for each metre that water has to climb.'],
      example: 'Water, 20 l/min through 10 m of 20 mm pipe\n7.22 kPa',
      faq: [['How do I count bends and valves?', 'Add their loss factors: about 0.9 for a tight 90° bend, 0.2 for an open ball valve and 10 for an open globe valve.'], ['Why does a slightly wider pipe help so much?', 'Because of the fifth power: 25% more diameter cuts the loss to about a third.'], ['Can I use it for gas?', 'As long as the drop is below about 5 to 10% of the absolute pressure.']],
    },
  },
  'terminal-velocity-calculator': {
    fields: [pos('m', 'Mass (kg)', 80), pos('a', 'Area facing the wind (m²)', 0.7), select('c', 'Shape', [['1', 'Skydiver, flat (1.0)'], ['0.7', 'Skydiver, head first (0.7)'], ['0.47', 'Ball (0.47)'], ['1.5', 'Parachute (1.5)'], ['1.05', 'Cube (1.05)'], ['0.04', 'Streamlined body (0.04)'], ['own', 'Another value']]), pos('cd', 'Drag coefficient', 1, { max: 10, when: (r) => r.c === 'own' }), pos('r', 'Air density (kg/m³)', 1.225), pos('g', 'Gravity (m/s²)', g0), pos('h', 'Fall height (m)', 3000, { optional: true })],
    run: ({ n, s }) => {
      const cd = s.c === 'own' ? n.cd : Number(s.c);
      const v = ok(Math.sqrt((2 * n.m * n.g) / (n.r * n.a * cd)));
      const tau = v / n.g;
      const rows: [string, Cell][] = [['Terminal velocity', unit(v, 'm/s', 2)], ['In km/h', unit(v * 3.6, 'km/h', 1)], ['In mph', unit(v * 2.2369362921, 'mph', 1)], ['Time to reach 95%', span(tau * Math.atanh(0.95))], ['Height lost until then', far(v * tau * Math.log(Math.cosh(Math.atanh(0.95))))]];
      if (!nan(n.h)) {
        const x = (n.g * n.h) / (v * v);
        // acosh(e^x) = x + ln(1 + √(1 − e^−2x)), which does not overflow.
        rows.push(['Speed after the fall', unit(v * Math.sqrt(-Math.expm1(-2 * x)), 'm/s', 2)], ['Time of the fall', span(tau * (x + Math.log1p(Math.sqrt(-Math.expm1(-2 * x)))))], ['Without air', unit(Math.sqrt(2 * n.g * n.h), 'm/s', 2)]);
      }
      return { rows };
    },
    about: {
      seo: 'Terminal Velocity Calculator with Air Resistance',
      intro: 'A terminal velocity calculator for skydivers, balls, parachutes or any shape, with the time and height needed to reach it and the speed after a fall.',
      notes: ['At terminal velocity drag equals weight: v = √(2mg ÷ (ρ × A × C)).', 'The air density is taken as constant. At 4,000 m it is about a third lower, so real jumpers start faster.', 'Drag coefficients are typical values for larger, fast objects.'],
      example: '80 kg, 0.7 m², flat\n42.78 m/s (154 km/h)',
      faq: [['How fast does a skydiver fall?', 'About 200 km/h belly down with a small profile, and up to 300 km/h head first.'], ['Why does a mouse survive a fall?', 'Small bodies have much area for little weight, so they never get fast.'], ['Does a heavier ball fall faster?', 'In air yes, if it has the same size. In a vacuum both fall alike.']],
    },
  },
  'rocket-equation-calculator': {
    fields: [num('m0', 'Mass at the start (kg)', 549054, optional), num('m1', 'Mass at the end (kg)', 137554, optional), num('i', 'Specific impulse (s)', 300, optional), num('dv', 'Change of speed (m/s)', '', optional), pos('f', 'Thrust (kN)', '', { optional: true, hint: 'For the burn time.' })],
    run: ({ n }) => {
      known(n, ['m0', 'm1', 'i', 'dv'], 3, 'three of the first four values');
      let { m0, m1, i, dv } = n;
      if (!nan(m0) && !nan(m1) && m1 >= m0) throw new Error('The mass at the end must be smaller than at the start.');
      if (nan(dv)) dv = i * g0 * Math.log(m0 / m1);
      else if (nan(i)) i = dv / (g0 * Math.log(m0 / m1));
      else if (nan(m0)) m0 = m1 * Math.exp(dv / (i * g0));
      else m1 = m0 * Math.exp(-dv / (i * g0));
      ok(m0);
      const rows: [string, Cell][] = [['Change of speed', unit(dv, 'm/s', 1)], ['Mass at the start', sci(m0, 'kg')], ['Mass at the end', sci(m1, 'kg')], ['Propellant', sci(m0 - m1, 'kg')], ['Share of propellant', percent((1 - m1 / m0) * 100, 2)], ['Mass ratio', sci(m0 / m1)], ['Specific impulse', unit(i, 's', 1)], ['Exhaust speed', unit(i * g0, 'm/s', 1)]];
      if (!nan(n.f)) {
        const flow = (n.f * 1000) / (i * g0);
        rows.push(['Propellant per second', sci(flow, 'kg/s')], ['Burn time', span((m0 - m1) / flow)], ['Acceleration at the start', unit((n.f * 1000) / m0 / g0, 'g', 2)], ['Acceleration at the end', unit((n.f * 1000) / m1 / g0, 'g', 2)]);
      }
      return { rows };
    },
    about: {
      seo: 'Rocket Equation Calculator: Delta-v and Fuel',
      intro: 'A rocket equation calculator that solves Tsiolkovsky’s formula for delta-v, propellant, start mass or specific impulse, with burn time and acceleration.',
      notes: ['Δv = Isp × g₀ × ln(start mass ÷ end mass), with g₀ = 9.80665 m/s².', 'Work out each stage alone and add the results. The end mass of a lower stage includes everything above it.', 'Drag and gravity are not included. Reaching low Earth orbit takes about 9.4 km/s with both.'],
      example: '549,054 kg to 137,554 kg, 300 s\n4,072.3 m/s',
      faq: [['Why is most of a rocket fuel?', 'Speed only grows with the logarithm of the mass ratio, so each further km/s costs ever more propellant.'], ['What is specific impulse?', 'How long a kilogram of propellant can give a thrust of one kilogram-force. Higher is better.'], ['Why do rockets have stages?', 'They drop empty tanks and engines, so that these need not be accelerated further.']],
    },
  },
  'buoyancy-calculator': {
    fields: [pos('v', 'Volume of the object (litres)', 100), pos('m', 'Mass (kg)', 80), select('f', 'Fluid', [['998.2', 'Fresh water, 20 °C'], ['1025', 'Sea water'], ['1240', 'Dead Sea'], ['1.204', 'Air, 20 °C'], ['918', 'Olive oil'], ['13534', 'Mercury'], ['own', 'Another fluid']]), pos('r', 'Density (kg/m³)', 800, { when: (r) => r.f === 'own' })],
    run: ({ n, s }) => {
      const r = s.f === 'own' ? n.r : Number(s.f);
      const V = n.v / 1000;
      const d = n.m / V;
      const lift = r * V;
      const net = lift - n.m;
      return { rows: [['It', Math.abs(net) < 1e-9 * lift ? 'Hovers' : net > 0 ? 'Floats' : 'Sinks'], ['Buoyant force under water', si(lift * g0, 'N')], ['Weight', si(n.m * g0, 'N')], ['Density of the object', sci(d, 'kg/m³')], ...((net >= 0 ? [['Part below the surface', percent((d / r) * 100, 2)], ['Extra load it can carry', sci(net, 'kg')]] : [['Weight in the fluid', si(-net * g0, 'N')], ['Feels like', sci(-net, 'kg')], ['Volume needed to float', sci((n.m / r) * 1000, 'litres')]]) as [string, Cell][])] };
    },
    about: {
      seo: 'Buoyancy Calculator: Will It Float or Sink?',
      intro: 'A buoyancy calculator after Archimedes: enter volume and mass to see whether something floats, how deep it lies and how much load it can carry.',
      notes: ['The upward force equals the weight of the fluid that is pushed aside.', 'An object floats if it is less dense than the fluid. Then the part under water is the ratio of the two densities.', 'With air as the fluid you can work out balloons: subtract the weight of the gas and the shell.'],
      example: '100 litres, 80 kg in fresh water\nFloats, 80.14% under water',
      faq: [['Why does a steel ship float?', 'Its hull is full of air, so ship and air together are lighter than the water they push aside.'], ['How much of an iceberg is under water?', 'About 89%: ice has 917 kg/m³ and sea water 1,025.'], ['Does depth matter?', 'Hardly for solid things. A diver’s wetsuit is squeezed, though, and loses lift.']],
    },
  },
  'carnot-efficiency-calculator': {
    fields: [num('h', 'Hot side (°C)', 550, { gt: -273.15 }), num('c', 'Cold side (°C)', 25, { gt: -273.15 }), pos('q', 'Heat put in (kW)', 100), pos('w', 'Real output (kW)', '', { optional: true })],
    run: ({ n }) => {
      const [h, c] = [n.h + 273.15, n.c + 273.15];
      if (h <= c) throw new Error('The hot side must be warmer than the cold side.');
      const e = 1 - c / h;
      const rows: [string, Cell][] = [['Highest possible efficiency', percent(e * 100, 2)], ['Most work from that heat', unit(n.q * e, 'kW', 3)], ['Heat that must be given off', unit(n.q * (1 - e), 'kW', 3)], ['At greatest power (Curzon–Ahlborn)', percent((1 - Math.sqrt(c / h)) * 100, 2)], ['As a heat pump, best COP', sci(h / (h - c))], ['As a fridge, best COP', sci(c / (h - c))]];
      if (!nan(n.w)) {
        if (n.w > n.q * e) throw new Error('That output is more than nature allows. Check the temperatures and the heat.');
        rows.push(['Real efficiency', percent((n.w / n.q) * 100, 2)], ['Share of the ideal', percent((n.w / n.q / e) * 100, 2)]);
      }
      return { rows };
    },
    about: {
      seo: 'Carnot Efficiency Calculator and Best COP',
      intro: 'A Carnot efficiency calculator that gives the limit for any heat engine between two temperatures, and the best COP of heat pumps and fridges.',
      notes: ['Efficiency = 1 − T cold ÷ T hot, in kelvin.', 'No engine between the same temperatures can do better. Real ones reach half to two thirds of it.', 'The Curzon–Ahlborn value is a good guess for real power plants.'],
      example: '550 °C and 25 °C\n63.78%',
      faq: [['Why can’t all heat become work?', 'Entropy cannot shrink, so some heat has to go to the cold side.'], ['What COP do real heat pumps have?', 'About 3 to 5, against a limit of 7 to 10 for the same temperatures.'], ['How do power plants get more efficient?', 'With hotter steam or gas, and by using the waste heat of a gas turbine for a second, steam one.']],
    },
  },
  'inclined-plane-calculator': {
    fields: [pos('m', 'Mass (kg)', 10), num('a', 'Slope (°)', 30, { min: 0, max: 90 }), num('u', 'Friction coefficient, at rest', 0.3, { min: 0, max: 10 }), num('k', 'Friction coefficient, sliding', 0.2, { min: 0, max: 10 }), pos('l', 'Length of the slope (m)', 5), pos('g', 'Gravity (m/s²)', g0)],
    run: ({ n }) => {
      const a = rad(n.a);
      const cos = n.a === 90 ? 0 : Math.cos(a);
      const w = n.m * n.g;
      const down = w * Math.sin(a);
      const N = w * cos;
      const acc = n.g * (Math.sin(a) - n.k * cos);
      const slides = down > n.u * N * (1 + 1e-12);
      return { rows: [['Does it slide?', slides ? 'Yes' : 'No, friction holds it'], ['Force down the slope', si(down, 'N')], ['Force onto the slope', si(N, 'N')], ['Friction at rest, at most', si(n.u * N, 'N')], ['Angle at which it starts to slide', unit((Math.atan(n.u) * 180) / Math.PI, '°', 2)], ['Push needed to start it uphill', si(down + n.u * N, 'N')], ...((slides && acc > 0 ? [['Acceleration', unit(acc, 'm/s²', 3)], ['Time to the bottom', span(Math.sqrt((2 * n.l) / acc))], ['Speed at the bottom', unit(Math.sqrt(2 * acc * n.l), 'm/s', 3)]] : []) as [string, Cell][])] };
    },
    about: {
      seo: 'Inclined Plane Calculator with Friction',
      intro: 'An inclined plane calculator that splits the weight into its parts, tells whether a block slides, and gives its acceleration, time and final speed.',
      notes: ['Along the slope acts m × g × sin(angle), onto it m × g × cos(angle).', 'A block starts to slide when the tangent of the angle is greater than the friction coefficient. Its mass does not matter.', 'Rolling objects are slower than sliding ones without friction, because some energy goes into turning.'],
      example: '10 kg, 30°, friction 0.3 and 0.2\nSlides at 3.205 m/s²',
      faq: [['What are typical friction coefficients?', 'Wood on wood 0.4, rubber on dry concrete 0.9, steel on ice 0.03.'], ['How do I turn a slope in percent into degrees?', 'Take the inverse tangent: 10% is 5.71°.'], ['Why are there two coefficients?', 'It takes more force to start something moving than to keep it moving.']],
    },
  },
  'standing-wave-calculator': {
    fields: [select('t', 'Kind', [['s', 'String, or pipe open at both ends'], ['c', 'Pipe closed at one end']]), pos('l', 'Length (cm)', 65), select('by', 'Wave speed from', [['v', 'Speed'], ['f', 'Tension and weight of a string'], ['a', 'Air temperature']], 'a'), pos('v', 'Speed (m/s)', 343, { when: (r) => r.by === 'v' }), pos('f', 'Tension (N)', 73, { when: (r) => r.by === 'f' }), pos('m', 'Weight of the string (g/m)', 0.4, { when: (r) => r.by === 'f' }), num('c', 'Temperature (°C)', 20, { gt: -273.15, max: 1000, when: (r) => r.by === 'a' })],
    run: ({ n, s }) => {
      const v = s.by === 'v' ? n.v : s.by === 'f' ? Math.sqrt((n.f * 1000) / n.m) : 331.3 * Math.sqrt(1 + n.c / 273.15);
      const L = n.l / 100;
      const closed = s.t === 'c';
      const f1 = ok(v / ((closed ? 4 : 2) * L));
      const note = (f: number) => {
        const m = 69 + 12 * Math.log2(f / 440);
        const r = Math.round(m);
        const cents = Math.round((m - r) * 100);
        return m < 0 || m > 135 ? '–' : `${['C', 'C♯', 'D', 'D♯', 'E', 'F', 'F♯', 'G', 'G♯', 'A', 'A♯', 'B'][r % 12]}${Math.floor(r / 12) - 1}${cents ? ` ${cents > 0 ? '+' : ''}${cents} cents` : ''}`;
      };
      return { rows: [['Lowest frequency', unit(f1, 'Hz', 3)], ['Nearest note', note(f1)], ['Wave speed', unit(v, 'm/s', 2)], ['Longest wave', si(v / f1, 'm')]], table: { caption: 'Harmonics', head: ['Harmonic', 'Frequency (Hz)', 'Wavelength (m)', 'Note'], rows: Array.from({ length: 8 }, (_, i) => (closed ? 2 * i + 1 : i + 1)).map((k) => [String(k), fix(f1 * k, 2), String(Number((v / f1 / k).toPrecision(4))), note(f1 * k)]) } };
    },
    about: {
      seo: 'Standing Wave Calculator: Strings and Pipes',
      intro: 'A standing wave calculator for strings and organ pipes that lists the harmonics with frequency, wavelength and nearest musical note.',
      notes: ['A string, or a pipe open at both ends, holds half a wave: f = v ÷ 2L, and all multiples.', 'A pipe closed at one end holds a quarter wave: f = v ÷ 4L, and only the odd multiples.', 'Real pipes sound a little lower. Add about 0.6 times the radius to the length for each open end.'],
      example: 'Open pipe, 65 cm, 20 °C\n264.0 Hz',
      faq: [['Why does a clarinet sound lower than a flute of the same length?', 'It is closed at the mouthpiece, so its lowest wave is twice as long.'], ['How does string tension change the pitch?', 'By its square root: four times the tension gives twice the frequency.'], ['Why do wind instruments go sharp when warm?', 'Sound is faster in warm air, by about 0.6 m/s for each degree.']],
    },
  },
  'speed-of-sound-calculator': {
    fields: [select('m', 'In', [['a', 'Air'], ['w', 'Water'], ['x', 'A solid or liquid']]), num('t', 'Temperature (°C)', 20, { gt: -150, max: 1000, when: (r) => r.m !== 'x' }), num('h', 'Relative humidity (%)', 50, { min: 0, max: 100, when: (r) => r.m === 'a' }), select('x', 'Material', [['5960', 'Steel'], ['6420', 'Aluminium'], ['5010', 'Copper'], ['3600', 'Concrete'], ['5640', 'Glass'], ['3960', 'Wood, along the grain'], ['12000', 'Diamond'], ['1540', 'Body tissue'], ['1160', 'Ethanol']], undefined, { when: (r) => r.m === 'x' }), pos('d', 'Distance (m)', 1000)],
    run: ({ n, s }) => {
      if (s.m === 'w' && (n.t < 0 || n.t > 95)) throw new Error('Enter 0 to 95 °C for water.');
      let v = Number(s.x);
      if (s.m === 'w') v = 1402.38742 + 5.03821344 * n.t - 5.80539349e-2 * n.t ** 2 + 3.32000870e-4 * n.t ** 3 - 1.44537900e-6 * n.t ** 4 + 2.99402365e-9 * n.t ** 5;
      if (s.m === 'a') {
        // Moist air: vapour is lighter and has more degrees of freedom. The correction is below 0.6% at room temperature.
        const T = n.t + 273.15;
        const vapour = n.t > 60 || n.t < -45 ? 0 : (n.h / 100) * (611.2 * Math.exp((17.62 * n.t) / (243.12 + n.t))) / 101325;
        const M = 0.0289647 * (1 - vapour) + 0.01801528 * vapour;
        const cp = 3.5 * (1 - vapour) + 4 * vapour;
        v = Math.sqrt(((cp / (cp - 1)) * 8.314462618 * T) / M);
      }
      const t = n.d / v;
      return { rows: [['Speed of sound', unit(v, 'm/s', 2)], ['In km/h', unit(v * 3.6, 'km/h', 1)], ['In mph', unit(v * 2.2369362921, 'mph', 1)], ['In ft/s', unit(v / 0.3048, 'ft/s', 1)], ['Time for the distance', span(t)], ['Echo comes back after', span(2 * t)], ['Wavelength at 440 Hz', si(v / 440, 'm')]], note: s.m === 'a' && n.h > 0 && (n.t > 60 || n.t < -45) ? 'Humidity is left out at this temperature.' : undefined };
    },
    about: {
      seo: 'Speed of Sound Calculator: Air, Water, Steel',
      intro: 'A speed of sound calculator for air at any temperature and humidity, for water and for solids, with travel time, echo and wavelength.',
      notes: ['In air it depends on temperature, a little on humidity, and not on pressure.', 'For water the formula of Marczak is used, which is accurate to 0.02 m/s from 0 to 95 °C. Salt water is about 40 m/s faster.', 'Values for solids are typical and are for waves along the direction of travel.'],
      example: 'Air, 20 °C, 50% humidity\n343.87 m/s',
      faq: [['How far away is a thunderstorm?', 'Count the seconds between flash and thunder and divide by three for kilometres, or by five for miles.'], ['Why is sound faster in steel?', 'Stiff materials pass on a push more quickly, and that outweighs their density.'], ['What is Mach 1?', 'The speed of sound where the plane is: 1,225 km/h at sea level and about 1,062 km/h at 11 km height.']],
    },
  },
  'telescope-magnification-calculator': {
    fields: [pos('d', 'Aperture (mm)', 150), pos('f', 'Focal length of the telescope (mm)', 750), pos('e', 'Focal length of the eyepiece (mm)', 10), pos('b', 'Barlow or reducer factor', 1), pos('a', 'Apparent field of the eyepiece (°)', 52, { max: 180 })],
    run: ({ n }) => {
      const f = n.f * n.b;
      const m = f / n.e;
      const exit = n.d / m;
      const max = 2 * n.d;
      const field = n.a / m;
      return { rows: [['Magnification', unit(m, 'times', 1)], ['Exit pupil', unit(exit, 'mm', 2)], ['Focal ratio', `f/${fix(f / n.d, 2)}`], ['True field of view', field >= 1 ? unit(field, '°', 2) : unit(field * 60, 'arcminutes', 1)], ['Moons across the field', fix(field / 0.518, 2)], ['Highest useful magnification', unit(max, 'times', 0)], ['Lowest useful magnification', unit(n.d / 7, 'times', 1)], ['Finest detail (Dawes)', unit(116 / n.d, 'arcseconds', 2)], ['Finest detail (Rayleigh)', unit(138.4 / n.d, 'arcseconds', 2)], ['Faintest star, about', `Magnitude ${fix(2 + 5 * Math.log10(n.d), 1)}`], ['Light compared with the eye (7 mm)', unit((n.d / 7) ** 2, 'times', 0)]], note: m > max ? 'This is more than the aperture can use. The image will be larger but dim and blurred.' : exit > 7 ? 'The exit pupil is wider than the pupil of your eye, so some of the light is lost.' : undefined };
    },
    about: {
      seo: 'Telescope Magnification Calculator',
      intro: 'A telescope magnification calculator with exit pupil, field of view, resolution and faintest star for any telescope, eyepiece and Barlow lens.',
      notes: ['Magnification = focal length of the telescope × Barlow ÷ focal length of the eyepiece.', 'More than twice the aperture in millimetres shows no further detail, and the air often limits you to 200 to 300 times.', 'The true field is estimated from the apparent field. The field stop of the eyepiece gives a more exact value.'],
      example: '150/750 mm with a 10 mm eyepiece\n75 times',
      faq: [['What can I see at 75 times?', 'Saturn’s rings, Jupiter’s cloud bands and moons, and the craters of the Moon.'], ['Which exit pupil is best?', 'About 2 to 3 mm for galaxies and nebulae, 0.5 to 1 mm for planets, and 5 to 7 mm for wide views.'], ['Does more magnification show more?', 'Only up to a point. Aperture and steady air matter more.']],
    },
  },
  'star-magnitude-calculator': {
    fields: [num('m', 'Apparent magnitude', -1.46, { ...{ optional: true }, min: -100, max: 100 }), num('M', 'Absolute magnitude', '', { optional: true, min: -100, max: 100 }), num('d', 'Distance (light-years)', 8.6, optional), num('x', 'Compare with magnitude', 0, { min: -100, max: 100 })],
    run: ({ n }) => {
      known(n, ['m', 'M', 'd'], 2, 'two of apparent magnitude, absolute magnitude and distance');
      const PC = 3.261563777;
      let { m, M, d } = n;
      if (nan(M)) M = m - 5 * Math.log10(d / PC / 10);
      else if (nan(m)) m = M + 5 * Math.log10(d / PC / 10);
      else d = ok(PC * 10 ** ((m - M) / 5 + 1));
      const ratio = 10 ** (0.4 * (n.x - m));
      return { rows: [['Apparent magnitude', fix(m, 2)], ['Absolute magnitude', fix(M, 2)], ['Distance', sci(d, 'light-years')], ['In parsecs', sci(d / PC, 'pc')], ['Parallax', sci((1000 * PC) / d, 'mas')], ['Distance modulus', fix(m - M, 2)], ['Luminosity (Sun = 1)', sci(10 ** (0.4 * (4.83 - M)))], [`Brightness against magnitude ${n.x}`, ratio >= 1 ? sci(ratio, 'times brighter') : sci(1 / ratio, 'times fainter')], ['Seen with', m <= 6 ? 'The naked eye' : m <= 10 ? 'Binoculars' : m <= 15 ? 'An amateur telescope' : 'A large telescope']] };
    },
    about: {
      seo: 'Star Magnitude Calculator: Distance, Luminosity',
      intro: 'A star magnitude calculator that links apparent and absolute magnitude with distance, and compares brightness and luminosity with the Sun.',
      notes: ['m − M = 5 × log₁₀(distance ÷ 10 parsecs). Dust between the stars is ignored.', 'Smaller numbers are brighter. Five magnitudes are a factor of exactly 100.', 'The luminosity is for visible light. Hot and cool stars also radiate much that the eye cannot see.'],
      example: 'Sirius: magnitude -1.46 at 8.6 light-years\nAbsolute 1.43, 22.8 Suns',
      faq: [['Why do brighter stars have smaller numbers?', 'Ancient astronomers called the brightest stars first class and the faintest sixth class.'], ['What is absolute magnitude?', 'How bright the star would look from 10 parsecs, or 32.6 light-years.'], ['How faint can the eye see?', 'About magnitude 6 under a dark sky, and 3 to 4 in a city.']],
    },
  },
  'redshift-calculator': {
    fields: [num('z', 'Redshift z', 1, { gt: 0, max: 1100 }), pos('h', 'Hubble constant (km/s/Mpc)', 67.4, { min: 20, max: 200 }), num('m', 'Matter density Ωm', 0.315, { gt: 0, max: 1 })],
    run: ({ n }) => {
      // Flat ΛCDM with radiation; Simpson's rule in ln(1 + z).
      const h = n.h / 100;
      const or = 4.184e-5 / h ** 2;
      const ol = Math.max(0, 1 - n.m - or);
      const E = (z: number) => Math.sqrt(or * (1 + z) ** 4 + n.m * (1 + z) ** 3 + ol);
      const integral = (f: (u: number) => number, b: number) => {
        const N = 2000;
        let sum = f(0) + f(b);
        for (let i = 1; i < N; i++) sum += f((b * i) / N) * (i % 2 ? 4 : 2);
        return (sum * b) / N / 3;
      };
      const u1 = Math.log1p(n.z);
      const dh = 299792.458 / n.h;
      const comoving = dh * integral((u) => Math.exp(u) / E(Math.expm1(u)), u1);
      const gyr = 977.792221 / n.h;
      const look = gyr * integral((u) => 1 / E(Math.expm1(u)), u1);
      const age = gyr * integral((u) => 1 / E(Math.expm1(u)), Math.log(1e8));
      const bly = (mpc: number) => unit((mpc * 3.261563777) / 1000, 'billion light-years', 3);
      const z1 = 1 + n.z;
      return { rows: [['The light travelled for', unit(look, 'billion years', 3)], ['Age of the universe then', unit(age - look, 'billion years', 3)], ['Age of the universe now', unit(age, 'billion years', 3)], ['Distance today', bly(comoving)], ['Distance when the light left', bly(comoving / z1)], ['Luminosity distance', bly(comoving * z1)], ['Size of 1 arcsecond there', unit((comoving / z1) * 1000 * (Math.PI / 648000), 'kpc', 3)], ['Space has grown by', unit(z1, 'times', 3)], ['H-alpha (656.3 nm) arrives at', unit(656.28 * z1, 'nm', 1)]] };
    },
    about: {
      seo: 'Redshift Calculator: Distance and Light Travel',
      intro: 'A redshift calculator that turns z into light travel time, distance today, luminosity distance and the age of the universe when the light left.',
      notes: ['It assumes a flat universe with matter, dark energy and radiation. The default values are those of the Planck satellite.', 'The distance today is greater than the light travel time, because space grew while the light was on its way.', 'Below z = 0.01, the own motion of galaxies spoils the result.'],
      example: 'z = 1\n7.95 billion years, 11.09 billion light-years',
      faq: [['Can a galaxy be further away than the age of the universe allows?', 'Yes. Space expands, so the edge of the visible universe is about 46 billion light-years away.'], ['Which Hubble constant is right?', 'Measurements disagree: about 67 from the early universe and 73 from nearby stars. Try both.'], ['What is the highest redshift known?', 'Galaxies are known to about z = 14. The cosmic background radiation has z = 1,090.']],
    },
  },
  'planet-weight-calculator': {
    lead: false,
    fields: [pos('w', 'Your weight on Earth', 70), select('u', 'Unit', ['kg', 'lb', 'st']), pos('j', 'Your high jump on Earth (cm)', 40)],
    run: ({ n, s }) => {
      const P: [string, number][] = [['Mercury', 3.7], ['Venus', 8.87], ['Earth', g0], ['Moon', 1.62], ['Mars', 3.721], ['Ceres', 0.28], ['Jupiter', 24.79], ['Io', 1.796], ['Europa', 1.314], ['Ganymede', 1.428], ['Saturn', 10.44], ['Titan', 1.352], ['Uranus', 8.69], ['Neptune', 11.15], ['Pluto', 0.62], ['Sun', 274]];
      return { rows: [['On the Moon', unit((n.w * 1.62) / g0, s.u, 1)], ['On Mars', unit((n.w * 3.721) / g0, s.u, 1)], ['On Jupiter', unit((n.w * 24.79) / g0, s.u, 1)]], table: { caption: 'On every world', head: ['World', 'Gravity (m/s²)', `Weight (${s.u})`, 'Jump (cm)', 'Fall from 2 m (s)'], rows: P.map(([l, g]) => [l, fix(g, 2), fix((n.w * g) / g0, 1), fix((n.j * g0) / g, 0), fix(Math.sqrt(4 / g), 2)]) } };
    },
    about: {
      seo: 'Weight on Other Planets Calculator',
      intro: 'A weight on other planets calculator that shows what a scale would read on the Moon, Mars, Jupiter and 13 more worlds, and how high you could jump.',
      notes: ['Your mass stays the same. The scale shows less or more because gravity differs.', 'Gas giants and the Sun have no ground. The value is for the top of their clouds or the visible surface.', 'The jump assumes the same take-off speed and ignores the space suit.'],
      example: '70 kg on Earth\n11.6 kg on the Moon, 26.6 kg on Mars',
      faq: [['Why is Saturn’s gravity so close to Earth’s?', 'It is heavy but very large and light for its size, so the cloud tops are far from the centre.'], ['Would I feel weightless on Ceres?', 'Nearly. You would weigh 3% of your weight on Earth.'], ['How can Mercury and Mars have the same gravity?', 'Mercury is smaller but has a large iron core, which makes up for it.']],
    },
  },
  'earthquake-energy-calculator': {
    fields: [num('a', 'Magnitude', 7, { min: -3, max: 12 }), num('b', 'Compare with', 5, { min: -3, max: 12 })],
    run: ({ n }) => {
      const E = (m: number) => 10 ** (1.5 * m + 4.8);
      const d = Math.abs(n.a - n.b);
      const tnt = E(n.a) / 4.184e9;
      return { rows: [['Energy as shaking', sci(E(n.a), 'J')], ['As TNT', tnt < 1 ? sci(tnt * 1000, 'kg') : sci(tnt, 'tonnes')], ['Hiroshima bombs (15 kt)', sci(tnt / 15000)], ['Seismic moment', sci(10 ** (1.5 * n.a + 9.1), 'N·m')], ['Larger one releases', `${showNumber(Number((10 ** (1.5 * d)).toPrecision(4)))} times the energy`], ['Ground moves', `${showNumber(Number((10 ** d).toPrecision(4)))} times as much`], ['Class', n.a < 2 ? 'Micro, not felt' : n.a < 4 ? 'Minor' : n.a < 5 ? 'Light' : n.a < 6 ? 'Moderate' : n.a < 7 ? 'Strong' : n.a < 8 ? 'Major' : 'Great'], ['How often worldwide, about', n.a >= 8 ? 'Once a year' : n.a >= 7 ? '15 a year' : n.a >= 6 ? '130 a year' : n.a >= 5 ? '1,300 a year' : n.a >= 4 ? '13,000 a year' : 'Many every day']] };
    },
    about: {
      seo: 'Earthquake Energy Calculator by Magnitude',
      intro: 'An earthquake energy calculator that turns magnitude into joules, TNT and seismic moment, and compares the strength of two earthquakes.',
      notes: ['Energy: log₁₀ E = 1.5 × M + 4.8, after Gutenberg and Richter.', 'One step up means ten times the ground movement and about 32 times the energy.', 'What people feel also depends on depth, distance and soil.'],
      example: 'Magnitude 7 against 5\n1,000 times the energy, 100 times the movement',
      faq: [['Is this the Richter scale?', 'Today’s news uses the moment magnitude, which matches the old Richter scale for medium earthquakes and works for large ones too.'], ['What was the strongest earthquake?', 'Chile in 1960, with magnitude 9.5.'], ['Can magnitudes be negative?', 'Yes. Sensitive instruments record tiny quakes below zero.']],
    },
  },
  'maidenhead-locator-converter': {
    fields: [select('m', 'Convert', [['e', 'Coordinates to locator'], ['d', 'Locator to coordinates']]), num('la', 'Latitude (°)', 48.14666, { min: -90, max: 90, when: (r) => r.m === 'e' }), num('lo', 'Longitude (°)', 11.60833, { min: -180, max: 180, when: (r) => r.m === 'e' }), text('g', 'Locator', 'JN58td', { when: (r) => r.m === 'd' }), text('to', 'Distance to locator', '', { optional: true }), check('long', 'Ten characters', false, { when: (r) => r.m === 'e' })],
    run: ({ n, s, b }) => {
      const parse = (g: string): [number, number] => {
        const t = g.trim().toUpperCase();
        if (!/^[A-R]{2}(\d\d([A-X]{2}(\d\d([A-X]{2})?)?)?)?$/.test(t)) throw new Error(`“${g.trim().slice(0, 20)}” is not a locator. It looks like JN58 or JN58td.`);
        let [lo, la, w] = [-180, -90, 20];
        for (let i = 0; i < t.length; i += 2) {
          if (i) w /= i % 4 === 2 ? 10 : 24;
          const v = (c: string) => (/\d/.test(c) ? Number(c) : c.charCodeAt(0) - 65);
          lo += v(t[i]) * w;
          la += (v(t[i + 1]) * w) / 2;
        }
        return [la + w / 4, lo + w / 2];
      };
      let [la, lo] = [n.la, n.lo];
      if (s.m === 'd') [la, lo] = parse(s.g);
      let [x, y, w, loc] = [Math.min(lo + 180, 359.9999999), Math.min(la + 90, 179.9999999), 20, ''];
      for (let i = 0; i < 5; i++) {
        if (i) w /= i % 2 ? 10 : 24;
        const [p, q] = [Math.floor(x / w + 1e-9), Math.floor(y / (w / 2) + 1e-9)];
        x = Math.max(0, x - p * w);
        y = Math.max(0, y - (q * w) / 2);
        loc += i % 2 ? `${p}${q}` : String.fromCharCode((i ? 97 : 65) + p, (i ? 97 : 65) + q);
      }
      const rows: [string, Cell][] = s.m === 'd' ? [['Centre of the square', { show: `${fix(la, 5)}, ${fix(lo, 5)}`, copy: `${la.toFixed(5)}, ${lo.toFixed(5)}` }]] : [['Locator', loc.slice(0, b.long ? 10 : 6)], ['Square', loc.slice(0, 4)], ['Field', loc.slice(0, 2)]];
      if (s.to.trim()) {
        const [a2, o2] = parse(s.to);
        const [p1, p2, dl] = [rad(la), rad(a2), rad(o2 - lo)];
        const cosd = Math.hypot(Math.cos(p2) * Math.sin(dl), Math.cos(p1) * Math.sin(p2) - Math.sin(p1) * Math.cos(p2) * Math.cos(dl));
        const dist = 6371 * Math.atan2(cosd, Math.sin(p1) * Math.sin(p2) + Math.cos(p1) * Math.cos(p2) * Math.cos(dl));
        const brg = (Math.atan2(Math.sin(dl) * Math.cos(p2), Math.cos(p1) * Math.sin(p2) - Math.sin(p1) * Math.cos(p2) * Math.cos(dl)) * 180) / Math.PI;
        rows.push(['Distance', unit(dist, 'km', 1)], ['In miles', unit(dist / 1.609344, 'miles', 1)], ['Direction', unit((brg + 360) % 360, '°', 1)]);
      }
      return { rows };
    },
    about: {
      seo: 'Maidenhead Locator Converter (QTH Grid Square)',
      intro: 'A Maidenhead locator converter for ham radio that turns coordinates into a grid square and back, with distance and direction to another station.',
      notes: ['The first pair is the field of 20° by 10°, the second the square, the third the subsquare of about 5 by 4.6 km.', 'A locator stands for an area. Coordinates and distances use its centre.', 'Distances are along a great circle on a round Earth, as in contest logs.'],
      example: '48.14666, 11.60833 (Munich)\nJN58td',
      faq: [['How exact is a six-character locator?', 'To about 5 km, which is enough for contests on short wave and VHF.'], ['When do I need ten characters?', 'On microwave bands, where stations are close and antennas very narrow.'], ['Does this page read my position?', 'No. Copy your coordinates from a map or phone.']],
    },
  },
};

export default specs;
