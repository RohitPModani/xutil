import { cut, dB, biquad, fade, fft, gain, join, limit, loudParts, mono, peak, resample, reverse, rms, seconds, stretch, tempo, toWav, type Sound } from '../utils/sound';
import { check, escapeXml, fix, num, percent, pos, select, unit, type About, type FieldDef, type Out, type Specs, type Vals } from './engine';

/** Decodes anything the browser can play, at the file's own rate where that is known. */
export async function open(file: File): Promise<Sound> {
  const bytes = await file.arrayBuffer();
  const v = new DataView(bytes);
  // decodeAudioData converts to the context's rate; reading it from a WAV keeps those untouched.
  const wav = bytes.byteLength > 44 && v.getUint32(0) === 0x52494646 && v.getUint32(12) === 0x666d7420 ? v.getUint32(24, true) : 0;
  const ctx = new OfflineAudioContext(1, 1, wav >= 8000 && wav <= 96000 ? wav : 44100);
  let a: AudioBuffer;
  try {
    a = await ctx.decodeAudioData(bytes);
  } catch {
    throw new Error(`The browser cannot read “${file.name.slice(0, 60)}”. Try MP3, WAV, M4A, OGG or FLAC.`);
  }
  if (!a.length) throw new Error('This file holds no sound.');
  return { rate: a.sampleRate, channels: Array.from({ length: a.numberOfChannels }, (_, i) => a.getChannelData(i) as Float32Array<ArrayBuffer>) };
}
export const base = (f: File) => f.name.replace(/\.[^.]+$/, '') || 'audio';
const bits = select('bits', 'Save as', [['16', 'WAV, 16 bit'], ['24', 'WAV, 24 bit'], ['32', 'WAV, 32 bit float']]);
const wav = (s: Sound, name: string, b = '16') => ({ name: `${name}.wav`, blob: new Blob([toWav(s, Number(b) as 16)], { type: 'audio/wav' }) });
export const clock = (t: number) => `${Math.floor(t / 60)}:${(t % 60).toFixed(2).padStart(5, '0')}`;
const length = (s: Sound): [string, string] => ['Length', clock(seconds(s))];

/** Four bars of drums and a bass line at 120 BPM, made in the browser. */
export const sampleSound = (rate = 22050): Sound => {
  const n = rate * 8;
  const l = new Float32Array(n);
  const r = new Float32Array(n);
  let seed = 1;
  const noise = () => { seed = (seed * 16807) % 2147483647; return (seed / 2147483647) * 2 - 1; };
  const notes = [110, 110, 164.81, 146.83];
  for (let b = 0; b < 16; b++) {
    const at = Math.round((b * rate) / 2);
    for (let i = 0; i < rate / 2; i++) {
      const t = i / rate;
      const kick = Math.sin(2 * Math.PI * (45 * t + 8 * (1 - Math.exp(-t * 30)))) * Math.exp(-t * 9) * 0.55;
      const snare = b % 2 ? noise() * Math.exp(-t * 22) * 0.22 : 0;
      const bass = Math.sin(2 * Math.PI * notes[Math.floor(b / 4)] * t) * Math.min(1, t * 80) * Math.exp(-t * 3) * 0.2;
      l[at + i] += kick + snare * 0.7 + bass;
      r[at + i] += kick + snare + bass * 0.8;
    }
  }
  return { rate, channels: [l, r] };
};
export const sampleFile = (name = 'sample.wav', s = sampleSound()) => new File([toWav(s)], name, { type: 'audio/wav' });
const AUDIO = 'audio/*,video/mp4,video/webm,.mp3,.wav,.m4a,.ogg,.flac,.aac,.opus';
export const one = { accept: AUDIO, label: 'Audio', hint: 'MP3, WAV, M4A, OGG, FLAC, or the sound of a video, up to 200 MB.', maxMB: 200, sample: async () => [sampleFile()] };
export const LOCAL: [string, string] = ['Is my recording uploaded?', 'No. It is opened and changed in this tab, so it stays private and also works offline.'];
const WAV: [string, string] = ['Why is the result a WAV file?', 'WAV keeps the full quality, and every program opens it. Browsers have no built-in MP3 writer.'];

const effect = (suffix: string, fields: FieldDef[], f: (s: Sound, v: Vals) => Sound | { sound: Sound; rows?: Out['rows']; note?: string }, about: About) => ({
  files: one,
  fields: [...fields, bits],
  run: async (v: Vals): Promise<Out> => {
    const src = await open(v.files[0]);
    const r = f(src, v);
    const { sound, rows = [], note = undefined } = 'sound' in r ? r : { sound: r };
    if (!sound.channels[0].length) throw new Error('Nothing would be left. Change the settings.');
    return { files: [wav(sound, `${base(v.files[0])}${suffix}`, v.s.bits)], rows: [length(sound), ...rows], note };
  },
  about,
});
const wave = (s: Sound, W: number, H: number, colour: string, bars: boolean) => {
  const x = mono(s).channels[0];
  const count = bars ? Math.floor(W / 6) : W;
  const top = peak(s) || 1;
  let d = '';
  for (let i = 0; i < count; i++) {
    let [lo, hi] = [0, 0];
    for (let j = Math.floor((i * x.length) / count); j < Math.floor(((i + 1) * x.length) / count); j++) { if (x[j] < lo) lo = x[j]; if (x[j] > hi) hi = x[j]; }
    if (bars) { const h = Math.max(2, (Math.max(hi, -lo) / top) * (H - 8)); d += `<rect x="${i * 6 + 1}" y="${fix((H - h) / 2, 1)}" width="4" height="${fix(h, 1)}" rx="2"/>`; }
    else d += `M${i + 0.5} ${fix(H / 2 - (hi / top) * (H / 2 - 2) - 0.5, 1)}V${fix(H / 2 - (lo / top) * (H / 2 - 2) + 0.5, 1)}`;
  }
  return bars ? `<g fill="${colour}">${d}</g>` : `<path d="${d}" stroke="${colour}"/>`;
};

const specs: Specs = {
  'audio-trimmer': effect('-cut', [num('a', 'Start (seconds)', 0, { min: 0, max: 1e6 }), num('b', 'End (seconds)', '', { min: 0, max: 1e6, optional: true, hint: 'Blank for the end of the file.' }), select('m', 'Do', [['k', 'Keep this part'], ['x', 'Cut this part out']]), num('i', 'Fade in (seconds)', 0, { min: 0, max: 600 }), num('o', 'Fade out (seconds)', 0, { min: 0, max: 600 })], (s, { n, s: c }) => {
    const all = seconds(s);
    const end = Number.isNaN(n.b) ? all : Math.min(all, n.b);
    if (n.a >= end) throw new Error(n.a >= all ? `The recording is only ${clock(all)} long. Start earlier.` : 'The end must come after the start.');
    const part = c.m === 'k' ? cut(s, n.a, end) : { ...s, channels: s.channels.map((x) => Float32Array.from([...[x.subarray(0, Math.round(n.a * s.rate)), x.subarray(Math.round(end * s.rate))]].reduce((a, y) => { const z = new Float32Array(a.length + y.length); z.set(a); z.set(y, a.length); return z; }, new Float32Array(0)))) };
    return { sound: n.i || n.o ? fade(part, n.i, n.o, 'sine') : part, rows: [['Before', clock(all)]] };
  }, {
    seo: 'Audio Trimmer: Cut MP3 and Other Sound Files',
    intro: 'Cut audio in your browser: keep a part of an MP3, WAV or M4A or remove one, with fades at the ends, for ringtones, clips and recordings.',
    notes: ['The cut is exact to the sample, far below a thousandth of a second.', 'Listen in the player below, note the times, and type them in.', 'A fade of 0.01 to 0.05 seconds avoids a click at the cut.'],
    example: 'Start 10, end 40\nA clip of 30 seconds',
    faq: [['How do I make a ringtone?', 'Cut up to 30 seconds with a short fade out. Android takes the WAV as it is, and an iPhone needs it through GarageBand.'], WAV, LOCAL],
  }),
  'audio-to-wav-converter': {
    files: { ...one, multiple: true },
    fields: [select('r', 'Sample rate', [['0', 'As in the file'], ['48000', '48,000 Hz'], ['44100', '44,100 Hz'], ['22050', '22,050 Hz'], ['16000', '16,000 Hz (speech)'], ['8000', '8,000 Hz (telephone)']]), select('c', 'Channels', [['0', 'As in the file'], ['1', 'Mono']]), bits],
    run: async ({ files, s }) => {
      const rows: NonNullable<Out['table']>['rows'] = [];
      const out = [];
      for (const f of files) {
        let a = await open(f);
        if (s.c === '1') a = mono(a);
        if (Number(s.r) && Number(s.r) !== a.rate) a = { ...resample(a, a.rate / Number(s.r)), rate: Number(s.r) };
        const w = wav(a, base(f), s.bits);
        out.push(w);
        rows.push([f.name, clock(seconds(a)), a.rate, a.channels.length]);
      }
      return { files: out, table: { caption: 'Converted', head: ['File', 'Length', 'Hz', 'Channels'], rows } };
    },
    about: {
      seo: 'MP3 to WAV Converter: M4A, OGG, FLAC, Video',
      intro: 'Convert MP3, M4A, OGG, FLAC and the sound of MP4 videos to WAV in your browser, with sample rate, mono and 16, 24 or 32 bit, several files at once.',
      notes: ['It reads whatever your browser can play.', 'WAV is not compressed: a minute of stereo at 44,100 Hz and 16 bit takes 10 MB.', 'For speech recognition, 16,000 Hz mono is the usual choice.'],
      faq: [['Will an MP3 sound better as WAV?', 'No. What MP3 left out is gone. WAV only avoids further loss while editing.'], ['Can I get the sound out of a video?', 'Yes, from MP4 and WebM files that your browser plays.'], LOCAL],
    },
  },
  'audio-reverser': effect('-reversed', [], (s) => reverse(s), {
    seo: 'Reverse Audio: Play Any Sound Backwards',
    intro: 'Reverse an audio file and hear it backwards, for sound effects, hidden messages in songs or just for fun, and save it as a WAV in full quality.',
    notes: ['The order of the samples is turned round, so nothing is lost.', 'Reverse it twice and you have the original.', 'Reversed cymbals and pianos make good build-ups in music.'],
    faq: [['Can I hear hidden messages this way?', 'Yes, where there are any. Most are only heard by people who were told what to listen for.'], WAV, LOCAL],
  }),
  'audio-speed-changer': effect('-speed', [pos('k', 'Speed (1 is normal)', 1.25, { min: 0.25, max: 4 }), select('m', 'Pitch', [['k', 'Stays the same'], ['c', 'Changes with the speed']])], (s, { n, s: c }) => ({ sound: c.m === 'k' ? stretch(s, n.k) : resample(s, n.k), rows: [['Before', clock(seconds(s))], ...(c.m === 'c' ? [['Pitch', `${fix(12 * Math.log2(n.k), 2)} semitones`] as [string, string]] : [])] }), {
    seo: 'Audio Speed Changer with or without Pitch',
    intro: 'Make audio faster or slower and keep the pitch, for lectures, podcasts and practising music, or let the pitch change with it as on a tape.',
    notes: ['With the pitch kept, short pieces are laid over each other where their waves fit (WSOLA).', 'From 0.75 to 1.5 this sounds clean. Beyond that you hear small echoes.', '0.8 with changing pitch gives the slowed-down sound that is popular online.'],
    example: '10 minutes at 1.25\n8 minutes',
    faq: [['How do I practise a fast piece?', 'Set 0.7 and keep the pitch, then go up in small steps.'], WAV, LOCAL],
  }),
  'pitch-shifter': effect('-pitch', [num('p', 'Semitones up or down', 2, { min: -24, max: 24 }), num('c', 'Fine tuning (cents)', 0, { min: -100, max: 100 })], (s, { n }) => { const k = 2 ** ((n.p + n.c / 100) / 12); return { sound: resample(stretch(s, 1 / k), k), rows: [['Frequency', `× ${fix(k, 4)}`]] }; }, {
    seo: 'Pitch Shifter: Transpose a Song Online',
    intro: 'Shift the pitch of a song or voice up or down by semitones and cents without changing its speed, to transpose music to your key, in your browser.',
    notes: ['12 semitones are an octave, and 100 cents are one semitone.', 'Up to about 4 semitones it sounds natural. Voices then begin to sound small or huge.', 'To turn 440 Hz into 432 Hz tuning, set 0 semitones and -32 cents.'],
    faq: [['How do I find the right key?', 'Count the steps from the song’s key to yours: from C to D are 2 semitones.'], ['Can I disguise a voice?', 'It sounds different, but shifting can be undone, so do not rely on it for safety.'], WAV, LOCAL],
  }),
  'volume-booster': effect('-louder', [select('m', 'Do', [['n', 'As loud as possible without distortion'], ['l', 'Bring to a level'], ['g', 'Raise or lower']]), num('g', 'By (dB)', 6, { min: -60, max: 40, when: (r) => r.m === 'g' }), num('t', 'Average level (dB)', -16, { min: -60, max: -3, when: (r) => r.m === 'l' })], (s, { n, s: c }) => {
    const [p, a] = [peak(s), rms(s)];
    if (!p) throw new Error('This file is silent, so it cannot be made louder.');
    const k = c.m === 'n' ? 0.985 / p : c.m === 'g' ? 10 ** (n.g / 20) : 10 ** (n.t / 20) / a;
    const out = gain(s, k);
    const over = peak(out) > 1;
    const safe = over ? limit(out) : out;
    return { sound: safe, rows: [['Changed by', unit(dB(k), 'dB', 1)], ['Loudest point before', unit(dB(p), 'dB', 1)], ['Loudest point now', unit(dB(peak(safe)), 'dB', 1)], ['Average now', unit(dB(rms(safe)), 'dB', 1)]], note: over ? 'The loudest parts were rounded off softly so that they do not crackle.' : undefined };
  }, {
    seo: 'Volume Booster: Make Audio Louder Online',
    intro: 'Make a quiet recording louder without distortion, bring it to a fixed average level, or raise and lower it by decibels, all in your browser.',
    notes: ['0 dB is the loudest a file can hold. Everything above would crackle.', '6 dB more doubles the amplitude, and about 10 dB sound twice as loud.', 'If single loud claps keep the rest quiet, choose “Bring to a level”.'],
    faq: [['Which level suits podcasts?', 'Around -16 to -19 dB on average. Exact loudness in LUFS weighs tones by hearing and differs a little.'], ['Does it raise the hiss too?', 'Yes, everything gets louder.'], WAV, LOCAL],
  }),
  'audio-fade-tool': effect('-fade', [num('i', 'Fade in (seconds)', 2, { min: 0, max: 3600 }), num('o', 'Fade out (seconds)', 3, { min: 0, max: 3600 }), select('c', 'Curve', [['sine', 'Smooth'], ['line', 'Straight']])], (s, { n, s: c }) => { const all = seconds(s); return { sound: fade(s, Math.min(all, n.i), Math.min(all, n.o), c.c as 'sine'), note: n.i + n.o > all ? 'The two fades overlap, so the recording never reaches its full volume.' : undefined }; }, {
    seo: 'Audio Fade In and Fade Out Tool Online',
    intro: 'Add a fade in and a fade out to a song or recording, with lengths in seconds and a smooth or straight curve, and save it in full quality.',
    notes: ['Smooth follows a sine and sounds even. Straight changes the amplitude at a steady rate.', 'Usual lengths: 0.02 seconds against clicks, 1 to 2 at the start, 3 to 8 at the end of a song.', 'Trim first if you want only a part.'],
    faq: [['Can I fade one song into the next?', 'Yes, with the audio joiner and a negative gap.'], WAV, LOCAL],
  }),
  'audio-joiner': {
    files: { ...one, multiple: true, min: 2, sample: async () => [sampleFile('first.wav'), sampleFile('second.wav', reverse(sampleSound()))] },
    fields: [num('g', 'Gap (seconds)', 0, { min: -30, max: 600, hint: 'A negative gap fades one into the next.' }), check('n', 'Bring all to the same loudness', false), bits],
    run: async ({ files, n, s, b }) => {
      const list = [];
      for (const f of files) { const a = await open(f); const r = rms(a); list.push(b.n && r ? limit(gain(a, 0.125 / r)) : a); }
      const out = join(list, n.g);
      return { files: [wav(out, 'joined', s.bits)], rows: [length(out), ['Files', list.length], ['Sample rate', unit(out.rate, 'Hz')]], note: peak(out) > 1.001 ? 'Where the files overlap it is too loud in places. Lower the volume of the files first.' : undefined };
    },
    about: {
      seo: 'Audio Joiner: Merge MP3 Files into One',
      intro: 'Join several audio files into one in the order you choose, with a gap or a cross-fade between them, and at the same loudness if you like.',
      notes: ['The arrows in the list change the order.', 'The first file sets the sample rate, and the others are converted to it.', 'A gap of -3 lets each file fade into the next over three seconds.'],
      faq: [['Can I mix MP3 and WAV?', 'Yes, any formats your browser can play.'], WAV, LOCAL],
    },
  },
  'audio-loop-maker': effect('-loop', [num('k', 'Times', 4, { min: 2, max: 500, int: true }), num('x', 'Blend at the seam (seconds)', 0, { min: 0, max: 10 })], (s, { n }) => { if (seconds(s) * n.k > 7200) throw new Error('The result would be longer than two hours. Use fewer repeats.'); return join(Array.from({ length: n.k }, () => s), n.x ? -n.x : 0); }, {
    seo: 'Audio Loop Maker: Repeat a Sound Many Times',
    intro: 'Repeat a sound or a piece of music as often as you like, with a soft blend at the seam, for rain, white noise, practice tracks and game music.',
    notes: ['For music, trim to whole bars first, and leave the blend at 0.', 'For rain or wind, a blend of 1 to 2 seconds hides the seam.', 'The result may last up to two hours.'],
    faq: [['I hear a click at the seam. What helps?', 'A blend of 0.02 seconds, or a cut where the wave crosses zero.'], WAV, LOCAL],
  }),
  'silence-remover': effect('-tight', [num('l', 'Silence is below (dB)', -40, { min: -90, max: -5 }), num('p', 'Shorten pauses longer than (seconds)', 0.6, { min: 0.05, max: 60 }), num('k', 'Leave at each side (seconds)', 0.1, { min: 0, max: 10 })], (s, { n }) => {
    const parts = loudParts(s, 10 ** (n.l / 20), n.p, n.k);
    if (!parts.length) throw new Error('Everything is quieter than that limit. Choose a lower one, such as -60.');
    const out = join(parts.map(([a, b]) => fade(cut(s, a, b), Math.min(0.005, n.k), Math.min(0.005, n.k), 'line')), 0);
    return { sound: out, rows: [['Before', clock(seconds(s))], ['Shorter by', percent((1 - seconds(out) / seconds(s)) * 100, 1)], ['Parts kept', parts.length]] };
  }, {
    seo: 'Silence Remover: Cut Pauses from Audio',
    intro: 'Remove silence and long pauses from recordings, lectures and podcasts on your own computer, with a limit for what counts as silent.',
    notes: ['A pause is cut only when it lasts longer than you set, so speech keeps its rhythm.', '-40 dB suits quiet rooms. With background noise try -30.', 'Silence at the start and end goes too.'],
    faq: [['Words lose their beginning. Why?', 'The limit is too high. Lower it, or leave 0.2 seconds at each side.'], WAV, LOCAL],
  }),
  'stereo-to-mono-converter': effect('-mono', [select('m', 'Take', [['a', 'Both, mixed'], ['l', 'Only left'], ['r', 'Only right'], ['d', 'Left minus right']])], (s, { s: c }) => {
    const [l, r] = [s.channels[0], s.channels[1] ?? s.channels[0]];
    const out = c.m === 'a' ? mono(s) : { ...s, channels: [c.m === 'l' ? l : c.m === 'r' ? r : l.map((x, i) => (x - r[i]) / 2)] };
    return { sound: out, rows: [['Channels before', s.channels.length]], note: c.m === 'd' && !peak(out) ? 'Both sides are the same, so nothing is left.' : undefined };
  }, {
    seo: 'Stereo to Mono Converter for Any Audio File',
    intro: 'Turn a stereo file into mono by mixing both sides or taking only one, or subtract them to weaken the singing in the middle of many songs.',
    notes: ['Mono halves the size and plays the same in both ears.', 'If one side of an interview is silent, take only the other.', '“Left minus right” removes what is in the middle, often voice, bass and kick drum.'],
    faq: [['Can I remove vocals for karaoke?', 'Partly. It works when the voice is exactly in the middle, and echo stays.'], WAV, LOCAL],
  }),
  'audio-channel-splitter': {
    files: one,
    fields: [bits],
    run: async ({ files, s }) => { const a = await open(files[0]); if (a.channels.length < 2) throw new Error('This file has only one channel, so there is nothing to split.'); const names = a.channels.length === 2 ? ['left', 'right'] : a.channels.map((_, i) => `channel-${i + 1}`); return { files: a.channels.map((c, i) => wav({ ...a, channels: [c] }, `${base(files[0])}-${names[i]}`, s.bits)), rows: [length(a), ...a.channels.map((c, i): [string, string | ReturnType<typeof unit>] => { const p = peak({ ...a, channels: [c] }); return [`Loudest point, ${names[i]}`, p ? unit(dB(p), 'dB', 1) : 'silent']; })] }; },
    about: {
      seo: 'Split Stereo into Left and Right Channels',
      intro: 'Split a stereo recording into its left and right channel as two mono files, for interviews with a microphone on each side or for checking a mix.',
      notes: ['Files with more than two channels give one file each.', 'The values show how loud each side gets, which reveals a dead microphone.', 'To put two files on two sides again you need an audio editor.'],
      faq: [['Both files sound the same. Why?', 'The recording was mono, stored as stereo.'], WAV, LOCAL],
    },
  },
  'audio-equalizer': effect('-eq', [num('b', 'Bass, below 120 Hz (dB)', 6, { min: -24, max: 24 }), num('l', 'Low middle, 400 Hz (dB)', 0, { min: -24, max: 24 }), num('m', 'Voice, 2,500 Hz (dB)', 0, { min: -24, max: 24 }), num('t', 'Treble, above 8,000 Hz (dB)', 0, { min: -24, max: 24 }), num('hp', 'Remove rumble below (Hz)', 0, { min: 0, max: 2000 }), num('lp', 'Remove hiss above (Hz)', 0, { min: 0, max: 20000, hint: '0 leaves it on.' })], (s, { n }) => {
    let x = s;
    if (n.b) x = biquad(x, 'lowshelf', 120, Math.SQRT1_2, n.b);
    if (n.l) x = biquad(x, 'peak', 400, 0.9, n.l);
    if (n.m) x = biquad(x, 'peak', 2500, 0.9, n.m);
    if (n.t) x = biquad(x, 'highshelf', 8000, Math.SQRT1_2, n.t);
    if (n.hp) x = biquad(x, 'highpass', Math.max(1, n.hp));
    if (n.lp) x = biquad(x, 'lowpass', Math.max(20, n.lp));
    const p = peak(x);
    return { sound: p > 1 ? gain(x, 0.985 / p) : x, rows: p > 1 ? [['Lowered by', unit(dB(p / 0.985), 'dB', 1)]] : [], note: p > 1 ? 'The whole recording was made a little quieter so that the raised tones do not crackle.' : undefined };
  }, {
    seo: 'Audio Equalizer and Bass Booster Online',
    intro: 'Boost the bass, bring out voices, tame treble or remove rumble and hiss from a recording with a four-band equalizer that runs in your browser.',
    notes: ['Shelves lift everything below or above a tone, and bells lift the range around it.', 'For clear speech: remove rumble below 80 Hz and raise the voice band by 3 dB.', 'Small changes of 2 to 4 dB often do more good than large ones.'],
    faq: [['Why did my recording get quieter?', 'More bass needs room. The whole file is lowered so that it does not distort.'], ['How do I remove hum?', 'Remove rumble below 80 Hz. Hum at 50 or 60 Hz is then mostly gone.'], WAV, LOCAL],
  }),
  'echo-reverb-generator': effect('-echo', [select('m', 'Effect', [['r', 'Reverb (a room)'], ['e', 'Echo']]), pos('t', 'Dies away in (seconds)', 1.8, { max: 15 }), num('w', 'Strength (%)', 35, { min: 0, max: 100 }), pos('d', 'Time between echoes (seconds)', 0.35, { max: 5, when: (r) => r.m === 'e' })], (s, { n, s: c }) => {
    const n0 = s.channels[0].length;
    const total = n0 + Math.round(n.t * s.rate);
    const w = n.w / 100;
    const out = s.channels.map((x, ch) => {
      const dry = new Float32Array(total);
      dry.set(x);
      const wet = new Float32Array(total);
      const comb = (delay: number, into: Float32Array, from: Float32Array) => { const d = Math.max(1, Math.round(delay * s.rate)); const g = 0.001 ** (delay / n.t); const buf = new Float32Array(total); let lp = 0; for (let i = 0; i < total; i++) { const back = i >= d ? buf[i - d] : 0; lp = c.m === 'r' ? lp * 0.3 + back * 0.7 : back; buf[i] = from[i] + lp * g; into[i] += i >= d ? buf[i - d] : 0; } };
      if (c.m === 'e') comb(n.d, wet, dry);
      else {
        // Schroeder's reverb: four combs side by side, then two all-passes that thicken it.
        for (const d of [0.0297, 0.0371, 0.0411, 0.0437]) comb(d + ch * 0.0005, wet, dry);
        for (const d of [0.005, 0.0017]) { const k = Math.round(d * s.rate); const a = wet.slice(); for (let i = 0; i < total; i++) wet[i] = -0.7 * a[i] + (i >= k ? a[i - k] + 0.7 * wet[i - k] : 0); }
        for (let i = 0; i < total; i++) wet[i] *= 0.3;
      }
      return dry.map((v, i) => v * (1 - w * 0.5) + wet[i] * w);
    });
    const made = { ...s, channels: out };
    const p = peak(made);
    return p > 1 ? gain(made, 0.985 / p) : made;
  }, {
    seo: 'Reverb and Echo Generator for Audio Files',
    intro: 'Add reverb like a hall or a repeating echo to a voice or an instrument, with time and strength you choose, and save the result as WAV.',
    notes: ['The time says how long it takes until the sound is 60 dB quieter.', 'A room has 0.3 to 0.6 seconds, a concert hall about 2, and a cathedral 5 or more.', 'For echoes in time with music, use the delay calculator.'],
    faq: [['How do I make a slowed and reverb version?', 'Set the speed changer to 0.85 with changing pitch, then add reverb of 3 seconds at 40 per cent.'], ['Can it remove reverb?', 'No. That needs trained models.'], WAV, LOCAL],
  }),
  'bpm-detector': {
    files: one,
    fields: [],
    run: async ({ files }) => {
      const s = await open(files[0]);
      const long = seconds(s);
      const mid = long > 90 ? cut(s, long / 2 - 40, long / 2 + 40) : s;
      const t = tempo(mid);
      if (!t || t.confidence < 0.03) throw new Error(long < 5 ? 'At least 5 seconds of music are needed.' : 'No steady beat was found. It works best with drums.');
      return { rows: [['Tempo', unit(t.bpm, 'BPM', 1)], ['Half', unit(t.bpm / 2, 'BPM', 1)], ['Double', unit(t.bpm * 2, 'BPM', 1)], ['How sure', t.confidence > 0.35 ? 'Very' : t.confidence > 0.12 ? 'Fairly' : 'Not very'], ['One beat', unit(60000 / t.bpm, 'ms', 1)], length(s)], note: long > 90 ? 'The 80 seconds in the middle were measured.' : undefined };
    },
    about: {
      seo: 'BPM Detector: Find the Tempo of a Song',
      intro: 'Find the BPM of a song from its file: the tempo is measured in your browser from the rhythm of the beats, without uploading the music.',
      notes: ['It follows how the loudness jumps and finds the distance at which that repeats.', 'Tempo is ambiguous: 70 and 140 fit the same song. Half and double are therefore shown too.', 'Music with drums gives the best result. Free playing has no single tempo.'],
      example: 'Built-in sample\n120 BPM',
      faq: [['The result is wrong. What now?', 'Check half and double, or tap along with the BPM tapper.'], ['Can it read a streaming link?', 'No, only a file on your device.'], LOCAL],
    },
  },
  'waveform-generator': {
    files: one,
    fields: [select('k', 'Look', [['bars', 'Round bars'], ['line', 'Fine line']]), num('w', 'Width (px)', 1000, { min: 50, max: 4000, int: true }), num('h', 'Height (px)', 200, { min: 20, max: 2000, int: true }), { k: 'c', label: 'Colour', type: 'color', value: '#1f7a99' }],
    run: async ({ files, n, s }) => { const a = await open(files[0]); return { svg: `<svg xmlns="http://www.w3.org/2000/svg" width="${n.w}" height="${n.h}" viewBox="0 0 ${n.w} ${n.h}"><title>${escapeXml(files[0].name)}</title>${wave(a, n.w, n.h, s.c, s.k === 'bars')}</svg>`, rows: [length(a)] }; },
    about: {
      seo: 'Waveform Generator: Audio to SVG Image',
      intro: 'Draw the waveform of a song or voice message as an SVG picture, as round bars or a fine line, in any size and colour, for covers, videos and prints.',
      notes: ['SVG stays sharp at any size and can be recoloured in a design program.', 'The loudest point reaches the edge, so quiet recordings look full too.', 'For a print of a song, take a width of 3,000 and bars.'],
      faq: [['How do I get a PNG?', 'Save the SVG and use the SVG to PNG converter.'], ['Can the picture be played?', 'No, it only shows the sound. Add a QR code with a link if you want that.'], LOCAL],
    },
  },
  'spectrogram-generator': {
    files: one,
    fields: [select('z', 'Fine in', [['2048', 'Tone and time'], ['8192', 'Tone'], ['512', 'Time']]), num('m', 'Highest tone (Hz)', 10000, { min: 100, max: 48000 }), select('y', 'Scale', [['log', 'Like hearing'], ['lin', 'Even']])],
    run: async ({ files, n, s }) => {
      const a = await open(files[0]);
      const x = mono(a).channels[0];
      const N = Number(s.z);
      const [W, H] = [1000, 400];
      const top = Math.min(n.m, a.rate / 2);
      const win = Float64Array.from({ length: N }, (_, i) => 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / N));
      const canvas = document.createElement('canvas');
      canvas.width = W;
      canvas.height = H;
      const ctx = canvas.getContext('2d')!;
      const img = ctx.createImageData(W, H);
      const low = s.y === 'log' ? 40 : 0;
      const hz = (r: number) => (s.y === 'log' ? low * (Math.max(top, 80) / low) ** r : top * r);
      let loud = { v: 0, hz: 0 };
      for (let c = 0; c < W; c++) {
        const re = new Float64Array(N);
        const im = new Float64Array(N);
        const at = Math.round((c / (W - 1)) * (x.length - 1)) - N / 2;
        for (let i = 0; i < N; i++) re[i] = (x[at + i] ?? 0) * win[i];
        fft(re, im);
        const mag = Float64Array.from({ length: N / 2 }, (_, i) => Math.hypot(re[i], im[i]) / (N / 4));
        mag.forEach((v, i) => { if (v > loud.v) loud = { v, hz: (i * a.rate) / N }; });
        for (let y = 0; y < H; y++) {
          const [b0, b1] = [(hz((H - 1 - y) / H) * N) / a.rate, (hz((H - y) / H) * N) / a.rate];
          let v = 0;
          for (let b = Math.floor(b0); b <= Math.max(Math.floor(b0), Math.ceil(b1) - 1); b++) v = Math.max(v, mag[b] ?? 0);
          const t = Math.min(1, Math.max(0, (dB(v + 1e-9) + 80) / 75));
          img.data.set([255 * Math.min(1, Math.max(0, t * 2.2 - 0.35)), 255 * Math.min(1, Math.max(0, t * 2.2 - 1.05)), 255 * Math.min(1, Math.max(0.06, t < 0.4 ? t * 1.6 : t < 0.75 ? 0.64 - (t - 0.4) * 1.6 : (t - 0.75) * 3)), 255], (y * W + c) * 4);
        }
        if (c % 100 === 0) await new Promise((r) => setTimeout(r));
      }
      ctx.putImageData(img, 0, 0);
      const blob = await new Promise<Blob>((ok, no) => canvas.toBlob((q) => (q ? ok(q) : no(new Error('The picture could not be saved.')))));
      return { files: [{ name: `${base(files[0])}-spectrogram.png`, blob }], rows: [length(a), ['Loudest tone', unit(loud.hz, 'Hz', 0)], ['Shown', `${low} to ${fix(Math.max(top, s.y === 'log' ? 80 : 0), 0)} Hz`]] };
    },
    about: {
      seo: 'Spectrogram Generator: See the Tones of Audio',
      intro: 'Turn a recording into a spectrogram that shows which tones sound when, for bird calls, music, speech and noise hunting, made in your browser.',
      notes: ['Time runs to the right, tone upwards, and brightness shows how loud it is.', '“Tone” separates notes that lie close together, and “Time” shows short clicks.', 'A steady line at 50 or 60 Hz is mains hum.'],
      faq: [['Can I see if an MP3 is of low quality?', 'Often. Many cut off everything above 16,000 Hz, which shows as a sharp black edge.'], ['Which scale should I take?', '“Like hearing” suits music, since each octave gets the same height.'], LOCAL],
    },
  },
  'audio-analyzer': {
    files: { ...one, multiple: true },
    fields: [],
    run: async ({ files }) => {
      const rows: NonNullable<Out['table']>['rows'] = [];
      let first: Out['rows'];
      for (const f of files) {
        const a = await open(f);
        const [p, r] = [peak(a), rms(a)];
        let clip = 0;
        for (const c of a.channels) for (let i = 1; i < c.length; i++) if (Math.abs(c[i]) > 0.999 && Math.abs(c[i - 1]) > 0.999) clip++;
        first ??= [length(a), ['Channels', a.channels.length === 1 ? 'Mono' : a.channels.length === 2 ? 'Stereo' : a.channels.length], ['Loudest point', p ? unit(dB(p), 'dB', 2) : 'silent'], ['Average level', r ? unit(dB(r), 'dB', 2) : 'silent'], ['Difference', p ? unit(dB(p / r), 'dB', 2) : '–'], ['Cut-off peaks', clip], ['Data rate of the file', unit((f.size * 8) / seconds(a) / 1000, 'kbit/s', 0)]];
        rows.push([f.name, clock(seconds(a)), a.channels.length, p ? fix(dB(p), 1) : 'silent', r ? fix(dB(r), 1) : 'silent', clip]);
      }
      return { rows: first, table: { caption: 'All files', head: ['File', 'Length', 'Channels', 'Peak (dB)', 'Average (dB)', 'Cut-off'], rows } };
    },
    about: {
      seo: 'Audio Analyzer: Peak, Level, Length, Clipping',
      intro: 'Look into audio files: exact length, channels, loudest point, average level, cut-off peaks and data rate, for one file or a whole list.',
      notes: ['Peaks at 0 dB that stay there for several samples were cut off while recording and sound harsh.', 'A small difference between peak and average means strongly compressed music.', 'The data rate counts the whole file, with cover pictures.'],
      faq: [['Which average is good for speech?', 'About -20 to -16 dB, with peaks below -1 dB.'], ['Can cut-off peaks be repaired?', 'Only a little. Record again with less gain if you can.'], LOCAL],
    },
  },
};

export default specs;
