import { fix, num, pos, select, text, unit, type Cell, type FieldDef, type Specs } from './engine';

/** Sensor width and height in mm. */
const SENSORS: [string, string][] = [['36x24', 'Full frame (36 × 24)'], ['23.5x15.6', 'APS-C (Sony, Nikon, Fuji)'], ['22.3x14.9', 'APS-C (Canon)'], ['17.3x13', 'Micro Four Thirds'], ['13.2x8.8', '1 inch'], ['9.8x7.3', 'Phone, main camera (1/1.3 inch)'], ['43.8x32.9', 'Medium format (44 × 33)'], ['56x56', 'Medium format 6 × 6']];
const sensor: FieldDef = select('c', 'Sensor', SENSORS);
const size = (s: string) => s.split('x').map(Number) as [number, number];
const metres = (mm: number): Cell => (mm < 1000 ? unit(mm / 10, 'cm', 1) : unit(mm / 1000, 'm', mm < 1e5 ? 2 : 0));
const deg = (r: number) => (r * 180) / Math.PI;
const SPEEDS = [30, 25, 20, 15, 13, 10, 8, 6, 5, 4, 3.2, 2.5, 2, 1.6, 1.3, 1, 0.8, 0.6, 0.5, 0.4, 0.3, 1 / 4, 1 / 5, 1 / 6, 1 / 8, 1 / 10, 1 / 13, 1 / 15, 1 / 20, 1 / 25, 1 / 30, 1 / 40, 1 / 50, 1 / 60, 1 / 80, 1 / 100, 1 / 125, 1 / 160, 1 / 200, 1 / 250, 1 / 320, 1 / 400, 1 / 500, 1 / 640, 1 / 800, 1 / 1000, 1 / 1250, 1 / 1600, 1 / 2000, 1 / 2500, 1 / 3200, 1 / 4000, 1 / 5000, 1 / 6400, 1 / 8000];
const shutter = (s: string) => {
  const m = /^(?:1\s*\/\s*(\d+(?:\.\d+)?)|(\d*\.?\d+))\s*s?$/i.exec(s.trim());
  const v = m ? (m[1] ? 1 / Number(m[1]) : Number(m[2])) : NaN;
  if (!(v > 0) || !Number.isFinite(v) || v > 1e6) throw new Error('Write the shutter speed like 1/250 or 2.');
  return v;
};
const near = (t: number) => { const v = SPEEDS.reduce((a, b) => (Math.abs(Math.log2(b / t)) < Math.abs(Math.log2(a / t)) ? b : a)); return v < 0.29 ? `1/${Math.round(1 / v)}` : `${v}`; };
const seconds = (t: number) => (t >= 3600 ? `${fix(t / 3600, 2)} hours` : t >= 60 ? `${Math.floor(t / 60)} min ${Math.round(t % 60)} s` : t >= 0.3 ? `${fix(t, 1)} s` : `1/${Math.round(1 / t)} s`);

const specs: Specs = {
  'depth-of-field-calculator': {
    lead: 'Depth of field',
    fields: [sensor, pos('f', 'Focal length (mm)', 50, { max: 5000 }), pos('n', 'Aperture f/', 2.8, { min: 0.5, max: 128 }), pos('d', 'Distance to the subject (m)', 3, { max: 1e6 })],
    run: ({ n, s }) => {
      const [w, h] = size(s.c);
      const coc = Math.hypot(w, h) / 1442;
      const d = n.d * 1000;
      if (d <= n.f) throw new Error('The subject must be further away than the focal length.');
      const H = (n.f * n.f) / (n.n * coc) + n.f;
      const from = (d * (H - n.f)) / (H + d - 2 * n.f);
      const to = d >= H ? Infinity : (d * (H - n.f)) / (H - d);
      const m = n.f / (d - n.f);
      return { rows: [['Sharp from', metres(from)], ['Sharp to', to === Infinity ? 'As far as you can see' : metres(to)], ['Depth of field', to === Infinity ? 'No end' : metres(to - from)], ['In front of the subject', metres(d - from)], ['Behind the subject', to === Infinity ? 'No end' : metres(to - d)], ['Hyperfocal distance', metres(H)], ['Sharp from half of that', metres(H / 2)], ['Circle of confusion', unit(coc, 'mm', 4)], ['Same look on full frame', `${fix((n.f * 43.267) / Math.hypot(w, h), 0)} mm, f/${fix((n.n * 43.267) / Math.hypot(w, h), 1)}`], ['Blur disc of a far background', unit((n.f / n.n) * m, 'mm', 2)]] };
    },
    about: {
      seo: 'Depth of Field Calculator with Hyperfocal',
      intro: 'A depth of field calculator that shows what is sharp for any camera, focal length, aperture and distance, with the hyperfocal distance for landscapes.',
      notes: ['Something counts as sharp if its blur is below 1/1442 of the picture’s diagonal, 0.03 mm on full frame.', 'If you focus at the hyperfocal distance, everything from half of it to the horizon is sharp.', 'Looking closely at 100% on a screen is stricter. Close down by one or two stops for that.'],
      example: 'Full frame, 50 mm, f/2.8, 3 m\n2.73 to 3.33 m',
      faq: [['How do I get a blurred background?', 'Use a long focal length, a small f-number, and get close, with the background far away.'], ['Why does my phone make everything sharp?', 'Its sensor is tiny, so its lens is very short. It adds blur by software.'], ['Does a smaller sensor give more depth of field?', 'At the same field of view and f-number, yes.']],
    },
  },
  'camera-field-of-view-calculator': {
    fields: [sensor, pos('f', 'Focal length (mm)', 35, { max: 10000 }), pos('d', 'Distance (m)', 10, { max: 1e9 })],
    run: ({ n, s }) => {
      const [w, h] = size(s.c);
      const g = Math.hypot(w, h);
      const a = (x: number) => 2 * Math.atan(x / 2 / n.f);
      const eq = (n.f * 43.267) / g;
      return { rows: [['Angle across', unit(deg(a(w)), '°', 1)], ['Angle up and down', unit(deg(a(h)), '°', 1)], ['Angle from corner to corner', unit(deg(a(g)), '°', 1)], ['Width you see', unit((w / n.f) * n.d, 'm', 2)], ['Height you see', unit((h / n.f) * n.d, 'm', 2)], ['Same view on full frame', unit(eq, 'mm', 1)], ['Crop factor', fix(43.267 / g, 2)], ['Kind of lens', eq < 24 ? 'Ultra-wide' : eq < 40 ? 'Wide' : eq < 65 ? 'Normal' : eq < 135 ? 'Short telephoto' : eq < 300 ? 'Telephoto' : 'Super telephoto'], ['Slowest shutter by hand, about', `1/${Math.max(1, Math.round(eq))} s`]] };
    },
    about: {
      seo: 'Camera Field of View and Crop Factor Calculator',
      intro: 'A camera field of view calculator that gives the angle of view, the width covered at a distance, the crop factor and the full-frame equivalent.',
      notes: ['Angle = 2 × arctan(sensor size ÷ (2 × focal length)). It holds for lenses focused far away, not for fisheyes.', 'The rule for shutter speed ignores image stabilisation, which allows several stops more.', 'For video the camera may use only a part of the sensor.'],
      example: 'Full frame, 35 mm, 10 m\n54.4° across, 10.29 m wide',
      faq: [['What is the crop factor?', 'How much smaller a sensor is than full frame: 1.5 for most APS-C cameras and 2 for Micro Four Thirds.'], ['Which focal length matches the eye?', 'About 40 to 50 mm on full frame gives a natural perspective.'], ['How do I plan a security camera?', 'Enter its sensor and lens, and read the width at the distance of your door.']],
    },
  },
  'exposure-calculator': {
    fields: [pos('a', 'Aperture f/', 8, { min: 0.5, max: 256 }), text('t', 'Shutter speed (s)', '1/250'), pos('i', 'ISO', 100, { min: 1, max: 1e7 }), num('nd', 'ND filter (stops)', 0, { min: 0, max: 30 }), pos('a2', 'New aperture f/', 2.8, { min: 0.5, max: 256 }), pos('i2', 'New ISO', 100, { min: 1, max: 1e7 })],
    run: ({ n, s }) => {
      const t = shutter(s.t);
      const ev = Math.log2((n.a * n.a) / t);
      const ev100 = ev - Math.log2(n.i / 100);
      const t2 = t * ((n.a2 / n.a) ** 2) * (n.i / n.i2) * 2 ** n.nd;
      const light = ev100 >= 16 ? 'Snow or sand in bright sun' : ev100 >= 14.5 ? 'Full sun' : ev100 >= 12.5 ? 'Hazy sun or bright cloud' : ev100 >= 11 ? 'Overcast or open shade' : ev100 >= 8 ? 'Sunset, stage or sports hall' : ev100 >= 5 ? 'Bright room or street at night' : ev100 >= 0 ? 'Dim room or candlelight' : 'Night';
      const A = [1.4, 2, 2.8, 4, 5.6, 8, 11, 16, 22];
      return { rows: [['New shutter speed', seconds(t2)], ['Nearest setting', `${near(t2)} s`], ['Exposure value (EV)', fix(ev, 2)], ['Light value at ISO 100', fix(ev100, 2)], ['Light like', light]], table: { caption: `Same brightness at ISO ${n.i}`, head: ['Aperture', 'Shutter speed'], rows: A.map((a) => [`f/${a}`, seconds(t * (a / n.a) ** 2)]) }, note: t2 > 30 ? 'Beyond 30 seconds most cameras need bulb mode. Film also needs extra time.' : undefined };
    },
    about: {
      seo: 'Exposure Calculator: Aperture, Shutter, ISO, ND',
      intro: 'An exposure calculator that finds the shutter speed for another aperture, ISO or ND filter at the same brightness, with exposure value and a table.',
      notes: ['Each stop halves or doubles the light: f/8 to f/5.6, 1/250 to 1/125, ISO 100 to 200.', 'EV = log₂(aperture² ÷ time). Camera times are rounded, so 1/60 is really 1/64.', 'An ND8 filter takes 3 stops, ND64 6 stops and ND1000 10 stops.'],
      example: 'f/8, 1/250 at ISO 100, to f/2.8\n1/2041 s',
      faq: [['What is the sunny 16 rule?', 'In full sun use f/16 and a shutter speed of one over the ISO.'], ['How do I smooth a waterfall?', 'Use half a second or longer. In daylight that needs an ND filter of 6 to 10 stops.'], ['Is a higher ISO bad?', 'It adds noise, but a grainy picture is better than a blurred one.']],
    },
  },
  'photo-print-size-calculator': {
    fields: [num('w', 'Width (pixels)', 6000, { min: 1, max: 1e6, int: true }), num('h', 'Height (pixels)', 4000, { min: 1, max: 1e6, int: true }), pos('d', 'Resolution (DPI)', 300, { max: 10000 }), pos('v', 'Seen from (cm)', 40, { max: 1e5 })],
    run: ({ n }) => {
      const cm = (px: number, dpi: number) => (px / dpi) * 2.54;
      // One arcminute, the limit of normal eyesight.
      const need = 2.54 / (n.v * Math.tan(Math.PI / 10800));
      const F: [string, number, number][] = [['10 × 15 cm (4 × 6 in)', 15, 10], ['13 × 18 cm (5 × 7 in)', 18, 13], ['20 × 25 cm (8 × 10 in)', 25.4, 20.3], ['A4', 29.7, 21], ['A3', 42, 29.7], ['A2', 59.4, 42], ['A1', 84.1, 59.4], ['50 × 70 cm', 70, 50], ['60 × 90 cm', 90, 60]];
      const [L, S] = [Math.max(n.w, n.h), Math.min(n.w, n.h)];
      return { rows: [['Print size', `${fix(cm(n.w, n.d), 1)} × ${fix(cm(n.h, n.d), 1)} cm`], ['In inches', `${fix(n.w / n.d, 2)} × ${fix(n.h / n.d, 2)} in`], ['Megapixels', fix((n.w * n.h) / 1e6, 2)], ['Shape', fix(L / S, 3)], [`Needed from ${n.v} cm`, unit(need, 'DPI', 0)], ['Largest sharp print from there', `${fix(cm(n.w, need), 0)} × ${fix(cm(n.h, need), 0)} cm`]], table: { caption: 'Common formats, filled without borders', head: ['Format', 'Resolution (DPI)', 'Quality'], rows: F.map(([l, a, b]) => { const q = Math.min(L / (a / 2.54), S / (b / 2.54)); return [l, fix(q, 0), q >= 300 ? 'Very good' : q >= 200 ? 'Good' : q >= 130 ? 'Fine from a distance' : 'Soft']; }) } };
    },
    about: {
      seo: 'Photo Print Size Calculator: Pixels to cm',
      intro: 'A photo print size calculator that shows how large you can print a picture from its pixels, which resolution you need and how common formats turn out.',
      notes: ['Size in inches = pixels ÷ DPI. One inch is 2.54 cm.', 'The further away you look from, the fewer dots you need. Normal eyes separate one arcminute.', 'If the shape differs from the format, the photo is cropped. The table takes that into account.'],
      example: '6,000 × 4,000 pixels at 300 DPI\n50.8 × 33.9 cm',
      faq: [['Do I always need 300 DPI?', 'For books and small prints yes. For posters 150 is plenty, and for a billboard 20.'], ['How many megapixels does an A4 print need?', 'About 8.7 at 300 DPI, or 4 at 200 DPI.'], ['Can I change the DPI in the file?', 'That number only tells printers how large to print. It does not add detail.']],
    },
  },
  'timelapse-calculator': {
    fields: [pos('e', 'Length of the event (minutes)', 60, { max: 1e7 }), pos('c', 'Length of the video (seconds)', 20, { max: 1e6 }), select('f', 'Frames per second', ['24', '25', '30', '60'], '25'), pos('m', 'Size of one photo (MB)', 25, { max: 1e5 })],
    run: ({ n, s }) => {
      const frames = Math.ceil(n.c * Number(s.f) - 1e-9);
      const i = (n.e * 60) / frames;
      const gb = (frames * n.m) / 1000;
      return { rows: [['Take a photo every', i < 120 ? unit(i, 'seconds', 2) : unit(i / 60, 'minutes', 2)], ['Number of photos', frames], ['Speed-up', unit((n.e * 60) / n.c, 'times', 1)], ['Storage', gb < 1 ? unit(gb * 1000, 'MB', 0) : unit(gb, 'GB', 2)], ['Longest exposure for smooth motion', i / 2 < 1 / 60 ? 'Below 1/60 s' : unit(i / 2, 'seconds', 2)]], note: i < 1 ? 'Below one second, film a normal video and speed it up instead.' : undefined };
    },
    about: {
      seo: 'Timelapse Calculator: Interval, Photos, Storage',
      intro: 'A timelapse calculator that finds the interval between photos, their number and the storage you need from the length of the event and the video.',
      notes: ['Photos = video length × frames per second. Interval = event ÷ photos.', 'For smooth motion expose for about half the interval, with an ND filter in daylight.', 'Leave the camera time to save. RAW files may need two seconds or more.'],
      example: '60 minutes into 20 seconds at 25 fps\nOne photo every 7.2 seconds, 500 photos',
      faq: [['Which intervals suit which subject?', 'Clouds 3 to 5 seconds, sunsets 5 to 10, stars 20 to 30, plants 5 to 30 minutes, building sites 10 minutes and more.'], ['How long should the clip be?', 'Ten to twenty seconds are usually enough.'], ['Will the battery last?', 'Expect a few hundred photos per charge, fewer in the cold. Use a power bank for more.']],
    },
  },
  'video-file-size-calculator': {
    fields: [select('m', 'You know', [['b', 'Bitrate and length'], ['s', 'Size and length']]), pos('b', 'Video bitrate (Mbit/s)', 8, { max: 1e6, when: (r) => r.m === 'b' }), num('a', 'Audio bitrate (kbit/s)', 192, { min: 0, max: 1e5 }), pos('s', 'Size (MB)', 500, { max: 1e9, when: (r) => r.m === 's' }), num('h', 'Hours', 0, { min: 0, max: 10000 }), num('min', 'Minutes', 10, { min: 0, max: 1e6 }), num('sec', 'Seconds', 0, { min: 0, max: 1e6 })],
    run: ({ n, s }) => {
      const t = n.h * 3600 + n.min * 60 + n.sec;
      if (!(t > 0)) throw new Error('Enter a length above zero.');
      const mb = (x: number): Cell => (x >= 1e6 ? unit(x / 1e6, 'TB', 2) : x >= 1000 ? unit(x / 1000, 'GB', 2) : unit(x, 'MB', 1));
      const audio = (n.a * t) / 8000;
      if (s.m === 's') {
        const v = ((n.s - audio) * 8) / t;
        if (v <= 0) throw new Error('The sound alone is larger than that. Lower the audio bitrate or raise the size.');
        return { rows: [['Video bitrate', v < 1 ? unit(v * 1000, 'kbit/s', 0) : unit(v, 'Mbit/s', 3)], ['For ffmpeg', `-b:v ${Math.floor(v * 1000)}k -b:a ${n.a}k`], ['Share of the sound', unit((audio / n.s) * 100, '%', 1)], ['Looks good for', v >= 35 ? '4K' : v >= 16 ? '1440p' : v >= 8 ? '1080p' : v >= 5 ? '720p' : v >= 2.5 ? '480p' : 'Small sizes only']] };
      }
      const total = (n.b * t) / 8 + audio;
      const R: [string, number][] = [['720p, 30 fps', 5], ['1080p, 30 fps', 8], ['1080p, 60 fps', 12], ['1440p, 30 fps', 16], ['4K, 30 fps', 40], ['4K, 60 fps', 60], ['ProRes 422 HQ, 1080p', 220]];
      return { rows: [['File size', mb(total)], ['In MiB', unit((total * 1e6) / 1048576, 'MiB', 1)], ['One minute', mb((total / t) * 60)], ['One hour', mb((total / t) * 3600)], ['Fits on 128 GB', unit((128000 / (total / t)) / 3600, 'hours', 1)]], table: { caption: 'The same length at usual bitrates', head: ['Quality', 'Mbit/s', 'Size'], rows: R.map(([l, b]) => [l, b, mb((b * t) / 8 + audio)]) } };
    },
    about: {
      seo: 'Video File Size and Bitrate Calculator',
      intro: 'A video file size calculator that works out the size from bitrate and length, or the bitrate you need to stay below a limit, ready for ffmpeg.',
      notes: ['Size in megabytes = (video + audio bitrate) × seconds ÷ 8.', 'Megabytes count 1,000,000 bytes here. Windows shows MiB but calls them MB.', 'With constant quality (CRF) the size depends on the picture and cannot be predicted like this.'],
      example: '8 Mbit/s and 192 kbit/s for 10 minutes\n614.4 MB',
      faq: [['How do I get a video below 25 MB for email?', 'Choose “Size and length”, enter 24 MB and use the bitrate in your video program.'], ['Which bitrate does YouTube recommend?', '8 Mbit/s for 1080p and 35 to 45 for 4K, at 30 frames per second.'], ['Do H.265 and AV1 need less?', 'About half of H.264 for the same quality.']],
    },
  },
};

export default specs;
