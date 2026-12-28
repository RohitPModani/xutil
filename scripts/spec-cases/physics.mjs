// Expected values come from textbook constants and from separate numerical integration in Python.
const near = (label, want, tol) => (o) => {
  const v = o.rows.find(([l]) => l === label)?.[1];
  const got = parseFloat(String(v?.show ?? v).replace(/,/g, ''));
  return Math.abs(got - want) <= tol || `${label}: got ${got}, want ${want}`;
};
export default {
  'doppler-effect-calculator': [[{}, near('Frequency you hear', 482.173, 0.001)], [{ vs: 0, vo: 343 }, near('Frequency you hear', 880, 1e-6)], [{ vs: 400 }, { error: /shock wave/ }], [{ m: 'l', b: 0 }, { Shift: 'None' }], [{ m: 'l', b: 179875.4748 }, near('Redshift z', 1, 1e-5)]],
  'black-hole-calculator': [[{ m: 1 }, near('Schwarzschild radius', 2.953, 0.001)], [{ m: 1, u: '5.9722e24' }, near('Schwarzschild radius', 8.87, 0.001)], [{ m: 1 }, near('Hawking temperature', 6.17, 0.01)]],
  'orbital-period-calculator': [[{}, near('Period', 365.26, 0.01)], [{ a: 1.5237 }, near('Period', 687, 0.2)], [{ b: '3.986004418e14', a: '', t: 23.934469, tu: '3600' }, near('In kilometres', 42164, 1)], [{ t: 3 }, { error: /either/ }]],
  'hohmann-transfer-calculator': [[{}, near('Total change of speed', 3.854, 0.001)], [{ b: '1.32712440018e20|0', h1: 149597871, h2: 227939366 }, near('Travel time', 258.9, 0.1)], [{ b: '1.32712440018e20|0', h1: 149597871, h2: 227939366 }, near('Lead of the target at launch', 44.3, 0.1)], [{ h2: 400 }, near('Total change of speed', 0, 1e-9)]],
  'blackbody-radiation-calculator': [[{}, near('Peak wavelength', 502.04, 0.01)], [{ t: '', w: 502.04 }, near('Temperature', 5772, 0.1)], [{ t: 300 }, near('Power per square metre', 459.3, 0.1)]],
  'photoelectric-effect-calculator': [[{}, near('Largest kinetic energy', 0.7396, 0.0001)], [{ w: 700, m: '4.33' }, { 'Electrons leave the metal': 'No' }]],
  'de-broglie-wavelength-calculator': [[{ by: 'e' }, near('Wavelength', 122.64, 0.01)], [{ by: 'e', e: 1e6 }, near('Wavelength', 8.7192, 0.0001)], [{ by: 'e', e: 200000 }, near('Wavelength', 2.5079, 0.0001)]],
  'hydrogen-spectrum-calculator': [[{}, near('Wavelength in vacuum', 656.47, 0.01)], [{ a: 1, b: 2 }, near('Wavelength in vacuum', 121.568, 0.002)], [{ a: 1, b: 2 }, { 'Light is': 'Absorbed', Series: 'Lyman' }], [{ a: 2, b: 2 }, { error: /different/ }]],
  'reynolds-number-calculator': [[{}, near('Reynolds number', 19924, 1)], [{ v: 0.05 }, { Flow: /Laminar/ }]],
  'pipe-pressure-drop-calculator': [[{}, near('Pressure drop', 7.2212, 0.0005)], [{ q: 1 }, near('Friction factor (Darcy)', 0.06055, 1e-4)], [{ e: 1, d: 10 }, { error: /too narrow/ }]],
  'terminal-velocity-calculator': [[{}, near('Terminal velocity', 42.78, 0.01)], [{ h: 100 }, near('Speed after the fall', 34.69, 0.005)], [{ h: 1e9 }, near('Speed after the fall', 42.78, 0.01)]],
  'rocket-equation-calculator': [[{}, near('Change of speed', 4072.3, 0.1)], [{ m0: '', m1: 1000, dv: 9400, i: 350 }, near('Mass ratio', 15.464, 0.01)], [{ m0: 1, m1: 2 }, { error: /smaller/ }], [{ dv: 5 }, { error: /three/ }]],
  'buoyancy-calculator': [[{}, { It: 'Floats' }], [{}, near('Part below the surface', 80.14, 0.01)], [{ v: 100, m: 91.7, f: '1025' }, near('Part below the surface', 89.46, 0.01)], [{ m: 200 }, { It: 'Sinks' }]],
  'carnot-efficiency-calculator': [[{}, near('Highest possible efficiency', 63.78, 0.01)], [{ w: 90 }, { error: /more than nature allows/ }], [{ h: 10 }, { error: /warmer/ }]],
  'inclined-plane-calculator': [[{}, near('Acceleration', 3.205, 0.001)], [{ a: 10 }, { 'Does it slide?': /^No/ }], [{ a: 90, u: 0, k: 0 }, near('Acceleration', 9.807, 0.001)]],
  'standing-wave-calculator': [[{ by: 'v', v: 343, l: 100 }, near('Lowest frequency', 171.5, 1e-6)], [{ by: 'v', v: 340, l: 85, t: 'c' }, near('Lowest frequency', 100, 1e-6)], [{ by: 'v', v: 440, l: 50 }, { 'Nearest note': 'A4' }]],
  'speed-of-sound-calculator': [[{ h: 0 }, near('Speed of sound', 343.2, 0.05)], [{ t: 0, h: 0 }, near('Speed of sound', 331.3, 0.05)], [{ m: 'w' }, near('Speed of sound', 1482.36, 0.03)], [{ m: 'w', t: 120 }, { error: /95/ }]],
  'telescope-magnification-calculator': [[{}, near('Magnification', 75, 1e-9)], [{}, near('Exit pupil', 2, 1e-9)], [{ e: 1 }, { note: /more than the aperture/ }]],
  'star-magnitude-calculator': [[{}, near('Absolute magnitude', 1.43, 0.01)], [{ m: '', M: 4.83, d: 32.61563777 }, near('Apparent magnitude', 4.83, 1e-9)], [{ m: 6, x: 1 }, { 'Brightness against magnitude 1': 100 }]],
  'redshift-calculator': [[{}, near('The light travelled for', 7.95, 0.001)], [{}, near('Distance today', 11.092, 0.002)], [{ z: 1100 }, near('Age of the universe now', 13.79, 0.01)]],
  'planet-weight-calculator': [[{}, near('On Mars', 26.6, 0.05)]],
  'earthquake-energy-calculator': [[{}, { 'Larger one releases': '1,000 times the energy', 'Ground moves': '100 times as much', Class: 'Major' }]],
  'maidenhead-locator-converter': [[{}, { Locator: 'JN58td' }], [{ la: 41.714775, lo: -72.727260, long: true }, { Locator: 'FN31pr21rn' }], [{ la: 90, lo: 180 }, { Locator: 'RR99xx' }], [{ m: 'd', to: 'FN31pr' }, near('Distance', 6335.8, 1)], [{ m: 'd', g: 'ZZ' }, { error: /not a locator/ }]],
};
