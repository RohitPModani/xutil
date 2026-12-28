import { fix, num, plainNumber, pos, select, showNumber, text, unit, type About, type Cell, type Spec, type Specs } from './engine';
import { tidy } from '../utils/numberInput';

type Units = [key: string, label: string, factor: number][];

/** A one-to-many converter: each factor turns the unit into the common base. */
const converter = (units: Units, value: number, from: string, about: About, min = 0): Spec => ({
  lead: false,
  fields: [num('v', 'Value', value, Number.isFinite(min) ? { min } : {}), select('u', 'From', units.map(([k, l]) => [k, l] as [string, string]), from)],
  run: ({ n, s }: { n: Record<string, number>; s: Record<string, string> }) => {
    const base = n.v * units.find(([k]) => k === s.u)![2];
    if (!Number.isFinite(base)) throw new Error('That value is too large to convert.');
    return {
      rows: units.map(([, l, f]): [string, Cell] => {
        const x = Number((base / f).toPrecision(10));
        if (!Number.isFinite(x)) throw new Error('That value is too large to convert.');
        const tiny = x !== 0 && (Math.abs(x) < 1e-6 || Math.abs(x) >= 1e15);
        return [l, { show: tiny ? x.toExponential(5).replace(/\.?0+e/, 'e') : showNumber(x), copy: String(x) }];
      }),
    };
  },
  about,
});

const LBF = 4.4482216152605;
const IN = 0.0254;
const FT = 0.3048;
const how = ['Type a value and choose the unit it is in.', 'Read it in every other unit at once.', 'Copy any line as a plain number.'];

/** 1/16-inch fractions, reduced. */
const inchText = (inches: number, denominator: number) => {
  const total = Math.round(Math.abs(inches) * denominator);
  const whole = Math.floor(total / denominator);
  let [a, b] = [total % denominator, denominator];
  while (a && a % 2 === 0) [a, b] = [a / 2, b / 2];
  return { whole, part: a ? `${a}/${b}` : '' };
};
const feetText = (inches: number, d: number) => {
  const total = Math.round(Math.abs(inches) * d) / d;
  const ft = Math.floor(total / 12);
  const { whole, part } = inchText(total - ft * 12, d);
  return `${inches < 0 && total ? '-' : ''}${showNumber(ft)} ft ${[whole || !part ? whole : '', part].filter((x) => x !== '').join(' ')} in`;
};
/** 5' 7 1/2", 5ft 7in, 67.5 in, 2' → inches. */
export function parseFeet(source: string): number {
  const s = source.trim().toLowerCase().replace(/[′’]/g, "'").replace(/[″”“]|''/g, '"').replace(/−/g, '-');
  const n = String.raw`(\d+(?:\.\d+)?)`;
  const t = new RegExp(`^(-?)\\s*(?:${n}\\s*(?:'|ft|feet|foot)\\s*-?\\s*)?(?:(\\d+(?:\\.\\d+)?(?!\\d*\\/))?\\s*-?\\s*(?:(\\d+)\\/(\\d+))?\\s*(?:"|in|inch|inches)?)?$`).exec(s);
  if (!t || !(t[2] || t[3] || t[4]) || (t[5] && !Number(t[5]))) throw new Error(`“${source.trim().slice(0, 30)}” is not a length. Write it like 5' 7 1/2" or 5 ft 7 in.`);
  const v = Number(t[2] ?? 0) * 12 + Number(t[3] ?? 0) + (t[4] ? Number(t[4]) / Number(t[5]) : 0);
  if (v > 1e12) throw new Error('That length is too large.');
  return t[1] ? -v : v;
}

const CUP = 236.5882365;
const FOODS: [string, number][] = [['Water or milk', 1], ['Plain flour', 0.53], ['Wholemeal flour', 0.51], ['White sugar', 0.85], ['Brown sugar, packed', 0.93], ['Icing sugar', 0.51], ['Butter', 0.96], ['Oil', 0.92], ['Honey or syrup', 1.42], ['Rice, uncooked', 0.8], ['Rolled oats', 0.38], ['Cocoa powder', 0.36], ['Salt, fine', 1.2], ['Ground almonds', 0.41], ['Grated cheese', 0.42], ['Baking powder', 0.9]];

const PAPER: [string, number, number][] = [
  ...['A', 'B', 'C'].flatMap((s) => Array.from({ length: 11 }, (_, i): [string, number, number] => {
    let [w, h] = { A: [841, 1189], B: [1000, 1414], C: [917, 1297] }[s] as [number, number];
    for (let k = 0; k < i; k++) [w, h] = [Math.floor(h / 2), w];
    return [`${s}${i}`, w, h];
  })),
  ['US Letter', 215.9, 279.4], ['US Legal', 215.9, 355.6], ['US Tabloid', 279.4, 431.8], ['US Executive', 184.15, 266.7], ['US Half Letter', 139.7, 215.9], ['Photo 4 × 6 in', 101.6, 152.4], ['Photo 5 × 7 in', 127, 177.8], ['Photo 8 × 10 in', 203.2, 254], ['Passport 35 × 45 mm', 35, 45], ['Passport 2 × 2 in', 50.8, 50.8], ['Business card (EU)', 85, 55], ['Business card (US)', 88.9, 50.8],
];

const dms = (v: number, pos: string, neg: string) => {
  const a = Math.round(Math.abs(v) * 3600 * 100) / 100;
  const d = Math.floor(a / 3600);
  const m = Math.floor((a - d * 3600) / 60);
  return `${d}° ${String(m).padStart(2, '0')}′ ${(a - d * 3600 - m * 60).toFixed(2).padStart(5, '0')}″ ${v < 0 && a ? neg : pos}`;
};
const dmm = (v: number, pos: string, neg: string) => {
  const a = Math.round(Math.abs(v) * 60 * 1e4) / 1e4;
  return `${Math.floor(a / 60)}° ${(a % 60).toFixed(4).padStart(7, '0')}′ ${v < 0 && a ? neg : pos}`;
};
/** 48.8584, 2.2945 or 48°51'30"N 2°17'40"E or N 48 51.5 E 2 17.67 */
export function parseCoordinates(source: string): [number, number] {
  const s = source.trim().toUpperCase().replace(/−/g, '-');
  const bad = () => new Error(`“${source.trim().slice(0, 50)}” is not a position. Write it like 48.8584, 2.2945 or 48°51'30"N 2°17'40"E.`);
  let parts: string[];
  const letters = [...s.matchAll(/[NSEW]/g)];
  if (letters.length === 2) {
    const [a, b] = letters.map((m) => m.index!);
    parts = a === 0 ? [s.slice(0, b), s.slice(b)] : [s.slice(0, a + 1), s.slice(a + 1)];
  } else if (letters.length) throw bad();
  else {
    parts = s.split(/\s*[,;]\s*/).filter(Boolean);
    if (parts.length !== 2) {
      const t = s.split(/\s+/);
      if (t.length % 2 || t.length > 6) throw bad();
      parts = [t.slice(0, t.length / 2).join(' '), t.slice(t.length / 2).join(' ')];
    }
  }
  const read = (p: string) => {
    const f = p.match(/\d+(?:\.\d+)?/g);
    if (!f || f.length > 3 || !/^[^A-Z]*[NSEW]?[^A-Z]*$/.test(p)) throw bad();
    const [d, m = 0, sec = 0] = f.map(Number);
    if (m >= 60 || sec >= 60) throw new Error('Minutes and seconds must be below 60.');
    const v = d + m / 60 + sec / 3600;
    return { v: /[SW]/.test(p) || /^[^\d]*-/.test(p) ? -v : v, lon: /[EW]/.test(p) };
  };
  let [a, b] = parts.map(read);
  if (letters.length === 2 && a.lon === b.lon) throw bad();
  if (a.lon) [a, b] = [b, a];
  if (Math.abs(a.v) > 90) throw new Error('Latitude must be between −90 and 90.');
  if (Math.abs(b.v) > 180) throw new Error('Longitude must be between −180 and 180.');
  return [a.v, b.v];
}

const specs: Specs = {
  'data-transfer-rate-converter': converter(
    [['bps', 'bit/s', 1], ['kbps', 'kbit/s', 1e3], ['mbps', 'Mbit/s', 1e6], ['gbps', 'Gbit/s', 1e9], ['tbps', 'Tbit/s', 1e12], ['Bs', 'byte/s', 8], ['kBs', 'kB/s', 8e3], ['MBs', 'MB/s', 8e6], ['GBs', 'GB/s', 8e9], ['KiBs', 'KiB/s', 8192], ['MiBs', 'MiB/s', 8388608], ['GiBs', 'GiB/s', 8589934592], ['GBh', 'GB per hour', 8e9 / 3600], ['TBd', 'TB per day', 8e12 / 86400]],
    100, 'mbps', {
      seo: 'Data Transfer Rate Converter: Mbps to MB/s',
      intro: 'A data transfer rate converter between Mbps, MB/s, MiB/s, Gbps and more, including gigabytes per hour and terabytes per day for quotas.',
      how, notes: ['A byte is 8 bits, so 100 Mbit/s is 12.5 MB/s.', 'Kilo, mega and giga are powers of 1,000. KiB, MiB and GiB are powers of 1,024.', 'Network speeds are quoted in bits and file sizes in bytes, which is why downloads look eight times slower than the contract.'],
      example: '100 Mbit/s\n12.5 MB/s, 45 GB per hour',
      faq: [['What is the difference between Mbps and MB/s?', 'Mbps is megabits, MB/s megabytes per second. Divide Mbps by 8 to get MB/s.'], ['Why is my download slower than my line?', 'Protocol overhead takes 5 to 10%, and Wi-Fi, the server and other users take more.'], ['How long will my download take?', 'Use the download time calculator, which works it out from the file size and speed.']],
    }),
  'torque-converter': converter(
    [['nm', 'newton metre (N·m)', 1], ['knm', 'kilonewton metre (kN·m)', 1000], ['ncm', 'newton centimetre (N·cm)', 0.01], ['kgm', 'kilogram-force metre (kgf·m)', 9.80665], ['kgcm', 'kilogram-force centimetre (kgf·cm)', 0.0980665], ['lbft', 'pound-foot (lbf·ft)', LBF * FT], ['lbin', 'pound-inch (lbf·in)', LBF * IN], ['ozin', 'ounce-inch (ozf·in)', (LBF * IN) / 16]],
    100, 'nm', {
      seo: 'Torque Converter: Nm to ft-lb, in-lb, kgf·cm',
      intro: 'A torque converter between newton metres, pound-feet, pound-inches, kilogram-force and ounce-inches, for wheel nuts, engines and servo motors.',
      how, notes: ['1 N·m is 0.737562 lbf·ft and 10.1972 kgf·cm.', 'Servo motors are usually rated in kgf·cm or ozf·in, engines in N·m or lbf·ft.', 'Set a torque wrench to the value in its own unit and never beyond its range.'],
      example: '100 N·m\n73.75621 lbf·ft, 885.0746 lbf·in',
      faq: [['Is it ft-lb or lb-ft?', 'Pound-foot (lbf·ft) is the correct name for torque, while foot-pound is energy. In workshops both mean torque.'], ['What torque do wheel nuts need?', 'Often 90 to 140 N·m for cars, but use the figure in the handbook of your car.'], ['How do I turn torque into power?', 'kW = N·m × rpm ÷ 9549.']],
    }, -Infinity),
  'force-converter': converter(
    [['n', 'newton (N)', 1], ['kn', 'kilonewton (kN)', 1000], ['mn', 'meganewton (MN)', 1e6], ['dyn', 'dyne', 1e-5], ['kgf', 'kilogram-force (kgf)', 9.80665], ['gf', 'gram-force (gf)', 0.00980665], ['tf', 'tonne-force (tf)', 9806.65], ['lbf', 'pound-force (lbf)', LBF], ['ozf', 'ounce-force (ozf)', LBF / 16], ['kip', 'kip', LBF * 1000], ['pdl', 'poundal', 0.138254954376]],
    100, 'n', {
      seo: 'Force Converter: Newtons, kgf, lbf and kN',
      intro: 'A force converter between newtons, kilonewtons, kilogram-force, pound-force, kips, dynes and more, with every unit shown at the same time.',
      how, notes: ['1 kgf is the weight of 1 kg under standard gravity, 9.80665 N.', '1 lbf is 4.4482216 N, and a kip is 1,000 lbf.', 'Forces may be negative, for example for compression.'],
      example: '100 N\n10.19716 kgf, 22.48089 lbf',
      faq: [['How do I convert kilograms to newtons?', 'Multiply by 9.80665. 10 kg weighs about 98 N on Earth.'], ['What does 22 kN on a carabiner mean?', 'It holds a force of 22,000 N, like the weight of about 2,240 kg, along its strong axis.'], ['What is a kip?', '1,000 pounds-force, used by structural engineers in the US.']],
    }, -Infinity),
  'density-converter': converter(
    [['kgm3', 'kg/m³', 1], ['gcm3', 'g/cm³', 1000], ['kgl', 'kg/L', 1000], ['gl', 'g/L', 1], ['mgml', 'mg/mL', 1], ['lbft3', 'lb/ft³', 0.45359237 / FT ** 3], ['lbin3', 'lb/in³', 0.45359237 / IN ** 3], ['lbgal', 'lb/US gal', 0.45359237 / 0.003785411784], ['ozin3', 'oz/in³', 0.028349523125 / IN ** 3]],
    1000, 'kgm3', {
      seo: 'Density Converter: kg/m³, g/cm³, lb/ft³',
      intro: 'A density converter between kg/m³, g/cm³, kg/L, pounds per cubic foot, per cubic inch and per gallon, with all results at once.',
      how, notes: ['1 g/cm³ equals 1 kg/L and 1,000 kg/m³.', 'Water is close to 1 g/cm³ or 62.4 lb/ft³ at room temperature.', 'Specific gravity is the density compared with water, so it has the same number as g/cm³.'],
      example: '1000 kg/m³\n62.42796 lb/ft³, 8.345404 lb/US gal',
      faq: [['How do I convert g/cm³ to kg/m³?', 'Multiply by 1,000. Aluminium at 2.7 g/cm³ is 2,700 kg/m³.'], ['What is specific gravity?', 'Density relative to water. A liquid with 0.8 floats on water.'], ['How do I work out the density of an object?', 'Divide its mass by its volume, or use the density calculator.']],
    }),
  'acceleration-converter': converter(
    [['ms2', 'm/s²', 1], ['g', 'standard gravity (g)', 9.80665], ['fts2', 'ft/s²', FT], ['gal', 'gal (cm/s²)', 0.01], ['kmhs', 'km/h per second', 1 / 3.6], ['mphs', 'mph per second', 0.44704], ['ins2', 'in/s²', IN]],
    9.80665, 'ms2', {
      seo: 'Acceleration Converter: m/s², g, ft/s²',
      intro: 'An acceleration converter between metres per second squared, g, feet per second squared, gal and km/h or mph gained per second.',
      how, notes: ['Standard gravity is defined as exactly 9.80665 m/s².', 'km/h per second is handy for cars: 0 to 100 in 5 seconds is 20 km/h per second, or 0.57 g.', 'Negative values are braking.'],
      example: '9.80665 m/s²\n1 g, 32.17405 ft/s²',
      faq: [['How many g does a car pull when braking hard?', 'About 1 g on dry tarmac with good tyres, half that in the wet.'], ['What is a gal?', '1 cm/s², named after Galileo and used in earthquake and gravity surveys.'], ['Is g the same as grams?', 'No. In italics or in context it is the acceleration of gravity, not the unit of mass.']],
    }, -Infinity),
  'illuminance-converter': converter(
    [['lx', 'lux', 1], ['klx', 'kilolux', 1000], ['fc', 'foot-candle', 1 / FT ** 2], ['ph', 'phot', 10000], ['nx', 'nox', 0.001]],
    500, 'lx', {
      seo: 'Lux to Foot-Candles Converter',
      intro: 'An illuminance converter between lux, foot-candles, kilolux, phot and nox, with typical light levels for offices, homes and plants to compare.',
      how, notes: ['1 foot-candle is one lumen per square foot, or 10.7639 lux.', 'Typical levels: living room 100 to 300 lux, office desk 500, operating table over 10,000, direct sun 100,000.', 'Lux measures light arriving on a surface, lumens the light leaving a lamp.'],
      example: '500 lux\n46.45152 foot-candles',
      faq: [['How many lux does a desk need?', 'About 500 lux for reading and screen work, by the European standard EN 12464.'], ['How do I turn lumens into lux?', 'Divide the lumens that reach a surface by its area in square metres.'], ['How bright is moonlight?', 'A full moon gives about 0.1 to 0.3 lux.']],
    }),
  'flow-rate-converter': converter(
    [['lmin', 'litres per minute', 1 / 60000], ['ls', 'litres per second', 0.001], ['lh', 'litres per hour', 1 / 3.6e6], ['m3h', 'm³ per hour', 1 / 3600], ['m3s', 'm³ per second', 1], ['mlmin', 'ml per minute', 1e-6 / 60], ['gpm', 'US gallons per minute', 0.003785411784 / 60], ['gph', 'US gallons per hour', 0.003785411784 / 3600], ['igpm', 'UK gallons per minute', 0.00454609 / 60], ['cfm', 'cubic feet per minute', FT ** 3 / 60], ['cfs', 'cubic feet per second', FT ** 3]],
    10, 'lmin', {
      seo: 'Flow Rate Converter: L/min, GPM, m³/h, CFM',
      intro: 'A flow rate converter between litres per minute, gallons per minute, cubic metres per hour and cubic feet per minute, for pumps, taps and fans.',
      how, notes: ['1 US gallon per minute is 3.785412 L/min.', 'Air flow of fans is usually given in CFM or m³/h: 1 CFM is 1.699011 m³/h.', 'UK gallons are 20% larger than US gallons.'],
      example: '10 L/min\n2.641721 US GPM, 0.6 m³/h',
      faq: [['How do I measure the flow of a tap?', 'Time how long a 10 litre bucket takes to fill, and divide 600 by the seconds to get litres per minute.'], ['What flow does a shower need?', 'About 8 to 12 L/min. Water-saving heads use 6 to 8.'], ['Can I use it for gases?', 'Yes for volume. A mass flow also depends on pressure and temperature.']],
    }),
  'viscosity-converter': converter(
    [['cp', 'centipoise (cP)', 0.001], ['p', 'poise (P)', 0.1], ['pas', 'pascal second (Pa·s)', 1], ['mpas', 'millipascal second (mPa·s)', 0.001], ['lbfts', 'lb/(ft·s)', 0.45359237 / FT], ['lbfth', 'lb/(ft·h)', 0.45359237 / FT / 3600], ['reyn', 'reyn (lbf·s/in²)', LBF / IN ** 2]],
    1, 'cp', {
      seo: 'Viscosity Converter: cP, Pa·s, Poise',
      intro: 'A dynamic viscosity converter between centipoise, pascal seconds, poise, reyn and pound units, with everyday liquids to compare against.',
      how, notes: ['1 cP is exactly 1 mPa·s, and water at 20 °C is about 1 cP.', 'Olive oil is around 80 cP, honey 2,000 to 10,000 and ketchup 50,000.', 'Kinematic viscosity in centistokes is this value in cP divided by the density in g/cm³.'],
      example: '1 cP\n0.001 Pa·s, 0.01 P',
      faq: [['What is the difference between cP and cSt?', 'cP is dynamic viscosity, cSt kinematic. Divide cP by the density in g/cm³ to get cSt.'], ['Why does oil get thinner when hot?', 'Its molecules move faster and slide past each other more easily, so viscosity falls quickly with temperature.'], ['What does SAE 10W-40 mean?', 'Two grades: how the oil flows cold in winter (W) and at 100 °C. They are ranges, not single values, so they cannot be converted here.']],
    }),
  'radiation-converter': converter(
    [['usv', 'microsievert (µSv)', 1e-6], ['msv', 'millisievert (mSv)', 0.001], ['sv', 'sievert (Sv)', 1], ['nsv', 'nanosievert (nSv)', 1e-9], ['urem', 'microrem (µrem)', 1e-8], ['mrem', 'millirem (mrem)', 1e-5], ['rem', 'rem', 0.01]],
    100, 'usv', {
      seo: 'Radiation Dose Converter: Sievert to Rem',
      intro: 'A radiation dose converter between sieverts, millisieverts, microsieverts, rem and millirem, with typical doses for flights, scans and nature.',
      how, notes: ['1 sievert is 100 rem, so 1 mSv is 100 mrem.', 'Typical doses: chest X-ray 0.02 to 0.1 mSv, transatlantic flight 0.05, natural background 2 to 3 a year, abdominal CT about 8.', 'Grays and rads measure absorbed energy. For X-rays and gamma rays 1 Gy counts as 1 Sv; for alpha particles it is 20.'],
      example: '100 µSv\n0.1 mSv, 10 mrem',
      faq: [['What is a safe dose?', 'Limits are 1 mSv a year for the public above background and 20 mSv a year for radiation workers in most countries.'], ['Can I add up doses?', 'Yes, effective doses in sieverts add up over time.'], ['What is the difference between a dose and a dose rate?', 'A dose is a total. A Geiger counter shows a rate, such as 0.1 µSv per hour, which you multiply by the time.']],
    }),
  'radioactivity-converter': converter(
    [['bq', 'becquerel (Bq)', 1], ['kbq', 'kilobecquerel (kBq)', 1e3], ['mbq', 'megabecquerel (MBq)', 1e6], ['gbq', 'gigabecquerel (GBq)', 1e9], ['dpm', 'decays per minute (dpm)', 1 / 60], ['pci', 'picocurie (pCi)', 0.037], ['nci', 'nanocurie (nCi)', 37], ['uci', 'microcurie (µCi)', 3.7e4], ['mci', 'millicurie (mCi)', 3.7e7], ['ci', 'curie (Ci)', 3.7e10]],
    370, 'mbq', {
      seo: 'Radioactivity Converter: Bq, Curie, dpm',
      intro: 'A radioactivity converter between becquerels, curies and decays per minute, from picocuries for radon to gigabecquerels in nuclear medicine.',
      how, notes: ['1 curie is exactly 3.7 × 10¹⁰ becquerels, and 1 becquerel is one decay a second.', 'Radon: 4 pCi/L, the US action level, equals 148 Bq/m³, since a cubic metre holds 1,000 litres.', 'Activity says how many atoms decay, not how harmful that is. The dose depends on the kind of radiation too.'],
      example: '370 MBq\n10 mCi',
      faq: [['How do I convert mCi to MBq?', 'Multiply by 37. 10 mCi is 370 MBq.'], ['How do I convert radon levels?', 'pCi/L × 37 gives Bq/m³.'], ['Is a banana radioactive?', 'Slightly. The potassium in one gives about 15 Bq, which is harmless.']],
    }),
  'magnetic-field-converter': converter(
    [['t', 'tesla (T)', 1], ['mt', 'millitesla (mT)', 1e-3], ['ut', 'microtesla (µT)', 1e-6], ['nt', 'nanotesla (nT)', 1e-9], ['g', 'gauss (G)', 1e-4], ['kg', 'kilogauss (kG)', 0.1], ['mg', 'milligauss (mG)', 1e-7]],
    50, 'ut', {
      seo: 'Tesla to Gauss Converter (Magnetic Field)',
      intro: 'A magnetic field converter between tesla, gauss and their multiples, with typical fields of the Earth, magnets and MRI scanners to compare.',
      how, notes: ['1 tesla is 10,000 gauss.', 'The field of the Earth is 25 to 65 µT, a fridge magnet about 5 mT, a neodymium magnet over 1 T and an MRI scanner 1.5 to 3 T.', 'In air, 1 gauss equals 1 oersted.'],
      example: '50 µT\n0.5 G, 500 mG',
      faq: [['Which unit do EMF meters show?', 'Usually milligauss or microtesla. 1 µT is 10 mG.'], ['How strong is a phone compass?', 'It reads the field of the Earth, about 50 µT, and is easily misled by a magnetic case.'], ['Is a strong magnet dangerous?', 'It can disturb pacemakers and insulin pumps and crush fingers. Keep strong magnets away from children.']],
    }, -Infinity),
  'astronomical-distance-converter': converter(
    [['km', 'kilometre', 1], ['mi', 'mile', 1.609344], ['ls', 'light-second', 299792.458], ['lm', 'light-minute', 299792.458 * 60], ['ld', 'lunar distance', 384399], ['au', 'astronomical unit (au)', 149597870.7], ['ly', 'light-year', 9460730472580.8], ['pc', 'parsec', 30856775814913.67], ['kpc', 'kiloparsec', 30856775814913.67e3], ['mpc', 'megaparsec', 30856775814913.67e6]],
    1, 'ly', {
      seo: 'Light-Year Converter: ly, Parsec, AU, km',
      intro: 'An astronomical distance converter between light-years, parsecs, astronomical units, light-seconds, lunar distances, kilometres and miles.',
      how, notes: ['A light-year is the distance light covers in 365.25 days, 9,460,730,472,580.8 km.', 'An astronomical unit is the mean distance from the Earth to the Sun, defined as 149,597,870.7 km.', 'A parsec is the distance at which 1 au spans one arc second, 3.26156 light-years.'],
      example: '1 light-year\n63,241.08 au, 0.3066014 parsec',
      faq: [['Is a light-year a time?', 'No, a distance. The nearest star after the Sun is 4.24 light-years away, so we see it as it was 4.24 years ago.'], ['Why do astronomers prefer parsecs?', 'They follow directly from measuring how a star shifts over the year: distance = 1 ÷ parallax in arc seconds.'], ['How far away is the Sun in light time?', 'About 499 light-seconds, or 8 minutes 19 seconds.']],
    }),
  'charge-converter': converter(
    [['c', 'coulomb (C)', 1], ['mc', 'millicoulomb (mC)', 1e-3], ['uc', 'microcoulomb (µC)', 1e-6], ['mah', 'milliampere-hour (mAh)', 3.6], ['ah', 'ampere-hour (Ah)', 3600], ['e', 'elementary charges', 1.602176634e-19], ['f', 'faraday', 96485.33212]],
    3000, 'mah', {
      seo: 'mAh to Ah and Coulomb Converter',
      intro: 'An electric charge converter between mAh, Ah, coulombs, faradays and elementary charges, for batteries, capacitors and electrochemistry.',
      how, notes: ['1 Ah is 3,600 coulombs, because an ampere is a coulomb per second.', 'A faraday is the charge of one mole of electrons.', 'For energy multiply Ah by the voltage: 3 Ah at 3.7 V is 11.1 Wh.'],
      example: '3000 mAh\n3 Ah, 10,800 C',
      faq: [['How do I convert mAh to Wh?', 'Multiply by the voltage and divide by 1,000. 10,000 mAh at 3.7 V is 37 Wh.'], ['Can I take my power bank on a plane?', 'Usually up to 100 Wh in hand luggage, which is about 27,000 mAh at 3.7 V.'], ['Is a coulomb a lot?', 'For a battery no, for static electricity yes. A spark from a doorknob moves only microcoulombs.']],
    }, -Infinity),
  'feet-inches-calculator': {
    fields: [text('a', 'First length', "5' 7 1/2\"", { hint: "Such as 5' 7 1/2\", 5 ft 7 in or 67.5 in." }), select('op', 'Operation', [['+', '+ add'], ['-', '− subtract'], ['*', '× multiply by a number'], ['/', '÷ divide by a number']]), text('b', 'Second length, or a number', "2' 10 3/4\""), select('d', 'Round to', [['16', '1/16 inch'], ['8', '1/8 inch'], ['32', '1/32 inch'], ['64', '1/64 inch'], ['4', '1/4 inch']])],
    run: ({ s }) => {
      const a = parseFeet(s.a);
      let r: number;
      if (s.op === '+' || s.op === '-') r = a + (s.op === '+' ? 1 : -1) * parseFeet(s.b);
      else {
        const k = Number(s.b.trim());
        if (!s.b.trim() || !Number.isFinite(k)) throw new Error('Enter a plain number, such as 3, to multiply or divide by.');
        if (s.op === '/' && k === 0) throw new Error('Dividing by zero has no answer.');
        r = s.op === '*' ? a * k : a / k;
      }
      if (Math.abs(r) > 1e12) throw new Error('The result is too large.');
      const d = Number(s.d);
      const i = inchText(r, d);
      const sign = r < 0 ? '-' : '';
      return { rows: [['Feet and inches', feetText(r, d)], ['Inches', `${sign}${showNumber(i.whole)}${i.part ? ` ${i.part}` : ''} in`], ['Decimal inches', unit(fix(r, 5), 'in')], ['Decimal feet', unit(fix(r / 12, 6), 'ft')], ['Centimetres', unit(fix(r * 2.54, 4), 'cm')], ['Metres', unit(fix(r * 0.0254, 5), 'm')]] };
    },
    about: {
      seo: 'Feet and Inches Calculator with Fractions',
      intro: 'A feet and inches calculator that adds, subtracts, multiplies and divides lengths with fractions, and shows the result in feet, inches and metric.',
      notes: ['Lengths can be typed the usual ways: 5\' 7 1/2", 5 ft 7 in, 67.5 in or 7/8.', 'A number without a unit is read as inches.', 'The decimal and metric results are exact; only the fraction is rounded, to the size you choose.'],
      example: '5\' 7 1/2" + 2\' 10 3/4"\n8 ft 6 1/4 in',
      faq: [['How do I turn decimal feet into inches?', 'Multiply the part after the point by 12. 5.25 ft is 5 ft 3 in.'], ['Which fraction should I round to?', '1/16 inch is the finest mark on most tape measures.'], ['Can I divide a length into equal parts?', 'Yes. Choose divide and enter the number of parts.']],
    },
  },
  'height-converter': {
    fields: [select('m', 'Convert', [['cm', 'Centimetres to feet and inches'], ['ft', 'Feet and inches to centimetres']]), num('cm', 'Height (cm)', 175, { gt: 0, max: 1000, when: (r) => r.m === 'cm' }), num('ft', 'Feet', 5, { min: 0, max: 30, int: true, when: (r) => r.m === 'ft' }), num('in', 'Inches', 9, { min: 0, max: 400, when: (r) => r.m === 'ft' })],
    run: ({ n, s }) => {
      const cm = s.m === 'cm' ? n.cm : (n.ft * 12 + n.in) * 2.54;
      if (!(cm > 0)) throw new Error('Enter a height greater than zero.');
      const inches = cm / 2.54;
      const half = Math.round(inches * 2) / 2;
      const base = Math.floor(cm) - 5;
      return { rows: [['Feet and inches', `${Math.floor(half / 12)} ft ${plainNumber(half % 12)} in`], ['Exactly', `${Math.floor(fix(inches, 2) / 12)} ft ${plainNumber(fix(fix(inches, 2) % 12, 2))} in`], ['Centimetres', unit(fix(cm, 2), 'cm')], ['Metres', unit(fix(cm / 100, 4), 'm')], ['Inches', unit(fix(inches, 2), 'in')]], table: { caption: 'Nearby heights', head: ['cm', 'Feet and inches'], rows: Array.from({ length: 11 }, (_, i) => base + i).filter((x) => x > 0).map((x) => { const h = Math.round((x / 2.54) * 2) / 2; return [x, `${Math.floor(h / 12)} ft ${plainNumber(h % 12)} in`]; }) } };
    },
    about: {
      seo: 'Height Converter: cm to Feet and Inches',
      intro: 'A height converter between centimetres and feet and inches, rounded to the nearest half inch and exact, with a small chart of nearby heights.',
      notes: ['An inch is exactly 2.54 cm and a foot is 12 inches.', 'The first line is rounded to half an inch, the way heights are usually given.', 'The chart shows the ten centimetres around your value.'],
      example: '175 cm\n5 ft 9 in',
      faq: [['How tall is 180 cm in feet?', '5 ft 11 in, rounded: 5 ft 10.87 in exactly.'], ['How tall is 6 feet in cm?', '182.88 cm.'], ['Why does my height change during the day?', 'The discs in your spine compress. Most people are 1 to 2 cm shorter in the evening.']],
    },
  },
  'cooking-converter': {
    fields: [pos('v', 'Amount', 2), select('u', 'Unit', [['cup', 'US cup'], ['mcup', 'Metric cup (250 ml)'], ['tbsp', 'Tablespoon (US)'], ['tsp', 'Teaspoon (US)'], ['ml', 'Millilitre'], ['floz', 'US fluid ounce'], ['g', 'Gram'], ['oz', 'Ounce'], ['lb', 'Pound'], ['stick', 'Stick of butter']]), select('f', 'Ingredient', FOODS.map(([l]) => l), 'Plain flour')],
    run: ({ n, s }) => {
      const rho = FOODS.find(([l]) => l === s.f)![1];
      const ml: Record<string, number> = { cup: CUP, mcup: 250, tbsp: CUP / 16, tsp: CUP / 48, ml: 1, floz: CUP / 8, g: 1 / rho, oz: 28.349523125 / rho, lb: 453.59237 / rho, stick: 113.4 / rho };
      const v = n.v * ml[s.u];
      const g = v * rho;
      if (!Number.isFinite(v) || !Number.isFinite(g * 1000) || v > 1e12) throw new Error('That amount is too large.');
      const dp = (x: number) => fix(x, x < 10 ? 2 : x < 100 ? 1 : 0);
      return { rows: [['Grams', unit(dp(g), 'g')], ['Ounces', unit(dp(g / 28.349523125), 'oz')], ['US cups', dp(v / CUP)], ['Metric cups', dp(v / 250)], ['Tablespoons', dp((v / CUP) * 16)], ['Teaspoons', dp((v / CUP) * 48)], ['Millilitres', unit(dp(v), 'ml')], ['US fluid ounces', dp((v / CUP) * 8)]], note: 'Weights per cup are averages for spooned and levelled ingredients. Packing changes them by 10 to 20%.' };
    },
    about: {
      seo: 'Cooking Converter: Cups to Grams by Ingredient',
      intro: 'A cooking converter from cups, spoons and ounces to grams and millilitres that knows the weight of flour, sugar, butter, rice and more.',
      notes: ['Cups measure volume and grams weight, so the answer depends on the ingredient: a cup of flour is about 125 g, a cup of sugar 200 g.', 'A US cup is 236.6 ml. The metric cup of Australia and others is 250 ml.', 'A stick of butter is 113 g, or 8 tablespoons.'],
      example: '2 US cups of plain flour\n251 g',
      faq: [['How much does a cup of flour weigh?', 'About 125 g when spooned into the cup and levelled. Scooped straight from the bag it can reach 150 g.'], ['How many tablespoons are in a cup?', '16 in a US cup, and there are 3 teaspoons in a tablespoon.'], ['Are UK and US cups the same?', 'Older UK recipes use an imperial cup of 284 ml. Modern ones give grams.']],
    },
  },
  'oven-temperature-converter': {
    fields: [num('v', 'Temperature', 180, { min: 0, max: 1000 }), select('u', 'Unit', [['c', '°C'], ['f', '°F'], ['fan', '°C, fan oven'], ['gas', 'Gas mark']])],
    run: ({ n, s }) => {
      let c = n.v;
      if (s.u === 'f') c = ((n.v - 32) * 5) / 9;
      if (s.u === 'fan') c = n.v + 20;
      if (s.u === 'gas') {
        if (n.v > 10 || n.v <= 0) throw new Error('Gas marks run from ¼ (0.25) to 10.');
        const f = n.v < 1 ? (n.v < 0.375 ? 225 : 250) : 250 + 25 * n.v;
        c = ((f - 32) * 5) / 9;
      }
      const f = (c * 9) / 5 + 32;
      const g = f < 212.5 || f > 512.5 ? 'Outside the scale' : f < 237.5 ? '¼' : f < 262.5 ? '½' : String(Math.round((f - 250) / 25));
      return { rows: [['Celsius', unit(fix(c, 0), '°C')], ['Fan oven', unit(fix(c - 20, 0), '°C')], ['Fahrenheit', unit(fix(f, 0), '°F')], ['Gas mark', g], ['Called', c < 120 ? 'Very low' : c < 150 ? 'Low' : c < 175 ? 'Moderately low' : c < 200 ? 'Moderate' : c < 220 ? 'Hot' : 'Very hot']] };
    },
    about: {
      seo: 'Oven Temperature Converter: °C, °F, Gas Mark, Fan',
      intro: 'An oven temperature converter between Celsius, Fahrenheit, gas mark and fan oven settings, so a recipe from anywhere works in your kitchen.',
      notes: ['Fan ovens are set 20 °C lower than conventional ones, because moving air heats faster.', 'Gas mark 1 is 275 °F and each mark adds 25 °F.', 'Round to the nearest mark on your dial. Most ovens are off by 10 °C or more anyway.'],
      example: '180 °C\n356 °F, gas mark 4, fan 160 °C',
      faq: [['What is 350 °F in Celsius?', '177 °C, which recipes round to 180 °C or gas mark 4.'], ['Do I also shorten the time in a fan oven?', 'If you lower the temperature by 20 °C, keep the time but check ten minutes early.'], ['How do I test my oven?', 'Put an oven thermometer in the middle for 20 minutes after it has heated up, and compare with the dial.']],
    },
  },
  'paper-size-converter': {
    fields: [select('p', 'Paper', PAPER.map(([l]) => l), 'A4'), select('o', 'Orientation', [['p', 'Portrait'], ['l', 'Landscape']]), num('dpi', 'Resolution (DPI)', 300, { min: 1, max: 10000 })],
    run: ({ n, s }) => {
      let [, w, h] = PAPER.find(([l]) => l === s.p)!;
      if ((s.o === 'l') !== w > h) [w, h] = [h, w];
      const pair = (k: number, dp: number, u: string) => `${plainNumber(fix(w * k, dp))} × ${plainNumber(fix(h * k, dp))} ${u}`;
      const px = (d: number) => `${Math.round((w / 25.4) * d)} × ${Math.round((h / 25.4) * d)} px`;
      return { rows: [['Millimetres', pair(1, 2, 'mm')], ['Centimetres', pair(0.1, 2, 'cm')], ['Inches', pair(1 / 25.4, 2, 'in')], ['PDF points', pair(72 / 25.4, 1, 'pt')], [`Pixels at ${plainNumber(n.dpi)} DPI`, px(n.dpi)], ['Pixels on screen (96 DPI)', px(96)], ['Ratio', `1 : ${fix(Math.max(w, h) / Math.min(w, h), 4)}`]], table: { caption: 'All sizes', head: ['Name', 'Millimetres', 'Inches', '300 DPI'], rows: PAPER.map(([l, a, b]) => [l, `${plainNumber(a)} × ${plainNumber(b)}`, `${fix(a / 25.4, 2)} × ${fix(b / 25.4, 2)}`, `${Math.round((a / 25.4) * 300)} × ${Math.round((b / 25.4) * 300)}`]) } };
    },
    about: {
      seo: 'Paper Sizes in mm, Inches and Pixels (A4, Letter)',
      intro: 'A paper size converter for A, B and C series, US Letter and Legal, photos and cards, in millimetres, inches, PDF points and pixels at any DPI.',
      notes: ['A0 has an area of one square metre, and each next size is the one before cut in half.', 'The A series always has a ratio of 1 : √2, so halving keeps the shape.', 'C sizes are envelopes: a C5 envelope holds an A5 sheet, or an A4 folded once.'],
      example: 'A4\n210 × 297 mm, 8.27 × 11.69 in, 2480 × 3508 px at 300 DPI',
      faq: [['How many pixels is A4?', '2480 × 3508 at 300 DPI, 1240 × 1754 at 150 DPI and 794 × 1123 at the 96 DPI of web browsers.'], ['Is A4 the same as Letter?', 'No. A4 is 6 mm narrower and 18 mm taller than US Letter.'], ['Which DPI do I need for printing?', '300 for photos and brochures, 150 for posters seen from further away.']],
    },
  },
  'pixels-to-cm-converter': {
    lead: 'Centimetres',
    fields: [pos('v', 'Value', 1920), select('u', 'Unit', [['px', 'Pixels'], ['cm', 'Centimetres'], ['mm', 'Millimetres'], ['in', 'Inches'], ['pt', 'Points']]), pos('dpi', 'Resolution (DPI or PPI)', 300, { max: 100000 })],
    run: ({ n, s }) => {
      const inch = n.v / { px: n.dpi, cm: 2.54, mm: 25.4, in: 1, pt: 72 }[s.u]!;
      if (!Number.isFinite(inch) || inch > 1e12) throw new Error('That value is too large to convert.');
      return { rows: [['Pixels', unit(fix(inch * n.dpi, 2), 'px')], ['Centimetres', unit(fix(inch * 2.54, 4), 'cm')], ['Millimetres', unit(fix(inch * 25.4, 3), 'mm')], ['Inches', unit(fix(inch, 5), 'in')], ['Points', unit(fix(inch * 72, 3), 'pt')]], table: { caption: 'The same size at other resolutions', head: ['DPI', 'Pixels', 'What these pixels print at (cm)'], rows: [72, 96, 150, 200, 300, 600].map((d) => [d, fix(inch * d, 1), fix(((inch * n.dpi) / d) * 2.54, 2)]) } };
    },
    about: {
      seo: 'Pixels to cm, mm and Inches Converter',
      intro: 'A pixels to centimetres converter for any DPI that also works from centimetres, millimetres, inches and points back to pixels.',
      notes: ['Centimetres = pixels ÷ DPI × 2.54. Without a DPI a pixel has no fixed size.', 'Web browsers treat 96 CSS pixels as one inch. Printing normally uses 300 DPI.', 'The table shows how large the same number of pixels prints at other resolutions.'],
      example: '1920 px at 300 DPI\n16.256 cm',
      faq: [['How many pixels are in a centimetre?', '118.11 at 300 DPI, 59.06 at 150 and 37.8 at 96.'], ['Does changing the DPI change the image?', 'Not on screen. It only tells the printer how large to make each pixel.'], ['Can I print a small image larger?', 'Yes, but below about 150 DPI at the final size it looks soft up close.']],
    },
  },
  'typography-unit-converter': {
    lead: false,
    fields: [pos('v', 'Value', 12, { max: 1e9 }), select('u', 'Unit', [['pt', 'Points (pt)'], ['px', 'CSS pixels (px)'], ['pc', 'Picas (pc)'], ['in', 'Inches (in)'], ['mm', 'Millimetres (mm)'], ['cm', 'Centimetres (cm)'], ['q', 'Quarter-millimetres (Q)'], ['em', 'em or rem'], ['twip', 'Twips'], ['dd', 'Didot points']]), pos('base', 'Base size for em and rem (px)', 16, { max: 1000 })],
    run: ({ n, s }) => {
      const k: Record<string, number> = { px: 1, pt: 96 / 72, pc: 16, in: 96, mm: 96 / 25.4, cm: 96 / 2.54, q: 96 / 101.6, em: n.base, twip: 96 / 1440, dd: (0.375971510416667 * 96) / 25.4 };
      const px = n.v * k[s.u];
      const L: Record<string, string> = { px: 'CSS pixels', pt: 'Points', pc: 'Picas', em: 'em or rem', in: 'Inches', cm: 'Centimetres', mm: 'Millimetres', q: 'Quarter-millimetres (Q)', twip: 'Twips', dd: 'Didot points' };
      return { rows: Object.entries(L).map(([u, l]): [string, Cell] => [l, unit(fix(px / k[u], 5), u === 'twip' ? 'twips' : u)]) };
    },
    about: {
      seo: 'Typography Unit Converter: pt, px, pica, em',
      intro: 'A typography unit converter between points, CSS pixels, picas, em, millimetres, twips and Didot points, for print and web design.',
      notes: ['In CSS an inch is 96 px and 72 pt, so 1 pt is 1.3333 px.', 'A pica is 12 points or 16 px. A twip, used in Word and RTF files, is 1/20 of a point.', 'An em depends on the font size around it and a rem on the size of the page, 16 px by default.'],
      example: '12 pt\n16 px, 1 pc, 1 rem',
      faq: [['What is 12 pt in pixels?', '16 px. Multiply points by 4/3.'], ['Should I use pt or px on a website?', 'Use rem for text so that it follows the reader’s settings. Points are meant for print.'], ['What is a Didot point?', 'The old European point of 0.376 mm, about 7% larger than the desktop publishing point.']],
    },
  },
  'shoe-size-converter': {
    lead: false,
    fields: [select('w', 'For', [['m', 'Men'], ['f', 'Women'], ['k', 'Children']]), select('u', 'You know the', [['eu', 'EU size'], ['uk', 'UK or Indian size'], ['us', 'US size'], ['cm', 'Foot length (cm)'], ['in', 'Foot length (in)']]), num('v', 'Value', 42, { gt: 0, max: 60 })],
    run: ({ n, s }) => {
      // Last length = foot + 1.5 cm. EU counts it in 2/3 cm, UK and US in 1/3 inch.
      const usShift = { m: 24, f: 22.5, k: 11.67 }[s.w]!;
      const ukShift = s.w === 'k' ? 12 : 25;
      const last = { eu: n.v / 1.5, uk: ((n.v + ukShift) / 3) * 2.54, us: ((n.v + usShift) / 3) * 2.54, cm: n.v + 1.5, in: n.v * 2.54 + 1.5 }[s.u]!;
      const foot = last - 1.5;
      if (foot < 7 || foot > 38) throw new Error('That is outside the range of shoe sizes. Check the value and the system.');
      const half = (x: number) => Math.round(x * 2) / 2;
      const [uk, us] = [half((last / 2.54) * 3 - ukShift), half((last / 2.54) * 3 - usShift)];
      const kid = (x: number) => (x <= 0 ? 'Below 0' : s.w === 'k' && x > 13.5 ? `${plainNumber(x - 13)} (youth)` : plainNumber(x));
      return { rows: [['EU', plainNumber(half(last * 1.5))], ['UK and India', kid(uk)], [s.w === 'm' ? 'US men' : s.w === 'f' ? 'US women' : 'US children', kid(us)], ['Foot length', unit(fix(foot, 1), 'cm')], ['Foot length in inches', unit(fix(foot / 2.54, 2), 'in')], ['Japan (cm)', plainNumber(half(foot))]], note: 'Brands differ by up to a full size. Measure your foot in the evening and compare with the chart of the brand.' };
    },
    about: {
      seo: 'Shoe Size Converter: EU, UK, US and cm',
      intro: 'A shoe size converter between EU, UK, Indian, US and Japanese sizes and foot length, for men, women and children, from the standard formulas.',
      notes: ['EU sizes count the inner length in steps of 2/3 cm, UK and US sizes in thirds of an inch.', 'The inner length is taken as the foot plus 1.5 cm.', 'US women’s sizes are 1.5 above men’s. Children’s sizes run to 13.5 and then start again at 1.'],
      example: 'Men, EU 42\nUK 8, US 9, 26.5 cm',
      faq: [['How do I measure my foot?', 'Stand on paper with your heel against a wall, mark the longest toe, and measure. Use the longer foot.'], ['Are UK and Indian sizes the same?', 'Yes, Indian sizes follow the UK system. Some brands print both UK and US.'], ['Why do charts disagree?', 'There is no single binding standard and every brand uses its own lasts. Trust the length in centimetres most.']],
    },
  },
  'ring-size-converter': {
    lead: false,
    fields: [select('u', 'You know the', [['d', 'Inner diameter (mm)'], ['c', 'Inner circumference (mm), EU or ISO size'], ['us', 'US or Canadian size'], ['uk', 'UK or Australian size']]), num('v', 'Value', 17.3, { min: 0, max: 100, when: (r) => r.u !== 'uk' }), text('l', 'Letter', 'N½', { hint: 'A to Z, with ½ if needed.', when: (r) => r.u === 'uk' })],
    run: ({ n, s }) => {
      let c: number;
      if (s.u === 'uk') {
        const t = /^([A-Z])\s*(½|1\/2|\.5)?$/i.exec(s.l.trim());
        if (!t) throw new Error('Enter a letter from A to Z, with ½ if needed, such as N½.');
        c = 37.8 + 1.25 * (t[1].toUpperCase().charCodeAt(0) - 65 + (t[2] ? 0.5 : 0));
      } else c = s.u === 'd' ? n.v * Math.PI : s.u === 'c' ? n.v : (0.458 + 0.032 * n.v) * 25.4 * Math.PI;
      if (c < 36 || c > 80) throw new Error('That is outside the usual range of ring sizes. Check the value and the unit.');
      const us = (c / Math.PI / 25.4 - 0.458) / 0.032;
      const k = Math.round(((c - 37.8) / 1.25) * 2) / 2;
      const uk = k < 0 ? 'Below A' : k > 25.5 ? 'Above Z' : `${String.fromCharCode(65 + Math.floor(k))}${k % 1 ? '½' : ''}`;
      return { rows: [['US and Canada', us < 0 ? 'Below 0' : plainNumber(Math.round(us * 4) / 4)], ['UK and Australia', uk], ['EU and ISO', plainNumber(Math.round(c))], ['India and Japan, about', plainNumber(Math.max(1, Math.round(c - 40)))], ['Inner diameter', unit(fix(c / Math.PI, 2), 'mm')], ['Inner circumference', unit(fix(c, 1), 'mm')]], note: 'Charts differ by up to half a size. A jeweller can measure you exactly.' };
    },
    about: {
      seo: 'Ring Size Converter: US, UK, EU and mm',
      intro: 'A ring size converter between US, UK, EU and Indian sizes and the inner diameter or circumference in millimetres, for rings you already own.',
      how: ['Measure across the inside of a ring that fits, or choose a size system you know.', 'Enter the value.', 'Read the size in every other system.'],
      notes: ['The ISO size is the inner circumference in millimetres, so 54 means 54 mm.', 'A US size adds 0.032 inches to the diameter. A UK letter adds 1.25 mm to the circumference.', 'Wide bands need about half a size more.'],
      example: '17.3 mm inside\nUS 7, UK N, EU 54',
      faq: [['How do I measure my finger at home?', 'Wrap a strip of paper around it, mark where it overlaps, and enter that length as the circumference.'], ['When is the best time to measure?', 'In the evening at room temperature. Fingers are thinner in the cold and in the morning.'], ['Can a ring be resized?', 'Plain gold and silver usually by one or two sizes. Titanium, tungsten and rings set all round cannot.']],
    },
  },
  'clothing-size-converter': {
    lead: false,
    fields: [select('w', 'For', [['f', 'Women'], ['m', 'Men (jackets and suits)'], ['s', 'Men (shirts, collar)']]), select('sys', 'Size system', [['0', 'US'], ['1', 'UK'], ['2', 'Germany, Netherlands, Scandinavia'], ['3', 'France, Spain'], ['4', 'Italy']]), num('v', 'Size', 8, { min: 0, max: 80 })],
    run: ({ n, s }) => {
      const T: Record<string, { rows: (string | number)[][]; head: string[] }> = {
        f: { head: ['US', 'UK', 'DE', 'FR', 'IT', 'Letter'], rows: [[0, 4, 30, 32, 36, 'XXS'], [2, 6, 32, 34, 38, 'XS'], [4, 8, 34, 36, 40, 'S'], [6, 10, 36, 38, 42, 'S'], [8, 12, 38, 40, 44, 'M'], [10, 14, 40, 42, 46, 'M'], [12, 16, 42, 44, 48, 'L'], [14, 18, 44, 46, 50, 'L'], [16, 20, 46, 48, 52, 'XL'], [18, 22, 48, 50, 54, 'XL'], [20, 24, 50, 52, 56, 'XXL']] },
        m: { head: ['US', 'UK', 'DE', 'FR', 'IT', 'Letter'], rows: [[32, 32, 42, 42, 42, 'XXS'], [34, 34, 44, 44, 44, 'XS'], [36, 36, 46, 46, 46, 'S'], [38, 38, 48, 48, 48, 'M'], [40, 40, 50, 50, 50, 'M'], [42, 42, 52, 52, 52, 'L'], [44, 44, 54, 54, 54, 'XL'], [46, 46, 56, 56, 56, 'XL'], [48, 48, 58, 58, 58, 'XXL'], [50, 50, 60, 60, 60, '3XL']] },
        s: { head: ['US', 'UK', 'DE', 'FR', 'IT', 'Letter'], rows: [[14, 14, 36, 36, 36, 'S'], [14.5, 14.5, 37, 37, 37, 'S'], [15, 15, 38, 38, 38, 'M'], [15.5, 15.5, 39, 39, 39, 'M'], [15.75, 15.75, 40, 40, 40, 'L'], [16, 16, 41, 41, 41, 'L'], [16.5, 16.5, 42, 42, 42, 'XL'], [17, 17, 43, 43, 43, 'XL'], [17.5, 17.5, 44, 44, 44, 'XXL']] },
      };
      const t = T[s.w];
      const c = Number(s.sys);
      const hit = t.rows.find((r) => r[c] === n.v);
      if (!hit) throw new Error(`There is no size ${plainNumber(n.v)} in that system. It has ${t.rows.map((r) => r[c]).join(', ')}.`);
      const L = ['US', 'UK', 'Germany and northern Europe', 'France and Spain', 'Italy', 'Letter size'];
      return { rows: hit.map((v, i): [string, Cell] => [L[i], String(v)]), table: { caption: 'Whole chart', head: t.head, rows: t.rows.map((r) => r.map(String)) }, note: 'Sizes are not standardised. Check the measurements in centimetres on the page of the shop.' };
    },
    about: {
      seo: 'Clothing Size Converter: US, UK, EU',
      intro: 'A clothing size converter for women’s clothes, men’s suits and shirts between US, UK, German, French and Italian sizes, with the full chart.',
      notes: ['Women: UK = US + 4, Germany = US + 30, France = US + 32, Italy = US + 36.', 'Men’s jackets in Europe are 10 above the US and UK chest size in inches.', 'Shirt collars are in inches in the US and UK and in centimetres elsewhere.'],
      example: 'Women, US 8\nUK 12, DE 38, FR 40, IT 44',
      faq: [['Why does the same size fit differently?', 'Brands choose their own measurements, and sizes have grown over the decades, which is known as vanity sizing.'], ['Is an EU size the same everywhere?', 'No. A German 38 is a French 40 and an Italian 44.'], ['What should I measure?', 'Bust or chest, waist and hips in centimetres. Nearly every shop has a table for these.']],
    },
  },
  'coordinate-converter': {
    lead: false,
    fields: [text('p', 'Position', '48°51\'30.2"N 2°17\'40.2"E', { hint: 'Latitude first. Decimal, or degrees with minutes and seconds.' })],
    run: ({ s }) => {
      const [a, b] = parseCoordinates(s.p);
      const dd = `${fix(a, 6)}, ${fix(b, 6)}`;
      const zone = Math.min(60, Math.floor((b + 180) / 6) + 1);
      return { rows: [['Decimal degrees', dd], ['Degrees, minutes, seconds', `${dms(a, 'N', 'S')} ${dms(b, 'E', 'W')}`], ['Degrees and decimal minutes', `${dmm(a, 'N', 'S')} ${dmm(b, 'E', 'W')}`], ['Geo link', `geo:${fix(a, 6)},${fix(b, 6)}`], ['OpenStreetMap', `https://www.openstreetmap.org/?mlat=${fix(a, 6)}&mlon=${fix(b, 6)}#map=16/${fix(a, 6)}/${fix(b, 6)}`], ['GeoJSON', `{"type":"Point","coordinates":[${fix(b, 6)},${fix(a, 6)}]}`], ['UTM zone', `${zone}${a >= 0 ? 'N' : 'S'}`], ['Opposite side of the Earth', `${fix(-a, 6)}, ${fix(b > 0 ? b - 180 : b + 180, 6)}`]] };
    },
    about: {
      seo: 'Coordinate Converter: DMS to Decimal Degrees',
      intro: 'A coordinate converter between decimal degrees, degrees minutes seconds and decimal minutes that also makes map links and GeoJSON.',
      notes: ['Decimal = degrees + minutes ÷ 60 + seconds ÷ 3600. South and west are negative.', 'Latitude comes first, except in GeoJSON, which puts longitude first.', 'Six decimal places are about 11 cm on the ground, more than any phone can measure.', 'The page only builds the map links. Nothing is looked up until you open one.'],
      example: '48°51\'30.2"N 2°17\'40.2"E\n48.858389, 2.2945',
      faq: [['Which comes first, latitude or longitude?', 'Latitude in everyday use and on most maps. GeoJSON and many programming libraries take longitude first, a common cause of points in the sea.'], ['Why are my coordinates off by a few hundred metres?', 'They may use another datum, such as an old national grid. This page assumes WGS 84, the system of GPS.'], ['How precise is a second?', 'One second of latitude is about 31 metres.']],
    },
  },
  'gps-distance-calculator': {
    fields: [text('a', 'From', '51.5074, -0.1278'), text('b', 'To', '48.8566, 2.3522'), pos('v', 'Speed (km/h)', 900, { optional: true })],
    run: ({ n, s }) => {
      const [[p1, l1], [p2, l2]] = [parseCoordinates(s.a), parseCoordinates(s.b)];
      const r = (d: number) => (d * Math.PI) / 180;
      const [f1, f2, dl] = [r(p1), r(p2), r(l2 - l1)];
      const h = Math.sin((f2 - f1) / 2) ** 2 + Math.cos(f1) * Math.cos(f2) * Math.sin(dl / 2) ** 2;
      const c = 2 * Math.asin(Math.min(1, Math.sqrt(h)));
      const km = 6371.0088 * c;
      const bear = (Math.atan2(Math.sin(dl) * Math.cos(f2), Math.cos(f1) * Math.sin(f2) - Math.sin(f1) * Math.cos(f2) * Math.cos(dl)) * 180) / Math.PI;
      const [bx, by] = [Math.cos(f2) * Math.cos(dl), Math.cos(f2) * Math.sin(dl)];
      const mid = [(Math.atan2(Math.sin(f1) + Math.sin(f2), Math.hypot(Math.cos(f1) + bx, by)) * 180) / Math.PI, ((((l1 + (Math.atan2(by, Math.cos(f1) + bx) * 180) / Math.PI + 540) % 360) + 360) % 360) - 180];
      const deg = fix((bear + 360) % 360, 1) % 360;
      const points = ['N', 'NNE', 'NE', 'ENE', 'E', 'ESE', 'SE', 'SSE', 'S', 'SSW', 'SW', 'WSW', 'W', 'WNW', 'NW', 'NNW'];
      const hours = km / n.v;
      return { rows: [['Distance', unit(km, 'km', 2)], ['In miles', unit(km / 1.609344, 'mi', 2)], ['In nautical miles', unit(km / 1.852, 'nmi', 2)], ...(km > 0 ? ([['Starting direction', { show: `${deg}° ${points[Math.round(deg / 22.5) % 16]}`, copy: String(deg) }]] as [string, Cell][]) : []), ['Midpoint', `${fix(mid[0], 5)}, ${fix(mid[1], 5)}`], ...(Number.isNaN(n.v) || !Number.isFinite(hours) || hours > 1e9 ? [] : ([['Time at that speed', `${showNumber(Math.floor(Math.round(hours * 60) / 60))} h ${Math.round(hours * 60) % 60} min`]] as [string, Cell][]))] };
    },
    about: {
      seo: 'GPS Distance Calculator Between Coordinates',
      intro: 'A GPS distance calculator that gives the straight-line distance between two coordinates in km, miles and nautical miles, with bearing and midpoint.',
      notes: ['Uses the haversine formula on a sphere with the mean radius of the Earth, 6,371.0088 km. It is within 0.5% of the true ellipsoid.', 'The distance is as the crow flies. Roads are typically 20 to 40% longer.', 'The direction is the one at the start. On long routes it changes along the way.'],
      example: 'London to Paris\n343.56 km, 148° SSE',
      faq: [['How do I get the coordinates of a place?', 'Press and hold on a point in most map apps, or right-click it on a desktop map, and copy the two numbers.'], ['Why does the flight look curved on a map?', 'The shortest way over a globe, the great circle, is only straight on a globe. Flat maps bend it.'], ['Are my locations sent anywhere?', 'No. The calculation happens on your device.']],
    },
  },
  'percent-to-ppm-converter': converter(
    [['pc', 'percent (%)', 1e-2], ['pm', 'per mille (‰)', 1e-3], ['ppm', 'parts per million (ppm)', 1e-6], ['ppb', 'parts per billion (ppb)', 1e-9], ['ppt', 'parts per trillion (ppt)', 1e-12], ['x', 'decimal fraction', 1], ['mgkg', 'mg/kg', 1e-6], ['ugkg', 'µg/kg', 1e-9], ['bp', 'basis points', 1e-4]],
    0.04, 'pc', {
      seo: 'ppm Converter: Percent, ppb, mg/kg',
      intro: 'A ppm converter between percent, per mille, parts per million, billion and trillion, mg/kg and basis points, for chemistry, water and finance.',
      how, notes: ['1% is 10,000 ppm, and 1 ppm is 1,000 ppb.', 'By weight 1 ppm equals 1 mg/kg. In water it is also close to 1 mg/L, because a litre weighs about a kilogram.', 'For gases ppm is by volume, which is not the same as by weight.'],
      example: '0.04%\n400 ppm',
      faq: [['How do I convert percent to ppm?', 'Multiply by 10,000. 0.04% is 400 ppm.'], ['What does the CO₂ level of 420 ppm mean?', '420 of every million molecules of air are carbon dioxide, or 0.042%.'], ['What is a basis point?', 'A hundredth of a percent, used for interest rates. 25 basis points are 0.25%.']],
    }),
  'number-scale-converter': {
    fields: [pos('v', 'Value', 2.5), select('u', 'Unit', [['1e6', 'Million'], ['1', 'Units'], ['1e3', 'Thousand'], ['1e5', 'Lakh'], ['1e7', 'Crore'], ['1e9', 'Billion'], ['1e12', 'Trillion'], ['1e11', 'Arab lakh (100 billion)']])],
    run: ({ n, s }) => {
      const v = n.v * Number(s.u);
      if (!Number.isFinite(v) || v >= 1e21) throw new Error('That number is too large. Enter one below 10²¹.');
      const full = BigInt(Math.round(v));
      const L: [string, number][] = [['Thousand', 1e3], ['Lakh', 1e5], ['Million', 1e6], ['Crore', 1e7], ['Billion', 1e9], ['Lakh crore', 1e12], ['Trillion', 1e12]];
      const digits = v >= 1 ? full.toLocaleString('en-US') : showNumber(tidy(v));
      return { rows: [['In full', { show: digits, copy: v >= 1 ? String(full) : String(tidy(v)) }], ['Indian grouping', v >= 1 ? full.toLocaleString('en-IN') : digits], ...L.map(([l, k]): [string, Cell] => { const x = Number((v / k).toPrecision(12)); return [l, { show: x < 1e-6 ? String(x) : showNumber(x), copy: String(x) }]; })] };
    },
    about: {
      seo: 'Million to Lakh, Crore and Billion Converter',
      intro: 'A number scale converter between thousand, lakh, million, crore, billion and trillion that writes the number in both Western and Indian grouping.',
      notes: ['1 million is 10 lakh, 1 crore is 10 million, and 1 billion is 100 crore.', 'Indian grouping puts a comma after the first three digits and then after every two: 25,00,000.', 'Billion here is 10⁹, as in modern English. German Milliarde is 10⁹ and Billion 10¹².'],
      example: '2.5 million\n25 lakh, 0.25 crore, 25,00,000',
      faq: [['How many lakhs are in a million?', 'Ten.'], ['How many crores are in a billion?', 'One hundred.'], ['What is a lakh crore?', '10¹², the same as a trillion. Large budgets in India are often given in lakh crore.']],
    },
  },
  'bra-size-calculator': {
    lead: false,
    fields: [select('u', 'Measured in', [['cm', 'Centimetres'], ['in', 'Inches']]), num('b', 'Under the bust', 76, { gt: 0, max: 250, hint: 'Snug and level.' }), num('c', 'Around the fullest part', 90, { gt: 0, max: 300 })],
    run: ({ n, s }) => {
      const k = s.u === 'cm' ? 1 : 2.54;
      const [u, b] = [n.b * k, n.c * k];
      if (u < 55 || u > 140) throw new Error('Enter an underbust from 55 to 140 cm (22 to 55 inches).');
      const d = b - u;
      if (d < 8) throw new Error('The bust must be at least 8 cm (3 inches) larger than the underbust.');
      const eu = Math.round(u / 5) * 5;
      const EU = ['AA', 'A', 'B', 'C', 'D', 'E', 'F', 'G', 'H', 'I', 'J', 'K'];
      const e = Math.floor((b - eu - 10) / 2 + 1e-9);
      const inch = 2 * Math.round(u / 2.54 / 2);
      const UK = ['AA', 'A', 'B', 'C', 'D', 'DD', 'E', 'F', 'FF', 'G', 'GG', 'H', 'HH', 'J'];
      const US = ['AA', 'A', 'B', 'C', 'D', 'DD', 'DDD', 'G', 'H', 'I', 'J', 'K'];
      const q = Math.max(0, Math.round(b / 2.54 - inch));
      const cup = (list: string[], i: number) => list[Math.max(0, i)] ?? 'above the chart';
      const j = Math.min(Math.max(0, e), 99);
      return { rows: [['EU', `${eu}${cup(EU, j)}`], ['France and Spain', `${eu + 15}${cup(EU, j)}`], ['UK', `${inch}${cup(UK, q)}`], ['US', `${inch}${cup(US, q)}`], ['Sister size, smaller band', `${eu - 5}${cup(EU, j + 1)} (EU)`], ['Sister size, larger band', j > 0 ? `${eu + 5}${cup(EU, j - 1)} (EU)` : 'None']], note: 'A starting point for trying on. Fit varies by brand and shape.' };
    },
    about: {
      seo: 'Bra Size Calculator: EU, UK and US',
      intro: 'A bra size calculator that turns two tape measurements in centimetres or inches into EU, French, UK and US sizes, with the sister sizes.',
      notes: ['The EU band is the underbust rounded to 5 cm, and each cup is 2 cm of difference, starting at 10 cm for AA.', 'UK and US bands are in even inches, with one cup per inch of difference from the band.', 'Sister sizes have the same cup volume on another band. Try them if the band is too tight or loose.'],
      example: 'Underbust 76 cm, bust 90 cm\nEU 75B, UK 30DD, US 30DD',
      faq: [['Why do online calculators disagree?', 'Older ones add 4 inches to the band, which gives a larger band and a smaller cup. This page does not.'], ['How should the band fit?', 'Level all round and firm enough that two fingers just fit under it, on the loosest hook when new.'], ['Are my measurements stored?', 'No, nothing leaves your device.']],
    },
  },
};

export default specs;
